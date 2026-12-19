import {
  createLedgerBackupPayload,
  parseAndValidateBackupJson,
} from "./backupLedger";
import {
  exportSettingsPayload,
  importSettingsFromObject,
  BIOMETRIC_STORAGE_KEY,
  BIOMETRIC_GRACE_STORAGE_KEY,
} from "./settingsBackup";

const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";

export const DRIVE_SNAPSHOT_FILES = {
  backup: "ledger-backup-latest.json",
  settings: "ledger-settings-latest.json",
};

const DEVICE_LOCAL_SETTINGS_KEYS = new Set([
  BIOMETRIC_STORAGE_KEY,
  BIOMETRIC_GRACE_STORAGE_KEY,
]);

function assertAccessToken(accessToken) {
  if (typeof accessToken !== "string" || !accessToken.trim()) {
    throw new Error("Missing Google Drive OAuth access token");
  }
  return accessToken.trim();
}

function buildMultipartBody(metadata, jsonText) {
  const boundary = `ledger_boundary_${Date.now().toString(16)}`;
  const body = [
    `--${boundary}\r\n`,
    "Content-Type: application/json; charset=UTF-8\r\n\r\n",
    `${JSON.stringify(metadata)}\r\n`,
    `--${boundary}\r\n`,
    "Content-Type: application/json; charset=UTF-8\r\n\r\n",
    `${jsonText}\r\n`,
    `--${boundary}--\r\n`,
  ].join("");

  return {
    body,
    contentType: `multipart/related; boundary=${boundary}`,
  };
}

async function driveRequest(url, accessToken, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.headers || {}),
    },
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => "");
    const err = new Error(
      `Google Drive API error (${res.status}): ${errorText || res.statusText}`,
    );
    err.status = res.status;
    throw err;
  }

  return res;
}

export async function findAppDataFile(accessToken, fileName) {
  const token = assertAccessToken(accessToken);
  const escapedName = String(fileName).replace(/'/g, "\\'");
  const query = encodeURIComponent(
    `name = '${escapedName}' and trashed = false`,
  );
  const fields = encodeURIComponent("files(id,name,modifiedTime,size)");
  const url = `${DRIVE_API_BASE}/files?spaces=appDataFolder&q=${query}&fields=${fields}&pageSize=1`;

  const res = await driveRequest(url, token);
  const data = await res.json();
  return Array.isArray(data.files) && data.files.length > 0
    ? data.files[0]
    : null;
}

export async function upsertAppDataJson(accessToken, fileName, payload) {
  const token = assertAccessToken(accessToken);
  const jsonText = JSON.stringify(payload, null, 2);
  const existing = await findAppDataFile(token, fileName);

  const metadata = existing
    ? { name: fileName }
    : { name: fileName, parents: ["appDataFolder"] };

  const { body, contentType } = buildMultipartBody(metadata, jsonText);
  const endpoint = existing
    ? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(existing.id)}?uploadType=multipart&fields=id,name,modifiedTime`
    : `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,modifiedTime`;

  const res = await driveRequest(endpoint, token, {
    method: existing ? "PATCH" : "POST",
    headers: { "Content-Type": contentType },
    body,
  });

  const file = await res.json();
  return { file, action: existing ? "updated" : "created" };
}

export async function downloadAppDataJson(accessToken, fileName) {
  const token = assertAccessToken(accessToken);
  const file = await findAppDataFile(token, fileName);
  if (!file) {
    return null;
  }

  const url = `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}?alt=media`;
  const res = await driveRequest(url, token);
  const rawText = await res.text();
  const parsed = JSON.parse(rawText);

  return { file, rawText, parsed };
}

export async function uploadLatestBackupToDrive(
  accessToken,
  { customers = [], entries = [], entries3d = [], exportConfig = {} } = {},
) {
  const payload = await createLedgerBackupPayload({
    customers,
    entries,
    entries3d,
    ...exportConfig,
  });

  const { file, action } = await upsertAppDataJson(
    accessToken,
    DRIVE_SNAPSHOT_FILES.backup,
    payload,
  );

  return { action, file, payload };
}

export async function downloadLatestBackupFromDrive(
  accessToken,
  { localExportedAt = null, force = false } = {},
) {
  const remote = await downloadAppDataJson(
    accessToken,
    DRIVE_SNAPSHOT_FILES.backup,
  );
  if (!remote) {
    return { status: "missing" };
  }

  const parsed = await parseAndValidateBackupJson(remote.rawText);

  if (!force && localExportedAt && parsed.exportedAt) {
    const remoteMs = Date.parse(parsed.exportedAt);
    const localMs = Date.parse(localExportedAt);
    if (
      Number.isFinite(remoteMs) &&
      Number.isFinite(localMs) &&
      remoteMs < localMs
    ) {
      return {
        status: "stale",
        file: remote.file,
        parsed,
      };
    }
  }

  return {
    status: "ready",
    file: remote.file,
    parsed,
  };
}

export async function uploadLatestSettingsToDrive(accessToken) {
  const payload = exportSettingsPayload();
  const { file, action } = await upsertAppDataJson(
    accessToken,
    DRIVE_SNAPSHOT_FILES.settings,
    payload,
  );

  return { action, file, payload };
}

export async function downloadLatestSettingsFromDrive(
  accessToken,
  { localExportedAt = null, preserveBiometric = true, force = false } = {},
) {
  const remote = await downloadAppDataJson(
    accessToken,
    DRIVE_SNAPSHOT_FILES.settings,
  );
  if (!remote) {
    return { status: "missing" };
  }

  const remoteExportedAt = remote.parsed?.exportedAt || null;
  if (!force && localExportedAt && remoteExportedAt) {
    const remoteMs = Date.parse(remoteExportedAt);
    const localMs = Date.parse(localExportedAt);
    if (
      Number.isFinite(remoteMs) &&
      Number.isFinite(localMs) &&
      remoteMs < localMs
    ) {
      return {
        status: "stale",
        file: remote.file,
        parsed: remote.parsed,
      };
    }
  }

  const candidate =
    preserveBiometric && remote.parsed?.settings
      ? {
          ...remote.parsed,
          settings: Object.fromEntries(
            Object.entries(remote.parsed.settings).filter(
              ([key]) => !DEVICE_LOCAL_SETTINGS_KEYS.has(key),
            ),
          ),
        }
      : remote.parsed;

  const result = importSettingsFromObject(candidate);
  return {
    status: "applied",
    file: remote.file,
    exportedAt: remoteExportedAt,
    importedKeys: result.importedKeys,
  };
}
