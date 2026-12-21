import { useEffect, useState } from "react";
import { Bug, Copy, FileText } from "lucide-react";
import IosSwitch from "../IosSwitch";
import { haptic } from "../../utils/haptics";
import {
	copyDiagnosticError,
	DEVELOPER_MODE_CHANGED_EVENT,
	DIAGNOSTICS_UPDATED_EVENT,
	getDeveloperMode,
	getLatestDiagnostic,
	saveDeveloperMode,
} from "../../utils/developerDiagnostics";

export default function DiagnosticsSection({ onToast }) {
	const [developerMode, setDeveloperMode] = useState(getDeveloperMode);
	const [lastError, setLastError] = useState(getLatestDiagnostic);
	const [isViewingError, setIsViewingError] = useState(false);

	useEffect(() => {
		const refreshMode = (event) =>
			setDeveloperMode(Boolean(event.detail));
		const refreshError = () => setLastError(getLatestDiagnostic());
		window.addEventListener(
			DEVELOPER_MODE_CHANGED_EVENT,
			refreshMode,
		);
		window.addEventListener(DIAGNOSTICS_UPDATED_EVENT, refreshError);
		return () => {
			window.removeEventListener(
				DEVELOPER_MODE_CHANGED_EVENT,
				refreshMode,
			);
			window.removeEventListener(
				DIAGNOSTICS_UPDATED_EVENT,
				refreshError,
			);
		};
	}, []);

	const handleDeveloperModeChange = async (event) => {
		const next = event.target.checked;
		try {
			await haptic("light");
			await saveDeveloperMode(next);
			onToast?.(
				next
					? "Developer Mode enabled"
					: "Developer Mode disabled",
			);
		} catch {
			onToast?.("Could not save Developer Mode");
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
									? `Captured ${new Date(lastError.timestamp).toLocaleString()}`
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
						className="ios-modal"
						role="dialog"
						aria-modal="true"
						aria-labelledby="diagnostic-error-title"
					>
						<header className="ios-modal__head">
							<h2
								className="ios-modal__title"
								id="diagnostic-error-title"
							>
								Last Error
							</h2>
							<button
								type="button"
								className="ios-modal__btn"
								onClick={() => setIsViewingError(false)}
							>
								Dismiss
							</button>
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
						</footer>
					</section>
				</div>
			)}
		</>
	);
}
