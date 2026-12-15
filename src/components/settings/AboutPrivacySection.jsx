import { useEffect, useState } from "react";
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
	X,
	SlidersHorizontal,
	CalendarDays,
	ShieldCheck,
	DatabaseBackup,
} from "lucide-react";
import { haptic } from "../../utils/haptics";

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

export default function AboutPrivacySection({ customersCount, entriesCount }) {
	const [whatsNewOpen, setWhatsNewOpen] = useState(false);
	const [versionInfo, setVersionInfo] = useState({
		version: FALLBACK_VERSION,
		build: "",
	});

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

	const handleOpenWhatsNew = async () => {
		await haptic("light");
		setWhatsNewOpen(true);
	};

	const handleCloseWhatsNew = async () => {
		await haptic("light");
		setWhatsNewOpen(false);
	};

	useEffect(() => {
		if (!whatsNewOpen) return;
		const onKeyDown = (e) => {
			if (e.key === "Escape") setWhatsNewOpen(false);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [whatsNewOpen]);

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
							style={{ "--icon-bg": "var(--ios-indigo)" }}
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
		</>
	);
}
