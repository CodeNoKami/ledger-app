import { useEffect, useState } from "react";
import { Bug, Copy, FileText, Terminal, Trash2 } from "lucide-react";
import IosSwitch from "../IosSwitch";
import { haptic } from "../../utils/haptics";
import { useOverlayStack } from "../../utils/overlayStack";
import {
	copyDiagnosticError,
	clearDiagnosticHistory,
	DEVELOPER_MODE_CHANGED_EVENT,
	DIAGNOSTICS_UPDATED_EVENT,
	ERUDA_CONSOLE_CHANGED_EVENT,
	getDeveloperMode,
	getErudaConsole,
	getLatestDiagnostic,
	initializeDeveloperMode,
	saveDevOpsUnlocked,
	saveDeveloperMode,
	saveErudaConsole,
} from "../../utils/developerDiagnostics";
import { useI18n } from "../../i18n";

export default function DiagnosticsSection({ onToast }) {
	const { t } = useI18n();
	const [developerMode, setDeveloperMode] = useState(getDeveloperMode);
	const [erudaConsole, setErudaConsole] = useState(getErudaConsole);
	const [lastError, setLastError] = useState(getLatestDiagnostic);
	const [isViewingError, setIsViewingError] = useState(false);
	useOverlayStack(isViewingError, () => setIsViewingError(false));

	useEffect(() => {
		const refreshMode = (event) => setDeveloperMode(Boolean(event.detail));
		const refreshError = () => setLastError(getLatestDiagnostic());
		const refreshEruda = () => setErudaConsole(getErudaConsole());
		window.addEventListener(DEVELOPER_MODE_CHANGED_EVENT, refreshMode);
		window.addEventListener(DIAGNOSTICS_UPDATED_EVENT, refreshError);
		window.addEventListener(ERUDA_CONSOLE_CHANGED_EVENT, refreshEruda);
		initializeDeveloperMode().then(setDeveloperMode);
		return () => {
			window.removeEventListener(DEVELOPER_MODE_CHANGED_EVENT, refreshMode);
			window.removeEventListener(DIAGNOSTICS_UPDATED_EVENT, refreshError);
			window.removeEventListener(ERUDA_CONSOLE_CHANGED_EVENT, refreshEruda);
		};
	}, []);

	const handleDeveloperModeChange = async (event) => {
		const next = event.target.checked;
		try {
			await haptic("light");
			if (!next) {
				await Promise.all([
					saveDeveloperMode(false),
					saveDevOpsUnlocked(false),
					saveErudaConsole(false),
				]);
				onToast?.(t("diagnostics.developerDisabled"));
				return;
			}
			await saveDeveloperMode(next);
			onToast?.(t("diagnostics.developerEnabled"));
		} catch (error) {
			console.error("Could not save developer diagnostics:", error);
			onToast?.(t("diagnostics.developerSaveError"));
		}
	};

	const handleErudaConsoleChange = async (event) => {
		const next = event.target.checked;
		setErudaConsole(next);
		try {
			await haptic("light");
			await saveErudaConsole(next);
			onToast?.(
				t(next ? "diagnostics.erudaEnabled" : "diagnostics.erudaDisabled"),
			);
		} catch (error) {
			setErudaConsole(getErudaConsole());
			console.error("Could not save Eruda Console setting:", error);
			onToast?.(t("diagnostics.erudaSaveError"));
		}
	};

	const handleCopyError = async () => {
		try {
			await copyDiagnosticError(lastError);
			onToast?.(t("diagnostics.errorCopied"));
		} catch (error) {
			onToast?.(error.message || t("diagnostics.copyErrorFailed"));
		}
	};

	const handleClearError = () => {
		try {
			clearDiagnosticHistory();
			setLastError(null);
			setIsViewingError(false);
			onToast?.(t("diagnostics.errorCleared"));
		} catch (error) {
			onToast?.(error.message || t("diagnostics.clearErrorFailed"));
		}
	};

	return (
		<>
			<div className="ios-section-label">{t("diagnostics.section")}</div>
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
							style={{ backgroundColor: "var(--ios-orange)" }}
						>
							<Bug size={16} />
						</span>
						<div>
							<div
								className="ios-setting-title"
								data-setting-title="Developer Mode"
							>
								{t("diagnostics.developerMode")}
							</div>
							<div className="ios-setting-desc">
								{t("diagnostics.developerDescription")}
							</div>
						</div>
					</div>
					<IosSwitch
						checked={developerMode}
						onChange={handleDeveloperModeChange}
						ariaLabel={t("diagnostics.developerMode")}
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
							style={{ backgroundColor: "var(--ios-blue)" }}
						>
							<Terminal size={16} />
						</span>
						<div>
							<div
								className="ios-setting-title"
								data-setting-title="Eruda Console"
							>
								{t("diagnostics.eruda")}
							</div>
							<div className="ios-setting-desc">
								{t("diagnostics.erudaDescription")}
							</div>
						</div>
					</div>
					<IosSwitch
						checked={erudaConsole}
						onChange={handleErudaConsoleChange}
						ariaLabel={t("diagnostics.eruda")}
					/>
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
							style={{ backgroundColor: "var(--ios-blue)" }}
						>
							<FileText size={16} />
						</span>
						<div>
							<div
								className="ios-setting-title"
								data-setting-title="View / Copy Last Error"
							>
								{t("diagnostics.lastError")}
							</div>
							<div className="ios-setting-desc">
								{lastError
									? t("diagnostics.capturedAt", {
											date: new Date(lastError.timestamp).toLocaleString(),
										})
									: t("diagnostics.none")}
							</div>
						</div>
					</div>
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--tint"
						onClick={() => {
							setLastError(getLatestDiagnostic());
							setIsViewingError(true);
						}}
					>
						<FileText size={15} />
						<span>{t("diagnostics.viewCopyLastError")}</span>
					</button>
				</div>
			</div>

			{isViewingError && (
				<div
					className="ios-modal-backdrop is-open"
					role="presentation"
					onClick={(event) => {
						if (event.target === event.currentTarget) {
							setIsViewingError(false);
						}
					}}
				>
					<section
						className="ios-modal ios-modal--diagnostics"
						role="dialog"
						aria-modal="true"
						aria-labelledby="diagnostic-error-title"
					>
						<button
							type="button"
							className="ios-modal__floating-action"
							aria-label={t("diagnostics.clearLog")}
							onClick={handleClearError}
						>
							<Trash2 size={15} aria-hidden="true" />
							<span>{t("diagnostics.clear")}</span>
						</button>
						<header className="ios-modal__head">
							<h2
								className="ios-modal__title"
								id="diagnostic-error-title"
							>
								{t("diagnostics.lastError")}
							</h2>
						</header>
						<div className="ios-modal__body">
							<pre
								className="ios-preview-box"
								style={{
									maxHeight: "45vh",
									overflow: "auto",
									whiteSpace: "pre-wrap",
									overflowWrap: "anywhere",
								}}
							>
								{lastError
									? JSON.stringify(lastError, null, 2)
									: t("diagnostics.none")}
							</pre>
						</div>
						<footer className="ios-modal__foot">
							<button
								type="button"
								className="ios-modal__btn ios-modal__btn--primary"
								disabled={!lastError}
								onClick={handleCopyError}
							>
								<Copy size={15} />
								{t("diagnostics.copyError")}
							</button>
							<button
								type="button"
								className="ios-modal__btn"
								onClick={() => setIsViewingError(false)}
							>
								{t("diagnostics.dismiss")}
							</button>
						</footer>
					</section>
				</div>
			)}
		</>
	);
}
