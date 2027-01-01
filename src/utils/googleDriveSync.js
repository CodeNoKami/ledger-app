import {
	getCustomers,
	getEntries,
	get3dEntries,
	getSettlements,
	getPurgeTombstones,
	loadPrefs,
	savePrefs,
	restoreLedgerDataBatch,
} from "../db/ledgerDb";
import {
	signInGoogleDrive,
	getDriveAccessToken,
	signOutGoogleDrive,
	getStoredGoogleAccount,
} from "./googleAuthDrive";
import {
	exportSettingsPayload,
	validateSettingsPayload,
} from "./settingsBackup";
import {
	BIOMETRIC_STORAGE_KEY,
	BIOMETRIC_GRACE_STORAGE_KEY,
} from "./settingsBackup";
import { httpRequest } from "../services/httpClient.js";

const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";
const BACKUP_FILE_NAME = "ledger_backup_v1.json";
const SETTINGS_FILE_NAME = "ledger_settings_v1.json";
const MANIFEST_FILE_NAME = "ledger_sync_manifest_v1.json";
const DELTA_FILE_PREFIX = "ledger_delta_v1_";
const DRIVE_PURGE_ENTITY_TYPES = new Set([
	"customers",
	"entries",
	"entries3d",
	"settlements",
]);
const MAX_REMOTE_MANIFEST_BYTES = 1024 * 1024;
const MAX_REMOTE_SNAPSHOT_BYTES = 32 * 1024 * 1024;
const MAX_REMOTE_DELTA_BYTES = 8 * 1024 * 1024;
const DELTA_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const SYNC_META_KEY = "ledger_drive_sync_meta_v1";

export class DriveSnapshotCorruptionError extends Error {
	constructor({
		code,
		stage,
		message,
		file = null,
		cause = null,
		sha256 = null,
		etag = null,
	}) {
		super(message, { cause });
		this.name = "DriveSnapshotCorruptionError";
		this.code = code;
		this.stage = stage;
		this.file = file;
		this.sha256 = sha256;
		this.etag = etag;
	}
}

export class DrivePreconditionConflictError extends Error {
	constructor(message = "Google Drive file changed during upload") {
		super(message);
		this.name = "DrivePreconditionConflictError";
		this.code = "DRIVE_PRECONDITION_CONFLICT";
		this.status = 412;
	}
}

function readSyncMeta(accountKey) {
	try {
		const raw = localStorage.getItem(accountKey);
		return raw ? JSON.parse(raw) : null;
	} catch {
		return null;
	}
}

function writeSyncMeta(meta, accountKey) {
	try {
		localStorage.setItem(accountKey, JSON.stringify(meta));
		return true;
	} catch (error) {
		console.error("Failed to save sync meta:", error);
		return false;
	}
}

function getAccountSyncMetaKey(account) {
	const scope = account?.id
		? `id:${account.id}`
		: account?.email
			? `email:${account.email.trim().toLowerCase()}`
			: null;
	if (!scope) {
		throw new Error("Could not identify the signed-in Google Drive account");
	}
	return `${SYNC_META_KEY}:${encodeURIComponent(scope)}`;
}

async function resolveAccountSyncMetaKey() {
	const account = await getStoredGoogleAccount();
	return getAccountSyncMetaKey(account);
}

function makeFileSignature(file, sha256 = null, etag = null) {
	return {
		id: file.id,
		etag: etag || file.etag || null,
		modifiedTime: file.modifiedTime || null,
		size: file.size != null ? String(file.size) : null,
		sha256: sha256 || null,
	};
}

function quarantinedFileMatches(entry, file, sha256 = null) {
	if (!entry || entry.id !== file?.id) return false;
	if (entry.sha256 && sha256) return entry.sha256 === sha256;
	if (entry.etag && file?.etag) return entry.etag === file.etag;
	return (
		entry.modifiedTime === (file?.modifiedTime || null) &&
		String(entry.size ?? "") === String(file?.size ?? "")
	);
}

function quarantineRemoteFile(
	file,
	error,
	sha256 = null,
	etag = null,
	accountKey,
) {
	if (!file?.id) return false;
	const current = readSyncMeta(accountKey) || {};
	const quarantined = Array.isArray(current.quarantinedRemoteFiles)
		? current.quarantinedRemoteFiles
		: [];
	const signature = makeFileSignature(file, sha256, etag);
	const next = quarantined.filter(
		(item) => !quarantinedFileMatches(item, file, sha256),
	);
	next.push({
		...signature,
		code: error.code,
		stage: error.stage,
		message: error.message,
		quarantinedAt: new Date().toISOString(),
	});
	return writeSyncMeta(
		{
			...current,
			quarantinedRemoteFiles: next.slice(-50),
		},
		accountKey,
	);
}

function isQuarantinedRemoteFile(file, sha256 = null, accountKey) {
	if (!file?.id) return false;
	const quarantined = readSyncMeta(accountKey)?.quarantinedRemoteFiles;
	if (!Array.isArray(quarantined)) return false;
	return quarantined.some((item) =>
		quarantinedFileMatches(item, file, sha256),
	);
}

async function parseRemoteJson(
	raw,
	{ code, stage, file, message, sha256 = null },
) {
	try {
		return typeof raw === "string" ? JSON.parse(raw) : raw;
	} catch (cause) {
		const digest =
			sha256 ||
			(typeof raw === "string" ? await computeSha256Hex(raw) : null);
		throw new DriveSnapshotCorruptionError({
			code,
			stage,
			message,
			file,
			cause,
			sha256: digest,
			etag: file?.etag || null,
		});
	}
}

function assertRemoteFileSize(
	file,
	maxBytes,
	code,
	stage,
	label,
) {
	if (!file?.size) return;
	const size = Number(file.size);
	if (!Number.isFinite(size) || size <= maxBytes) return;
	throw new DriveSnapshotCorruptionError({
		code,
		stage,
		message: `Google Drive ${label} is too large`,
		file,
	});
}

function assertDriveRecordArray(list, label, file, code, stage) {
	if (!Array.isArray(list)) {
		throw new DriveSnapshotCorruptionError({
			code,
			stage,
			message: `Google Drive ${label} is not an array`,
			file,
		});
	}
	for (const item of list) {
		const validId =
			typeof item?.id === "string"
				? item.id.length > 0
				: typeof item?.id === "number" && Number.isFinite(item.id);
		if (
			!item ||
			typeof item !== "object" ||
			Array.isArray(item) ||
			!validId
		) {
			throw new DriveSnapshotCorruptionError({
				code,
				stage,
				message: `Google Drive ${label} contains an invalid record`,
				file,
			});
		}
	}
}

function assertUniqueDriveRecordIds(records, label, file) {
	const ids = new Set();
	for (const record of records) {
		const id = String(record.id);
		if (ids.has(id)) {
			throw new DriveSnapshotCorruptionError({
				code: "DRIVE_SNAPSHOT_INVALID",
				stage: "snapshot_integrity",
				message: `Google Drive ${label} contains duplicate record IDs`,
				file,
			});
		}
		ids.add(id);
	}
}

function assertPurgeTombstoneArray(list, label, file, code, stage) {
	if (!Array.isArray(list)) {
		throw new DriveSnapshotCorruptionError({
			code,
			stage,
			message: `Google Drive ${label} is not an array`,
			file,
		});
	}

	const seen = new Set();
	for (const item of list) {
		const entityType = String(item?.entityType ?? item?.entity_type ?? "");
		const entityId = String(item?.entityId ?? item?.entity_id ?? "");
		const purgedAt = String(item?.purgedAt ?? item?.purged_at ?? "");
		const key = `${entityType}:${entityId}`;
		if (
			!item ||
			typeof item !== "object" ||
			Array.isArray(item) ||
			!DRIVE_PURGE_ENTITY_TYPES.has(entityType) ||
			!entityId.trim() ||
			!Number.isFinite(Date.parse(purgedAt)) ||
			seen.has(key)
		) {
			throw new DriveSnapshotCorruptionError({
				code,
				stage,
				message: `Google Drive ${label} contains an invalid or duplicate tombstone`,
				file,
			});
		}
		seen.add(key);
	}
	return list;
}

function assertDriveSnapshotShape(parsed, file) {
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		throw new DriveSnapshotCorruptionError({
			code: "DRIVE_SNAPSHOT_INVALID",
			stage: "snapshot_shape",
			message: "Google Drive snapshot has an invalid structure",
			file,
		});
	}

	if (
		parsed.version !== undefined &&
		parsed.version !== null &&
		(!Number.isInteger(Number(parsed.version)) ||
			![1, 2, 3, 4].includes(Number(parsed.version)))
	) {
		throw new DriveSnapshotCorruptionError({
			code: "DRIVE_SNAPSHOT_INVALID",
			stage: "snapshot_shape",
			message: "Google Drive snapshot has an unsupported version",
			file,
		});
	}

	const data =
		parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data)
			? parsed.data
			: parsed;
	const customers = data.customers;
	const entries = data.entries;
	const entries3d = data.entries3d;
	const settlements = Array.isArray(data.settlements) ? data.settlements : [];
	const hasPurgeTombstones = data.purgeTombstones !== undefined;
	const purgeTombstones = hasPurgeTombstones
		? assertPurgeTombstoneArray(
				data.purgeTombstones,
				"purge tombstones",
				file,
				"DRIVE_SNAPSHOT_INVALID",
				"snapshot_shape",
		  )
		: [];

	assertDriveRecordArray(
		customers,
		"customer list",
		file,
		"DRIVE_SNAPSHOT_INVALID",
		"snapshot_shape",
	);
	assertDriveRecordArray(entries, "2D entry list", file, "DRIVE_SNAPSHOT_INVALID", "snapshot_shape");
	assertDriveRecordArray(entries3d, "3D entry list", file, "DRIVE_SNAPSHOT_INVALID", "snapshot_shape");
	if (data.settlements !== undefined) {
		assertDriveRecordArray(data.settlements, "settlement list", file, "DRIVE_SNAPSHOT_INVALID", "snapshot_shape");
	}

	const meta = parsed.meta && typeof parsed.meta === "object" ? parsed.meta : {};
	const counts = meta.counts && typeof meta.counts === "object" ? meta.counts : null;
	if (Number(parsed.version) >= 3 && !counts) {
		throw new DriveSnapshotCorruptionError({
			code: "DRIVE_SNAPSHOT_INVALID",
			stage: "snapshot_counts",
			message: "Google Drive snapshot is missing entity counts",
			file,
		});
	}
	if (counts) {
		for (const [type, records] of [
			["customers", customers],
			["entries", entries],
			["entries3d", entries3d],
			...(Object.prototype.hasOwnProperty.call(counts, "settlements")
				? [["settlements", settlements]]
				: []),
			...(Object.prototype.hasOwnProperty.call(counts, "purgeTombstones")
				? [["purgeTombstones", purgeTombstones]]
				: []),
		]) {
			const count = Number(counts[type]);
			if (
				!Number.isInteger(count) ||
				count < 0 ||
				count !== records.length
			) {
				throw new DriveSnapshotCorruptionError({
					code: "DRIVE_SNAPSHOT_INVALID",
					stage: "snapshot_counts",
					message: "Google Drive snapshot counts do not match its records",
					file,
				});
			}
		}
	}
	assertUniqueDriveRecordIds(customers, "customer list", file);
	assertUniqueDriveRecordIds(entries, "2D entry list", file);
	assertUniqueDriveRecordIds(entries3d, "3D entry list", file);
	if (data.settlements !== undefined) {
		assertUniqueDriveRecordIds(settlements, "settlement list", file);
	}

	const deletedCounts =
		meta.deletedCounts && typeof meta.deletedCounts === "object"
			? meta.deletedCounts
			: null;
	if (deletedCounts) {
		const actualDeleted = (list) =>
			list.filter((item) =>
				Boolean(item.deletedAt ?? item.deleted_at),
			).length;
		if (
			deletedCounts.customers !== actualDeleted(customers) ||
			deletedCounts.entries !== actualDeleted(entries) ||
			deletedCounts.entries3d !== actualDeleted(entries3d) ||
			(Object.prototype.hasOwnProperty.call(deletedCounts, "settlements") &&
				deletedCounts.settlements !== actualDeleted(settlements))
		) {
			throw new DriveSnapshotCorruptionError({
				code: "DRIVE_SNAPSHOT_INVALID",
				stage: "snapshot_counts",
				message: "Google Drive snapshot deleted counts do not match its records",
				file,
			});
		}
	}

	return {
		customers,
		entries,
		entries3d,
		settlements,
		purgeTombstones,
		hasPurgeTombstones,
		hasSettlements: Array.isArray(data.settlements),
		hasCustomers:
			meta.hasCustomers !== undefined ? Boolean(meta.hasCustomers) : true,
		hasEntries: meta.hasEntries !== undefined ? Boolean(meta.hasEntries) : true,
		hasEntries3d:
			meta.hasEntries3d !== undefined
				? Boolean(meta.hasEntries3d)
				: entries3d.length > 0,
	};
}

function assertDriveDeltaShape(parsed, file) {
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		throw new DriveSnapshotCorruptionError({
			code: "DRIVE_DELTA_INVALID",
			stage: "delta_shape",
			message: "Google Drive delta has an invalid structure",
			file,
		});
	}

	if (
		parsed.version !== undefined &&
		parsed.version !== null &&
		Number(parsed.version) !== 1
	) {
		throw new DriveSnapshotCorruptionError({
			code: "DRIVE_DELTA_INVALID",
			stage: "delta_shape",
			message: "Google Drive delta has an unsupported version",
			file,
		});
	}

	const data =
		parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data)
			? parsed.data
			: parsed;
	const customers = data.customers;
	const entries = data.entries;
	const entries3d = data.entries3d;
	const settlements = Array.isArray(data.settlements) ? data.settlements : [];
	const hasPurgeTombstones = data.purgeTombstones !== undefined;
	const purgeTombstones = hasPurgeTombstones
		? assertPurgeTombstoneArray(
				data.purgeTombstones,
				"purge tombstones",
				file,
				"DRIVE_DELTA_INVALID",
				"delta_shape",
		  )
		: [];

	assertDriveRecordArray(
		customers,
		"customer list",
		file,
		"DRIVE_DELTA_INVALID",
		"delta_shape",
	);
	assertDriveRecordArray(entries, "2D entry list", file, "DRIVE_DELTA_INVALID", "delta_shape");
	assertDriveRecordArray(entries3d, "3D entry list", file, "DRIVE_DELTA_INVALID", "delta_shape");
	if (data.settlements !== undefined) {
		assertDriveRecordArray(data.settlements, "settlement list", file, "DRIVE_DELTA_INVALID", "delta_shape");
	}

	return {
		customers,
		entries,
		entries3d,
		settlements,
		purgeTombstones,
		hasPurgeTombstones,
		hasSettlements: Array.isArray(data.settlements),
	};
}

function getDeviceId(accountKey) {
	const current = readSyncMeta(accountKey);
	if (current?.deviceId) return current.deviceId;
	const deviceId =
		globalThis.crypto?.randomUUID?.() ||
		`${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
	writeSyncMeta({ ...(current || {}), deviceId }, accountKey);
	return deviceId;
}

async function computeSha256Hex(text) {
	if (typeof crypto !== "undefined" && crypto.subtle) {
		const bytes = new TextEncoder().encode(text);
		const digest = await crypto.subtle.digest("SHA-256", bytes);
		return Array.from(new Uint8Array(digest))
			.map((b) => b.toString(16).padStart(2, "0"))
			.join("");
	}

	return "";
}

function recordVersion(record) {
	return {
		updatedAt: record?.updatedAt || record?.updated_at || null,
		deletedAt: record?.deletedAt ?? record?.deleted_at ?? null,
		syncVersion: record?.syncVersion ?? record?.sync_version ?? null,
	};
}

function comparableSyncVersion(value) {
	if (value === null || value === undefined || value === "") return null;
	const numeric = Number(value);
	if (Number.isFinite(numeric)) return numeric;
	const timestamp = Date.parse(value);
	return Number.isFinite(timestamp) ? timestamp : null;
}

function purgeTombstoneKey(tombstone) {
	return `${tombstone.entityType}:${tombstone.entityId}`;
}

function normalizeDrivePurgeTombstone(tombstone, syncVersion = null) {
	return {
		entityType: String(
			tombstone.entityType ?? tombstone.entity_type ?? "",
		),
		entityId: String(tombstone.entityId ?? tombstone.entity_id ?? ""),
		purgedAt: String(tombstone.purgedAt ?? tombstone.purged_at ?? ""),
		syncVersion:
			tombstone.syncVersion ??
			tombstone.sync_version ??
			syncVersion ??
			null,
	};
}

function purgeTombstoneWins(next, previous) {
	if (!previous) return true;
	const nextVersion = comparableSyncVersion(next.syncVersion);
	const previousVersion = comparableSyncVersion(previous.syncVersion);
	if (
		nextVersion !== null &&
		previousVersion !== null &&
		nextVersion !== previousVersion
	) {
		return nextVersion > previousVersion;
	}
	return (
		(Date.parse(next.purgedAt) || 0) >=
		(Date.parse(previous.purgedAt) || 0)
	);
}

function purgeTombstoneDeletesRecord(tombstone, record) {
	const purgeVersion = comparableSyncVersion(tombstone.syncVersion);
	const recordVersion = comparableSyncVersion(
		record.syncVersion ?? record.sync_version,
	);
	if (
		purgeVersion !== null &&
		recordVersion !== null &&
		purgeVersion !== recordVersion
	) {
		return purgeVersion > recordVersion;
	}
	const recordTime =
		Date.parse(
			record.updatedAt ||
				record.updated_at ||
				record.deletedAt ||
				record.deleted_at ||
				0,
		) || 0;
	return (Date.parse(tombstone.purgedAt) || 0) >= recordTime;
}

function mergeDrivePurgeTombstones(baseRecords, deltaRecords, sourceSyncVersion) {
	const byKey = new Map();
	for (const rawTombstone of baseRecords) {
		const normalized = normalizeDrivePurgeTombstone(
			rawTombstone,
			sourceSyncVersion,
		);
		byKey.set(purgeTombstoneKey(normalized), normalized);
	}

	for (const { records, syncVersion } of deltaRecords) {
		for (const rawTombstone of records) {
			const normalized = normalizeDrivePurgeTombstone(
				rawTombstone,
				syncVersion,
			);
			const key = purgeTombstoneKey(normalized);
			const previous = byKey.get(key);
			if (purgeTombstoneWins(normalized, previous)) {
				byKey.set(key, normalized);
			}
		}
	}
	return Array.from(byKey.values());
}

function mergeDriveRecords(baseRecords, deltaRecords, sourceSyncVersion) {
	const byId = new Map();
	for (const record of baseRecords) {
		byId.set(record.id, {
			record: {
				...record,
				syncVersion:
					record.syncVersion ?? record.sync_version ?? sourceSyncVersion,
			},
			sourceSyncVersion:
				record.syncVersion ?? record.sync_version ?? sourceSyncVersion,
		});
	}

	for (const { records, syncVersion } of deltaRecords) {
		for (const record of records) {
			const incomingSyncVersion =
				record.syncVersion ?? record.sync_version ?? syncVersion;
			const previous = byId.get(record.id);
			const previousVersion = comparableSyncVersion(
				previous?.sourceSyncVersion,
			);
			const nextVersion = comparableSyncVersion(incomingSyncVersion);
			const previousTime =
				Date.parse(
					previous?.record.updatedAt ||
						previous?.record.updated_at ||
						previous?.record.deletedAt ||
						previous?.record.deleted_at ||
						0,
				) || 0;
			const nextTime =
				Date.parse(
					record.updatedAt ||
						record.updated_at ||
						record.deletedAt ||
						record.deleted_at ||
						0,
				) || 0;
			const incomingIsDeleted = Boolean(
				record.deletedAt ?? record.deleted_at,
			);
			const previousIsDeleted = Boolean(
				previous?.record.deletedAt ?? previous?.record.deleted_at,
			);
			const nextWins = !previous
				? true
				: previousVersion !== null && nextVersion !== null
					? nextVersion > previousVersion ||
						(nextVersion === previousVersion &&
							(nextTime > previousTime ||
								(nextTime === previousTime &&
									incomingIsDeleted &&
									!previousIsDeleted)))
					: nextTime > previousTime ||
						(nextTime === previousTime &&
							incomingIsDeleted &&
							!previousIsDeleted);
			if (nextWins) {
				byId.set(record.id, {
					record: {
						...record,
						syncVersion: incomingSyncVersion,
					},
					sourceSyncVersion: incomingSyncVersion,
				});
			}
		}
	}

	return Array.from(byId.values(), ({ record }) => record);
}

function mergeDriveSnapshotAndDeltas(parsedData, deltas) {
	try {
		const merged = {};
		for (const type of ["customers", "entries", "entries3d", "settlements"]) {
			merged[type] = mergeDriveRecords(
				parsedData?.[type] || [],
				deltas.map((delta) => ({
					records: delta[type] || [],
					syncVersion: delta.serverModifiedTime,
				})),
				parsedData?.serverModifiedTime,
			);
		}
		merged.purgeTombstones = mergeDrivePurgeTombstones(
			parsedData?.purgeTombstones || [],
			deltas.map((delta) => ({
				records: delta.purgeTombstones || [],
				syncVersion: delta.serverModifiedTime,
			})),
			parsedData?.serverModifiedTime,
		);
		return merged;
	} catch (cause) {
		throw new DriveSnapshotCorruptionError({
			code: "DRIVE_DELTA_MERGE_FAILED",
			stage: "delta_merge",
			message: `Google Drive delta merge failed: ${
				cause instanceof Error ? cause.message : String(cause)
			}`,
			file: deltas[deltas.length - 1]?.file || null,
			cause,
		});
	}
}

function buildVersionMap(data) {
	const versions = {};
	for (const type of ["customers", "entries", "entries3d", "settlements"]) {
		for (const item of data[type] || []) {
			versions[`${type}:${item.id}`] = recordVersion(item);
		}
	}
	for (const tombstone of data.purgeTombstones || []) {
		versions[`purgeTombstones:${purgeTombstoneKey(tombstone)}`] = {
			purgedAt: tombstone.purgedAt,
			syncVersion: tombstone.syncVersion ?? null,
		};
	}
	return versions;
}

function sameVersion(left, right) {
	return (
		left?.updatedAt === right?.updatedAt &&
		left?.deletedAt === right?.deletedAt &&
		left?.syncVersion === right?.syncVersion
	);
}

function samePurgeTombstoneVersion(left, right) {
	return (
		left?.purgedAt === right?.purgedAt &&
		left?.syncVersion === right?.syncVersion
	);
}

async function buildPullPreviewSummary(parsedData) {
	const [
		localCustomers,
		localEntries,
		localEntries3d,
		localSettlements,
		localPurgeTombstones,
	] = await Promise.all([
		getCustomers({ includeDeleted: true }),
		getEntries({ includeDeleted: true }),
		get3dEntries({ includeDeleted: true }),
		getSettlements({ includeDeleted: true }),
		getPurgeTombstones(),
	]);
	const localData = {
		customers: localCustomers,
		entries: localEntries,
		entries3d: localEntries3d,
		settlements: localSettlements,
		purgeTombstones: localPurgeTombstones,
	};
	const remoteData = {
		customers: parsedData?.customers || [],
		entries: parsedData?.entries || [],
		entries3d: parsedData?.entries3d || [],
		settlements: parsedData?.settlements || [],
		purgeTombstones: parsedData?.purgeTombstones || [],
	};

	const summary = {
		destructive: 0,
		divergent: 0,
		remoteDeleted: 0,
		remoteChanged: 0,
		remotePurged: 0,
	};
	for (const type of ["customers", "entries", "entries3d", "settlements"]) {
		const localById = new Map(
			localData[type].map((item) => [item.id, item]),
		);
		for (const remote of remoteData[type]) {
			const local = localById.get(remote.id);
			const remoteDeleted = Boolean(
				remote.deletedAt ?? remote.deleted_at,
			);
			const localDeleted = Boolean(
				local?.deletedAt ?? local?.deleted_at,
			);
			if (remoteDeleted && !localDeleted) summary.destructive++;
			if (remoteDeleted) summary.remoteDeleted++;
			if (
				local &&
				(local.updatedAt || local.updated_at) !==
					(remote.updatedAt || remote.updated_at)
			) {
				summary.divergent++;
			}
			if (remote.updatedAt || remote.updated_at) {
				summary.remoteChanged++;
			}
		}
	}
	const localPurgesByKey = new Map(
		localData.purgeTombstones.map((item) => [
			purgeTombstoneKey(item),
			item,
		]),
	);
	for (const tombstone of remoteData.purgeTombstones) {
		const previousPurge = localPurgesByKey.get(
			purgeTombstoneKey(tombstone),
		);
		if (!purgeTombstoneWins(tombstone, previousPurge)) continue;
		const localRecord = localData[tombstone.entityType].find(
			(item) => String(item.id) === tombstone.entityId,
		);
		if (
			localRecord &&
			purgeTombstoneDeletesRecord(tombstone, localRecord)
		) {
			summary.destructive++;
			summary.remotePurged++;
		}
	}

	return {
		...summary,
		requiresConfirmation:
			summary.destructive > 0 || summary.divergent > 0,
	};
}

function buildDeltaData(currentData, previousVersions) {
	const result = {
		customers: [],
		entries: [],
		entries3d: [],
		settlements: [],
		purgeTombstones: [],
	};
	const currentIds = new Set();
	const purgedEntityKeys = new Set(
		(currentData.purgeTombstones || []).map(
			(item) => `${item.entityType}:${item.entityId}`,
		),
	);

	for (const type of ["customers", "entries", "entries3d", "settlements"]) {
		const current = currentData[type] || [];
		for (const item of current) {
			currentIds.add(`${type}:${item.id}`);
			if (
				!sameVersion(
					previousVersions[`${type}:${item.id}`],
					recordVersion(item),
				)
			) {
				result[type].push(item);
			}
		}

		for (const key of Object.keys(previousVersions)) {
			if (!key.startsWith(`${type}:`) || currentIds.has(key)) continue;
			const id = key.slice(type.length + 1);
			if (purgedEntityKeys.has(`${type}:${id}`)) continue;
			const previous = previousVersions[key] || {};
			const hadDeletion = Boolean(previous.deletedAt);
			const deletedAt = hadDeletion
				? previous.deletedAt
				: new Date().toISOString();
			const updatedAt = hadDeletion
				? previous.updatedAt || deletedAt
				: new Date().toISOString();
			const tombstone = {
				id,
				updatedAt,
				deletedAt,
				syncVersion: hadDeletion ? previous.syncVersion ?? null : null,
			};
			result[type].push(tombstone);
		}
		currentIds.clear();
	}

	for (const tombstone of currentData.purgeTombstones || []) {
		const key = `purgeTombstones:${purgeTombstoneKey(tombstone)}`;
		if (
			!samePurgeTombstoneVersion(
				previousVersions[key],
				tombstone,
			)
		) {
			result.purgeTombstones.push(tombstone);
		}
	}

	return result;
}

function countDeleted(items = []) {
	return items.filter((item) => Boolean(item?.deletedAt ?? item?.deleted_at))
		.length;
}

async function resolveToken(tokenOverride) {
	if (typeof tokenOverride === "string" && tokenOverride.trim()) {
		return tokenOverride.trim();
	}
	return getDriveAccessToken({ interactive: true });
}

async function driveRequestWithHeaders(url, token, options = {}) {
	const res = await httpRequest(url, {
		...options,
		headers: {
			Authorization: `Bearer ${token}`,
			...(options.headers || {}),
		},
	});

	if (!res.ok) {
		const errText = await res.text().catch(() => "");
		throw new Error(
			`Google Drive API error (${res.status}): ${errText || res.statusText}`,
		);
	}

	if (res.status === 204) return null;
	const text = await res.text();
	if (!text) return { data: null, etag: res.headers.get("ETag") };
	try {
		return {
			data: JSON.parse(text),
			etag: res.headers.get("ETag"),
		};
	} catch {
		return {
			data: text,
			etag: res.headers.get("ETag"),
		};
	}
}

async function driveRequest(url, token, options = {}) {
	const result = await driveRequestWithHeaders(url, token, options);
	return result?.data ?? null;
}

async function getFileMetadataWithEtag(token, fileId) {
	const result = await driveRequestWithHeaders(
		`${DRIVE_API_BASE}/files/${encodeURIComponent(
			fileId,
		)}?fields=id,name,modifiedTime,size`,
		token,
	);
	return {
		...(result?.data || {}),
		etag: result?.etag || null,
	};
}

async function getFileById(token, fileId) {
	if (!fileId) return null;
	return getFileMetadataWithEtag(token, fileId);
}

async function cleanupOldDeltaFiles(token, deltaFiles, retainedIds) {
	const cutoff = Date.now() - DELTA_RETENTION_MS;
	const retained = new Set(retainedIds);
	for (const file of deltaFiles) {
		if (
			(Date.parse(file.modifiedTime || 0) || 0) >= cutoff
		) {
			retained.add(file.id);
		}
	}

	for (const file of deltaFiles) {
		if (retained.has(file.id)) continue;
		await driveRequest(
			`${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}`,
			token,
			{ method: "DELETE" },
		);
	}
}

export async function findFileInAppData(token, fileName) {
	const params = new URLSearchParams({
		spaces: "appDataFolder",
		q: `name = '${fileName}' and trashed = false`,
		fields: "files(id, name, modifiedTime, size)",
		pageSize: "10",
	});

	const data = await driveRequest(
		`${DRIVE_API_BASE}/files?${params.toString()}`,
		token,
	);
	const files = Array.isArray(data?.files) ? data.files : [];
	if (files.length === 0) return null;

	files.sort(
		(a, b) =>
			(Date.parse(b.modifiedTime || 0) || 0) -
			(Date.parse(a.modifiedTime || 0) || 0),
	);
	const selected = files[0];
	if (!selected) return null;
	return getFileMetadataWithEtag(token, selected.id);
}

export async function findDeltaFiles(token) {
	const files = [];
	let pageToken = null;
	do {
		const params = new URLSearchParams({
			spaces: "appDataFolder",
			q: `name contains '${DELTA_FILE_PREFIX}' and trashed = false`,
			fields: "files(id, name, modifiedTime, size), nextPageToken",
			pageSize: "100",
		});
		if (pageToken) params.set("pageToken", pageToken);
		const data = await driveRequest(
			`${DRIVE_API_BASE}/files?${params.toString()}`,
			token,
		);
		if (Array.isArray(data?.files)) files.push(...data.files);
		pageToken = data?.nextPageToken || null;
	} while (pageToken);
	return files.sort(
		(a, b) =>
			(Date.parse(a.modifiedTime || 0) || 0) -
			(Date.parse(b.modifiedTime || 0) || 0),
	);
}

export async function findBackupFile(token) {
	return findFileInAppData(token, BACKUP_FILE_NAME);
}

export async function deleteRemoteFile(token, fileId) {
	if (!fileId) return false;
	try {
		await driveRequest(
			`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`,
			token,
			{ method: "DELETE" },
		);
		return true;
	} catch (error) {
		if (String(error?.message || "").includes("(404)")) return true;
		console.error("Failed to delete remote file:", error);
		return false;
	}
}

async function uploadMultipartJson(
	token,
	fileName,
	payload,
	existingFileId = null,
	ifMatch = null,
) {
	const boundary = "ledger_drive_boundary_v1";
	const bodyJson = JSON.stringify(payload);

	const metadata = existingFileId
		? { mimeType: "application/json" }
		: {
				name: fileName,
				parents: ["appDataFolder"],
				mimeType: "application/json",
		  };

	const body =
		`--${boundary}\r\n` +
		`Content-Type: application/json; charset=UTF-8\r\n\r\n` +
		`${JSON.stringify(metadata)}\r\n` +
		`--${boundary}\r\n` +
		`Content-Type: application/json; charset=UTF-8\r\n\r\n` +
		`${bodyJson}\r\n` +
		`--${boundary}--`;

	const url = existingFileId
		? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(
				existingFileId,
		  )}?uploadType=multipart&fields=id,name,modifiedTime,size`
		: `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,modifiedTime,size`;

	const method = existingFileId ? "PATCH" : "POST";

	const res = await httpRequest(url, {
		method,
		headers: {
			Authorization: `Bearer ${token}`,
			"Content-Type": `multipart/related; boundary=${boundary}`,
			...(ifMatch ? { "If-Match": ifMatch } : {}),
		},
		body,
	});

	if (!res.ok) {
		const errText = await res.text().catch(() => "");
		if (res.status === 412) {
			throw new DrivePreconditionConflictError(
				`Drive upload conflict (${res.status}): ${errText || res.statusText}`,
			);
		}
		throw new Error(
			`Drive upload failed (${res.status}): ${errText || res.statusText}`,
		);
	}

	return res.json();
}

export async function buildBackupSnapshot(overrideData = null) {
	const [customers, entries, entries3d, settlements] = overrideData
		? [
				Array.isArray(overrideData.customers) ? overrideData.customers : [],
				Array.isArray(overrideData.entries) ? overrideData.entries : [],
				Array.isArray(overrideData.entries3d) ? overrideData.entries3d : [],
				Array.isArray(overrideData.settlements) ? overrideData.settlements : [],
		  ]
		: await Promise.all([
				getCustomers({ includeDeleted: true }),
				getEntries({ includeDeleted: true }),
				get3dEntries({ includeDeleted: true }),
				getSettlements({ includeDeleted: true }),
		  ]);
	const purgeTombstones = Array.isArray(overrideData?.purgeTombstones)
		? overrideData.purgeTombstones
		: await getPurgeTombstones();

	const exportedAt = new Date().toISOString();
	// Drive snapshots contain PII and deletion tombstones. They are stored only
	// in appDataFolder; SHA-256 detects corruption but is not encryption or
	// authentication.
	const bodyWithoutHash = {
		version: 4,
		exportedAt,
		meta: {
			hasCustomers: true,
			hasEntries: true,
			hasEntries3d: true,
			hasSettlements: true,
			hasPurgeTombstones: true,
			counts: {
				customers: customers.length,
				entries: entries.length,
				entries3d: entries3d.length,
				settlements: settlements.length,
				purgeTombstones: purgeTombstones.length,
			},
			deletedCounts: {
				customers: countDeleted(customers),
				entries: countDeleted(entries),
				entries3d: countDeleted(entries3d),
				settlements: countDeleted(settlements),
			},
		},
		data: {
			customers,
			entries,
			entries3d,
			settlements,
			purgeTombstones,
		},
	};

	const sha256 = await computeSha256Hex(JSON.stringify(bodyWithoutHash.data));
	return {
		...bodyWithoutHash,
		sha256,
	};
}

export async function pushBackupToDrive(arg1 = {}, arg2 = null) {
	const hasTokenFirst = typeof arg1 === "string";
	const token = await resolveToken(hasTokenFirst ? arg1 : arg2?.token);
	const accountKey = await resolveAccountSyncMetaKey();
	const opts = hasTokenFirst ? arg2 || {} : arg1 || {};
	const { forceOverwrite = false, data = null } = opts;
	const localMeta = readSyncMeta(accountKey) || {};
	const manifestFile = await findFileInAppData(token, MANIFEST_FILE_NAME);
	const existingDeltaFiles = await findDeltaFiles(token);
	let remoteManifest = null;
	if (manifestFile) {
		const rawManifest = await driveRequest(
			`${DRIVE_API_BASE}/files/${encodeURIComponent(
				manifestFile.id,
			)}?alt=media`,
			token,
		);
		remoteManifest =
			typeof rawManifest === "string" ? JSON.parse(rawManifest) : rawManifest;
	}
	const existingFile = await findBackupFile(token);

	if (
		remoteManifest &&
		!forceOverwrite &&
		Number(remoteManifest.revision || 0) >
			Number(localMeta.lastManifestRevision || 0)
	) {
		return {
			status: "conflict",
			message:
				"Drive sync has newer changes. Pull and merge before pushing.",
			remoteFile: manifestFile,
		};
	}

	if (
		!remoteManifest &&
		existingFile &&
		!forceOverwrite &&
		(!localMeta.lastPushedAt ||
			(Date.parse(existingFile.modifiedTime || 0) || 0) >
				(Date.parse(localMeta.lastPushedAt || 0) || 0) + 2000)
	) {
		return {
			status: "conflict",
			message:
				"An existing Drive backup was not created by this sync. Pull it before pushing.",
			remoteFile: existingFile,
		};
	}

	const snapshot = await buildBackupSnapshot(data);
	const currentVersions = buildVersionMap(snapshot.data);
	const baselineVersions = localMeta.lastPushedVersions || null;
	const useFullSnapshot =
		forceOverwrite || !baselineVersions || !localMeta.lastPushedAt;
	let uploaded;
	let deltaFile = null;
	let deltaPayload = null;

	if (useFullSnapshot) {
		try {
			uploaded = await uploadMultipartJson(
				token,
				BACKUP_FILE_NAME,
				snapshot,
				existingFile?.id || null,
				forceOverwrite ? null : existingFile?.etag || null,
			);
		} catch (error) {
			if (error?.code === "DRIVE_PRECONDITION_CONFLICT") {
				return {
					status: "conflict",
					code: "DRIVE_PRECONDITION_CONFLICT",
				};
			}
			throw error;
		}
	} else {
		const deltaData = buildDeltaData(snapshot.data, baselineVersions);
		const changedCount =
			deltaData.customers.length +
			deltaData.entries.length +
			deltaData.entries3d.length +
			deltaData.settlements.length +
			deltaData.purgeTombstones.length;
		if (changedCount === 0) {
			return {
				status: "pushed",
				payload: snapshot,
				exportedAt: snapshot.exportedAt,
				sha256: snapshot.sha256,
				counts: snapshot.meta.counts,
				deletedCounts: snapshot.meta.deletedCounts,
				noChanges: true,
			};
		}

		const pushId = `${getDeviceId(accountKey)}-${Date.now()}-${crypto.randomUUID()}`;
		const deltaFileName = `${DELTA_FILE_PREFIX}${pushId}.json`;
		const deltaSha256 = await computeSha256Hex(JSON.stringify(deltaData));
		deltaPayload = {
			version: 1,
			exportedAt: snapshot.exportedAt,
			deviceId: getDeviceId(accountKey),
			pushId,
			data: deltaData,
			sha256: deltaSha256,
		};
		deltaFile = await uploadMultipartJson(
			token,
			deltaFileName,
			deltaPayload,
		);
		uploaded = deltaFile;
	}

	const remoteRevision = Number(remoteManifest?.revision || 0);
	const deltaFileIds =
		useFullSnapshot
			? []
			: remoteManifest?.fullSnapshot === true
				? [deltaFile?.id].filter(Boolean)
				: [
						...(Array.isArray(remoteManifest?.deltaFileIds)
							? remoteManifest.deltaFileIds
							: existingDeltaFiles.map((delta) => delta.id)),
						deltaFile?.id,
				  ].filter(Boolean);
	const manifest = {
		version: 1,
		revision: remoteRevision + 1,
		exportedAt: uploaded.modifiedTime || snapshot.exportedAt,
		deviceId: getDeviceId(accountKey),
		pushId: deltaPayload?.pushId || null,
		fullSnapshot: useFullSnapshot,
		fullSnapshotFileId: useFullSnapshot ? uploaded.id : existingFile?.id || null,
		deltaFileId: deltaFile?.id || null,
		deltaFileName: deltaFile?.name || null,
		deltaFileIds,
		snapshotSha256: snapshot.sha256,
		deltaSha256: deltaPayload?.sha256 || null,
	};

	try {
		await uploadMultipartJson(
			token,
			MANIFEST_FILE_NAME,
			manifest,
			manifestFile?.id || null,
			forceOverwrite ? null : manifestFile?.etag || null,
		);
	} catch (error) {
		if (error?.code === "DRIVE_PRECONDITION_CONFLICT") {
			return {
				status: "conflict",
				code: "DRIVE_PRECONDITION_CONFLICT",
			};
		}
		throw error;
	}

	await cleanupOldDeltaFiles(token, existingDeltaFiles, deltaFileIds);

	const nextMeta = {
		...localMeta,
		deviceId: getDeviceId(accountKey),
		fileId: useFullSnapshot ? uploaded.id : existingFile?.id || null,
		lastPushedAt: manifest.exportedAt,
		lastModifiedTime: manifest.exportedAt,
		lastSha256: snapshot.sha256,
		lastManifestRevision: manifest.revision,
		lastPushedVersions: currentVersions,
	};
	writeSyncMeta(nextMeta, accountKey);

	return {
		status: "pushed",
		file: uploaded,
		payload: snapshot,
		exportedAt: manifest.exportedAt,
		sha256: snapshot.sha256,
		counts: snapshot.meta.counts,
		deletedCounts: snapshot.meta.deletedCounts,
		delta: Boolean(deltaFile),
	};
}

export async function uploadLatestBackupToDrive(tokenOrOpts, dataOrOpts) {
	if (typeof tokenOrOpts === "string") {
		return pushBackupToDrive(tokenOrOpts, {
			data: dataOrOpts,
			forceOverwrite: Boolean(dataOrOpts?.forceOverwrite),
		});
	}
	return pushBackupToDrive(tokenOrOpts || {});
}

async function pullBackupFromDriveInternal(
	arg1 = {},
	arg2 = null,
	accountKey,
) {
	const hasTokenFirst = typeof arg1 === "string";
	const token = await resolveToken(hasTokenFirst ? arg1 : arg2?.token);
	const opts = hasTokenFirst ? arg2 || {} : arg1 || {};
	const {
		mode = "merge",
		localExportedAt = null,
		applyRestore = false,
		preview = false,
		expectedManifestRevision = null,
		expectedSnapshotEtag = null,
	} = opts;

	const localMeta = readSyncMeta(accountKey) || {};
	const manifestFile = await findFileInAppData(token, MANIFEST_FILE_NAME);
	if (isQuarantinedRemoteFile(manifestFile, null, accountKey)) {
		return {
			status: "quarantined",
			code: "DRIVE_MANIFEST_QUARANTINED",
			stage: "manifest_quarantine",
			message: "The Google Drive manifest is quarantined",
			file: manifestFile,
		};
	}
	assertRemoteFileSize(
		manifestFile,
		MAX_REMOTE_MANIFEST_BYTES,
		"DRIVE_MANIFEST_TOO_LARGE",
		"manifest_size",
		"manifest",
	);
	let remoteManifest = null;
	if (manifestFile) {
		const rawManifest = await driveRequest(
			`${DRIVE_API_BASE}/files/${encodeURIComponent(
				manifestFile.id,
			)}?alt=media`,
			token,
		);
		remoteManifest = await parseRemoteJson(rawManifest, {
			code: "DRIVE_MANIFEST_JSON_INVALID",
			stage: "manifest_parse",
			file: manifestFile,
			message: "Google Drive manifest contains invalid JSON",
		});
	}
	if (expectedManifestRevision !== null) {
		const actualRevision = remoteManifest
			? Number(remoteManifest.revision || 0)
			: 0;
		if (actualRevision !== Number(expectedManifestRevision)) {
			return {
				status: "changed",
				code: "DRIVE_REMOTE_CHANGED",
				stage: "manifest_changed",
				message: "Google Drive changed while reviewing the pull",
				manifestRevision: actualRevision,
			};
		}
	}
	let file;
	if (remoteManifest) {
		const snapshotFileId = remoteManifest.fullSnapshotFileId;
		if (!snapshotFileId) {
			throw new Error(
				"Google Drive manifest is missing fullSnapshotFileId",
			);
		}
		file = await getFileById(token, snapshotFileId);
		if (!file || file.name !== BACKUP_FILE_NAME) {
			throw new Error(
				"Google Drive manifest snapshot file is missing or invalid",
			);
		}
	} else {
		file = await findBackupFile(token);
	}
	if (expectedSnapshotEtag) {
		if (!file) {
			return {
				status: "changed",
				code: "DRIVE_REMOTE_CHANGED",
				stage: "snapshot_missing",
				message: "Google Drive snapshot changed while reviewing the pull",
			};
		}
		if (file.etag && file.etag !== expectedSnapshotEtag) {
			return {
				status: "changed",
				code: "DRIVE_REMOTE_CHANGED",
				stage: "snapshot_changed",
				message: "Google Drive snapshot changed while reviewing the pull",
				snapshotEtag: file?.etag || null,
			};
		}
	}
	const allDeltaFiles = await findDeltaFiles(token);
	const allowedDeltaIds = Array.isArray(remoteManifest?.deltaFileIds)
		? new Set(remoteManifest.deltaFileIds)
		: null;
	const deltaFiles =
		remoteManifest?.fullSnapshot === true
			? []
			: allowedDeltaIds
				? allDeltaFiles.filter((delta) => allowedDeltaIds.has(delta.id))
				: allDeltaFiles;
	const appliedDeltaIds = new Set(localMeta.appliedDeltaIds || []);
	const deltas = [];

	for (const deltaFile of deltaFiles) {
		if (appliedDeltaIds.has(deltaFile.id)) continue;
		if (isQuarantinedRemoteFile(deltaFile, null, accountKey)) {
			return {
				status: "quarantined",
				code: "DRIVE_DELTA_QUARANTINED",
				stage: "delta_quarantine",
				message:
					"A Google Drive delta is quarantined; pull full snapshot or re-baseline",
				file: deltaFile,
			};
		}
		assertRemoteFileSize(
			deltaFile,
			MAX_REMOTE_DELTA_BYTES,
			"DRIVE_DELTA_TOO_LARGE",
			"delta_size",
			"delta",
		);
		const rawDelta = await driveRequest(
			`${DRIVE_API_BASE}/files/${encodeURIComponent(
				deltaFile.id,
			)}?alt=media`,
			token,
		);
		const parsedDelta = await parseRemoteJson(rawDelta, {
			code: "DRIVE_DELTA_JSON_INVALID",
			stage: "delta_parse",
			file: deltaFile,
			message: "Google Drive delta contains invalid JSON",
		});
		const validatedDelta = assertDriveDeltaShape(parsedDelta, deltaFile);
		const deltaCustomers = validatedDelta.customers;
		const deltaEntries = validatedDelta.entries;
		const deltaEntries3d = validatedDelta.entries3d;
		const deltaSettlements = validatedDelta.settlements;
		const deltaPurgeTombstones = validatedDelta.purgeTombstones;
		const computedDeltaHash = await computeSha256Hex(
			JSON.stringify({
				customers: deltaCustomers,
				entries: deltaEntries,
				entries3d: deltaEntries3d,
				...(validatedDelta.hasSettlements
					? { settlements: deltaSettlements }
					: {}),
				...(validatedDelta.hasPurgeTombstones
					? { purgeTombstones: deltaPurgeTombstones }
					: {}),
			}),
		);
		if (
			parsedDelta?.sha256 &&
			computedDeltaHash &&
			computedDeltaHash !== parsedDelta.sha256
		) {
			throw new DriveSnapshotCorruptionError({
				code: "DRIVE_DELTA_CHECKSUM_MISMATCH",
				stage: "delta_checksum",
				message: "Google Drive delta checksum mismatch",
				file: deltaFile,
				sha256: computedDeltaHash,
			});
		}
		deltas.push({
			fileId: deltaFile.id,
			fileName: deltaFile.name,
			file: deltaFile,
			serverModifiedTime:
				deltaFile.modifiedTime || parsedDelta.exportedAt || null,
			customers: deltaCustomers,
			entries: deltaEntries,
			entries3d: deltaEntries3d,
			settlements: deltaSettlements,
			purgeTombstones: deltaPurgeTombstones,
			hasSettlements: validatedDelta.hasSettlements,
			hasPurgeTombstones: validatedDelta.hasPurgeTombstones,
		});
	}

	let parsed = null;
	let snapshotStatus;
	let exportedAt = null;
	let parsedData = null;
	if (file) {
		if (isQuarantinedRemoteFile(file, null, accountKey)) {
			return {
				status: "quarantined",
				code: "DRIVE_SNAPSHOT_QUARANTINED",
				stage: "snapshot_quarantine",
				message: "The Google Drive snapshot is quarantined",
				file,
			};
		}
		assertRemoteFileSize(
			file,
			MAX_REMOTE_SNAPSHOT_BYTES,
			"DRIVE_SNAPSHOT_TOO_LARGE",
			"snapshot_size",
			"snapshot",
		);
		const rawText = await driveRequest(
			`${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}?alt=media`,
			token,
		);
		parsed = await parseRemoteJson(rawText, {
			code: "DRIVE_SNAPSHOT_JSON_INVALID",
			stage: "snapshot_parse",
			file,
			message: "Google Drive snapshot contains invalid JSON",
		});
		const validated = assertDriveSnapshotShape(parsed, file);
		const customers = validated.customers;
		const entries = validated.entries;
		const entries3d = validated.entries3d;
		const settlements = validated.settlements;
		const purgeTombstones = validated.purgeTombstones;
		const computed = await computeSha256Hex(
			JSON.stringify({
				customers,
				entries,
				entries3d,
				...(validated.hasSettlements ? { settlements } : {}),
				...(validated.hasPurgeTombstones
					? { purgeTombstones }
					: {}),
			}),
		);
		if (parsed?.sha256 && computed && computed !== parsed.sha256) {
			throw new DriveSnapshotCorruptionError({
				code: "DRIVE_SNAPSHOT_CHECKSUM_MISMATCH",
				stage: "snapshot_checksum",
				message: "Google Drive backup checksum mismatch",
				file,
				sha256: computed,
			});
		}

		exportedAt = parsed?.exportedAt || file.modifiedTime || null;
		const snapshotServerModifiedTime =
			parsed?.serverModifiedTime || file.modifiedTime || exportedAt;
		parsedData = {
			...validated,
			exportedAt,
			serverModifiedTime: snapshotServerModifiedTime,
		};
	}

	if (!file && deltas.length === 0) {
		return {
			status: "empty",
			message: "Google Drive appDataFolder ထဲမှာ backup file မရှိသေးပါ။",
		};
	}

	if (!file && deltas.length > 0) {
		return {
			status: "action_required",
			code: "DRIVE_BASE_SNAPSHOT_MISSING",
			action: "REBASELINE_FULL_PUSH",
			message:
				"Google Drive snapshot file is missing; a full push is required before pulling deltas.",
		};
	}

	const latestRemoteMs = deltas.reduce(
		(latest, delta) =>
			Math.max(
				latest,
				Date.parse(delta.serverModifiedTime || 0) || 0,
			),
		Date.parse(parsedData?.serverModifiedTime || 0) || 0,
	);
	const localMs = Date.parse(localExportedAt || 0) || 0;
	snapshotStatus =
		localMs > 0 && latestRemoteMs > 0 && latestRemoteMs <= localMs
			? "stale"
			: "ready";

	if (deltas.length > 0 && snapshotStatus === "stale") {
		return {
			status: "action_required",
			code: "DRIVE_BASE_SNAPSHOT_STALE",
			action: "REBASELINE_FULL_PUSH",
			message:
				"Google Drive snapshot and deltas are older than local data; a full push is required.",
		};
	}

	if (parsedData) {
		const mergedData = mergeDriveSnapshotAndDeltas(parsedData, deltas);
		parsedData = { ...parsedData, ...mergedData };
	}

	const previewSummary = preview
		? await buildPullPreviewSummary(parsedData)
		: null;

	let restored = null;
	if (applyRestore) {
		if (parsedData && snapshotStatus === "ready") {
			restored = await restoreLedgerDataBatch({
				jobs: [
					{
						customers: parsedData.customers,
						entries: parsedData.entries,
						entries3d: parsedData.entries3d,
						settlements: parsedData.settlements,
						purgeTombstones: parsedData.purgeTombstones,
						hasCustomers:
							parsedData.hasCustomers ||
							deltas.some((delta) => delta.customers.length > 0),
						hasEntries:
							parsedData.hasEntries ||
							deltas.some((delta) => delta.entries.length > 0),
						hasEntries3d:
							parsedData.hasEntries3d ||
							deltas.some((delta) => delta.entries3d.length > 0),
						hasSettlements:
							parsedData.hasSettlements ||
							deltas.some((delta) => delta.hasSettlements && delta.settlements.length > 0),
						mode,
						incomingSyncVersion: null,
					},
				],
			});
		}
	}

	const pulledAt = new Date().toISOString();
	const latestServerTime = latestRemoteMs;
	const latestServerModifiedTime =
		latestServerTime > 0
			? new Date(latestServerTime).toISOString()
			: exportedAt;
	const nextAppliedDeltaIds = applyRestore
		? [...appliedDeltaIds, ...deltas.map((delta) => delta.fileId)]
: [...appliedDeltaIds];
	const manifestRevision = remoteManifest
		? Number(remoteManifest.revision || localMeta.lastManifestRevision || 0)
		: Number(localMeta.lastManifestRevision || 0);
	if (!preview) {
		writeSyncMeta(
			{
				...localMeta,
				fileId: file?.id || localMeta.fileId || null,
				lastPulledAt: pulledAt,
				lastRemoteExportedAt: latestServerModifiedTime,
				lastModifiedTime: latestServerModifiedTime || pulledAt,
				lastSha256: parsed?.sha256 || null,
				lastManifestRevision: manifestRevision,
				appliedDeltaIds: Array.from(new Set(nextAppliedDeltaIds)),
				...(restored
					? {
							lastPushedAt: latestServerModifiedTime,
							// The merge may retain local-only records; only remote records
							// belong in the checkpoint used to decide what to push next.
							lastPushedVersions: buildVersionMap(parsedData),
					  }
					: {}),
			},
			accountKey,
		);
	}

	return {
		status:
			snapshotStatus === "ready" || deltas.length > 0 ? "ready" : "stale",
		snapshotStatus,
		mode,
		file,
		exportedAt,
		latestServerModifiedTime,
		manifestRevision,
		snapshotEtag: file?.etag || null,
		parsed: parsedData,
		deltas,
		preview: previewSummary,
		counts: {
			customers: parsedData?.customers.length || 0,
			entries: parsedData?.entries.length || 0,
			entries3d: parsedData?.entries3d.length || 0,
		},
		restored,
	};
}

export async function pullBackupFromDrive(arg1 = {}, arg2 = null) {
	const accountKey = await resolveAccountSyncMetaKey();
	try {
		return await pullBackupFromDriveInternal(arg1, arg2, accountKey);
	} catch (error) {
		if (!(error instanceof DriveSnapshotCorruptionError)) throw error;
		const persisted = quarantineRemoteFile(
			error.file,
			error,
			error.sha256 || null,
			error.etag || null,
			accountKey,
		);
		console.error(
			`Google Drive snapshot quarantined [${error.code}/${error.stage}]`,
			error,
		);
		return {
			status: "quarantined",
			code: error.code,
			stage: error.stage,
			message: error.message,
			file: error.file,
			quarantinePersisted: persisted,
		};
	}
}

export async function downloadLatestBackupFromDrive(tokenOrOpts, opts = {}) {
	if (typeof tokenOrOpts === "string") {
		return pullBackupFromDrive(tokenOrOpts, opts);
	}
	return pullBackupFromDrive(tokenOrOpts || {});
}

export async function uploadLatestSettingsToDrive(
	tokenOverride,
	forceOverwrite = false,
) {
	const token = await resolveToken(tokenOverride);
	const existingFile = await findFileInAppData(token, SETTINGS_FILE_NAME);
	const payload = await exportSettingsPayload();

	let uploaded;
	try {
		uploaded = await uploadMultipartJson(
			token,
			SETTINGS_FILE_NAME,
			payload,
			existingFile?.id || null,
			forceOverwrite ? null : existingFile?.etag || null,
		);
	} catch (error) {
		if (error?.code === "DRIVE_PRECONDITION_CONFLICT") {
			return {
				status: "conflict",
				code: "DRIVE_PRECONDITION_CONFLICT",
			};
		}
		throw error;
	}

	return {
		status: "pushed",
		file: uploaded,
		payload,
	};
}

export async function downloadLatestSettingsFromDrive(tokenOrOpts, opts = {}) {
	const hasTokenFirst = typeof tokenOrOpts === "string";
	const token = await resolveToken(hasTokenFirst ? tokenOrOpts : opts?.token);
	const { localExportedAt = null, preserveBiometric = false } = hasTokenFirst
		? opts || {}
		: tokenOrOpts || {};

	const file = await findFileInAppData(token, SETTINGS_FILE_NAME);
	if (!file) {
		return { status: "empty" };
	}

	const rawText = await driveRequest(
		`${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}?alt=media`,
		token,
	);
	const parsed = typeof rawText === "string" ? JSON.parse(rawText) : rawText;
	const exportedAt = parsed?.exportedAt || file.modifiedTime || null;

	if (localExportedAt && exportedAt) {
		const remoteMs = Date.parse(exportedAt) || 0;
		const localMs = Date.parse(localExportedAt) || 0;
		if (remoteMs > 0 && localMs > 0 && remoteMs <= localMs) {
			return { status: "stale", exportedAt };
		}
	}

	const incoming = await validateSettingsPayload(parsed);
	const current = loadPrefs();
	const mergedPrefs = { ...current, ...incoming };
	const preservedBiometricValues = {};
	if (preserveBiometric) {
		for (const key of [
			BIOMETRIC_STORAGE_KEY,
			BIOMETRIC_GRACE_STORAGE_KEY,
		]) {
			preservedBiometricValues[key] = localStorage.getItem(key);
		}
	}
	savePrefs(mergedPrefs);
	if (preserveBiometric) {
		for (const [key, value] of Object.entries(preservedBiometricValues)) {
			if (value === null) {
				localStorage.removeItem(key);
			} else {
				localStorage.setItem(key, value);
			}
		}
	}

	return {
		status: "applied",
		exportedAt,
		importedKeys: Object.keys(incoming),
	};
}

export async function getDriveSyncStatus() {
	const account = await getStoredGoogleAccount().catch(() => null);
	const localMeta =
		account?.id || account?.email
			? readSyncMeta(getAccountSyncMetaKey(account))
			: null;
	return {
		account,
		meta: localMeta,
	};
}

export async function signInDrive() {
	return signInGoogleDrive();
}

export async function signOutDrive() {
	return signOutGoogleDrive();
}
