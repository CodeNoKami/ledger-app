import { useEffect, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import {
	CalculatorIcon,
	Smartphone,
	Users,
	Sigma,
	HardDrive,
	History,
	Sparkles,
	ChevronRight,
	RefreshCw,
	Download,
	X,
	SlidersHorizontal,
	CalendarDays,
	ShieldCheck,
	DatabaseBackup,
} from "lucide-react";
import { haptic } from "../../utils/haptics";

const GITHUB_OWNER = "CodeNoKami";
const GITHUB_REPO = "ledger-app";

const FALLBACK_VERSION =
	typeof globalThis !== "undefined" && globalThis.__APP_VERSION__
		? String(globalThis.__APP_VERSION__)
		: "1.0.0";

const WHATS_NEW_RELEASE = {
	date: "December 2026",
	items: [
		{
			icon: SlidersHorizontal,
			color: "var(--ios-blue)",
			title: "Fluid Draggable iOS Controls",
			desc: "Slide across the floating bottom bar, switches, and lock delay slider with smooth spring motion.",
		},
		{
			icon: CalendarDays,
			color: "var(--ios-orange)",
			title: "SET Holiday Calendar & Quick List",
			desc: "Pick holidays directly on the calendar or paste bulk D/M/YYYY dates in seconds.",
		},
		{
			icon: ShieldCheck,
			color: "var(--ios-purple)",
			title: "Biometric App Lock",
			desc: "Protect records with fingerprint/PIN authentication and customizable background delay.",
		},
		{
			icon: DatabaseBackup,
			color: "var(--ios-teal)",
			title: "Full JSON Backup & Restore",
			desc: "Export and restore customers and calculation entries locally anytime.",
		},
	],
};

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

export default function AboutPrivacySection({
	customersCount,
	entriesCount,
	onToast,
}) {
	const [whatsNewOpen, setWhatsNewOpen] = useState(false);
	const [checkingUpdate, setCheckingUpdate] = useState(false);
	const [statusNote, setStatusNote] = useState("");
	const [availableUpdate, setAvailableUpdate] = useState(null);
	const [versionInfo, setVersionInfo] = useState({
		version: FALLBACK_VERSION,
		build: "",
	});

	const notify = useCallback(
		(msg) => {
			setStatusNote(msg);
			onToast?.(msg);
		},
		[onToast],
	);

	useEffect(() => {
		let cancelled = false;

		const loadVersion = async () => {
			if (!Capacitor.isNativePlatform()) return;

			try {
				const info = await CapacitorApp.getInfo();
				if (!cancelled && info) {
					setVersionInfo({
						version: info.version || FALLBACK_VERSION,
						build: info.build ? String(info.build) : "",
					});
				}
			} catch (error) {
				console.error("Failed to load app version:", error);
			}
		};

		loadVersion();

		return () => {
			cancelled = true;
		};
	}, []);

	const formattedVersion = versionInfo.build
		? `v${versionInfo.version} (${versionInfo.build})`
		: `v${versionInfo.version}`;

	const handleCheckForUpdates = async () => {
		if (checkingUpdate) return;
		await haptic("selection");

		if (
			!GITHUB_OWNER ||
			!GITHUB_REPO ||
			GITHUB_OWNER === "YOUR_GITHUB_USERNAME" ||
			GITHUB_REPO === "YOUR_REPO_NAME"
		) {
			notify("Configure GitHub owner and repo first");
			return;
		}

		setCheckingUpdate(true);
		setStatusNote("");

		try {
			let currentVersion = versionInfo.version || FALLBACK_VERSION;
			if (Capacitor.isNativePlatform()) {
				const info = await CapacitorApp.getInfo();
				if (info?.version) {
					currentVersion = String(info.version);
					setVersionInfo({
						version: currentVersion,
						build: info.build ? String(info.build) : versionInfo.build,
					});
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

			if (!res.ok) {
				notify("Could not reach GitHub Releases");
				return;
			}

			const data = await res.json();
			const latestVersion = normalizeVersion(data?.tag_name || "");
			if (!latestVersion) {
				notify("No valid release version found");
				return;
			}

			if (compareSemver(latestVersion, currentVersion) <= 0) {
				notify(`Up to date (v${currentVersion})`);
				return;
			}

			const apkAsset = Array.isArray(data.assets)
				? data.assets.find((asset) =>
						String(asset?.name || "")
							.toLowerCase()
							.endsWith(".apk"),
				  )
				: null;

			setAvailableUpdate({
				currentVersion,
				latestVersion,
				downloadUrl: apkAsset?.browser_download_url || data.html_url,
			});
		} catch {
			notify("Check failed — offline or network error");
		} finally {
			setCheckingUpdate(false);
		}
	};

	const handleOpenWhatsNew = async () => {
		await haptic("light");
		setWhatsNewOpen(true);
	};

	const handleCloseWhatsNew = async () => {
		await haptic("light");
		setWhatsNewOpen(false);
	};

	const handleCancelUpdate = async () => {
		await haptic("light");
		setAvailableUpdate(null);
	};

	const handleConfirmUpdate = async () => {
		await haptic("medium");
		if (!availableUpdate?.downloadUrl) return;
		window.open(availableUpdate.downloadUrl, "_blank", "noopener,noreferrer");
		setAvailableUpdate(null);
	};

	useEffect(() => {
		if (!whatsNewOpen && !availableUpdate) return;
		const onKeyDown = (e) => {
			if (e.key === "Escape") {
				setWhatsNewOpen(false);
				setAvailableUpdate(null);
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [whatsNewOpen, availableUpdate]);

	return (
		<>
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
							style={{ "--icon-bg": "var(--ios-blue)" }}
						>
							<Smartphone size={16} />
						</span>
						<span className="ios-setting-title">Application</span>
					</div>
					<span className="ios-calc-sub tabular" style={{ marginTop: 0 }}>
						Ledger HIG (React + Capacitor)
					</span>
				</div>

				<button
					type="button"
					className="ios-group-row ios-group-row--btn"
					onClick={handleOpenWhatsNew}
				>
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
						}}
					>
						<span
							className="ios-icon"
							style={{ "--icon-bg": "var(--ios-pink)" }}
						>
							<Sparkles size={16} />
						</span>
						<span className="ios-setting-title">What&apos;s New</span>
					</div>

					<div
						style={{
							display: "inline-flex",
							alignItems: "center",
							gap: "0.35rem",
						}}
					>
						<span className="about-version-badge tabular">
							{formattedVersion}
						</span>
						<ChevronRight size={16} className="about-row__chevron" />
					</div>
				</button>

				<button
					type="button"
					className="ios-group-row ios-group-row--btn"
					onClick={handleCheckForUpdates}
					disabled={checkingUpdate}
				>
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
							minWidth: 0,
						}}
					>
						<span
							className="ios-icon"
							style={{ "--icon-bg": "var(--ios-indigo)" }}
						>
							<RefreshCw
								size={16}
								style={
									checkingUpdate
										? { animation: "spin 0.9s linear infinite" }
										: undefined
								}
							/>
						</span>
						<div>
							<div className="ios-setting-title">
								{checkingUpdate ? "Checking..." : "Check for Updates"}
							</div>
							{statusNote && (
								<div className="ios-setting-desc tabular">
									{statusNote}
								</div>
							)}
						</div>
					</div>

					<ChevronRight size={16} className="about-row__chevron" />
				</button>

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
							style={{ "--icon-bg": "var(--ios-purple)" }}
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
							style={{ "--icon-bg": "var(--ios-teal)" }}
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
							style={{ "--icon-bg": "var(--ios-orange)" }}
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
							style={{ "--icon-bg": "var(--ios-blue)" }}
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
							style={{ "--icon-bg": "var(--ios-green)" }}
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

			{whatsNewOpen &&
				createPortal(
					<div
						className="about-modal-backdrop"
						role="dialog"
						aria-modal="true"
						aria-labelledby="whats-new-title"
						onClick={handleCloseWhatsNew}
					>
						<div
							className="about-modal-sheet"
							onClick={(e) => e.stopPropagation()}
						>
							<div className="about-modal-grabber" aria-hidden="true" />

							<div className="about-modal-header">
								<div>
									<h3
										id="whats-new-title"
										className="about-modal-title"
									>
										What&apos;s New
									</h3>
									<p className="about-modal-subtitle tabular">
										Ledger HIG • {formattedVersion} (
										{WHATS_NEW_RELEASE.date})
									</p>
								</div>

								<button
									type="button"
									className="about-modal-close"
									aria-label="Close"
									onClick={handleCloseWhatsNew}
								>
									<X size={16} />
								</button>
							</div>

							<div className="about-feature-list">
								{WHATS_NEW_RELEASE.items.map((item) => {
									const Icon = item.icon;
									return (
										<div
											key={item.title}
											className="about-feature-item"
										>
											<span
												className="ios-icon about-feature-item__icon"
												style={{ "--icon-bg": item.color }}
											>
												<Icon size={16} />
											</span>
											<div className="about-feature-item__text">
												<div className="ios-setting-title">
													{item.title}
												</div>
												<div className="ios-setting-desc">
													{item.desc}
												</div>
											</div>
										</div>
									);
								})}
							</div>

							<button
								type="button"
								className="ios-pill-btn ios-pill-btn--tint about-modal-done"
								onClick={handleCloseWhatsNew}
							>
								Done
							</button>
						</div>
					</div>,
					document.body,
				)}

			{availableUpdate &&
				createPortal(
					<div
						className="about-modal-backdrop"
						role="dialog"
						aria-modal="true"
						aria-labelledby="manual-update-title"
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
										<h3
											id="manual-update-title"
											className="about-modal-title"
										>
											Update Available
										</h3>
										<p className="about-modal-subtitle tabular">
											v{availableUpdate.currentVersion} → v
											{availableUpdate.latestVersion}
										</p>
									</div>
								</div>
							</div>

							<div className="about-modal-body">
								<div className="about-info-card">
									<div className="ios-setting-title">
										Release v{availableUpdate.latestVersion} is ready
									</div>
									<p className="about-info-card__desc">
										Download the new APK to update your app. Local
										records stay on your device, but exporting a JSON
										backup first is always recommended.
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
									onClick={handleCancelUpdate}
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
									onClick={handleConfirmUpdate}
								>
									<Download size={15} />
									Update
								</button>
							</div>
						</div>
					</div>,
					document.body,
				)}
		</>
	);
}
