import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { loadPrefs, savePrefs } from "../db/ledgerDb";
import {
	normalizePrinterSettings,
	PRINTER_SETTING_KEYS,
} from "./printerSettings";
import { BIOMETRIC_GRACE_OPTIONS } from "./biometricLock";
import {
	DEFAULT_FONT_PRESET_KEY,
	FONT_PRESETS,
} from "./fontPresets";
import { parseHolidayDateToIso, sortIsoDatesAsc } from "./holidayDates";
import { isValidIsoDate } from "./startWeekMarker";
import {
	getLegacyStorageKey,
	getStorageItemWithLegacyMigration,
} from "./legacyStorage";
import {
	DEFAULT_ENTRY_EDIT_LOCK_DURATION,
	normalizeEntryEditLockDuration,
} from "./entryEditLock";

export const PURE_LEDGER_SETTINGS_KEY = "pure_lg_ledger_settings_v2";
const LEGACY_PURE_LEDGER_SETTINGS_KEY = getLegacyStorageKey(
  PURE_LEDGER_SETTINGS_KEY,
);
export const HAPTIC_STORAGE_KEY = "ledger_haptic_enabled";
export const BIOMETRIC_STORAGE_KEY = "ledger_biometric_enabled";
export const BIOMETRIC_GRACE_STORAGE_KEY = "ledger_biometric_grace_ms";
export const HOLIDAY_DATES_STORAGE_KEY = "ledger_holiday_dates";
export const START_WEEK_MARKER_STORAGE_KEY = "ledger_start_week_marker";
export const SETTINGS_RESTORED_EVENT = "ledger-settings-restored";
export const SETTINGS_SCHEMA_VERSION = 2;

const DEFAULT_PURE_LEDGER_SETTINGS = {
  accent: "indigo",
  theme: "dark",
  font: DEFAULT_FONT_PRESET_KEY,
  entryEditLockDuration: DEFAULT_ENTRY_EDIT_LOCK_DURATION,
};

const DEFAULT_GRACE_MS = 10000;
const ALLOWED_GRACE_VALUES = new Set(
  (BIOMETRIC_GRACE_OPTIONS || []).map((opt) => Number(opt.value)),
);
if (ALLOWED_GRACE_VALUES.size === 0) {
  [0, 10000, 30000, 60000, 300000].forEach((v) => ALLOWED_GRACE_VALUES.add(v));
}

function safeParseJson(raw, fallback) {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function normalizeLedgerSettings(value) {
  const obj = value && typeof value === "object" ? value : {};
  return {
    accent:
      typeof obj.accent === "string" && obj.accent.trim()
        ? obj.accent.trim()
        : DEFAULT_PURE_LEDGER_SETTINGS.accent,
    theme:
      typeof obj.theme === "string" && obj.theme.trim()
        ? obj.theme.trim()
        : DEFAULT_PURE_LEDGER_SETTINGS.theme,
    font: FONT_PRESETS.some((preset) => preset.key === obj.font)
      ? obj.font
      : DEFAULT_PURE_LEDGER_SETTINGS.font,
    entryEditLockDuration: normalizeEntryEditLockDuration(
      obj.entryEditLockDuration,
    ),
  };
}

function normalizeBoolean(value, fallback) {
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  return fallback;
}

function normalizeGraceMs(value) {
  const num = Number(value);
  return ALLOWED_GRACE_VALUES.has(num) ? num : DEFAULT_GRACE_MS;
}

function normalizeHolidayDates(list) {
  if (!Array.isArray(list)) return [];
  const unique = new Set();
  for (const item of list) {
    const iso = parseHolidayDateToIso(String(item || ""));
    if (iso) unique.add(iso);
  }
  return sortIsoDatesAsc(Array.from(unique));
}

function normalizeStartWeekMarker(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return isValidIsoDate(trimmed) ? trimmed : "";
}

function sortKeysDeep(value) {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        acc[key] = sortKeysDeep(value[key]);
        return acc;
      }, {});
  }
  return value;
}

async function computeSettingsChecksum(payloadWithoutChecksum) {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Secure settings checksum verification is unavailable");
  }
  const bytes = new TextEncoder().encode(
    JSON.stringify(sortKeysDeep(payloadWithoutChecksum)),
  );
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function buildSettingsBackupFileName() {
  const stamp = new Date().toISOString().slice(0, 10);
  const uuid =
    globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return `ledger-settings-${stamp}-${uuid}.json`;
}

export async function exportSettingsPayload() {
  const rawLedgerSettings = safeParseJson(
    getStorageItemWithLegacyMigration(PURE_LEDGER_SETTINGS_KEY),
    DEFAULT_PURE_LEDGER_SETTINGS,
  );
  const rawHolidays = safeParseJson(
    localStorage.getItem(HOLIDAY_DATES_STORAGE_KEY),
    [],
  );

  const rawHaptic = localStorage.getItem(HAPTIC_STORAGE_KEY);
  const hapticEnabled =
    rawHaptic === null ? true : normalizeBoolean(rawHaptic, true);

  const biometricEnabled = normalizeBoolean(
    localStorage.getItem(BIOMETRIC_STORAGE_KEY),
    false,
  );

  const biometricGraceMs = normalizeGraceMs(
    localStorage.getItem(BIOMETRIC_GRACE_STORAGE_KEY),
  );

  const startWeekMarker = normalizeStartWeekMarker(
    localStorage.getItem(START_WEEK_MARKER_STORAGE_KEY) || "",
  );

  const payload = {
    app: "ledger",
    schema: "com.nyi.ledger.settings",
    version: SETTINGS_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    settings: {
      [PURE_LEDGER_SETTINGS_KEY]: normalizeLedgerSettings(rawLedgerSettings),
      ...normalizePrinterSettings(loadPrefs()),
      [HAPTIC_STORAGE_KEY]: hapticEnabled,
      [BIOMETRIC_STORAGE_KEY]: biometricEnabled,
      [BIOMETRIC_GRACE_STORAGE_KEY]: biometricGraceMs,
      [HOLIDAY_DATES_STORAGE_KEY]: normalizeHolidayDates(rawHolidays),
      [START_WEEK_MARKER_STORAGE_KEY]: startWeekMarker,
    },
  };
  payload.checksum = await computeSettingsChecksum(payload);
  return payload;
}

export async function exportSettingsJsonFile() {
  const payload = await exportSettingsPayload();
  const jsonStr = JSON.stringify(payload, null, 2);
  const fileName = buildSettingsBackupFileName();

  if (Capacitor.isNativePlatform()) {
    await Filesystem.writeFile({
      path: fileName,
      data: jsonStr,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });

    const { uri } = await Filesystem.getUri({
      path: fileName,
      directory: Directory.Cache,
    });

    await Share.share({
      title: fileName,
      text: `Ledger settings (${fileName})`,
      url: uri,
      dialogTitle: "Save or Share Ledger Settings",
    });

    return { payload, jsonStr, fileName, uri };
  }

  if (typeof document !== "undefined") {
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return { payload, jsonStr, fileName };
}

export async function validateSettingsPayload(rawData) {
    if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
      throw new Error("Invalid settings JSON structure");
    }

    const source =
      rawData.settings &&
      typeof rawData.settings === "object" &&
      !Array.isArray(rawData.settings)
        ? rawData.settings
        : rawData;

    if (!source || typeof source !== "object" || Array.isArray(source)) {
      throw new Error("Invalid settings data");
    }

    const version = Number(rawData.version);
    if (version === SETTINGS_SCHEMA_VERSION) {
      if (
        rawData.app !== "ledger" ||
        rawData.schema !== "com.nyi.ledger.settings"
      ) {
        throw new Error("Invalid Ledger settings metadata");
      }
      if (
        typeof rawData.checksum !== "string" ||
        !/^[a-f0-9]{64}$/i.test(rawData.checksum)
      ) {
        throw new Error("Settings checksum is missing or invalid");
      }
      const { checksum, ...payloadWithoutChecksum } = rawData;
      const expected = await computeSettingsChecksum(payloadWithoutChecksum);
      if (checksum.toLowerCase() !== expected) {
        throw new Error("Settings file has been modified or corrupted");
      }
    }

    return source;
}

export async function importSettingsFromObject(
  rawData,
  { preserveBiometric = true } = {},
) {
  if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
    throw new Error("Invalid settings JSON structure");
  }

  const source = await validateSettingsPayload(rawData);
  const importedKeys = [];

  const importedSettingsKey =
    PURE_LEDGER_SETTINGS_KEY in source
      ? PURE_LEDGER_SETTINGS_KEY
      : LEGACY_PURE_LEDGER_SETTINGS_KEY;
  if (importedSettingsKey in source) {
    const normalized = normalizeLedgerSettings(source[importedSettingsKey]);
    localStorage.setItem(PURE_LEDGER_SETTINGS_KEY, JSON.stringify(normalized));
    importedKeys.push(PURE_LEDGER_SETTINGS_KEY);
  }

  if (PRINTER_SETTING_KEYS.some((key) => key in source)) {
    const currentPrefs = loadPrefs();
    const importedPrefs = { ...currentPrefs };
    for (const key of PRINTER_SETTING_KEYS) {
      if (key in source) importedPrefs[key] = source[key];
    }
    savePrefs(normalizePrinterSettings(importedPrefs));
    importedKeys.push(...PRINTER_SETTING_KEYS.filter((key) => key in source));
  }

  if (HAPTIC_STORAGE_KEY in source) {
    const enabled = normalizeBoolean(source[HAPTIC_STORAGE_KEY], true);
    localStorage.setItem(HAPTIC_STORAGE_KEY, String(enabled));
    importedKeys.push(HAPTIC_STORAGE_KEY);
  }

  if (!preserveBiometric && BIOMETRIC_STORAGE_KEY in source) {
    const enabled = normalizeBoolean(source[BIOMETRIC_STORAGE_KEY], false);
    localStorage.setItem(BIOMETRIC_STORAGE_KEY, String(enabled));
    importedKeys.push(BIOMETRIC_STORAGE_KEY);
  }

  if (!preserveBiometric && BIOMETRIC_GRACE_STORAGE_KEY in source) {
    const graceMs = normalizeGraceMs(source[BIOMETRIC_GRACE_STORAGE_KEY]);
    localStorage.setItem(BIOMETRIC_GRACE_STORAGE_KEY, String(graceMs));
    importedKeys.push(BIOMETRIC_GRACE_STORAGE_KEY);
  }

  if (HOLIDAY_DATES_STORAGE_KEY in source) {
    const holidays = normalizeHolidayDates(source[HOLIDAY_DATES_STORAGE_KEY]);
    localStorage.setItem(HOLIDAY_DATES_STORAGE_KEY, JSON.stringify(holidays));
    importedKeys.push(HOLIDAY_DATES_STORAGE_KEY);
  }

  if (START_WEEK_MARKER_STORAGE_KEY in source) {
    const marker = normalizeStartWeekMarker(
      source[START_WEEK_MARKER_STORAGE_KEY],
    );
    if (marker) {
      localStorage.setItem(START_WEEK_MARKER_STORAGE_KEY, marker);
    } else {
      localStorage.removeItem(START_WEEK_MARKER_STORAGE_KEY);
    }
    importedKeys.push(START_WEEK_MARKER_STORAGE_KEY);
  }

  if (importedKeys.length === 0) {
    throw new Error("No recognized Ledger settings keys found in file");
  }

  return { importedKeys };
}

export async function importSettingsFromFile(file, options = {}) {
  if (!file) throw new Error("No file selected");
  const text = await file.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Invalid JSON file");
  }
  return importSettingsFromObject(parsed, options);
}
