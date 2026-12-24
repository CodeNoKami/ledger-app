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

export default function DiagnosticsSection({ onToast }) {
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
				onToast?.("Developer Mode disabled");
				return;
			}
			await saveDeveloperMode(next);
			onToast?.("Developer Mode enabled");
		} catch (error) {
			console.error("Could not save developer diagnostics:", error);
			onToast?.("Could not save Developer Mode");
		}
	};

	const handleErudaConsoleChange = async (event) => {
		const next = event.target.checked;
		setErudaConsole(next);
		try {
			await haptic("light");
			await saveErudaConsole(next);
			onToast?.(
				next ? "Eruda Console enabled" : "Eruda Console disabled",
			);
		} catch (error) {
			setErudaConsole(getErudaConsole());
			console.error("Could not save Eruda Console setting:", error);
			onToast?.("Could not save Eruda Console setting");
		}
	};

	const handleCopyError = async () => {
		try {
			await copyDiagnosticError(lastError);
			onToast?.("Error details copied");
		} catch (error) {
			onToast?.(error.message || "Could not copy error");
		}
	};

	const handleClearError = () => {
		try {
			clearDiagnosticHistory();
			setLastError(null);
			setIsViewingError(false);
			onToast?.("Error log cleared");
		} catch (error) {
			onToast?.(error.message || "Could not clear error log");
		}
	};

	return (
		<>
			<div className="ios-section-label">Diagnostics</div>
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
								Developer Mode
							</div>
							<div className="ios-setting-desc">
								Automatically open detailed error logs when an
								application or database recovery error occurs
							</div>
						</div>
					</div>
					<IosSwitch
						checked={developerMode}
						onChange={handleDeveloperModeChange}
						ariaLabel="Developer Mode"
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
								Eruda Console
							</div>
							<div className="ios-setting-desc">
								Show the in-app developer console
							</div>
						</div>
					</div>
					<IosSwitch
						checked={erudaConsole}
						onChange={handleErudaConsoleChange}
						ariaLabel="Eruda Console"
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
								Last Error
							</div>
							<div className="ios-setting-desc">
								{lastError
									? `Captured ${new Date(
											lastError.timestamp,
									  ).toLocaleString()}`
									: "No errors have been captured"}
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
						<span>View / Copy Last Error</span>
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
							aria-label="Clear diagnostic error log"
							onClick={handleClearError}
						>
							<Trash2 size={15} aria-hidden="true" />
							<span>Clear</span>
						</button>
						<header className="ios-modal__head">
							<h2
								className="ios-modal__title"
								id="diagnostic-error-title"
							>
								Last Error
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
									: "No errors have been captured."}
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
								Copy Error
							</button>
							<button
								type="button"
								className="ios-modal__btn"
								onClick={() => setIsViewingError(false)}
							>
								Dismiss
							</button>
						</footer>
					</section>
				</div>
			)}
		</>
	);
}
