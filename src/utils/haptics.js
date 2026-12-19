import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

const HAPTIC_KEY = "ledger_haptic_enabled";

export function getHapticSetting() {
	try {
		const raw = localStorage.getItem(HAPTIC_KEY);
		return raw === null ? true : raw === "true";
	} catch {
		return true;
	}
}

export function saveHapticSetting(enabled) {
	try {
		localStorage.setItem(HAPTIC_KEY, String(Boolean(enabled)));
	} catch (error) {
		throw new Error("Could not save haptic setting", { cause: error });
	}
}

export async function haptic(mode = "light") {
	if (!getHapticSetting()) return;
	if (!Capacitor.isNativePlatform()) return;

	try {
		if (mode === "success") {
			await Haptics.notification({ type: NotificationType.Success });
		} else if (mode === "warning") {
			await Haptics.notification({ type: NotificationType.Warning });
		} else if (mode === "error") {
			await Haptics.notification({ type: NotificationType.Error });
		} else if (mode === "medium") {
			await Haptics.impact({ style: ImpactStyle.Medium });
		} else {
			await Haptics.impact({ style: ImpactStyle.Light });
		}
	} catch {
		// Ignore unsupported device errors
	}
}
