import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";

export async function shareLedgerText({ title = "Calculation Summary", text }) {
	if (!text) return { shared: false, reason: "empty" };

	if (Capacitor.isNativePlatform()) {
		await Share.share({
			title,
			text,
			dialogTitle: "Share Calculation",
		});
		return { shared: true, method: "capacitor" };
	}

	if (
		typeof navigator !== "undefined" &&
		typeof navigator.share === "function"
	) {
		await navigator.share({
			title,
			text,
		});
		return { shared: true, method: "web-share" };
	}

	if (
		typeof navigator !== "undefined" &&
		navigator.clipboard &&
		typeof navigator.clipboard.writeText === "function"
	) {
		await navigator.clipboard.writeText(text);
		return { shared: true, method: "clipboard" };
	}

	return { shared: false, reason: "unsupported" };
}
