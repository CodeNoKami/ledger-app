import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { Download, Sparkles } from "lucide-react";
import { haptic } from "../../utils/haptics";

const GITHUB_OWNER = "CodeNoKami";
const GITHUB_REPO = "ledger-app";
const FALLBACK_VERSION =
	typeof globalThis !== "undefined" && globalThis.__APP_VERSION__
		? String(globalThis.__APP_VERSION__)
		: "1.0.0";

const COOLDOWN_MS = 60 * 60 * 1000; // 1 hour
const LAST_CHECK_KEY = "ledger_github_update_checked_at";

function normalizeVersion(raw = "") {
	return String(raw).trim().replace(/^v/i, "").split("-")[0];
}

function compareSemver(a, b) {
	const pa = normalizeVersion(a)
		.split(".")
		.map((n) => parseInt(n, 10) || 0);
	const pb = normalizeVersion(b)
		.split(".")
		.map((n) => parseInt(n, 10) || 0);
	const len = Math.max(pa.length, pb.length, 3);

	for (let i = 0; i < len; i += 1) {
		const diff = (pa[i] || 0) - (pb[i] || 0);
		if (diff !== 0) return diff > 0 ? 1 : -1;
	}
	return 0;
}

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
			if (
				!GITHUB_OWNER ||
				!GITHUB_REPO ||
				GITHUB_OWNER === "YOUR_GITHUB_USERNAME" ||
				GITHUB_REPO === "YOUR_REPO_NAME"
			) {
				return;
			}

			try {
				const now = Date.now();
				const lastChecked = Number(
					localStorage.getItem(LAST_CHECK_KEY) || 0,
				);
				if (now - lastChecked < COOLDOWN_MS) {
					return;
				}
				localStorage.setItem(LAST_CHECK_KEY, String(now));

				let currentVersion = FALLBACK_VERSION;
				if (Capacitor.isNativePlatform()) {
					const info = await CapacitorApp.getInfo();
					if (info?.version) {
						currentVersion = String(info.version);
					}
				}

				const res = await fetch(
					`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
					{
						headers: {
							Accept: "application/vnd.github+json",
						},
					},
				);
				if (!res.ok) return;

				const data = await res.json();
				const latestVersion = normalizeVersion(data?.tag_name || "");
				if (!latestVersion) return;

				if (compareSemver(latestVersion, currentVersion) <= 0) {
					return;
				}

				const dismissedKey = `ledger_dismissed_update_${latestVersion}`;
				if (sessionStorage.getItem(dismissedKey) === "1") {
					return;
				}

				const apkAsset = Array.isArray(data.assets)
					? data.assets.find((asset) =>
							String(asset?.name || "")
								.toLowerCase()
								.endsWith(".apk"),
					  )
					: null;

				if (!cancelled) {
					setUpdateInfo({
						currentVersion,
						latestVersion,
						downloadUrl: apkAsset?.browser_download_url || data.html_url,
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

	if (!updateInfo) return null;

	return createPortal(
		<div
			className="about-modal-backdrop"
			role="dialog"
			aria-modal="true"
			aria-labelledby="update-prompt-title"
		>
			<div
				className="about-modal-sheet"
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
							style={{ "--icon-bg": "var(--ios-blue)" }}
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
					</div>
				</div>

				<div
					style={{
						display: "grid",
						gridTemplateColumns: "1fr 1fr",
						gap: "0.6rem",
						marginTop: "1.05rem",
					}}
				>
					<button
						type="button"
						className="ios-pill-btn about-modal-done"
						style={{ marginTop: 0 }}
						onClick={handleCancel}
					>
						Cancel
					</button>
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--tint about-modal-done"
						style={{
							marginTop: 0,
							display: "inline-flex",
							alignItems: "center",
							gap: "0.35rem",
						}}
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
