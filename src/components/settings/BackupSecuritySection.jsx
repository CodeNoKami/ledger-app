import { useEffect, useRef, useState } from "react";
import {
  Fingerprint,
  FileJson,
  SlidersHorizontal,
  Download,
  Upload,
  Clock,
  Cloud,
  CloudUpload,
  CloudDownload,
  Eye,
  LogOut,
  AlertTriangle,
  X,
  Copy,
} from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { haptic } from "../../utils/haptics";
import { useOverlayStack } from "../../utils/overlayStack";
import {
  BIOMETRIC_GRACE_OPTIONS,
  getBiometricSetting,
  saveBiometricSetting,
  getBiometricGraceMs,
  saveBiometricGraceMs,
  promptBiometricUnlock,
} from "../../utils/biometricLock";
import {
  exportBackupJsonFile,
  parseAndValidateBackupJson,
} from "../../utils/backupLedger";
import {
  exportSettingsJsonFile,
  importSettingsFromFile,
} from "../../utils/settingsBackup";
import {
  uploadLatestBackupToDrive,
  downloadLatestBackupFromDrive,
  uploadLatestSettingsToDrive,
  downloadLatestSettingsFromDrive,
  deleteRemoteFile,
} from "../../utils/googleDriveSync";
import {
  getCustomers,
  getEntries,
  get3dEntries,
  getSettlements,
  restoreLedgerData,
} from "../../db/ledgerDb";
import ExportOptionsModal from "./ExportOptionsModal";
import HardConfirmModal from "./HardConfirmModal";
import LgSegmentedSlider from "../LgSegmentedSlider";
import LgSwitch from "../LgSwitch";
import LoadingIndicator from "../LoadingIndicator";
import { SETTINGS_RESTORED_EVENT } from "../../utils/settingsBackup";
import { getStoredGoogleAccount } from "../../utils/googleAuthDrive";
import { copyPlainText } from "../../utils/ledgerCalc";
import { useI18n } from "../../i18n";
import {
  DEVELOPER_MODE_CHANGED_EVENT,
  getDeveloperMode,
} from "../../utils/developerDiagnostics";

const DRIVE_LAST_BACKUP_SYNC_KEY = "ledger_drive_last_backup_synced_at";
const DRIVE_LAST_SETTINGS_SYNC_KEY = "ledger_drive_last_settings_synced_at";
const DRIVE_TOKEN_KEY = "ledger_google_drive_token_v1";
const MAX_BACKUP_IMPORT_BYTES = 25 * 1024 * 1024;
const MAX_SETTINGS_IMPORT_BYTES = 1 * 1024 * 1024;
const JSON_TOKEN_PATTERN =
  /("(?:\\.|[^"\\])*")|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(true|false|null)|(\s+)|([\s\S])/g;
const BACKUP_ACTION = {
  signIn: "sign-in",
  signOut: "sign-out",
  exportBackup: "export-backup",
  importBackup: "import-backup",
  exportSettings: "export-settings",
  importSettings: "import-settings",
  push: "push",
  pull: "pull",
  viewSnapshot: "view-snapshot",
  forcePush: "force-push",
};

function renderHighlightedJson(json) {
  const tokens = [];
  let match;

  while ((match = JSON_TOKEN_PATTERN.exec(json)) !== null) {
    const [token, stringToken, numberToken, literalToken, whitespaceToken] =
      match;
    if (whitespaceToken) {
      tokens.push(token);
      continue;
    }

    let className = "";
    if (stringToken) {
      const rest = json.slice(match.index + token.length);
      className = /^\s*:/.test(rest)
        ? "drive-snapshot-json__key"
        : "drive-snapshot-json__string";
    } else if (numberToken) {
      className = "drive-snapshot-json__number";
    } else if (literalToken) {
      className = "drive-snapshot-json__literal";
    }

    tokens.push(
      <span className={className || undefined} key={match.index}>
        {token}
      </span>,
    );
  }

  JSON_TOKEN_PATTERN.lastIndex = 0;
  return tokens;
}

function buildJsonLines(json) {
  const rawLines = json.split("\n");
  const stack = [];
  const foldable = {};

  rawLines.forEach((line, index) => {
    const trimmed = line.trim();
    const endsWithOpenObj = trimmed.endsWith("{");
    const endsWithOpenArr = trimmed.endsWith("[");
    const startsWithCloseObj = trimmed.startsWith("}");
    const startsWithCloseArr = trimmed.startsWith("]");

    if (endsWithOpenObj) {
      stack.push({ start: index, openChar: "{", closeChar: "}" });
    } else if (endsWithOpenArr) {
      stack.push({ start: index, openChar: "[", closeChar: "]" });
    } else if (startsWithCloseObj || startsWithCloseArr) {
      const top = stack.pop();
      if (top && index > top.start) {
        foldable[top.start] = {
          end: index,
          openChar: top.openChar,
          closeChar: top.closeChar,
          lines: index - top.start - 1,
        };
      }
    }
  });

  return { rawLines, foldable };
}

function DriveSnapshotJsonViewer({ json, ariaLabel }) {
  const [collapsed, setCollapsed] = useState(() => new Set());
  const { rawLines, foldable } = buildJsonLines(json);

  const toggleFold = (lineIndex) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(lineIndex)) next.delete(lineIndex);
      else next.add(lineIndex);
      return next;
    });
  };

  const visibleRows = [];
  for (let i = 0; i < rawLines.length; i++) {
    const foldInfo = foldable[i];
    const isCollapsed = collapsed.has(i);
    visibleRows.push({
      lineIndex: i,
      lineNo: i + 1,
      text: rawLines[i],
      foldInfo,
      isCollapsed,
    });
    if (foldInfo && isCollapsed) {
      i = foldInfo.end;
    }
  }

  return (
    <div
      className="drive-snapshot-json drive-snapshot-json--viewer"
      role="region"
      aria-label={ariaLabel}
    >
      {visibleRows.map(({ lineIndex, lineNo, text, foldInfo, isCollapsed }) => {
        const trailingComma =
          foldInfo && rawLines[foldInfo.end].trim().endsWith(",") ? "," : "";

        return (
          <div className="drive-snapshot-json__row" key={lineIndex}>
            <span className="drive-snapshot-json__lineno">{lineNo}</span>
            <span className="drive-snapshot-json__fold">
              {foldInfo ? (
                <button
                  type="button"
                  className="drive-snapshot-json__fold-btn"
                  onClick={() => toggleFold(lineIndex)}
                  aria-label={isCollapsed ? "Expand" : "Collapse"}
                >
                  {isCollapsed ? "▸" : "▾"}
                </button>
              ) : null}
            </span>
            <span className="drive-snapshot-json__code">
              {renderHighlightedJson(text)}
              {foldInfo && isCollapsed && (
                <>
                  <button
                    type="button"
                    className="drive-snapshot-json__ellipsis"
                    onClick={() => toggleFold(lineIndex)}
                  >
                    … {foldInfo.lines} lines
                  </button>
                  <span>
                    {foldInfo.closeChar}
                    {trailingComma}
                  </span>
                </>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function getDriveAccountScope(account) {
  if (account?.id) return `id:${account.id}`;
  if (account?.email) return `email:${account.email.trim().toLowerCase()}`;
  return null;
}

function getStoredDriveSyncAt(key, account) {
  const scope = getDriveAccountScope(account);
  if (!scope) return null;
  try {
    return localStorage.getItem(`${key}:${encodeURIComponent(scope)}`);
  } catch {
    return null;
  }
}

function saveStoredDriveSyncAt(key, iso, account) {
  const scope = getDriveAccountScope(account);
  if (!scope) return;
  try {
    if (iso) {
      localStorage.setItem(`${key}:${encodeURIComponent(scope)}`, iso);
    }
  } catch {
    // ignore storage errors
  }
}

export default function BackupSecuritySection({
  customersCount = 0,
  entriesCount = 0,
  entries3dCount = 0,
  driveAccessToken = "",
  driveEmail = "",
  getDriveAccessToken,
  signInGoogleDrive,
  clearDriveAccessToken,
  onRestoreComplete,
  onToast,
}) {
  const { t } = useI18n();
  const fileInputRef = useRef(null);
  const settingsFileInputRef = useRef(null);
  const pendingForcePushRef = useRef(null);
  const pendingPullPreviewRef = useRef(null);

  const [biometricEnabled, setBiometricEnabled] = useState(() =>
    getBiometricSetting(),
  );
  const [developerMode, setDeveloperMode] = useState(getDeveloperMode);
  const [graceMs, setGraceMs] = useState(() => getBiometricGraceMs());
  const [busyAction, setBusyAction] = useState(null);
  const busyBackup = busyAction !== null;
  const [lastBackupSyncAt, setLastBackupSyncAt] = useState(null);
  const [lastSettingsSyncAt, setLastSettingsSyncAt] = useState(null);
  const [driveAccount, setDriveAccount] = useState(() => ({
    connected: Boolean(driveAccessToken),
    id: null,
    email: driveEmail || null,
    displayName: null,
    imageUrl: null,
  }));
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportModalKey, setExportModalKey] = useState(0);
  const [latestEntriesForModal, setLatestEntriesForModal] = useState([]);
  const [latest3dEntriesForModal, setLatest3dEntriesForModal] = useState([]);
  const [conflictModal, setConflictModal] = useState(null);
  const [pullPreviewModal, setPullPreviewModal] = useState(null);
  const [pendingBackupImport, setPendingBackupImport] = useState(null);
  const [backupImportModalKey, setBackupImportModalKey] = useState(0);
  const [quarantineModal, setQuarantineModal] = useState(null);
  const [driveSnapshotModal, setDriveSnapshotModal] = useState(null);
  useOverlayStack(Boolean(conflictModal), () => setConflictModal(null));
  useOverlayStack(Boolean(pullPreviewModal), () => setPullPreviewModal(null));
  useOverlayStack(Boolean(pendingBackupImport), () =>
    setPendingBackupImport(null),
  );
  useOverlayStack(Boolean(quarantineModal), () => setQuarantineModal(null));
  useOverlayStack(Boolean(driveSnapshotModal), () =>
    setDriveSnapshotModal(null),
  );
  const pendingQuarantineRef = useRef(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const stored = await getStoredGoogleAccount();
      if (!active) return;
      const connected = Boolean(driveAccessToken || stored?.isValid);
      const account = {
        connected,
        id: stored?.id || null,
        email: connected ? driveEmail || stored?.email || null : null,
        displayName: connected ? stored?.displayName || null : null,
        imageUrl: connected ? stored?.imageUrl || null : null,
      };
      setDriveAccount(account);
      setLastBackupSyncAt(
        connected
          ? getStoredDriveSyncAt(DRIVE_LAST_BACKUP_SYNC_KEY, account)
          : null,
      );
      setLastSettingsSyncAt(
        connected
          ? getStoredDriveSyncAt(DRIVE_LAST_SETTINGS_SYNC_KEY, account)
          : null,
      );
      setDriveSnapshotModal(null);
    })();
    return () => {
      active = false;
    };
  }, [driveAccessToken, driveEmail]);

  useEffect(() => {
    const refresh = () => {
      setBiometricEnabled(getBiometricSetting());
      setGraceMs(getBiometricGraceMs());
    };
    window.addEventListener(SETTINGS_RESTORED_EVENT, refresh);
    return () => window.removeEventListener(SETTINGS_RESTORED_EVENT, refresh);
  }, []);

  useEffect(() => {
    const refreshDeveloperMode = (event) =>
      setDeveloperMode(Boolean(event.detail));
    window.addEventListener(DEVELOPER_MODE_CHANGED_EVENT, refreshDeveloperMode);
    return () =>
      window.removeEventListener(
        DEVELOPER_MODE_CHANGED_EVENT,
        refreshDeveloperMode,
      );
  }, []);

  const resolveDriveToken = async ({ interactive = true } = {}) => {
    const rawResult =
      typeof getDriveAccessToken === "function"
        ? await getDriveAccessToken({ interactive })
        : driveAccessToken;

    const token =
      typeof rawResult === "string"
        ? rawResult.trim()
        : String(rawResult?.accessToken || "").trim();

    if (!token) {
      throw new Error(t("security.signInFirst"));
    }

    const nextEmail =
      (typeof rawResult === "object" && rawResult?.email) || driveEmail || null;
    const accountId =
      (typeof rawResult === "object" && rawResult?.id) ||
      driveAccount.id ||
      null;
    const nextAccount = {
      connected: true,
      id: accountId,
      email: nextEmail || driveAccount.email,
    };
    setDriveAccount((prev) => ({
      connected: true,
      id: accountId || prev.id,
      email: nextEmail || prev.email,
      displayName:
        (typeof rawResult === "object" && rawResult?.displayName) ||
        prev.displayName,
      imageUrl:
        (typeof rawResult === "object" && rawResult?.imageUrl) || prev.imageUrl,
    }));
    setLastBackupSyncAt(
      getStoredDriveSyncAt(DRIVE_LAST_BACKUP_SYNC_KEY, nextAccount),
    );
    setLastSettingsSyncAt(
      getStoredDriveSyncAt(DRIVE_LAST_SETTINGS_SYNC_KEY, nextAccount),
    );
    return token;
  };

  const handleSignInDrive = async () => {
    if (busyBackup) return;
    setBusyAction(BACKUP_ACTION.signIn);
    try {
      await haptic("light");
      if (typeof signInGoogleDrive === "function") {
        const res = await signInGoogleDrive({ interactive: true });
        const email = res?.email || driveEmail || null;
        const account = {
          connected: true,
          id: res?.id || null,
          email,
        };
        setDriveAccount({
          connected: true,
          id: res?.id || null,
          email,
          displayName: res?.displayName || null,
          imageUrl: res?.imageUrl || null,
        });
        setLastBackupSyncAt(
          getStoredDriveSyncAt(DRIVE_LAST_BACKUP_SYNC_KEY, account),
        );
        setLastSettingsSyncAt(
          getStoredDriveSyncAt(DRIVE_LAST_SETTINGS_SYNC_KEY, account),
        );
      } else {
        await resolveDriveToken({ interactive: true });
      }
      await haptic("success");
      onToast?.(t("security.connectedDrive"));
    } catch (error) {
      console.error("Drive sign-in error:", error);
      await haptic("error");
      onToast?.(error?.message || t("security.driveSignInFailed"));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSignOutDrive = async () => {
    if (busyBackup) return;
    setBusyAction(BACKUP_ACTION.signOut);
    try {
      await haptic("light");
      if (typeof clearDriveAccessToken === "function") {
        await clearDriveAccessToken();
      } else {
        try {
          await Preferences.remove({ key: DRIVE_TOKEN_KEY });
        } catch {
          // ignore storage errors
        }
        try {
          localStorage.removeItem(DRIVE_TOKEN_KEY);
        } catch {
          // ignore storage errors
        }
      }
      setDriveAccount({
        connected: false,
        id: null,
        email: null,
        displayName: null,
        imageUrl: null,
      });
      setLastBackupSyncAt(null);
      setLastSettingsSyncAt(null);
      setDriveSnapshotModal(null);
      await haptic("success");
      onToast?.(t("security.driveSignedOut"));
    } catch (error) {
      console.error("Drive sign-out error:", error);
      await haptic("error");
      onToast?.(error?.message || t("security.driveSignOutFailed"));
    } finally {
      setBusyAction(null);
    }
  };

  const handleBiometricToggle = async (e) => {
    const next = e.target.checked;
    await haptic("light");

    if (next) {
      const res = await promptBiometricUnlock({
        reason: t("security.biometricConfirm"),
        title: t("security.biometricEnableTitle"),
        subtitle: t("security.biometricVerify"),
      });
      if (!res.unlocked) {
        await haptic("error");
        onToast?.(t("security.biometricFailed"));
        return;
      }
    }

    try {
      saveBiometricSetting(next);
      setBiometricEnabled(next);
      onToast?.(
        t(next ? "security.biometricEnabled" : "security.biometricDisabled"),
      );
    } catch (error) {
      setBiometricEnabled(getBiometricSetting());
      onToast?.(error?.message || t("security.biometricSaveFailed"));
    }
  };

  const handleSelectGrace = async (nextMs) => {
    if (nextMs === graceMs) return;
    try {
      saveBiometricGraceMs(nextMs);
      setGraceMs(nextMs);
      await haptic("light");
      const matched = BIOMETRIC_GRACE_OPTIONS.find(
        (opt) => opt.value === nextMs,
      );
      onToast?.(
        t("security.lockDelaySet", {
          delay: matched
            ? t(`security.grace.${matched.value}`)
            : t("security.grace.10000"),
        }),
      );
    } catch (error) {
      setGraceMs(getBiometricGraceMs());
      onToast?.(error?.message || t("security.lockDelaySaveFailed"));
    }
  };

  const handleOpenExportModal = async () => {
    if (busyBackup) return;
    setBusyAction(BACKUP_ACTION.exportBackup);
    await haptic("light");
    try {
      const [currentEntries, current3dEntries] = await Promise.all([
        getEntries(),
        get3dEntries(),
      ]);
      setLatestEntriesForModal(
        Array.isArray(currentEntries) ? currentEntries : [],
      );
      setLatest3dEntriesForModal(
        Array.isArray(current3dEntries) ? current3dEntries : [],
      );
    } catch (error) {
      console.error("Failed to load entries for export modal:", error);
      setLatestEntriesForModal([]);
      setLatest3dEntriesForModal([]);
    } finally {
      setBusyAction(null);
    }
    setExportModalKey((k) => k + 1);
    setExportModalOpen(true);
  };

  const handleConfirmExport = async (exportConfig) => {
    if (busyBackup) return;
    setBusyAction(BACKUP_ACTION.exportBackup);
    try {
      const [latestCustomers, latestEntries, latest3dEntries, latestSettlements] =
        await Promise.all([
          getCustomers({ includeDeleted: true }),
          getEntries({ includeDeleted: true }),
          get3dEntries({ includeDeleted: true }),
          getSettlements({ includeDeleted: true }),
        ]);
      const { fileName } = await exportBackupJsonFile({
        customers: latestCustomers,
        entries: latestEntries,
        entries3d: latest3dEntries,
        settlements: latestSettlements,
        ...exportConfig,
      });
      setExportModalOpen(false);
      onToast?.(t("security.exportedFile", { fileName }));
    } catch (error) {
      const msg = String(error?.message || "").toLowerCase();
      if (msg.includes("cancel") || msg.includes("dismiss")) {
        setExportModalOpen(false);
        onToast?.(t("security.exportCancelled"));
      } else {
        console.error("Backup export error:", error);
        await haptic("error");
        onToast?.(t("security.exportFailedGeneric"));
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handlePickBackupFile = async () => {
    if (busyBackup) return;
    await haptic("light");
    fileInputRef.current?.click();
  };

  const handleImportFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busyBackup) return;

    if (file.size > MAX_BACKUP_IMPORT_BYTES) {
      onToast?.(t("security.backupTooLarge"));
      return;
    }

    setBusyAction(BACKUP_ACTION.importBackup);
    try {
      const text = await file.text();
      const parsed = await parseAndValidateBackupJson(text);
      setPendingBackupImport({ parsed, fileName: file.name });
      setBackupImportModalKey((key) => key + 1);
    } catch (error) {
      console.error("Backup import error:", error);
      await haptic("error");
      onToast?.(error?.message || t("security.backupImportFailed"));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelBackupImport = () => {
    setPendingBackupImport(null);
    onToast?.(t("security.backupImportCancelled"));
  };

  const handleConfirmBackupImport = async () => {
    const pending = pendingBackupImport;
    if (!pending || busyBackup) return;
    setBusyAction(BACKUP_ACTION.importBackup);
    try {
      const { parsed } = pending;
      const restored = await restoreLedgerData({
        customers: parsed.customers,
        entries: parsed.entries,
        entries3d: parsed.entries3d,
        settlements: parsed.settlements,
        hasCustomers: parsed.hasCustomers,
        hasEntries: parsed.hasEntries,
        hasEntries3d: parsed.hasEntries3d,
        hasSettlements: parsed.hasSettlements,
        mode: "replace",
      });
      setPendingBackupImport(null);
      onRestoreComplete?.(restored);
      await haptic("success");

      const parts = [];
      if (parsed.hasCustomers) {
        parts.push(
          t("security.countCustomers", { count: parsed.customers.length }),
        );
      }
      if (parsed.hasEntries) {
        parts.push(
          t("security.count2dEntries", { count: parsed.entries.length }),
        );
      }
      if (parsed.hasEntries3d) {
        parts.push(
          t("security.count3dEntries", { count: parsed.entries3d.length }),
        );
      }
      onToast?.(t("security.restoredCounts", { counts: parts.join(" · ") }));
    } catch (error) {
      console.error("Backup import error:", error);
      await haptic("error");
      onToast?.(error?.message || t("security.backupImportFailed"));
      throw error;
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportSettingsJson = async () => {
    if (busyBackup) return;
    setBusyAction(BACKUP_ACTION.exportSettings);
    try {
      await haptic("light");
      const { fileName } = await exportSettingsJsonFile();
      await haptic("success");
      onToast?.(t("security.exportedFile", { fileName }));
    } catch (error) {
      const msg = String(error?.message || "").toLowerCase();
      if (msg.includes("cancel") || msg.includes("dismiss")) {
        onToast?.(t("security.exportCancelled"));
      } else {
        console.error("Settings export error:", error);
        await haptic("error");
        onToast?.(error?.message || t("security.settingsExportFailed"));
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handlePickSettingsFile = async () => {
    if (busyBackup) return;
    await haptic("light");
    settingsFileInputRef.current?.click();
  };

  const handleImportSettingsFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busyBackup) return;

    if (file.size > MAX_SETTINGS_IMPORT_BYTES) {
      onToast?.(t("security.settingsTooLarge"));
      return;
    }

    setBusyAction(BACKUP_ACTION.importSettings);
    try {
      const res = await importSettingsFromFile(file);
      await onRestoreComplete?.({
        type: "settings",
        importedKeys: res.importedKeys,
      });
      await haptic("success");
      onToast?.(
        t("security.settingsImported", { count: res.importedKeys.length }),
      );
    } catch (error) {
      console.error("Settings import error:", error);
      await haptic("error");
      onToast?.(error?.message || t("security.settingsImportFailed"));
    } finally {
      setBusyAction(null);
    }
  };

  const executeDrivePush = async (
    token,
    dataPayload,
    forceOverwrite = false,
  ) => {
    const backupRes = await uploadLatestBackupToDrive(token, {
      ...dataPayload,
      forceOverwrite,
    });
    if (backupRes?.status === "conflict") {
      return backupRes;
    }

    let settingsRes;
    try {
      settingsRes = await uploadLatestSettingsToDrive(token, forceOverwrite);
    } catch (error) {
      return {
        status: "partial",
        backupResult: backupRes,
        settingsError: error,
      };
    }
    if (settingsRes?.status === "conflict") {
      return settingsRes;
    }

    const backupSyncedAt =
      backupRes?.payload?.exportedAt || backupRes?.exportedAt || null;
    const settingsSyncedAt = settingsRes?.payload?.exportedAt || null;

    if (backupSyncedAt) {
      saveStoredDriveSyncAt(
        DRIVE_LAST_BACKUP_SYNC_KEY,
        backupSyncedAt,
        driveAccount,
      );
      setLastBackupSyncAt(backupSyncedAt);
    }
    if (settingsSyncedAt) {
      saveStoredDriveSyncAt(
        DRIVE_LAST_SETTINGS_SYNC_KEY,
        settingsSyncedAt,
        driveAccount,
      );
      setLastSettingsSyncAt(settingsSyncedAt);
    }

    return {
      status: "pushed",
      backupSyncedAt,
      settingsSyncedAt,
    };
  };

  const handlePushToDrive = async () => {
    if (busyBackup) return;
    setBusyAction(BACKUP_ACTION.push);
    try {
      await haptic("light");
      const token = await resolveDriveToken({ interactive: true });
      const [latestCustomers, latestEntries, latest3dEntries, latestSettlements] =
        await Promise.all([
          getCustomers({ includeDeleted: true }),
          getEntries({ includeDeleted: true }),
          get3dEntries({ includeDeleted: true }),
          getSettlements({ includeDeleted: true }),
        ]);

      const dataPayload = {
        customers: latestCustomers,
        entries: latestEntries,
        entries3d: latest3dEntries,
        settlements: latestSettlements,
      };

      const res = await executeDrivePush(token, dataPayload, false);

      if (res?.status === "conflict") {
        pendingForcePushRef.current = { token, dataPayload };
        setConflictModal({
          message: res.message || t("security.driveConflictMessage"),
          remoteModifiedTime: res.remoteFile?.modifiedTime || null,
          counts: {
            customers: latestCustomers.length,
            entries: latestEntries.length,
            entries3d: latest3dEntries.length,
          },
        });
        return;
      }
      if (res?.status === "partial") {
        const backupSyncedAt =
          res.backupResult?.payload?.exportedAt ||
          res.backupResult?.exportedAt ||
          null;
        if (backupSyncedAt) {
          saveStoredDriveSyncAt(
            DRIVE_LAST_BACKUP_SYNC_KEY,
            backupSyncedAt,
            driveAccount,
          );
          setLastBackupSyncAt(backupSyncedAt);
        }
        await haptic("error");
        onToast?.(res.settingsError?.message || t("security.drivePartialPush"));
        return;
      }

      await haptic("success");
      onToast?.(t("security.driveUploadSuccess"));
    } catch (error) {
      console.error("Drive push error:", error);
      await haptic("error");
      onToast?.(error?.message || t("security.driveUploadFailed"));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelForcePush = () => {
    pendingForcePushRef.current = null;
    setConflictModal(null);
    onToast?.(t("security.drivePushCancelled"));
  };

  const showQuarantine = (result, token) => {
    pendingQuarantineRef.current = {
      token,
      fileId: result?.file?.id || null,
      fileName: result?.file?.name || null,
    };
    setQuarantineModal({
      code: result?.code || "DRIVE_QUARANTINED",
      stage: result?.stage || "quarantine",
      message: result?.message || t("security.driveQuarantined"),
      file: result?.file || null,
    });
  };

  const handleCancelQuarantine = () => {
    pendingQuarantineRef.current = null;
    setQuarantineModal(null);
    onToast?.(t("security.drivePullCancelledNoChange"));
  };

  const handleRebaselineFromQuarantine = async () => {
    const pending = pendingQuarantineRef.current;
    if (!pending || busyBackup) return;
    pendingQuarantineRef.current = null;
    setQuarantineModal(null);
    setBusyAction(BACKUP_ACTION.forcePush);
    try {
      const [latestCustomers, latestEntries, latest3dEntries, latestSettlements] =
        await Promise.all([
          getCustomers({ includeDeleted: true }),
          getEntries({ includeDeleted: true }),
          get3dEntries({ includeDeleted: true }),
          getSettlements({ includeDeleted: true }),
        ]);
      const res = await executeDrivePush(
        pending.token,
        {
          customers: latestCustomers,
          entries: latestEntries,
          entries3d: latest3dEntries,
          settlements: latestSettlements,
        },
        true,
      );
      if (res?.status === "conflict") {
        throw new Error(t("security.driveStillConflict"));
      }
      if (res?.status === "partial") {
        onToast?.(
          res.settingsError?.message || t("security.drivePartialRebaseline"),
        );
        return;
      }
      if (
        pending.fileId &&
        typeof pending.fileName === "string" &&
        pending.fileName.startsWith("ledger_delta_v1_")
      ) {
        const removed = await deleteRemoteFile(pending.token, pending.fileId);
        if (!removed) {
          console.warn("Could not delete quarantined remote file");
        }
      }
      await haptic("success");
      onToast?.(t("security.driveRebaselineSuccess"));
    } catch (error) {
      console.error("Drive re-baseline error:", error);
      await haptic("error");
      onToast?.(error?.message || t("security.driveRebaselineFailed"));
    } finally {
      setBusyAction(null);
    }
  };

  const handlePullLatestPreview = async () => {
    if (busyBackup) return;
    pendingForcePushRef.current = null;
    setConflictModal(null);
    await handlePullFromDrive();
  };

  const handleConfirmForcePush = async () => {
    if (busyBackup || !pendingForcePushRef.current) return;
    const { token, dataPayload } = pendingForcePushRef.current;
    pendingForcePushRef.current = null;
    setConflictModal(null);
    setBusyAction(BACKUP_ACTION.forcePush);
    try {
      await haptic("light");
      const res = await executeDrivePush(token, dataPayload, true);
      if (res?.status === "conflict") {
        throw new Error("Force push was blocked by a Drive conflict");
      }
      if (res?.status === "partial") {
        await haptic("error");
        onToast?.(
          res.settingsError?.message || t("security.drivePartialForcePush"),
        );
        return;
      }
      await haptic("success");
      onToast?.(t("security.driveForcePushSuccess"));
    } catch (error) {
      console.error("Drive force push error:", error);
      await haptic("error");
      onToast?.(error?.message || t("security.driveForcePushFailed"));
    } finally {
      setBusyAction(null);
    }
  };

  const applyPullFromDrive = async (
    token,
    localBackupStamp,
    localSettingsStamp,
    expected = {},
  ) => {
    const backupRes = await downloadLatestBackupFromDrive(token, {
      localExportedAt: localBackupStamp,
      mode: "merge",
      applyRestore: true,
      expectedManifestRevision: expected.manifestRevision ?? null,
      expectedSnapshotEtag: expected.snapshotEtag ?? null,
    });

    if (backupRes.status === "quarantined") {
      showQuarantine(backupRes, token);
      return { status: "quarantined" };
    }

    if (backupRes.status === "changed") {
      onToast?.(t("security.driveChangedReviewAgain"));
      return { status: "changed" };
    }

    const settingsRes = await downloadLatestSettingsFromDrive(token, {
      localExportedAt: localSettingsStamp,
      preserveBiometric: true,
    });

    let appliedAnything = false;
    let latestBackupStamp = localBackupStamp;
    let latestSettingsStamp = localSettingsStamp;

    if (backupRes.status === "ready" && backupRes.restored) {
      onRestoreComplete?.(backupRes.restored);
      appliedAnything = true;
      if (backupRes.latestServerModifiedTime) {
        latestBackupStamp = backupRes.latestServerModifiedTime;
      }
    }

    if (settingsRes.status === "applied") {
      await onRestoreComplete?.({
        type: "settings",
        importedKeys: settingsRes.importedKeys,
      });
      appliedAnything = true;
      if (settingsRes.exportedAt) {
        latestSettingsStamp = settingsRes.exportedAt;
      }
    }

    if (latestBackupStamp) {
      saveStoredDriveSyncAt(
        DRIVE_LAST_BACKUP_SYNC_KEY,
        latestBackupStamp,
        driveAccount,
      );
      setLastBackupSyncAt(latestBackupStamp);
    }
    if (latestSettingsStamp) {
      saveStoredDriveSyncAt(
        DRIVE_LAST_SETTINGS_SYNC_KEY,
        latestSettingsStamp,
        driveAccount,
      );
      setLastSettingsSyncAt(latestSettingsStamp);
    }

    if (appliedAnything) {
      await haptic("success");
      onToast?.(t("security.driveMergedSnapshot"));
    } else if (backupRes.status === "stale" || settingsRes.status === "stale") {
      onToast?.(t("security.driveSnapshotOlder"));
    } else {
      onToast?.(t("security.driveSnapshotEmpty"));
    }

    return { status: "applied" };
  };

  const handleViewDriveSnapshot = async () => {
    if (busyBackup || !developerMode) return;
    setBusyAction(BACKUP_ACTION.viewSnapshot);
    try {
      await haptic("light");
      const token = await resolveDriveToken({ interactive: true });
      const result = await downloadLatestBackupFromDrive(token, {
        mode: "merge",
        applyRestore: false,
        preview: true,
      });

      if (result.status === "quarantined") {
        showQuarantine(result, token);
        return;
      }
      if (result.status === "action_required") {
        onToast?.(result.code || t("security.driveActionRequired"));
        return;
      }
      if (result.status === "empty") {
        onToast?.(t("security.driveSnapshotEmpty"));
        return;
      }

      setDriveSnapshotModal({
        status: result.status,
        json: JSON.stringify(
          {
            status: result.status,
            file: result.file,
            exportedAt: result.exportedAt,
            latestServerModifiedTime: result.latestServerModifiedTime,
            manifestRevision: result.manifestRevision,
            snapshotEtag: result.snapshotEtag,
            parsed: result.parsed,
            deltas: result.deltas,
            counts: result.counts,
          },
          null,
          2,
        ),
      });
    } catch (error) {
      console.error("Drive snapshot view error:", error);
      await haptic("error");
      onToast?.(error?.message || t("security.driveSnapshotViewFailed"));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyDriveSnapshot = async () => {
    if (!driveSnapshotModal) return;
    try {
      await copyPlainText(driveSnapshotModal.json);
      await haptic("success");
      onToast?.(t("security.driveSnapshotCopied"));
    } catch (error) {
      console.error("Drive snapshot copy error:", error);
      await haptic("error");
      onToast?.(error?.message || t("security.driveSnapshotCopyFailed"));
    }
  };

  const handlePullFromDrive = async () => {
    if (busyBackup) return;
    setBusyAction(BACKUP_ACTION.pull);
    try {
      await haptic("light");
      const token = await resolveDriveToken({ interactive: true });
      const localBackupStamp = getStoredDriveSyncAt(
        DRIVE_LAST_BACKUP_SYNC_KEY,
        driveAccount,
      );
      const localSettingsStamp = getStoredDriveSyncAt(
        DRIVE_LAST_SETTINGS_SYNC_KEY,
        driveAccount,
      );
      const preview = await downloadLatestBackupFromDrive(token, {
        localExportedAt: localBackupStamp,
        mode: "merge",
        applyRestore: false,
        preview: true,
      });

      if (preview.status === "quarantined") {
        showQuarantine(preview, token);
        return;
      }

      if (preview.status === "action_required") {
        onToast?.(
          preview.action === "REBASELINE_FULL_PUSH"
            ? preview.message || t("security.driveBaseMissing")
            : preview.code || t("security.drivePullActionRequired"),
        );
        return;
      }

      const pending = {
        token,
        localBackupStamp,
        localSettingsStamp,
        manifestRevision: preview.manifestRevision ?? null,
        snapshotEtag: preview.snapshotEtag ?? null,
      };

      pendingPullPreviewRef.current = pending;

      if (preview.preview?.requiresConfirmation) {
        setPullPreviewModal(preview.preview);
        return;
      }

      await applyPullFromDrive(
        token,
        localBackupStamp,
        localSettingsStamp,
        pending,
      );
    } catch (error) {
      console.error("Drive pull error:", error);
      await haptic("error");
      onToast?.(error?.message || t("security.driveSyncFailed"));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelPullPreview = () => {
    pendingPullPreviewRef.current = null;
    setPullPreviewModal(null);
    onToast?.(t("security.drivePullCancelled"));
  };

  const handleConfirmPullPreview = async () => {
    const pending = pendingPullPreviewRef.current;
    if (!pending || busyBackup) return;
    pendingPullPreviewRef.current = null;
    setPullPreviewModal(null);
    setBusyAction(BACKUP_ACTION.pull);
    try {
      await haptic("light");
      const result = await applyPullFromDrive(
        pending.token,
        pending.localBackupStamp,
        pending.localSettingsStamp,
        pending,
      );
      if (result?.status === "changed") {
        setBusyAction(null);
        await handlePullFromDrive();
      }
    } catch (error) {
      console.error("Drive pull confirmation error:", error);
      await haptic("error");
      onToast?.(error?.message || t("security.driveSyncFailed"));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <>
      <div className="lg-section-label">{t("security.section")}</div>
      <div className="lg-group" aria-busy={busyBackup}>
        {Capacitor.isNativePlatform() && (
          <div className="lg-group-row">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.65rem",
                flex: 1,
              }}
            >
              <span
                className="lg-icon"
                style={{ backgroundColor: "var(--lg-purple)" }}
              >
                <Fingerprint size={16} />
              </span>
              <div>
                <div
                  className="lg-setting-title"
                  data-setting-title="Biometric App Lock"
                >
                  {t("security.biometric")}
                </div>
                <div className="lg-setting-desc">
                  {t("security.biometricDescription")}
                </div>
              </div>
            </div>

            <LgSwitch
              checked={biometricEnabled}
              onChange={handleBiometricToggle}
              ariaLabel={t("security.biometric")}
            />
          </div>
        )}

        {Capacitor.isNativePlatform() && biometricEnabled && (
          <div className="lg-group-row lg-group-row--col">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.65rem",
              }}
            >
              <span
                className="lg-icon"
                style={{ backgroundColor: "var(--lg-green)" }}
              >
                <Clock size={16} />
              </span>
              <div>
                <div
                  className="lg-setting-title"
                  data-setting-title="Lock After Background"
                >
                  {t("security.backgroundLock")}
                </div>
                <div className="lg-setting-desc">
                  {t("security.graceDescription")}
                </div>
              </div>
            </div>

            <LgSegmentedSlider
              ariaLabel={t("security.gracePeriod")}
              options={BIOMETRIC_GRACE_OPTIONS.map((option) => ({
                ...option,
                label: t(`security.grace.${option.value}`),
              }))}
              value={graceMs}
              onChange={handleSelectGrace}
            />
          </div>
        )}

        <div className="lg-group-row">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              flex: 1,
            }}
          >
            <span
              className="lg-icon"
              style={{ backgroundColor: "var(--lg-blue)" }}
            >
              <FileJson size={16} />
            </span>
            <div>
              <div
                className="lg-setting-title"
                data-setting-title="Export JSON Backup"
              >
                {t("security.exportBackup")}
              </div>
              <div className="lg-setting-desc tabular">
                {t("security.exportBackupDescription", {
                  customers: customersCount,
                  entries: entriesCount,
                  entries3d: entries3dCount,
                })}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="lg-pill-btn lg-pill-btn--tint"
            disabled={busyBackup}
            onClick={handleOpenExportModal}
          >
            {busyAction === BACKUP_ACTION.exportBackup ? (
              <LoadingIndicator label={t("security.working")} />
            ) : (
              <Download size={14} />
            )}
            <span>{t("security.export")}</span>
          </button>
        </div>

        <div className="lg-group-row">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              flex: 1,
            }}
          >
            <span
              className="lg-icon"
              style={{ backgroundColor: "var(--lg-teal)" }}
            >
              <Upload size={16} />
            </span>
            <div>
              <div
                className="lg-setting-title"
                data-setting-title="Import JSON Backup"
              >
                {t("security.importBackup")}
              </div>
              <div className="lg-setting-desc">
                {t("security.importBackupDescription")}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="lg-pill-btn"
            disabled={busyBackup}
            onClick={handlePickBackupFile}
          >
            {busyAction === BACKUP_ACTION.importBackup ? (
              <LoadingIndicator label={t("security.working")} />
            ) : (
              <Upload size={14} />
            )}
            <span>{t("security.import")}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: "none" }}
            onChange={handleImportFileChange}
          />
        </div>

        <div className="lg-group-row">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              flex: 1,
            }}
          >
            <span
              className="lg-icon"
              style={{ backgroundColor: "var(--lg-indigo)" }}
            >
              <SlidersHorizontal size={16} />
            </span>
            <div>
              <div
                className="lg-setting-title"
                data-setting-title="Export Settings"
              >
                {t("security.exportSettings")}
              </div>
              <div className="lg-setting-desc">
                {t("security.exportSettingsDescription")}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="lg-pill-btn lg-pill-btn--tint"
            disabled={busyBackup}
            onClick={handleExportSettingsJson}
          >
            {busyAction === BACKUP_ACTION.exportSettings ? (
              <LoadingIndicator label={t("security.working")} />
            ) : (
              <Download size={14} />
            )}
            <span>{t("security.export")}</span>
          </button>
        </div>

        <div className="lg-group-row">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              flex: 1,
            }}
          >
            <span
              className="lg-icon"
              style={{ backgroundColor: "var(--lg-orange)" }}
            >
              <SlidersHorizontal size={16} />
            </span>
            <div>
              <div
                className="lg-setting-title"
                data-setting-title="Import Settings"
              >
                {t("security.importSettings")}
              </div>
              <div className="lg-setting-desc">
                {t("security.importSettingsDescription")}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="lg-pill-btn"
            disabled={busyBackup}
            onClick={handlePickSettingsFile}
          >
            {busyAction === BACKUP_ACTION.importSettings ? (
              <LoadingIndicator label={t("security.working")} />
            ) : (
              <Upload size={14} />
            )}
            <span>{t("security.import")}</span>
          </button>
          <input
            ref={settingsFileInputRef}
            type="file"
            accept=".json,application/json,text/plain"
            style={{ display: "none" }}
            onChange={handleImportSettingsFileChange}
          />
        </div>

        <div className="lg-group-row">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              flex: 1,
            }}
          >
            <span
              className="lg-icon"
              style={{
                backgroundColor: driveAccount.connected
                  ? "var(--lg-green)"
                  : "var(--lg-pink)",
                overflow: "hidden",
                position: "relative",
              }}
            >
              <Cloud size={16} />
              {driveAccount.imageUrl ? (
                <img
                  src={driveAccount.imageUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                  }}
                />
              ) : null}
            </span>
            <div>
              <div
                className="lg-setting-title"
                data-setting-title="Google Drive Account"
              >
                {t("security.driveAccount")}
              </div>
              <div className="lg-setting-desc">
                {driveAccount.connected
                  ? driveAccount.displayName
                    ? t("security.driveConnected", {
                        account: `${driveAccount.displayName}${
                          driveAccount.email ? ` (${driveAccount.email})` : ""
                        }`,
                      })
                    : driveAccount.email
                      ? t("security.driveConnected", {
                          account: driveAccount.email,
                        })
                      : t("security.driveConnectedReady")
                  : t("security.driveNotSignedIn")}
              </div>
            </div>
          </div>
          {driveAccount.connected ? (
            <button
              type="button"
              className="lg-pill-btn"
              disabled={busyBackup}
              onClick={handleSignOutDrive}
            >
              {busyAction === BACKUP_ACTION.signOut ? (
                <LoadingIndicator label={t("security.working")} />
              ) : (
                <LogOut size={14} />
              )}
              <span>{t("security.signOut")}</span>
            </button>
          ) : (
            <button
              type="button"
              className="lg-pill-btn lg-pill-btn--tint"
              disabled={busyBackup}
              onClick={handleSignInDrive}
            >
              {busyAction === BACKUP_ACTION.signIn ? (
                <LoadingIndicator label={t("security.working")} />
              ) : (
                <Cloud size={14} />
              )}
              <span>{t("security.signIn")}</span>
            </button>
          )}
        </div>

        {driveAccount.connected && (
          <>
            {developerMode && (
              <div className="lg-group-row">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.65rem",
                    flex: 1,
                  }}
                >
                  <span
                    className="lg-icon"
                    style={{ backgroundColor: "var(--lg-indigo)" }}
                  >
                    <Eye size={16} />
                  </span>
                  <div>
                    <div
                      className="lg-setting-title"
                      data-setting-title="View Google Drive Snapshot"
                    >
                      {t("security.driveSnapshot")}
                    </div>
                    <div className="lg-setting-desc">
                      {t("security.driveSnapshotDescription")}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="lg-pill-btn"
                  disabled={busyBackup}
                  onClick={handleViewDriveSnapshot}
                >
                  {busyAction === BACKUP_ACTION.viewSnapshot ? (
                    <LoadingIndicator label={t("security.working")} />
                  ) : (
                    <Eye size={14} />
                  )}
                  <span>{t("security.view")}</span>
                </button>
              </div>
            )}

            <div className="lg-group-row">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.65rem",
                  flex: 1,
                }}
              >
                <span
                  className="lg-icon"
                  style={{ backgroundColor: "var(--lg-indigo)" }}
                >
                  <CloudUpload size={16} />
                </span>
                <div>
                  <div
                    className="lg-setting-title"
                    data-setting-title="Push to Google Drive"
                  >
                    {t("security.drivePush")}
                  </div>
                  <div className="lg-setting-desc tabular">
                    {lastBackupSyncAt || lastSettingsSyncAt
                      ? t("security.driveSyncTimes", {
                          backup: lastBackupSyncAt
                            ? new Date(lastBackupSyncAt).toLocaleString()
                            : t("security.notSynced"),
                          settings: lastSettingsSyncAt
                            ? new Date(lastSettingsSyncAt).toLocaleString()
                            : t("security.notSynced"),
                        })
                      : t("security.drivePushDescription")}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="lg-pill-btn lg-pill-btn--tint"
                disabled={busyBackup}
                onClick={handlePushToDrive}
              >
                {busyAction === BACKUP_ACTION.push ? (
                  <LoadingIndicator label={t("security.working")} />
                ) : (
                  <CloudUpload size={14} />
                )}
                <span>{t("security.push")}</span>
              </button>
            </div>

            <div className="lg-group-row">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.65rem",
                  flex: 1,
                }}
              >
                <span
                  className="lg-icon"
                  style={{ backgroundColor: "var(--lg-green)" }}
                >
                  <CloudDownload size={16} />
                </span>
                <div>
                  <div
                    className="lg-setting-title"
                    data-setting-title="Pull from Google Drive"
                  >
                    {t("security.drivePull")}
                  </div>
                  <div className="lg-setting-desc">
                    {t("security.drivePullDescription")}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="lg-pill-btn"
                disabled={busyBackup}
                onClick={handlePullFromDrive}
              >
                {busyAction === BACKUP_ACTION.pull ? (
                  <LoadingIndicator label={t("security.working")} />
                ) : (
                  <CloudDownload size={14} />
                )}
                <span>{t("security.pull")}</span>
              </button>
            </div>
          </>
        )}
      </div>

      {pullPreviewModal && (
        <div
          className="lg-sheet-backdrop lg-glass-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-pull-preview-title"
        >
          <div className="lg-sheet-panel">
            <div className="lg-sheet-header">
              <div className="lg-sheet-header__content">
                <span
                  className="lg-icon"
                  style={{ backgroundColor: "var(--lg-orange)" }}
                >
                  <AlertTriangle size={16} />
                </span>
                <div>
                  <div
                    id="drive-pull-preview-title"
                    className="lg-setting-title"
                  >
                    {t("security.reviewDriveChanges")}
                  </div>
                  <div className="lg-setting-desc">
                    {t("security.driveChangesDetected")}
                  </div>
                </div>
              </div>
            </div>

            <p className="lg-setting-desc lg-sheet-copy">
              {t("security.drivePullReview", {
                deletions: pullPreviewModal.destructive,
                divergent: pullPreviewModal.divergent,
              })}
            </p>

            <div className="lg-action-row lg-action-row--equal">
              <button
                type="button"
                className="lg-pill-btn"
                disabled={busyBackup}
                onClick={handleCancelPullPreview}
              >
                {t("security.cancel")}
              </button>
              <button
                type="button"
                className="lg-pill-btn lg-pill-btn--tint"
                style={{
                  backgroundColor: "var(--lg-orange)",
                  color: "var(--lg-on-warning)",
                }}
                disabled={busyBackup}
                onClick={handleConfirmPullPreview}
              >
                <CloudDownload size={14} />
                <span>{t("security.mergeChanges")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {conflictModal && (
        <div
          className="lg-sheet-backdrop lg-glass-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-conflict-title"
        >
          <div className="lg-sheet-panel drive-conflict-modal">
            <div className="lg-sheet-header">
              <div className="lg-sheet-header__content">
                <span
                  className="lg-icon"
                  style={{ backgroundColor: "var(--lg-orange)" }}
                >
                  <AlertTriangle size={16} />
                </span>
                <div>
                  <div id="drive-conflict-title" className="lg-setting-title">
                    {t("security.driveConflict")}
                  </div>
                  <div className="lg-setting-desc tabular">
                    {conflictModal.remoteModifiedTime
                      ? `Remote: ${new Date(
                          conflictModal.remoteModifiedTime,
                        ).toLocaleString()}`
                      : t("security.driveNewerBackup")}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="lg-pill-btn"
                onClick={handleCancelForcePush}
                aria-label={t("security.closeConflict")}
              >
                <X size={14} />
              </button>
            </div>

            <p className="lg-setting-desc lg-sheet-copy">
              {conflictModal.message}
            </p>

            <div className="lg-setting-desc tabular lg-sheet-meta">
              {t("security.localSnapshotCounts", {
                customers: conflictModal.counts.customers,
                entries: conflictModal.counts.entries,
                entries3d: conflictModal.counts.entries3d,
              })}
            </div>

            <div className="lg-action-row lg-action-row--conflict drive-conflict-actions">
              <button
                type="button"
                className="lg-pill-btn drive-conflict-action"
                disabled={busyBackup}
                onClick={handleCancelForcePush}
              >
                {t("security.cancel")}
              </button>
              <button
                type="button"
                className="lg-pill-btn drive-conflict-action"
                disabled={busyBackup}
                onClick={handlePullLatestPreview}
              >
                <CloudDownload size={14} />
                <span>{t("security.pullLatestPreview")}</span>
              </button>
              <button
                type="button"
                className="lg-pill-btn lg-pill-btn--tint drive-conflict-action"
                style={{
                  backgroundColor: "var(--lg-orange)",
                  color: "var(--lg-on-warning)",
                }}
                disabled={busyBackup}
                onClick={handleConfirmForcePush}
              >
                {busyAction === BACKUP_ACTION.forcePush ? (
                  <LoadingIndicator label={t("security.working")} />
                ) : (
                  <CloudUpload size={14} />
                )}
                <span>{t("security.rebaselineFullPush")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {quarantineModal && (
        <div
          className="lg-sheet-backdrop lg-glass-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-quarantine-title"
        >
          <div className="lg-sheet-panel">
            <div className="lg-sheet-header">
              <div className="lg-sheet-header__content">
                <span
                  className="lg-icon"
                  style={{ backgroundColor: "var(--lg-orange)" }}
                >
                  <AlertTriangle size={16} />
                </span>
                <div>
                  <div id="drive-quarantine-title" className="lg-setting-title">
                    {t("security.driveBackupQuarantined")}
                  </div>
                  <div className="lg-setting-desc tabular">
                    {quarantineModal.code} / {quarantineModal.stage}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="lg-pill-btn"
                onClick={handleCancelQuarantine}
                aria-label={t("security.closeQuarantine")}
              >
                <X size={14} />
              </button>
            </div>

            <p className="lg-setting-desc lg-sheet-copy">
              {t("security.quarantineDescription", {
                message: quarantineModal.message,
              })}
            </p>

            <p className="lg-setting-desc tabular lg-sheet-meta">
              {t("security.quarantinedFile", {
                fileName: quarantineModal.file?.name || t("security.unknown"),
              })}
            </p>

            <div className="lg-action-row">
              <button
                type="button"
                className="lg-pill-btn"
                disabled={busyBackup}
                onClick={handleCancelQuarantine}
              >
                {t("security.cancel")}
              </button>
              <button
                type="button"
                className="lg-pill-btn lg-pill-btn--tint"
                style={{
                  backgroundColor: "#b91c1c",
                  color: "#ffffff",
                }}
                disabled={busyBackup}
                onClick={handleRebaselineFromQuarantine}
              >
                {busyAction === BACKUP_ACTION.forcePush ? (
                  <LoadingIndicator label={t("security.working")} />
                ) : (
                  <CloudUpload size={14} />
                )}
                <span>{t("security.rebaselineFullPush")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {driveSnapshotModal && (
        <div
          className="lg-sheet-backdrop lg-glass-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-snapshot-title"
        >
          <div className="lg-sheet-panel lg-sheet-panel--wide">
            <div className="lg-sheet-header">
              <div>
                <div id="drive-snapshot-title" className="lg-setting-title">
                  {t("security.driveSnapshot")}
                </div>
                <div className="lg-setting-desc tabular">
                  {t("security.snapshotStatus", {
                    status: driveSnapshotModal.status,
                  })}
                </div>
              </div>
              <button
                type="button"
                className="lg-pill-btn"
                onClick={() => setDriveSnapshotModal(null)}
                aria-label={t("security.closeSnapshot")}
              >
                <X size={14} />
              </button>
            </div>

            <DriveSnapshotJsonViewer
              json={driveSnapshotModal.json}
              ariaLabel={t("security.snapshotJson")}
            />

            <div className="lg-action-row">
              <button
                type="button"
                className="lg-pill-btn"
                onClick={handleCopyDriveSnapshot}
              >
                <Copy size={14} />
                {t("security.copy")}
              </button>
              <button
                type="button"
                className="lg-pill-btn lg-pill-btn--tint"
                onClick={() => setDriveSnapshotModal(null)}
              >
                {t("security.close")}
              </button>
            </div>
          </div>
        </div>
      )}

      <HardConfirmModal
        open={Boolean(pendingBackupImport)}
        modalKey={backupImportModalKey}
        title={t("security.confirmImportTitle")}
        description={
          pendingBackupImport
            ? t("security.confirmImportDescription", {
                fileName: pendingBackupImport.fileName,
                customers: pendingBackupImport.parsed.customers.length,
                entries: pendingBackupImport.parsed.entries.length,
                entries3d: pendingBackupImport.parsed.entries3d.length,
              })
            : t("security.confirmImportFallback")
        }
        confirmWord="RESTORE"
        confirmLabel={t("security.restoreBackup")}
        onClose={handleCancelBackupImport}
        onConfirm={handleConfirmBackupImport}
      />

      <ExportOptionsModal
        open={exportModalOpen}
        modalKey={exportModalKey}
        customersCount={customersCount}
        entries={latestEntriesForModal}
        entries3d={latest3dEntriesForModal}
        submitting={busyAction === BACKUP_ACTION.exportBackup}
        onClose={() => setExportModalOpen(false)}
        onDone={handleConfirmExport}
      />
    </>
  );
}
