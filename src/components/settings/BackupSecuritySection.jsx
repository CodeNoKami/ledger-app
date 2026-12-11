import { useRef, useState } from "react";
import { Fingerprint, FileJson, Download, Upload } from "lucide-react";
import { haptic } from "../../utils/haptics";
import {
	getBiometricSetting,
	saveBiometricSetting,
	promptBiometricUnlock,
} from "../../utils/biometricLock";
import {
	exportBackupJsonFile,
	parseAndValidateBackupJson,
} from "../../utils/backupLedger";
import { getCustomers, getEntries, restoreLedgerData } from "../../db/ledgerDb";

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
	const [busyBackup, setBusyBackup] = useState(false);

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

	const handleExportBackup = async () => {
		if (busyBackup) return;
		setBusyBackup(true);
		try {
			await haptic("light");
			const [latestCustomers, latestEntries] = await Promise.all([
				getCustomers(),
				getEntries(),
			]);
			const { fileName } = await exportBackupJsonFile({
				customers: latestCustomers,
				entries: latestEntries,
			});
			onToast?.(`Exported ${fileName}`);
		} catch (error) {
			const msg = String(error?.message || "").toLowerCase();
			if (msg.includes("cancel") || msg.includes("dismiss")) {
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
			const parsed = parseAndValidateBackupJson(text);
			const restored = await restoreLedgerData({
				customers: parsed.customers,
				entries: parsed.entries,
				mode: "replace",
			});
			onRestoreComplete?.(restored);
			await haptic("success");
			onToast?.(
				`Restored ${parsed.customers.length} customers & ${parsed.entries.length} entries`,
			);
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
								Require fingerprint or face authentication on launch
							</div>
						</div>
					</div>

					<label className="ios-switch" aria-label="Biometric App Lock">
						<input
							type="checkbox"
							className="ios-switch__input"
							checked={biometricEnabled}
							onChange={handleBiometricToggle}
						/>
						<span className="ios-switch__track" />
					</label>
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
							style={{ backgroundColor: "var(--ios-blue)" }}
						>
							<FileJson size={16} />
						</span>
						<div>
							<div className="ios-setting-title">Export JSON Backup</div>
							<div className="ios-setting-desc tabular">
								Save {customersCount} customers and {entriesCount}{" "}
								entries as JSON
							</div>
						</div>
					</div>
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--tint"
						disabled={busyBackup}
						onClick={handleExportBackup}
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
		</>
	);
}
