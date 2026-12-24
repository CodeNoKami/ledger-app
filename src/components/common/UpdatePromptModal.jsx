import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Sparkles } from "lucide-react";
import { haptic } from "../../utils/haptics";
import { useOverlayStack } from "../../utils/overlayStack";
import {
	fetchLatestReleaseMeta,
	formatFileSize,
	getCurrentAppVersionInfo,
	isGitHubRepoConfigured,
	isReleaseNewer,
} from "../../utils/appUpdate";

const COOLDOWN_MS = 60 * 60 * 1000; // 1 hour
const LAST_CHECK_KEY = "ledger_github_update_checked_at";

export default function UpdatePromptModal({
	enabled = true,
	onVisibilityChange,
}) {
	const [updateInfo, setUpdateInfo] = useState(null);

	useEffect(() => {
		onVisibilityChange?.(Boolean(updateInfo));
	}, [updateInfo, onVisibilityChange]);

	useEffect(() => {
		if (!enabled) return;
		let cancelled = false;

		const checkForUpdate = async () => {
			if (!isGitHubRepoConfigured()) return;

			try {
				const now = Date.now();
				const lastChecked = Number(
					localStorage.getItem(LAST_CHECK_KEY) || 0,
				);
				if (now - lastChecked < COOLDOWN_MS) {
					return;
				}
				localStorage.setItem(LAST_CHECK_KEY, String(now));

				const { version: currentVersion, build: currentBuild } =
					await getCurrentAppVersionInfo();

				const release = await fetchLatestReleaseMeta();
				if (!isReleaseNewer(release, currentVersion, currentBuild)) {
					return;
				}

				const dismissedKey = `ledger_dismissed_update_${
					release.latestVersion
				}_${release.versionCode || 0}`;
				if (sessionStorage.getItem(dismissedKey) === "1") {
					return;
				}

				if (!cancelled) {
					setUpdateInfo({
						currentVersion,
						latestVersion: release.latestVersion,
						versionCode: release.versionCode,
						downloadUrl: release.downloadUrl,
						sha256: release.sha256,
						sizeBytes: release.sizeBytes,
						notes: release.notes,
						dismissedKey,
					});
				}
			} catch {
				// Offline သို့မဟုတ် network error ဖြစ်ရင် silent skip လုပ်ပါတယ်
			}
		};

		checkForUpdate();

		return () => {
			cancelled = true;
		};
	}, [enabled]);

	const handleCancel = async () => {
		await haptic("light");
		if (updateInfo?.dismissedKey) {
			sessionStorage.setItem(updateInfo.dismissedKey, "1");
		}
		setUpdateInfo(null);
	};

	const handleUpdate = async () => {
		await haptic("medium");
		if (!updateInfo?.downloadUrl) return;
		window.open(updateInfo.downloadUrl, "_blank", "noopener,noreferrer");
		setUpdateInfo(null);
	};
	useOverlayStack(Boolean(updateInfo), handleCancel);

	if (!updateInfo) return null;

	const sizeLabel = formatFileSize(updateInfo.sizeBytes);

	return createPortal(
		<div
			className="about-modal-backdrop ios-glass-backdrop"
			role="dialog"
			aria-modal="true"
			aria-labelledby="update-prompt-title"
		>
			<div
				className="about-modal-sheet ios-sheet-panel"
				onClick={(e) => e.stopPropagation()}
			>
				<div className="about-modal-grabber" aria-hidden="true" />

				<div className="about-modal-header">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.7rem",
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-blue)" }}
						>
							<Sparkles size={16} />
						</span>
						<div>
							<h3 id="update-prompt-title" className="about-modal-title">
								Update Available
							</h3>
							<p className="about-modal-subtitle tabular">
								v{updateInfo.currentVersion} → v
								{updateInfo.latestVersion}
								{sizeLabel ? ` · ${sizeLabel}` : ""}
							</p>
						</div>
					</div>
				</div>

				<div className="about-modal-body">
					<div className="about-info-card">
						<div className="ios-setting-title">
							Release v{updateInfo.latestVersion} is ready
						</div>
						<p className="about-info-card__desc">
							Download the new APK to update your app. Local records stay
							on your device, but exporting a JSON backup first is always
							recommended.
						</p>
						{updateInfo.notes && (
							<p
								className="about-info-card__desc"
								style={{ marginTop: "0.45rem", opacity: 0.85 }}
							>
								{updateInfo.notes}
							</p>
						)}
					</div>
				</div>

				<div className="ios-action-row ios-action-row--equal about-modal-actions">
					<button
						type="button"
						className="ios-pill-btn about-modal-done"
						onClick={handleCancel}
					>
						Cancel
					</button>
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--tint about-modal-done"
						onClick={handleUpdate}
					>
						<Download size={15} />
						Update
					</button>
				</div>
			</div>
		</div>,
		document.body,
	);
}
