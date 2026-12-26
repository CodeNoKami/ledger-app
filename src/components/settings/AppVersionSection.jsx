import { useEffect, useRef, useState } from "react";
import { Info } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { haptic } from "../../utils/haptics";
import {
	getDevOpsUnlocked,
	saveDevOpsUnlocked,
} from "../../utils/developerDiagnostics";
import { useI18n } from "../../i18n";

const FALLBACK_VERSION =
	typeof globalThis !== "undefined" && globalThis.__APP_VERSION__
		? String(globalThis.__APP_VERSION__)
		: "1.0.0";

export default function AppVersionSection({
	appName = "Ledger",
	devOpsUnlocked = getDevOpsUnlocked(),
	onToast,
}) {
	const { t } = useI18n();
	const [versionInfo, setVersionInfo] = useState({
		version: FALLBACK_VERSION,
		build: "",
	});
	const tapCountRef = useRef(0);
	const tapTimerRef = useRef(null);

	useEffect(
		() => () => {
			clearTimeout(tapTimerRef.current);
		},
		[],
	);

	const handleVersionRowTap = async () => {
		clearTimeout(tapTimerRef.current);
		if (devOpsUnlocked || getDevOpsUnlocked()) {
			tapCountRef.current = 0;
			tapTimerRef.current = null;
			onToast?.(t("appVersion.devAlreadyEnabled"));
			return;
		}

		tapCountRef.current += 1;
		if (tapCountRef.current === 7) {
			tapCountRef.current = 0;
			await haptic("medium");
			try {
				await saveDevOpsUnlocked(true);
				onToast?.(t("appVersion.devEnabled"));
			} catch (error) {
				console.error("Could not enable Dev Ops:", error);
				onToast?.(t("appVersion.devEnableFailed"));
			}
			return;
		}

		if (tapCountRef.current >= 4) {
			const remaining = 7 - tapCountRef.current;
			onToast?.(
				t("appVersion.devTapsRemaining", { count: remaining }),
			);
		}

		tapTimerRef.current = setTimeout(() => {
			tapCountRef.current = 0;
			tapTimerRef.current = null;
		}, 1800);
	};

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

	return (
		<>
			<div className="ios-section-label">{t("appVersion.section")}</div>
			<div className="ios-group">
				<div
					className="ios-group-row"
					role="button"
					tabIndex={0}
					onClick={handleVersionRowTap}
					onKeyDown={(event) => {
						if (event.key === "Enter" || event.key === " ") {
							event.preventDefault();
							handleVersionRowTap();
						}
					}}
				>
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.75rem",
							minWidth: 0,
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-accent)" }}
						>
							<Info size={17} strokeWidth={2.2} />
						</span>
						<div>
							<div
								className="ios-setting-title"
								data-setting-title="App Version & Build"
							>
								{appName}
							</div>
							<div className="ios-setting-desc">
								{t("appVersion.label")}
							</div>
						</div>
					</div>

					<span
						className="ios-calc-sub tabular"
						style={{
							marginTop: 0,
							fontSize: "0.88rem",
							fontWeight: 600,
							color: "var(--ios-label-2)",
						}}
					>
						{formattedVersion}
					</span>
				</div>
			</div>
		</>
	);
}
