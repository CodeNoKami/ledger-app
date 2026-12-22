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
	restoreLedgerData,
} from "../../db/ledgerDb";
import ExportOptionsModal from "./ExportOptionsModal";
import HardConfirmModal from "./HardConfirmModal";
import IosSegmentedSlider from "../IosSegmentedSlider";
import IosSwitch from "../IosSwitch";
import LoadingIndicator from "../LoadingIndicator";
import { SETTINGS_RESTORED_EVENT } from "../../utils/settingsBackup";
import { getStoredGoogleAccount } from "../../utils/googleAuthDrive";
import { copyPlainText } from "../../utils/ledgerCalc";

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
	const fileInputRef = useRef(null);
	const settingsFileInputRef = useRef(null);
	const pendingForcePushRef = useRef(null);
	const pendingPullPreviewRef = useRef(null);

	const [biometricEnabled, setBiometricEnabled] = useState(() =>
		getBiometricSetting(),
	);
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
			throw new Error("Sign in with Google Drive first to sync");
		}

		const nextEmail =
			(typeof rawResult === "object" && rawResult?.email) ||
			driveEmail ||
			null;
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
				(typeof rawResult === "object" && rawResult?.imageUrl) ||
				prev.imageUrl,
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
			onToast?.("Connected to Google Drive");
		} catch (error) {
			console.error("Drive sign-in error:", error);
			await haptic("error");
			onToast?.(error?.message || "Google Drive sign-in failed");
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
			onToast?.("Signed out of Google Drive");
		} catch (error) {
			console.error("Drive sign-out error:", error);
			await haptic("error");
			onToast?.(error?.message || "Google Drive sign-out failed");
		} finally {
			setBusyAction(null);
		}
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

		try {
			saveBiometricSetting(next);
			setBiometricEnabled(next);
			onToast?.(next ? "Biometric Lock enabled" : "Biometric Lock disabled");
		} catch (error) {
			setBiometricEnabled(getBiometricSetting());
			onToast?.(error?.message || "Could not save biometric setting");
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
			onToast?.(`Lock delay set to ${matched ? matched.label : "10s"}`);
		} catch (error) {
			setGraceMs(getBiometricGraceMs());
			onToast?.(error?.message || "Could not save lock delay");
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
			onToast?.("Backup file is too large (max 25 MB)");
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
			onToast?.(error?.message || "Invalid backup file");
		} finally {
			setBusyAction(null);
		}
	};

	const handleCancelBackupImport = () => {
		setPendingBackupImport(null);
		onToast?.("Backup import cancelled");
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
				hasCustomers: parsed.hasCustomers,
				hasEntries: parsed.hasEntries,
				hasEntries3d: parsed.hasEntries3d,
				mode: "replace",
			});
			setPendingBackupImport(null);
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
			onToast?.("Settings file is too large (max 1 MB)");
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
			onToast?.(`Imported ${res.importedKeys.length} settings`);
		} catch (error) {
			console.error("Settings import error:", error);
			await haptic("error");
			onToast?.(error?.message || "Invalid settings file");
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
			const [latestCustomers, latestEntries, latest3dEntries] =
				await Promise.all([
					getCustomers({ includeDeleted: true }),
					getEntries({ includeDeleted: true }),
					get3dEntries({ includeDeleted: true }),
				]);

			const dataPayload = {
				customers: latestCustomers,
				entries: latestEntries,
				entries3d: latest3dEntries,
			};

			const res = await executeDrivePush(token, dataPayload, false);

			if (res?.status === "conflict") {
				pendingForcePushRef.current = { token, dataPayload };
				setConflictModal({
					message:
						res.message ||
						"Drive ပေါ်မှာ ပိုသစ်တဲ့ backup ရှိနေပါတယ်။ အရင် Pull (merge) လုပ်ပါ၊ သို့မဟုတ် Force Push နဲ့ ထပ်ရေးပါ။",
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
				onToast?.(
					res.settingsError?.message ||
						"Backup uploaded, but settings push failed",
				);
				return;
			}

			await haptic("success");
			onToast?.("Uploaded backup & settings to Google Drive");
		} catch (error) {
			console.error("Drive push error:", error);
			await haptic("error");
			onToast?.(error?.message || "Google Drive upload failed");
		} finally {
			setBusyAction(null);
		}
	};

	const handleCancelForcePush = () => {
		pendingForcePushRef.current = null;
		setConflictModal(null);
		onToast?.("Push cancelled — pull first to merge changes");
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
			message:
				result?.message ||
				"The Google Drive backup or delta was quarantined and was not applied.",
			file: result?.file || null,
		});
	};

	const handleCancelQuarantine = () => {
		pendingQuarantineRef.current = null;
		setQuarantineModal(null);
		onToast?.("Drive pull cancelled — local data was not changed");
	};

	const handleRebaselineFromQuarantine = async () => {
		const pending = pendingQuarantineRef.current;
		if (!pending || busyBackup) return;
		pendingQuarantineRef.current = null;
		setQuarantineModal(null);
		setBusyAction(BACKUP_ACTION.forcePush);
		try {
			const [latestCustomers, latestEntries, latest3dEntries] =
				await Promise.all([
					getCustomers({ includeDeleted: true }),
					getEntries({ includeDeleted: true }),
					get3dEntries({ includeDeleted: true }),
				]);
			const res = await executeDrivePush(
				pending.token,
				{
					customers: latestCustomers,
					entries: latestEntries,
					entries3d: latest3dEntries,
				},
				true,
			);
			if (res?.status === "conflict") {
				throw new Error(
					"Drive still reports a conflict during re-baseline",
				);
			}
			if (res?.status === "partial") {
				onToast?.(
					res.settingsError?.message ||
						"Local backup re-baselined, but settings push failed",
				);
				return;
			}
			if (
				pending.fileId &&
				typeof pending.fileName === "string" &&
				pending.fileName.startsWith("ledger_delta_v1_")
			) {
				const removed = await deleteRemoteFile(
					pending.token,
					pending.fileId,
				);
				if (!removed) {
					console.warn("Could not delete quarantined remote file");
				}
			}
			await haptic("success");
			onToast?.("Re-baselined: local full backup pushed to Google Drive");
		} catch (error) {
			console.error("Drive re-baseline error:", error);
			await haptic("error");
			onToast?.(error?.message || "Re-baseline failed");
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
					res.settingsError?.message ||
						"Backup force pushed, but settings push failed",
				);
				return;
			}
			await haptic("success");
			onToast?.("Force pushed backup & settings to Google Drive");
		} catch (error) {
			console.error("Drive force push error:", error);
			await haptic("error");
			onToast?.(error?.message || "Google Drive force push failed");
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
			onToast?.(
				"Google Drive changed while reviewing the pull. Please review again.",
			);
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
			onToast?.("Merged latest snapshot from Google Drive");
		} else if (
			backupRes.status === "stale" ||
			settingsRes.status === "stale"
		) {
			onToast?.("Drive snapshot is older than local data");
		} else {
			onToast?.("No Google Drive snapshot found");
		}

		return { status: "applied" };
	};

	const handleViewDriveSnapshot = async () => {
		if (busyBackup) return;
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
				onToast?.(result.code || "Drive snapshot requires a sync action");
				return;
			}
			if (result.status === "empty") {
				onToast?.("No Google Drive snapshot found");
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
			onToast?.(error?.message || "Could not view Google Drive snapshot");
		} finally {
			setBusyAction(null);
		}
	};

	const handleCopyDriveSnapshot = async () => {
		if (!driveSnapshotModal) return;
		try {
			await copyPlainText(driveSnapshotModal.json);
			await haptic("success");
			onToast?.("Snapshot JSON copied");
		} catch (error) {
			console.error("Drive snapshot copy error:", error);
			await haptic("error");
			onToast?.(error?.message || "Could not copy snapshot JSON");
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
						? preview.message ||
								"Drive base snapshot is missing. Re-baseline full push required."
						: preview.code || "Drive pull requires a sync action",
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
			onToast?.(error?.message || "Google Drive sync failed");
		} finally {
			setBusyAction(null);
		}
	};

	const handleCancelPullPreview = () => {
		pendingPullPreviewRef.current = null;
		setPullPreviewModal(null);
		onToast?.("Drive pull cancelled");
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
			onToast?.(error?.message || "Google Drive sync failed");
		} finally {
			setBusyAction(null);
		}
	};

	return (
		<>
			<div className="ios-section-label">Security &amp; Backup</div>
			<div className="ios-group" aria-busy={busyBackup}>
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
								<div
									className="ios-setting-title"
									data-setting-title="Biometric App Lock"
								>
									Biometric App Lock
								</div>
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
								<div
									className="ios-setting-title"
									data-setting-title="Lock After Background"
								>
									Lock After Background
								</div>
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
							<div
								className="ios-setting-title"
								data-setting-title="Export JSON Backup"
							>
								Export JSON Backup
							</div>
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
						{busyAction === BACKUP_ACTION.exportBackup ? (
							<LoadingIndicator label="Working" />
						) : (
							<Download size={14} />
						)}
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
							<div
								className="ios-setting-title"
								data-setting-title="Import JSON Backup"
							>
								Import JSON Backup
							</div>
							<div className="ios-setting-desc">
								Restore customers, 2D &amp; 3D entries from a JSON
								backup file
							</div>
						</div>
					</div>
					<button
						type="button"
						className="ios-pill-btn"
						disabled={busyBackup}
						onClick={handlePickBackupFile}
					>
						{busyAction === BACKUP_ACTION.importBackup ? (
							<LoadingIndicator label="Working" />
						) : (
							<Upload size={14} />
						)}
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
							<div
								className="ios-setting-title"
								data-setting-title="Export Settings"
							>
								Export Settings
							</div>
							<div className="ios-setting-desc">
								Save theme, accent, holidays, week marker &amp; lock
								prefs as settings.json
							</div>
						</div>
					</div>
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--tint"
						disabled={busyBackup}
						onClick={handleExportSettingsJson}
					>
						{busyAction === BACKUP_ACTION.exportSettings ? (
							<LoadingIndicator label="Working" />
						) : (
							<Download size={14} />
						)}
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
							<div
								className="ios-setting-title"
								data-setting-title="Import Settings"
							>
								Import Settings
							</div>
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
						{busyAction === BACKUP_ACTION.importSettings ? (
							<LoadingIndicator label="Working" />
						) : (
							<Upload size={14} />
						)}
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
							style={{
								backgroundColor: driveAccount.connected
									? "var(--ios-green)"
									: "var(--ios-pink)",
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
								className="ios-setting-title"
								data-setting-title="Google Drive Account"
							>
								Google Drive Account
							</div>
							<div className="ios-setting-desc">
								{driveAccount.connected
									? driveAccount.displayName
										? `Connected · ${driveAccount.displayName}${
												driveAccount.email
													? ` (${driveAccount.email})`
													: ""
										  }`
										: driveAccount.email
										? `Connected · ${driveAccount.email}`
										: "Connected · appDataFolder ready"
									: "Not signed in · Connect for 4–5 device sync"}
							</div>
						</div>
					</div>
					{driveAccount.connected ? (
						<button
							type="button"
							className="ios-pill-btn"
							disabled={busyBackup}
							onClick={handleSignOutDrive}
						>
							{busyAction === BACKUP_ACTION.signOut ? (
								<LoadingIndicator label="Working" />
							) : (
								<LogOut size={14} />
							)}
							<span>Sign Out</span>
						</button>
					) : (
						<button
							type="button"
							className="ios-pill-btn ios-pill-btn--tint"
							disabled={busyBackup}
							onClick={handleSignInDrive}
						>
							{busyAction === BACKUP_ACTION.signIn ? (
								<LoadingIndicator label="Working" />
							) : (
								<Cloud size={14} />
							)}
							<span>Sign In</span>
						</button>
					)}
				</div>

				{driveAccount.connected && (
					<>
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
									<Eye size={16} />
								</span>
								<div>
									<div
										className="ios-setting-title"
										data-setting-title="View Google Drive Snapshot"
									>
										View Google Drive Snapshot
									</div>
									<div className="ios-setting-desc">
										Read appDataFolder backup without applying it
									</div>
								</div>
							</div>
							<button
								type="button"
								className="ios-pill-btn"
								disabled={busyBackup}
								onClick={handleViewDriveSnapshot}
							>
								{busyAction === BACKUP_ACTION.viewSnapshot ? (
									<LoadingIndicator label="Working" />
								) : (
									<Eye size={14} />
								)}
								<span>View</span>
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
									style={{ backgroundColor: "var(--ios-indigo)" }}
								>
									<CloudUpload size={16} />
								</span>
								<div>
									<div
										className="ios-setting-title"
										data-setting-title="Push to Google Drive"
									>
										Push to Google Drive
									</div>
									<div className="ios-setting-desc tabular">
										{lastBackupSyncAt || lastSettingsSyncAt
											? `Backup: ${
													lastBackupSyncAt
														? new Date(
																lastBackupSyncAt,
														  ).toLocaleString()
														: "not synced"
											  } · Settings: ${
													lastSettingsSyncAt
														? new Date(
																lastSettingsSyncAt,
														  ).toLocaleString()
														: "not synced"
											  }`
											: "Upload latest backup & settings to appDataFolder"}
									</div>
								</div>
							</div>
							<button
								type="button"
								className="ios-pill-btn ios-pill-btn--tint"
								disabled={busyBackup}
								onClick={handlePushToDrive}
							>
								{busyAction === BACKUP_ACTION.push ? (
									<LoadingIndicator label="Working" />
								) : (
									<CloudUpload size={14} />
								)}
								<span>Push</span>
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
									style={{ backgroundColor: "var(--ios-green)" }}
								>
									<CloudDownload size={16} />
								</span>
								<div>
									<div
										className="ios-setting-title"
										data-setting-title="Pull from Google Drive"
									>
										Pull from Google Drive
									</div>
									<div className="ios-setting-desc">
										Merge newer backup &amp; settings (keeps local
										lock)
									</div>
								</div>
							</div>
							<button
								type="button"
								className="ios-pill-btn"
								disabled={busyBackup}
								onClick={handlePullFromDrive}
							>
								{busyAction === BACKUP_ACTION.pull ? (
									<LoadingIndicator label="Working" />
								) : (
									<CloudDownload size={14} />
								)}
								<span>Pull</span>
							</button>
						</div>
					</>
				)}
			</div>

			{pullPreviewModal && (
				<div
					role="dialog"
					aria-modal="true"
					aria-labelledby="drive-pull-preview-title"
					style={{
						position: "fixed",
						inset: 0,
						zIndex: 9999,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						padding: "1rem",
						backgroundColor: "rgba(0, 0, 0, 0.62)",
						backdropFilter: "blur(12px)",
					}}
				>
					<div
						className="ios-group"
						style={{
							width: "100%",
							maxWidth: "24rem",
							padding: "1.15rem",
							borderRadius: "1.1rem",
							border: "1px solid rgba(255, 255, 255, 0.14)",
							boxShadow: "0 20px 50px rgba(0, 0, 0, 0.45)",
						}}
					>
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: "0.6rem",
							}}
						>
							<span
								className="ios-icon"
								style={{ backgroundColor: "var(--ios-orange)" }}
							>
								<AlertTriangle size={16} />
							</span>
							<div>
								<div
									id="drive-pull-preview-title"
									className="ios-setting-title"
								>
									Review Drive Changes
								</div>
								<div className="ios-setting-desc">
									Destructive or divergent records were detected
								</div>
							</div>
						</div>

						<p
							className="ios-setting-desc"
							style={{ marginTop: "0.85rem", lineHeight: 1.45 }}
						>
							Review before merging. This pull includes{" "}
							{pullPreviewModal.destructive} deletion
							{pullPreviewModal.destructive === 1 ? "" : "s"} and{" "}
							{pullPreviewModal.divergent} divergent record
							{pullPreviewModal.divergent === 1 ? "" : "s"}.
						</p>

						<div
							style={{
								display: "flex",
								justifyContent: "flex-end",
								flexWrap: "wrap",
								gap: "0.6rem",
								minWidth: 0,
								marginTop: "1.1rem",
							}}
						>
							<button
								type="button"
								className="ios-pill-btn"
								disabled={busyBackup}
								onClick={handleCancelPullPreview}
							>
								Cancel
							</button>
							<button
								type="button"
								className="ios-pill-btn ios-pill-btn--tint"
								style={{
									backgroundColor: "var(--ios-orange)",
									color: "#fff",
								}}
								disabled={busyBackup}
								onClick={handleConfirmPullPreview}
							>
								<CloudDownload size={14} />
								<span>Merge Changes</span>
							</button>
						</div>
					</div>
				</div>
			)}

			{conflictModal && (
				<div
					role="dialog"
					aria-modal="true"
					aria-labelledby="drive-conflict-title"
					style={{
						position: "fixed",
						inset: 0,
						zIndex: 9999,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						padding: "1rem",
						backgroundColor: "rgba(0, 0, 0, 0.62)",
						backdropFilter: "blur(12px)",
					}}
				>
					<div
						className="ios-group drive-conflict-modal"
						style={{
							width: "100%",
							maxWidth: "24rem",
							minWidth: 0,
							boxSizing: "border-box",
							padding: "1.15rem",
							borderRadius: "1.1rem",
							border: "1px solid rgba(255, 255, 255, 0.14)",
							boxShadow: "0 20px 50px rgba(0, 0, 0, 0.45)",
						}}
					>
						<div
							style={{
								display: "flex",
								alignItems: "flex-start",
								justifyContent: "space-between",
								gap: "0.75rem",
							}}
						>
							<div
								style={{
									display: "flex",
									alignItems: "center",
									gap: "0.6rem",
								}}
							>
								<span
									className="ios-icon"
									style={{ backgroundColor: "var(--ios-orange)" }}
								>
									<AlertTriangle size={16} />
								</span>
								<div>
									<div
										id="drive-conflict-title"
										className="ios-setting-title"
									>
										Drive Sync Conflict
									</div>
									<div className="ios-setting-desc tabular">
										{conflictModal.remoteModifiedTime
											? `Remote: ${new Date(
													conflictModal.remoteModifiedTime,
											  ).toLocaleString()}`
											: "Newer backup detected on Drive"}
									</div>
								</div>
							</div>
							<button
								type="button"
								className="ios-pill-btn"
								onClick={handleCancelForcePush}
								aria-label="Close conflict dialog"
							>
								<X size={14} />
							</button>
						</div>

						<p
							className="ios-setting-desc"
							style={{ marginTop: "0.85rem", lineHeight: 1.45 }}
						>
							{conflictModal.message}
						</p>

						<div
							className="ios-setting-desc tabular"
							style={{ marginTop: "0.5rem", opacity: 0.85 }}
						>
							Local snapshot: {conflictModal.counts.customers} customers,{" "}
							{conflictModal.counts.entries} 2D &amp;{" "}
							{conflictModal.counts.entries3d} 3D records.
						</div>

						<div className="drive-conflict-actions">
							<button
								type="button"
								className="ios-pill-btn drive-conflict-action"
								disabled={busyBackup}
								onClick={handleCancelForcePush}
							>
								Cancel
							</button>
							<button
								type="button"
								className="ios-pill-btn drive-conflict-action"
								disabled={busyBackup}
								onClick={handlePullLatestPreview}
							>
								<CloudDownload size={14} />
								<span>Pull latest preview</span>
							</button>
							<button
								type="button"
								className="ios-pill-btn ios-pill-btn--tint drive-conflict-action"
								style={{
									backgroundColor: "var(--ios-orange)",
									color: "#fff",
								}}
								disabled={busyBackup}
								onClick={handleConfirmForcePush}
							>
								{busyAction === BACKUP_ACTION.forcePush ? (
									<LoadingIndicator label="Working" />
								) : (
									<CloudUpload size={14} />
								)}
								<span>Re-baseline full push</span>
							</button>
						</div>
					</div>
				</div>
			)}

			{quarantineModal && (
				<div
					role="dialog"
					aria-modal="true"
					aria-labelledby="drive-quarantine-title"
					style={{
						position: "fixed",
						inset: 0,
						zIndex: 9999,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						padding: "1rem",
						backgroundColor: "rgba(0, 0, 0, 0.62)",
						backdropFilter: "blur(12px)",
					}}
				>
					<div
						className="ios-group"
						style={{
							width: "100%",
							maxWidth: "24rem",
							padding: "1.15rem",
							borderRadius: "1.1rem",
							border: "1px solid rgba(255, 255, 255, 0.14)",
							boxShadow: "0 20px 50px rgba(0, 0, 0, 0.45)",
						}}
					>
						<div
							style={{
								display: "flex",
								alignItems: "flex-start",
								justifyContent: "space-between",
								gap: "0.75rem",
							}}
						>
							<div
								style={{
									display: "flex",
									alignItems: "center",
									gap: "0.6rem",
								}}
							>
								<span
									className="ios-icon"
									style={{ backgroundColor: "var(--ios-orange)" }}
								>
									<AlertTriangle size={16} />
								</span>
								<div>
									<div
										id="drive-quarantine-title"
										className="ios-setting-title"
									>
										Drive Backup Quarantined
									</div>
									<div className="ios-setting-desc tabular">
										{quarantineModal.code} / {quarantineModal.stage}
									</div>
								</div>
							</div>
							<button
								type="button"
								className="ios-pill-btn"
								onClick={handleCancelQuarantine}
								aria-label="Close quarantine dialog"
							>
								<X size={14} />
							</button>
						</div>

						<p
							className="ios-setting-desc"
							style={{ marginTop: "0.85rem", lineHeight: 1.45 }}
						>
							{quarantineModal.message} The file has been quarantined and
							will not be merged. Re-baselining pushes this device's full
							backup to Google Drive and overwrites the remote backup and
							settings; remote changes may be lost.
						</p>

						<p
							className="ios-setting-desc tabular"
							style={{ marginTop: "0.5rem", opacity: 0.85 }}
						>
							Quarantined file: {quarantineModal.file?.name || "unknown"}
						</p>

						<div
							style={{
								display: "flex",
								justifyContent: "flex-end",
								gap: "0.6rem",
								marginTop: "1.1rem",
							}}
						>
							<button
								type="button"
								className="ios-pill-btn"
								disabled={busyBackup}
								onClick={handleCancelQuarantine}
							>
								Cancel
							</button>
							<button
								type="button"
								className="ios-pill-btn ios-pill-btn--tint"
								style={{
									backgroundColor: "#b91c1c",
									color: "#fff",
								}}
								disabled={busyBackup}
								onClick={handleRebaselineFromQuarantine}
							>
								{busyAction === BACKUP_ACTION.forcePush ? (
									<LoadingIndicator label="Working" />
								) : (
									<CloudUpload size={14} />
								)}
								<span>Re-baseline full push</span>
							</button>
						</div>
					</div>
				</div>
			)}

			{driveSnapshotModal && (
				<div
					role="dialog"
					aria-modal="true"
					aria-labelledby="drive-snapshot-title"
					style={{
						position: "fixed",
						inset: 0,
						zIndex: 9999,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						padding: "1rem",
						backgroundColor: "rgba(0, 0, 0, 0.62)",
						backdropFilter: "blur(12px)",
					}}
				>
					<div
						className="ios-group"
						style={{
							width: "100%",
							maxWidth: "48rem",
							padding: "1.15rem",
							borderRadius: "1.1rem",
							border: "1px solid rgba(255, 255, 255, 0.14)",
							boxShadow: "0 20px 50px rgba(0, 0, 0, 0.45)",
						}}
					>
						<div
							style={{
								display: "flex",
								alignItems: "center",
								justifyContent: "space-between",
								gap: "0.75rem",
							}}
						>
							<div>
								<div
									id="drive-snapshot-title"
									className="ios-setting-title"
								>
									Google Drive Snapshot
								</div>
								<div className="ios-setting-desc tabular">
									Status: {driveSnapshotModal.status}
								</div>
							</div>
							<button
								type="button"
								className="ios-pill-btn"
								onClick={() => setDriveSnapshotModal(null)}
								aria-label="Close snapshot dialog"
							>
								<X size={14} />
							</button>
						</div>

						<pre
							className="drive-snapshot-json"
							aria-label="Google Drive snapshot JSON"
						>
							<code>
								{renderHighlightedJson(driveSnapshotModal.json)}
							</code>
						</pre>

						<div
							style={{
								display: "flex",
								justifyContent: "flex-end",
								gap: "0.5rem",
								marginTop: "0.85rem",
							}}
						>
							<button
								type="button"
								className="ios-pill-btn"
								onClick={handleCopyDriveSnapshot}
							>
								<Copy size={14} />
								Copy
							</button>
							<button
								type="button"
								className="ios-pill-btn ios-pill-btn--tint"
								onClick={() => setDriveSnapshotModal(null)}
							>
								Close
							</button>
						</div>
					</div>
				</div>
			)}

			<HardConfirmModal
				open={Boolean(pendingBackupImport)}
				modalKey={backupImportModalKey}
				title="Import JSON Backup?"
				description={
					pendingBackupImport
						? `This replaces current local data with ${pendingBackupImport.fileName} (${pendingBackupImport.parsed.customers.length} customers, ${pendingBackupImport.parsed.entries.length} 2D entries, ${pendingBackupImport.parsed.entries3d.length} 3D entries). Export or sync a backup first if you need to keep local data.`
						: "This replaces current local data with the selected backup."
				}
				confirmWord="RESTORE"
				confirmLabel="Restore Backup"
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
