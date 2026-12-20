import {
	getCustomers,
	getEntries,
	get3dEntries,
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

const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";
const BACKUP_FILE_NAME = "ledger_backup_v1.json";
const SETTINGS_FILE_NAME = "ledger_settings_v1.json";
const MANIFEST_FILE_NAME = "ledger_sync_manifest_v1.json";
const DELTA_FILE_PREFIX = "ledger_delta_v1_";
const DELTA_RETENTION_COUNT = 100;
const DELTA_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const SYNC_META_KEY = "ledger_drive_sync_meta_v1";

export class DrivePreconditionConflictError extends Error {
	constructor(message = "Google Drive file changed during upload") {
		super(message);
		this.name = "DrivePreconditionConflictError";
		this.code = "DRIVE_PRECONDITION_CONFLICT";
		this.status = 412;
	}
}

function readSyncMeta() {
	try {
		const raw = localStorage.getItem(SYNC_META_KEY);
		return raw ? JSON.parse(raw) : null;
	} catch {
		return null;
	}
}

function writeSyncMeta(meta) {
	try {
		localStorage.setItem(SYNC_META_KEY, JSON.stringify(meta));
	} catch (error) {
		console.error("Failed to save sync meta:", error);
	}
}

function getDeviceId() {
	const current = readSyncMeta();
	if (current?.deviceId) return current.deviceId;
	const deviceId =
		globalThis.crypto?.randomUUID?.() ||
		`${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
	writeSyncMeta({ ...(current || {}), deviceId });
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

function buildVersionMap(data) {
	const versions = {};
	for (const type of ["customers", "entries", "entries3d"]) {
		for (const item of data[type] || []) {
			versions[`${type}:${item.id}`] = recordVersion(item);
		}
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

async function buildPullPreviewSummary(parsedData, deltas) {
	const [localCustomers, localEntries, localEntries3d] = await Promise.all([
		getCustomers({ includeDeleted: true }),
		getEntries({ includeDeleted: true }),
		get3dEntries({ includeDeleted: true }),
	]);
	const localData = {
		customers: localCustomers,
		entries: localEntries,
		entries3d: localEntries3d,
	};
	const remoteData = {
		customers: parsedData?.customers || [],
		entries: parsedData?.entries || [],
		entries3d: parsedData?.entries3d || [],
	};

	for (const delta of deltas) {
		for (const type of ["customers", "entries", "entries3d"]) {
			const incoming = Array.isArray(delta[type]) ? delta[type] : [];
			const remoteById = new Map(
				remoteData[type].map((item) => [item.id, item]),
			);
			for (const item of incoming) remoteById.set(item.id, item);
			remoteData[type] = Array.from(remoteById.values());
		}
	}

	const summary = {
		destructive: 0,
		divergent: 0,
		remoteDeleted: 0,
		remoteChanged: 0,
	};
	for (const type of ["customers", "entries", "entries3d"]) {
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

	return {
		...summary,
		requiresConfirmation:
			summary.destructive > 0 || summary.divergent > 0,
	};
}

function buildDeltaData(currentData, previousVersions) {
	const result = { customers: [], entries: [], entries3d: [] };
	const currentIds = new Set();

	for (const type of ["customers", "entries", "entries3d"]) {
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
			const tombstone = {
				id,
				updatedAt: new Date().toISOString(),
				deletedAt: new Date().toISOString(),
			};
			result[type].push(tombstone);
		}
		currentIds.clear();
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
	const res = await fetch(url, {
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

	const res = await fetch(url, {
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
	const [customers, entries, entries3d] = overrideData
		? [
				Array.isArray(overrideData.customers) ? overrideData.customers : [],
				Array.isArray(overrideData.entries) ? overrideData.entries : [],
				Array.isArray(overrideData.entries3d) ? overrideData.entries3d : [],
		  ]
		: await Promise.all([
				getCustomers({ includeDeleted: true }),
				getEntries({ includeDeleted: true }),
				get3dEntries({ includeDeleted: true }),
		  ]);

	const exportedAt = new Date().toISOString();
	// Snapshot JSON contains PII and soft-delete tombstones. It is stored only
	// in appDataFolder; SHA-256 detects accidental corruption but is not
	// authentication/encryption. A per-install encryption key would need a
	// separate recovery strategy before encrypted backups can be introduced.
	const bodyWithoutHash = {
		version: 3,
		exportedAt,
		meta: {
			hasCustomers: true,
			hasEntries: true,
			hasEntries3d: true,
			counts: {
				customers: customers.length,
				entries: entries.length,
				entries3d: entries3d.length,
			},
			deletedCounts: {
				customers: countDeleted(customers),
				entries: countDeleted(entries),
				entries3d: countDeleted(entries3d),
			},
		},
		data: {
			customers,
			entries,
			entries3d,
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
	const opts = hasTokenFirst ? arg2 || {} : arg1 || {};
	const { forceOverwrite = false, data = null } = opts;
	const localMeta = readSyncMeta() || {};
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
			deltaData.entries3d.length;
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

		const pushId = `${getDeviceId()}-${Date.now()}-${crypto.randomUUID()}`;
		const deltaFileName = `${DELTA_FILE_PREFIX}${pushId}.json`;
		const deltaSha256 = await computeSha256Hex(JSON.stringify(deltaData));
		deltaPayload = {
			version: 1,
			exportedAt: snapshot.exportedAt,
			deviceId: getDeviceId(),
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
		deviceId: getDeviceId(),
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

	const retainedDeltaIds = deltaFileIds.slice(-DELTA_RETENTION_COUNT);
	await cleanupOldDeltaFiles(token, existingDeltaFiles, retainedDeltaIds);

	const nextMeta = {
		...localMeta,
		deviceId: getDeviceId(),
		fileId: useFullSnapshot ? uploaded.id : existingFile?.id || null,
		lastPushedAt: manifest.exportedAt,
		lastModifiedTime: manifest.exportedAt,
		lastSha256: snapshot.sha256,
		lastManifestRevision: manifest.revision,
		lastPushedVersions: currentVersions,
	};
	writeSyncMeta(nextMeta);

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

export async function pullBackupFromDrive(arg1 = {}, arg2 = null) {
	const hasTokenFirst = typeof arg1 === "string";
	const token = await resolveToken(hasTokenFirst ? arg1 : arg2?.token);
	const opts = hasTokenFirst ? arg2 || {} : arg1 || {};
	const {
		mode = "merge",
		localExportedAt = null,
		applyRestore = false,
		preview = false,
	} = opts;

	const localMeta = readSyncMeta() || {};
	const manifestFile = await findFileInAppData(token, MANIFEST_FILE_NAME);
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
		const rawDelta = await driveRequest(
			`${DRIVE_API_BASE}/files/${encodeURIComponent(
				deltaFile.id,
			)}?alt=media`,
			token,
		);
		const parsedDelta =
			typeof rawDelta === "string" ? JSON.parse(rawDelta) : rawDelta;
		const deltaData = parsedDelta?.data || {};
		const deltaCustomers = Array.isArray(deltaData.customers)
			? deltaData.customers
			: [];
		const deltaEntries = Array.isArray(deltaData.entries)
			? deltaData.entries
			: [];
		const deltaEntries3d = Array.isArray(deltaData.entries3d)
			? deltaData.entries3d
			: [];
		const computedDeltaHash = await computeSha256Hex(
			JSON.stringify({
				customers: deltaCustomers,
				entries: deltaEntries,
				entries3d: deltaEntries3d,
			}),
		);
		if (
			parsedDelta?.sha256 &&
			computedDeltaHash &&
			computedDeltaHash !== parsedDelta.sha256
		) {
			throw new Error("Google Drive delta checksum mismatch");
		}
		deltas.push({
			fileId: deltaFile.id,
			fileName: deltaFile.name,
			serverModifiedTime:
				deltaFile.modifiedTime || parsedDelta.exportedAt || null,
			customers: deltaCustomers,
			entries: deltaEntries,
			entries3d: deltaEntries3d,
		});
	}

	let parsed = null;
	let snapshotStatus = "empty";
	let exportedAt = null;
	let parsedData = null;
	if (file) {
		const rawText = await driveRequest(
			`${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}?alt=media`,
			token,
		);
		parsed = typeof rawText === "string" ? JSON.parse(rawText) : rawText;
		const data = parsed?.data || parsed || {};
		const customers = Array.isArray(data.customers) ? data.customers : [];
		const entries = Array.isArray(data.entries) ? data.entries : [];
		const entries3d = Array.isArray(data.entries3d) ? data.entries3d : [];
		const computed = await computeSha256Hex(
			JSON.stringify({ customers, entries, entries3d }),
		);
		if (parsed?.sha256 && computed && computed !== parsed.sha256) {
			throw new Error("Google Drive backup checksum mismatch");
		}

		exportedAt = parsed?.exportedAt || file.modifiedTime || null;
		const remoteMs = Date.parse(exportedAt || 0) || 0;
		const localMs = Date.parse(localExportedAt || 0) || 0;
		snapshotStatus =
			localMs > 0 && remoteMs > 0 && remoteMs <= localMs
				? "stale"
				: "ready";
		const meta = parsed?.meta || {};
		parsedData = {
			customers,
			entries,
			entries3d,
			hasCustomers:
				meta.hasCustomers !== undefined ? Boolean(meta.hasCustomers) : true,
			hasEntries:
				meta.hasEntries !== undefined ? Boolean(meta.hasEntries) : true,
			hasEntries3d:
				meta.hasEntries3d !== undefined
					? Boolean(meta.hasEntries3d)
					: entries3d.length > 0,
			exportedAt,
			serverModifiedTime: file.modifiedTime || exportedAt,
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
		};
	}

	if (deltas.length > 0 && snapshotStatus !== "ready") {
		return {
			status: "action_required",
			code: "DRIVE_BASE_SNAPSHOT_STALE",
			action: "REBASELINE_FULL_PUSH",
		};
	}

	const previewSummary = preview
		? await buildPullPreviewSummary(parsedData, deltas)
		: null;

	let restored = null;
	if (applyRestore) {
		const restoreJobs = [];
		if (snapshotStatus === "ready" && parsedData) {
			restoreJobs.push({
				customers: parsedData.customers,
				entries: parsedData.entries,
				entries3d: parsedData.entries3d,
				hasCustomers: parsedData.hasCustomers,
				hasEntries: parsedData.hasEntries,
				hasEntries3d: parsedData.hasEntries3d,
				mode,
				incomingSyncVersion: parsedData.serverModifiedTime,
			});
		}
		for (const delta of deltas) {
			restoreJobs.push({
				customers: delta.customers,
				entries: delta.entries,
				entries3d: delta.entries3d,
				hasCustomers: true,
				hasEntries: true,
				hasEntries3d: true,
				mode,
				incomingSyncVersion: delta.serverModifiedTime,
			});
		}
		if (restoreJobs.length > 0) {
			restored = await restoreLedgerDataBatch({ jobs: restoreJobs });
		}
	}

	const pulledAt = new Date().toISOString();
	const latestServerTime = deltas.reduce(
		(latest, delta) =>
			Math.max(
				latest,
				Date.parse(delta.serverModifiedTime || 0) || 0,
			),
		Date.parse(exportedAt || 0) || 0,
	);
	const latestServerModifiedTime =
		latestServerTime > 0
			? new Date(latestServerTime).toISOString()
			: exportedAt;
	const nextAppliedDeltaIds = applyRestore
		? [...appliedDeltaIds, ...deltas.map((delta) => delta.fileId)]
		: [...appliedDeltaIds];
	let manifestRevision = localMeta.lastManifestRevision || 0;
	if (manifestFile) {
		const rawManifest = await driveRequest(
			`${DRIVE_API_BASE}/files/${encodeURIComponent(
				manifestFile.id,
			)}?alt=media`,
			token,
		);
		const manifest =
			typeof rawManifest === "string" ? JSON.parse(rawManifest) : rawManifest;
		manifestRevision = Number(manifest?.revision || manifestRevision);
	}
	if (!preview) writeSyncMeta({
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
					lastPushedVersions: buildVersionMap({
						customers: restored.allCustomers,
						entries: restored.allEntries,
						entries3d: restored.allEntries3d,
					}),
			  }
			: {}),
	});

	return {
		status:
			snapshotStatus === "ready" || deltas.length > 0 ? "ready" : "stale",
		snapshotStatus,
		mode,
		file,
		exportedAt,
		latestServerModifiedTime,
		parsed: parsedData,
		deltas,
		preview: previewSummary,
		counts: {
			customers: restored ? restored.customers.length : parsedData?.customers.length || 0,
			entries: restored ? restored.entries.length : parsedData?.entries.length || 0,
			entries3d:
				restored ? restored.entries3d.length : parsedData?.entries3d.length || 0,
		},
		restored,
	};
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
	const localMeta = readSyncMeta();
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
