import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { getTodayISO } from "./ledgerCalc";

export const BACKUP_SCHEMA_VERSION = 2;

function normalizeCustomer(c = {}, idx = 0) {
  const telegram = String(c.telegram ?? c.handle ?? "").trim();
  const phoneNo = String(c.phoneNo ?? c.phone ?? "").trim();

  return {
    id: String(c.id || `cust-${Date.now()}-${idx}`),
    name: String(c.name || "").trim(),
    gameX: Number(c.gameX) || 0,
    commission: Number(c.commission) || 0,
    telegram,
    phoneNo,
  };
}

function normalizeEntry(e = {}, idx = 0) {
  const telegram = String(
    e.telegram ?? e.customerHandle ?? e.handle ?? "",
  ).trim();
  const phoneNo = String(e.phoneNo ?? e.customerPhone ?? e.phone ?? "").trim();

  return {
    id: String(e.id || `entry-${Date.now()}-${idx}`),
    customerId: e.customerId ? String(e.customerId) : "",
    customerName: String(e.customerName || "Customer").trim(),
    telegram,
    phoneNo,
    originalDate: String(e.originalDate || "").trim(),
    morning: Number(e.morning) || 0,
    evening: Number(e.evening) || 0,
    morningWin: Number(e.morningWin) || 0,
    eveningWin: Number(e.eveningWin) || 0,
    gameX: Number(e.gameX) || 0,
    commission: Number(e.commission) || 0,
    advance: Number(e.advance) || 0,
    edited: Boolean(e.edited),
    editedAt: e.editedAt || null,
    createdAt: e.createdAt || new Date().toISOString(),
  };
}

// Sort object keys recursively so checksum stays consistent across environments
function sortKeysDeep(value) {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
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

async function computePayloadChecksum(payloadWithoutChecksum) {
  if (!globalThis.crypto?.subtle) {
    throw new Error(
      "Secure checksum verification is unavailable on this device",
    );
  }
  const canonicalJson = JSON.stringify(sortKeysDeep(payloadWithoutChecksum));
  const encoded = new TextEncoder().encode(canonicalJson);
  const digestBuffer = await globalThis.crypto.subtle.digest(
    "SHA-256",
    encoded,
  );
  return Array.from(new Uint8Array(digestBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function filterEntriesForExport(
  entries = [],
  {
    exportOption = "all",
    todayDate = getTodayISO(),
    startDate = "",
    endDate = "",
  } = {},
) {
  if (exportOption === "customers-only") {
    return [];
  }

  const list = Array.isArray(entries) ? entries : [];

  if (exportOption === "today") {
    const target = String(todayDate || getTodayISO()).slice(0, 10);
    return list.filter(
      (e) => String(e?.originalDate || "").slice(0, 10) === target,
    );
  }

  if (exportOption === "date-range") {
    const rawStart = String(startDate || "").slice(0, 10);
    const rawEnd = String(endDate || "").slice(0, 10);
    const minDate = rawStart && rawEnd && rawStart > rawEnd ? rawEnd : rawStart;
    const maxDate = rawStart && rawEnd && rawStart > rawEnd ? rawStart : rawEnd;

    return list.filter((e) => {
      const entryDate = String(e?.originalDate || "").slice(0, 10);
      if (!entryDate) return false;
      if (minDate && entryDate < minDate) return false;
      if (maxDate && entryDate > maxDate) return false;
      return true;
    });
  }

  return list;
}

export async function createLedgerBackupPayload({
  customers = [],
  entries = [],
  noCustomer = false,
  exportOption = "all",
  todayDate = getTodayISO(),
  startDate = "",
  endDate = "",
} = {}) {
  const effectiveOption =
    noCustomer && exportOption === "customers-only" ? "all" : exportOption;

  const includeCustomers = !noCustomer;
  const includeEntries = effectiveOption !== "customers-only";

  const normalizedCustomers = includeCustomers
    ? (Array.isArray(customers) ? customers : [])
        .filter((c) => c && typeof c === "object")
        .map((c, idx) => normalizeCustomer(c, idx))
        .filter((c) => c.name.length > 0)
    : [];

  const filteredEntries = includeEntries
    ? filterEntriesForExport(entries, {
        exportOption: effectiveOption,
        todayDate,
        startDate,
        endDate,
      })
    : [];

  const normalizedEntries = filteredEntries
    .filter((e) => e && typeof e === "object")
    .map((e, idx) => normalizeEntry(e, idx));

  const payload = {
    app: "ledger",
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    exportConfig: {
      noCustomer: Boolean(noCustomer),
      includeCustomers,
      includeEntries,
      option: effectiveOption,
      ...(effectiveOption === "today"
        ? { date: String(todayDate || getTodayISO()).slice(0, 10) }
        : {}),
      ...(effectiveOption === "date-range"
        ? {
            startDate: String(startDate || "").slice(0, 10),
            endDate: String(endDate || "").slice(0, 10),
          }
        : {}),
    },
    counts: {
      customers: normalizedCustomers.length,
      entries: normalizedEntries.length,
    },
  };

  if (includeCustomers) {
    payload.customers = normalizedCustomers;
  }
  if (includeEntries) {
    payload.entries = normalizedEntries;
  }

  payload.checksum = await computePayloadChecksum(payload);

  return payload;
}

export function buildBackupFileName(exportOption = "all", noCustomer = false) {
  const stamp = new Date().toISOString().slice(0, 10);
  const uuid = crypto.randomUUID();
  const optionSlug = exportOption || "all";
  const custSlug = noCustomer ? "-no-cust" : "";
  return `ledger-backup-${optionSlug}${custSlug}-${stamp}-${uuid}.json`;
}

export async function exportBackupJsonFile({
  customers = [],
  entries = [],
  noCustomer = false,
  exportOption = "all",
  todayDate,
  startDate,
  endDate,
} = {}) {
  const effectiveOption =
    noCustomer && exportOption === "customers-only" ? "all" : exportOption;

  const payload = await createLedgerBackupPayload({
    customers,
    entries,
    noCustomer,
    exportOption: effectiveOption,
    todayDate,
    startDate,
    endDate,
  });
  const jsonStr = JSON.stringify(payload, null, 2);
  const fileName = buildBackupFileName(effectiveOption, noCustomer);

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
      text: `Ledger backup (${fileName})`,
      url: uri,
      dialogTitle: "Save or Share Ledger Backup",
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

export async function parseAndValidateBackupJson(rawText) {
  if (typeof rawText !== "string" || !rawText.trim()) {
    throw new Error("Backup file is empty");
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("Invalid JSON format");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid backup file structure");
  }

  if (parsed.app !== "ledger") {
    throw new Error("Only backups exported from Ledger app are supported");
  }

  const version = Number(parsed.schemaVersion);
  if (!Number.isInteger(version) || version !== BACKUP_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported backup schema version: ${parsed.schemaVersion ?? "unknown"}`,
    );
  }

  if (
    !parsed.exportConfig ||
    typeof parsed.exportConfig !== "object" ||
    Array.isArray(parsed.exportConfig) ||
    !parsed.counts ||
    typeof parsed.counts !== "object" ||
    Array.isArray(parsed.counts)
  ) {
    throw new Error("Invalid or corrupted Ledger backup metadata");
  }

  if (
    typeof parsed.checksum !== "string" ||
    !/^[a-f0-9]{64}$/i.test(parsed.checksum)
  ) {
    throw new Error("Backup checksum is missing or invalid");
  }

  const { checksum: providedChecksum, ...payloadWithoutChecksum } = parsed;
  const expectedChecksum = await computePayloadChecksum(payloadWithoutChecksum);

  if (providedChecksum.toLowerCase() !== expectedChecksum.toLowerCase()) {
    throw new Error(
      "Backup file has been modified or corrupted (checksum mismatch)",
    );
  }

  const hasCustomers = Array.isArray(parsed.customers);
  const hasEntries = Array.isArray(parsed.entries);

  if (!hasCustomers && !hasEntries) {
    throw new Error("Backup must contain customers or entries data");
  }

  if (parsed.exportConfig.includeCustomers && !hasCustomers) {
    throw new Error(
      "Backup metadata expects customers data, but it is missing",
    );
  }

  if (parsed.exportConfig.includeEntries && !hasEntries) {
    throw new Error("Backup metadata expects entries data, but it is missing");
  }

  const customers = hasCustomers
    ? parsed.customers
        .filter((c) => c && typeof c === "object" && !Array.isArray(c))
        .map((c, idx) => normalizeCustomer(c, idx))
        .filter((c) => c.name.length > 0)
    : [];

  const entries = hasEntries
    ? parsed.entries
        .filter((e) => e && typeof e === "object" && !Array.isArray(e))
        .map((e, idx) => normalizeEntry(e, idx))
    : [];

  if (
    hasCustomers &&
    customers.length === 0 &&
    Number(parsed.counts.customers) > 0
  ) {
    throw new Error("Customer records in backup file are invalid");
  }

  return {
    app: parsed.app,
    exportedAt: parsed.exportedAt || null,
    schemaVersion: version,
    hasCustomers,
    hasEntries,
    customers,
    entries,
  };
}
