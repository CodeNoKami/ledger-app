import {
	getCustomers,
	getEntries,
	get3dEntries,
	loadPrefs,
	savePrefs,
	restoreLedgerData,
} from "../db/ledgerDb";
import {
	signInGoogleDrive,
	getDriveAccessToken,
	signOutGoogleDrive,
	getStoredGoogleAccount,
} from "./googleAuthDrive";

const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";
const BACKUP_FILE_NAME = "ledger_backup_v1.json";
const SETTINGS_FILE_NAME = "ledger_settings_v1.json";
const SYNC_META_KEY = "ledger_drive_sync_meta_v1";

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

async function driveRequest(url, token, options = {}) {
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
	if (!text) return null;
	try {
		return JSON.parse(text);
	} catch {
		return text;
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
	return files[0];
}

export async function findBackupFile(token) {
	return findFileInAppData(token, BACKUP_FILE_NAME);
}

async function uploadMultipartJson(
	token,
	fileName,
	payload,
	existingFileId = null,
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
		},
		body,
	});

	if (!res.ok) {
		const errText = await res.text().catch(() => "");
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
	const bodyWithoutHash = {
		version: 2,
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

	const existingFile = await findBackupFile(token);

	if (existingFile && !forceOverwrite) {
		const localMeta = readSyncMeta();
		const remoteTime = Date.parse(existingFile.modifiedTime || 0) || 0;
		const lastPulledTime = Date.parse(localMeta?.lastPulledAt || 0) || 0;
		const lastPushedTime = Date.parse(localMeta?.lastPushedAt || 0) || 0;
		const knownSyncTime = Math.max(lastPulledTime, lastPushedTime);

		if (
			remoteTime > 0 &&
			knownSyncTime > 0 &&
			remoteTime > knownSyncTime + 2000
		) {
			return {
				status: "conflict",
				message:
					"Drive ပေါ်မှာ ပိုသစ်တဲ့ backup ရှိနေပါတယ်။ အရင် Pull (merge) လုပ်ပါ၊ သို့မဟုတ် forceOverwrite ဖြင့် ထပ်ရေးပါ။",
				remoteFile: existingFile,
			};
		}
	}

	const snapshot = await buildBackupSnapshot(data);
	const uploaded = await uploadMultipartJson(
		token,
		BACKUP_FILE_NAME,
		snapshot,
		existingFile?.id || null,
	);

	const prevMeta = readSyncMeta() || {};
	const nextMeta = {
		...prevMeta,
		fileId: uploaded.id,
		lastPushedAt: snapshot.exportedAt,
		lastModifiedTime: uploaded.modifiedTime || snapshot.exportedAt,
		lastSha256: snapshot.sha256,
	};
	writeSyncMeta(nextMeta);

	return {
		status: "pushed",
		file: uploaded,
		payload: snapshot,
		exportedAt: snapshot.exportedAt,
		sha256: snapshot.sha256,
		counts: snapshot.meta.counts,
		deletedCounts: snapshot.meta.deletedCounts,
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
	} = opts;

	const file = await findBackupFile(token);

	if (!file) {
		return {
			status: "empty",
			message: "Google Drive appDataFolder ထဲမှာ backup file မရှိသေးပါ။",
		};
	}

	const rawText = await driveRequest(
		`${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}?alt=media`,
		token,
	);

	const parsed = typeof rawText === "string" ? JSON.parse(rawText) : rawText;
	const data = parsed?.data || parsed || {};
	const customers = Array.isArray(data.customers) ? data.customers : [];
	const entries = Array.isArray(data.entries) ? data.entries : [];
	const entries3d = Array.isArray(data.entries3d) ? data.entries3d : [];

	const exportedAt = parsed?.exportedAt || file.modifiedTime || null;
	if (localExportedAt && exportedAt) {
		const remoteMs = Date.parse(exportedAt) || 0;
		const localMs = Date.parse(localExportedAt) || 0;
		if (remoteMs > 0 && localMs > 0 && remoteMs <= localMs) {
			return {
				status: "stale",
				exportedAt,
				file,
			};
		}
	}

	const meta = parsed?.meta || {};
	const hasCustomers =
		meta.hasCustomers !== undefined ? Boolean(meta.hasCustomers) : true;
	const hasEntries =
		meta.hasEntries !== undefined ? Boolean(meta.hasEntries) : true;
	const hasEntries3d =
		meta.hasEntries3d !== undefined
			? Boolean(meta.hasEntries3d)
			: entries3d.length > 0;

	if (
		parsed?.sha256 &&
		(customers.length || entries.length || entries3d.length)
	) {
		const computed = await computeSha256Hex(
			JSON.stringify({ customers, entries, entries3d }),
		);
		if (computed && computed !== parsed.sha256) {
			console.warn(
				"Drive backup SHA-256 mismatch; proceeding with merge safety.",
			);
		}
	}

	let restored = null;
	if (applyRestore) {
		restored = await restoreLedgerData({
			customers,
			entries,
			entries3d,
			hasCustomers,
			hasEntries,
			hasEntries3d,
			mode,
		});
	}

	const pulledAt = new Date().toISOString();
	const prevMeta = readSyncMeta() || {};
	writeSyncMeta({
		...prevMeta,
		fileId: file.id,
		lastPulledAt: pulledAt,
		lastRemoteExportedAt: exportedAt,
		lastModifiedTime: file.modifiedTime || pulledAt,
		lastSha256: parsed?.sha256 || null,
	});

	return {
		status: "ready",
		mode,
		file,
		exportedAt,
		parsed: {
			customers,
			entries,
			entries3d,
			hasCustomers,
			hasEntries,
			hasEntries3d,
			exportedAt,
		},
		counts: {
			customers: restored ? restored.customers.length : customers.length,
			entries: restored ? restored.entries.length : entries.length,
			entries3d: restored ? restored.entries3d.length : entries3d.length,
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

export async function uploadLatestSettingsToDrive(tokenOverride) {
	const token = await resolveToken(tokenOverride);
	const existingFile = await findFileInAppData(token, SETTINGS_FILE_NAME);
	const prefs = loadPrefs();
	const exportedAt = new Date().toISOString();

	const payload = {
		version: 1,
		exportedAt,
		settings: prefs,
	};

	const uploaded = await uploadMultipartJson(
		token,
		SETTINGS_FILE_NAME,
		payload,
		existingFile?.id || null,
	);

	return {
		status: "pushed",
		file: uploaded,
		payload,
	};
}

export async function downloadLatestSettingsFromDrive(tokenOrOpts, opts = {}) {
	const hasTokenFirst = typeof tokenOrOpts === "string";
	const token = await resolveToken(hasTokenFirst ? tokenOrOpts : opts?.token);
	const { localExportedAt = null } = hasTokenFirst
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

	const incoming = parsed?.settings || parsed || {};
	const current = loadPrefs();
	const mergedPrefs = { ...current, ...incoming };
	savePrefs(mergedPrefs);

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
