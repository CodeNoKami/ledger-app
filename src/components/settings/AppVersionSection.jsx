import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";

const FALLBACK_VERSION =
	typeof globalThis !== "undefined" && globalThis.__APP_VERSION__
		? String(globalThis.__APP_VERSION__)
		: "1.0.0";

export default function AppVersionSection({ appName = "Ledger" }) {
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

	return (
		<>
			<div className="ios-section-label">App Information</div>
			<div className="ios-group">
				<div className="ios-group-row">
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
								App Version &amp; Build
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
