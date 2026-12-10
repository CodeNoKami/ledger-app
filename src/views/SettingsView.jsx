import { useRef, useState } from "react";
import {
	CalculatorIcon,
	SunMoon,
	Palette,
	Vibrate,
	Smartphone,
	Users,
	Sigma,
	HardDrive,
	History,
	Trash2,
	AlertTriangle,
	Download,
	Upload,
	FileJson,
	Fingerprint,
} from "lucide-react";
import { getHapticSetting, saveHapticSetting, haptic } from "../utils/haptics";
import {
	getBiometricSetting,
	saveBiometricSetting,
	promptBiometricUnlock,
} from "../utils/biometricLock";
import {
	exportBackupJsonFile,
	parseAndValidateBackupJson,
} from "../utils/backupLedger";
import { getCustomers, getEntries, restoreLedgerData } from "../db/ledgerDb";

const ACCENTS = ["blue", "green", "orange", "purple", "pink"];

function HardConfirmModalBody({
	title,
	description,
	confirmWord = "DELETE",
	onClose,
	onConfirm,
}) {
	const [typedWord, setTypedWord] = useState("");
	const [submitting, setSubmitting] = useState(false);

	const isMatched = typedWord.trim() === confirmWord;

	const handleConfirm = async () => {
		if (!isMatched || submitting) return;
		setSubmitting(true);
		try {
			await haptic("error");
			await onConfirm?.();
			onClose?.();
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<div
			className="ios-modal-backdrop is-open"
			onClick={() => {
				if (submitting) return;
				haptic("light");
				onClose?.();
			}}
		>
			<div className="ios-modal" onClick={(e) => e.stopPropagation()}>
				<div className="ios-modal__head">
					<h3 className="ios-modal__title">{title}</h3>
					<p className="ios-modal__sub">{description}</p>
				</div>

				<div className="ios-modal__body">
					<p className="ios-modal__confirm-text">
						Type <strong>{confirmWord}</strong> to confirm
					</p>
					<input
						type="text"
						className="ios-inline-input"
						style={{
							maxWidth: "100%",
							width: "100%",
							marginTop: "0.65rem",
							textAlign: "center",
							fontWeight: 600,
						}}
						placeholder={confirmWord}
						value={typedWord}
						onChange={(e) => setTypedWord(e.target.value)}
						autoFocus
					/>
				</div>

				<div className="ios-modal__foot">
					<button
						type="button"
						className="ios-modal__btn"
						disabled={submitting}
						onClick={() => {
							haptic("light");
							onClose?.();
						}}
					>
						Cancel
					</button>
					<button
						type="button"
						className="ios-modal__btn ios-modal__btn--danger"
						disabled={!isMatched || submitting}
						style={{ opacity: isMatched && !submitting ? 1 : 0.4 }}
						onClick={handleConfirm}
					>
						{submitting ? "Deleting..." : "Delete All"}
					</button>
				</div>
			</div>
		</div>
	);
}

function HardConfirmModal({ open, modalKey, ...props }) {
	if (!open) return null;
	return <HardConfirmModalBody key={modalKey} {...props} />;
}

export default function SettingsView({
	theme,
	accent,
	customersCount,
	entriesCount,
	onToggleTheme,
	onSelectAccent,
	onDeleteAllCalculations,
	onDeleteAllCustomers,
	onRestoreComplete,
	onToast,
}) {
	const fileInputRef = useRef(null);
	const [hapticEnabled, setHapticEnabled] = useState(() => getHapticSetting());
	const [biometricEnabled, setBiometricEnabled] = useState(() =>
		getBiometricSetting(),
	);
	const [dangerModal, setDangerModal] = useState(null); // "entries" | "customers" | null
	const [busyBackup, setBusyBackup] = useState(false);

	const handleHapticToggle = async (e) => {
		const next = e.target.checked;
		setHapticEnabled(next);
		saveHapticSetting(next);
		if (next) {
			await haptic("light");
		}
		onToast?.(next ? "Haptic Feedback enabled" : "Haptic Feedback disabled");
	};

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
			<h1 className="ios-large-title">Settings</h1>

			<div className="ios-section-label">Appearance &amp; Feedback</div>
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
							style={{ backgroundColor: "var(--ios-pink)" }}
						>
							<SunMoon size={16} />
						</span>
						<div>
							<div className="ios-setting-title">Color Scheme</div>
							<div className="ios-setting-desc">
								Switch between Dark and Light surfaces
							</div>
						</div>
					</div>
					<button
						type="button"
						className="ios-chip is-active"
						style={{ marginBottom: 0 }}
						onClick={async () => {
							await haptic("light");
							onToggleTheme?.();
						}}
					>
						<SunMoon size={15} />
						<span>{theme === "dark" ? "Dark" : "Light"}</span>
					</button>
				</div>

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
							style={{ backgroundColor: "var(--ios-red)" }}
						>
							<Palette size={16} />
						</span>
						<div>
							<div className="ios-setting-title">Accent Color</div>
							<div className="ios-setting-desc">
								Tint for primary actions, highlights, and controls
							</div>
						</div>
					</div>
					<div className="ios-accent-list">
						{ACCENTS.map((c) => (
							<button
								key={c}
								type="button"
								className={`ios-chip ${
									accent === c ? "is-active" : ""
								}`}
								onClick={async () => {
									await haptic("light");
									onSelectAccent?.(c);
								}}
							>
								{c[0].toUpperCase() + c.slice(1)}
							</button>
						))}
					</div>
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
							style={{ backgroundColor: "var(--ios-green)" }}
						>
							<Vibrate size={16} />
						</span>
						<div>
							<div className="ios-setting-title">Haptic Feedback</div>
							<div className="ios-setting-desc">
								Enable or disable haptic feedback for button presses and
								notifications
							</div>
						</div>
					</div>

					<label className="ios-switch" aria-label="Haptic Feedback">
						<input
							type="checkbox"
							className="ios-switch__input"
							checked={hapticEnabled}
							onChange={handleHapticToggle}
						/>
						<span className="ios-switch__track" />
					</label>
				</div>
			</div>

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

			<div className="ios-section-label">About</div>
			<div className="ios-group">
				<div className="ios-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-blue)" }}
						>
							<Smartphone size={16} />
						</span>
						<span className="ios-setting-title">Application</span>
					</div>
					<span className="ios-calc-sub tabular" style={{ marginTop: 0 }}>
						Ledger HIG (React + Capacitor)
					</span>
				</div>

				<div className="ios-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-purple)" }}
						>
							<Users size={16} />
						</span>
						<span className="ios-setting-title">Saved Customers</span>
					</div>
					<span className="ios-calc-sub tabular" style={{ marginTop: 0 }}>
						{customersCount}
					</span>
				</div>

				<div className="ios-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-teal)" }}
						>
							<CalculatorIcon size={16} />
						</span>
						<span className="ios-setting-title">Calculation Entries</span>
					</div>
					<span className="ios-calc-sub tabular" style={{ marginTop: 0 }}>
						{entriesCount}
					</span>
				</div>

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
							style={{ backgroundColor: "var(--ios-orange)" }}
						>
							<Sigma size={16} />
						</span>
						<div className="ios-setting-title">Calculation Formula</div>
					</div>
					<div className="ios-setting-desc tabular">
						(Morning + Evening − Commission %) − ((Morning Win + Evening
						Win) × gameX), rounded to the nearest 100.
					</div>
				</div>
			</div>

			<div className="ios-section-label">Privacy and Policy</div>
			<div className="ios-group">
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
							style={{ backgroundColor: "var(--ios-blue)" }}
						>
							<HardDrive size={16} />
						</span>
						<div className="ios-setting-title">Local Storage Only</div>
					</div>
					<div className="ios-setting-desc">
						All customer profiles, calculation entries, and appearance
						preferences are stored locally on your device. No data is
						uploaded to an external server.
					</div>
				</div>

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
							<History size={16} />
						</span>
						<div className="ios-setting-title">
							Data Control &amp; Edit History
						</div>
					</div>
					<div className="ios-setting-desc">
						Editing a past calculation preserves its original date and
						records an &quot;Edit&quot; badge with an &quot;Edit at&quot;
						timestamp.
					</div>
				</div>
			</div>

			<div className="ios-section-label">Danger Zone</div>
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
							style={{ backgroundColor: "var(--ios-red)" }}
						>
							<AlertTriangle size={16} />
						</span>
						<div>
							<div
								className="ios-setting-title"
								style={{ color: "var(--ios-red)" }}
							>
								Delete All Calculation Entries
							</div>
							<div className="ios-setting-desc">
								All calculation entries will be permanently deleted.
							</div>
						</div>
					</div>
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--danger"
						onClick={async () => {
							await haptic("warning");
							setDangerModal("entries");
						}}
					>
						<Trash2 size={15} />
						<span>Delete All</span>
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
							style={{ backgroundColor: "var(--ios-red)" }}
						>
							<Users size={16} />
						</span>
						<div>
							<div
								className="ios-setting-title"
								style={{ color: "var(--ios-red)" }}
							>
								Delete All Customer
							</div>
							<div className="ios-setting-desc">
								All customer records will be permanently deleted.
							</div>
						</div>
					</div>
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--danger"
						onClick={async () => {
							await haptic("warning");
							setDangerModal("customers");
						}}
					>
						<Trash2 size={15} />
						<span>Delete All</span>
					</button>
				</div>
			</div>

			<HardConfirmModal
				open={dangerModal === "entries"}
				modalKey="entries-modal"
				title="Delete All Calculation Entries?"
				description="This action cannot be undone. All calculation entries will be permanently deleted."
				confirmWord="DELETE"
				onClose={() => setDangerModal(null)}
				onConfirm={async () => {
					await onDeleteAllCalculations?.();
					onToast?.("All calculation entries have been deleted.");
				}}
			/>

			<HardConfirmModal
				open={dangerModal === "customers"}
				modalKey="customers-modal"
				title="Delete All Customer?"
				description="This action cannot be undone. All customer records will be permanently deleted."
				confirmWord="DELETE"
				onClose={() => setDangerModal(null)}
				onConfirm={async () => {
					await onDeleteAllCustomers?.();
					onToast?.("All customers have been deleted.");
				}}
			/>
		</>
	);
}
