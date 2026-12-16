import { useRef, useState } from "react";
import { Fingerprint, FileJson, Download, Upload, Clock } from "lucide-react";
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
import { getCustomers, getEntries, restoreLedgerData } from "../../db/ledgerDb";
import ExportOptionsModal from "./ExportOptionsModal";
import IosSegmentedSlider from "../IosSegmentedSlider";
import IosSwitch from "../IosSwitch";

export default function BackupSecuritySection({
  customersCount,
  entriesCount,
  onRestoreComplete,
  onToast,
}) {
  const fileInputRef = useRef(null);
  const [biometricEnabled, setBiometricEnabled] = useState(() =>
    getBiometricSetting(),
  );
  const [graceMs, setGraceMs] = useState(() => getBiometricGraceMs());
  const [busyBackup, setBusyBackup] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportModalKey, setExportModalKey] = useState(0);
  const [latestEntriesForModal, setLatestEntriesForModal] = useState([]);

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
      const currentEntries = await getEntries();
      setLatestEntriesForModal(
        Array.isArray(currentEntries) ? currentEntries : [],
      );
    } catch {
      setLatestEntriesForModal([]);
    }
    setExportModalKey((k) => k + 1);
    setExportModalOpen(true);
  };

  const handleConfirmExport = async (exportConfig) => {
    if (busyBackup) return;
    setBusyBackup(true);
    try {
      const [latestCustomers, latestEntries] = await Promise.all([
        getCustomers(),
        getEntries(),
      ]);
      const { fileName } = await exportBackupJsonFile({
        customers: latestCustomers,
        entries: latestEntries,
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
        hasCustomers: parsed.hasCustomers,
        hasEntries: parsed.hasEntries,
        mode: "replace",
      });
      onRestoreComplete?.(restored);
      await haptic("success");

      const parts = [];
      if (parsed.hasCustomers) {
        parts.push(`${parsed.customers.length} customers`);
      }
      if (parsed.hasEntries) {
        parts.push(`${parsed.entries.length} entries`);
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
                Save {customersCount} customers and {entriesCount} entries as
                JSON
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
                Restore customers and entries from a JSON backup file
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
      </div>

      <ExportOptionsModal
        open={exportModalOpen}
        modalKey={exportModalKey}
        customersCount={customersCount}
        entries={latestEntriesForModal}
        submitting={busyBackup}
        onClose={() => setExportModalOpen(false)}
        onDone={handleConfirmExport}
      />
    </>
  );
}
