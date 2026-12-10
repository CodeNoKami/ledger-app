import { Capacitor } from "@capacitor/core";
import { StatusBar, Style } from "@capacitor/status-bar";

export async function syncStatusBar({ theme = "dark" }) {
	const isDark = theme === "dark";

	// Web / fallback top inset
	document.documentElement.style.setProperty(
		"--safe-top",
		Capacitor.isNativePlatform() ? "2.5rem" : "0px",
	);

	if (!Capacitor.isNativePlatform()) return;

	try {
		await StatusBar.setOverlaysWebView({ overlay: true });
		await StatusBar.setStyle({
			style: isDark ? Style.Dark : Style.Light,
		});
		if (Capacitor.getPlatform() === "android") {
			await StatusBar.setBackgroundColor({ color: "#00000000" });
		}
	} catch (error) {
		console.error("StatusBar sync error:", error);
	}
}
