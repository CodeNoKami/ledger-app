import { useRef, useState } from "react";
import {
  Fingerprint,
  FileJson,
  SlidersHorizontal,
  Download,
  Upload,
  Clock,
} from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { haptic } from "../../utils/haptics";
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
  getCustomers,
  getEntries,
  get3dEntries,
  restoreLedgerData,
} from "../../db/ledgerDb";
import ExportOptionsModal from "./ExportOptionsModal";
import IosSegmentedSlider from "../IosSegmentedSlider";
import IosSwitch from "../IosSwitch";

export default function BackupSecuritySection({
  customersCount = 0,
  entriesCount = 0,
  entries3dCount = 0,
  onRestoreComplete,
  onToast,
}) {
  const fileInputRef = useRef(null);
  const settingsFileInputRef = useRef(null);
  const [biometricEnabled, setBiometricEnabled] = useState(() =>
    getBiometricSetting(),
  );
  const [graceMs, setGraceMs] = useState(() => getBiometricGraceMs());
  const [busyBackup, setBusyBackup] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportModalKey, setExportModalKey] = useState(0);
  const [latestEntriesForModal, setLatestEntriesForModal] = useState([]);
  const [latest3dEntriesForModal, setLatest3dEntriesForModal] = useState([]);

  const handleBiometricToggle = async (e) => {
    const next = e.target.checked;
    await haptic("light");

    if (next) {
      const res = await promptBiometricUnlock({
        reason: "Confirm biometric authentication to enable App Lock",
        title: "Enable Biometric Lock",
        subtitle: "Verify your fingerprint or face ID",
      });
      if (!res.unlocked) {
        await haptic("error");
        onToast?.("Biometric verification failed");
        return;
      }
    }

    setBiometricEnabled(next);
    saveBiometricSetting(next);
    onToast?.(next ? "Biometric Lock enabled" : "Biometric Lock disabled");
  };

  const handleSelectGrace = async (nextMs) => {
    if (nextMs === graceMs) return;
    setGraceMs(nextMs);
    saveBiometricGraceMs(nextMs);
    await haptic("light");
    const matched = BIOMETRIC_GRACE_OPTIONS.find((opt) => opt.value === nextMs);
    onToast?.(`Lock delay set to ${matched ? matched.label : "10s"}`);
  };

  const handleOpenExportModal = async () => {
    if (busyBackup) return;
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
    }
    setExportModalKey((k) => k + 1);
    setExportModalOpen(true);
  };

  const handleConfirmExport = async (exportConfig) => {
    if (busyBackup) return;
    setBusyBackup(true);
    try {
      const [latestCustomers, latestEntries, latest3dEntries] =
        await Promise.all([getCustomers(), getEntries(), get3dEntries()]);
      const { fileName } = await exportBackupJsonFile({
        customers: latestCustomers,
        entries: latestEntries,
        entries3d: latest3dEntries,
        ...exportConfig,
      });
      setExportModalOpen(false);
      onToast?.(`Exported ${fileName}`);
    } catch (error) {
      const msg = String(error?.message || "").toLowerCase();
      if (msg.includes("cancel") || msg.includes("dismiss")) {
        setExportModalOpen(false);
        onToast?.("Export cancelled");
      } else {
        console.error("Backup export error:", error);
        await haptic("error");
        onToast?.("Export failed");
      }
    } finally {
      setBusyBackup(false);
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

    setBusyBackup(true);
    try {
      const text = await file.text();
      const parsed = await parseAndValidateBackupJson(text);
      const restored = await restoreLedgerData({
        customers: parsed.customers,
        entries: parsed.entries,
        entries3d: parsed.entries3d,
        hasCustomers: parsed.hasCustomers,
        hasEntries: parsed.hasEntries,
        hasEntries3d: parsed.hasEntries3d,
        mode: "replace",
      });
      onRestoreComplete?.(restored);
      await haptic("success");

      const parts = [];
      if (parsed.hasCustomers) {
        parts.push(`${parsed.customers.length} customers`);
      }
      if (parsed.hasEntries) {
        parts.push(`${parsed.entries.length} 2D entries`);
      }
      if (parsed.hasEntries3d) {
        parts.push(`${parsed.entries3d.length} 3D entries`);
      }
      onToast?.(`Restored ${parts.join(" & ")}`);
    } catch (error) {
      console.error("Backup import error:", error);
      await haptic("error");
      onToast?.(error?.message || "Invalid backup file");
    } finally {
      setBusyBackup(false);
    }
  };

  const handleExportSettingsJson = async () => {
    if (busyBackup) return;
    setBusyBackup(true);
    try {
      await haptic("light");
      const { fileName } = await exportSettingsJsonFile();
      await haptic("success");
      onToast?.(`Exported ${fileName}`);
    } catch (error) {
      const msg = String(error?.message || "").toLowerCase();
      if (msg.includes("cancel") || msg.includes("dismiss")) {
        onToast?.("Export cancelled");
      } else {
        console.error("Settings export error:", error);
        await haptic("error");
        onToast?.(error?.message || "Settings export failed");
      }
    } finally {
      setBusyBackup(false);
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

    setBusyBackup(true);
    try {
      const res = await importSettingsFromFile(file);
      await onRestoreComplete?.({
        type: "settings",
        importedKeys: res.importedKeys,
      });
      await haptic("success");
      onToast?.(`Imported ${res.importedKeys.length} settings`);
    } catch (error) {
      console.error("Settings import error:", error);
      await haptic("error");
      onToast?.(error?.message || "Invalid settings file");
    } finally {
      setBusyBackup(false);
    }
  };

  return (
    <>
      <div className="ios-section-label">Security &amp; Backup</div>
      <div className="ios-group">
        {Capacitor.isNativePlatform() && (
          <div className="ios-group-row">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.65rem",
                flex: 1,
              }}
            >
              <span
                className="ios-icon"
                style={{ backgroundColor: "var(--ios-purple)" }}
              >
                <Fingerprint size={16} />
              </span>
              <div>
                <div className="ios-setting-title">Biometric App Lock</div>
                <div className="ios-setting-desc">
                  Require fingerprint or PIN authentication on launch
                </div>
              </div>
            </div>

            <IosSwitch
              checked={biometricEnabled}
              onChange={handleBiometricToggle}
              ariaLabel={"Biometric App Lock"}
            />
          </div>
        )}

        {Capacitor.isNativePlatform() && biometricEnabled && (
          <div className="ios-group-row ios-group-row--col">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.65rem",
              }}
            >
              <span
                className="ios-icon"
                style={{ backgroundColor: "var(--ios-green)" }}
              >
                <Clock size={16} />
              </span>
              <div>
                <div className="ios-setting-title">Lock After Background</div>
                <div className="ios-setting-desc">
                  Grace period before requiring unlock when returning
                </div>
              </div>
            </div>

            <IosSegmentedSlider
              ariaLabel="Biometric Lock Grace Period"
              options={BIOMETRIC_GRACE_OPTIONS}
              value={graceMs}
              onChange={handleSelectGrace}
            />
          </div>
        )}

        <div className="ios-group-row">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              flex: 1,
            }}
          >
            <span
              className="ios-icon"
              style={{ backgroundColor: "var(--ios-blue)" }}
            >
              <FileJson size={16} />
            </span>
            <div>
              <div className="ios-setting-title">Export JSON Backup</div>
              <div className="ios-setting-desc tabular">
                Save {customersCount} customers, {entriesCount} 2D &amp;{" "}
                {entries3dCount} 3D entries as JSON
              </div>
            </div>
          </div>
          <button
            type="button"
            className="ios-pill-btn ios-pill-btn--tint"
            disabled={busyBackup}
            onClick={handleOpenExportModal}
          >
            <Download size={14} />
            <span>Export</span>
          </button>
        </div>

        <div className="ios-group-row">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              flex: 1,
            }}
          >
            <span
              className="ios-icon"
              style={{ backgroundColor: "var(--ios-teal)" }}
            >
              <Upload size={16} />
            </span>
            <div>
              <div className="ios-setting-title">Import JSON Backup</div>
              <div className="ios-setting-desc">
                Restore customers, 2D &amp; 3D entries from a JSON backup file
              </div>
            </div>
          </div>
          <button
            type="button"
            className="ios-pill-btn"
            disabled={busyBackup}
            onClick={handlePickBackupFile}
          >
            <Upload size={14} />
            <span>Import</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: "none" }}
            onChange={handleImportFileChange}
          />
        </div>

        <div className="ios-group-row">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              flex: 1,
            }}
          >
            <span
              className="ios-icon"
              style={{ backgroundColor: "var(--ios-indigo)" }}
            >
              <SlidersHorizontal size={16} />
            </span>
            <div>
              <div className="ios-setting-title">Export Settings</div>
              <div className="ios-setting-desc">
                Save theme, accent, holidays, week marker &amp; lock prefs as
                settings.json
              </div>
            </div>
          </div>
          <button
            type="button"
            className="ios-pill-btn ios-pill-btn--tint"
            disabled={busyBackup}
            onClick={handleExportSettingsJson}
          >
            <Download size={14} />
            <span>Export</span>
          </button>
        </div>

        <div className="ios-group-row">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              flex: 1,
            }}
          >
            <span
              className="ios-icon"
              style={{ backgroundColor: "var(--ios-orange)" }}
            >
              <SlidersHorizontal size={16} />
            </span>
            <div>
              <div className="ios-setting-title">Import Settings</div>
              <div className="ios-setting-desc">
                Restore app settings from a settings.json file
              </div>
            </div>
          </div>
          <button
            type="button"
            className="ios-pill-btn"
            disabled={busyBackup}
            onClick={handlePickSettingsFile}
          >
            <Upload size={14} />
            <span>Import</span>
          </button>
          <input
            ref={settingsFileInputRef}
            type="file"
            accept=".json,application/json,text/plain"
            style={{ display: "none" }}
            onChange={handleImportSettingsFileChange}
          />
        </div>
      </div>

      <ExportOptionsModal
        open={exportModalOpen}
        modalKey={exportModalKey}
        customersCount={customersCount}
        entries={latestEntriesForModal}
        entries3d={latest3dEntriesForModal}
        submitting={busyBackup}
        onClose={() => setExportModalOpen(false)}
        onDone={handleConfirmExport}
      />
    </>
  );
}
