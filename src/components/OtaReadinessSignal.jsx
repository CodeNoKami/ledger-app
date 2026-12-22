import { useLayoutEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import {
	captureDiagnosticError,
	getDeveloperMode,
} from "../utils/developerDiagnostics";
import { notifyOtaAppReady } from "../services/otaUpdate.js";

export default function OtaReadinessSignal() {
	const notifiedRef = useRef(false);

	useLayoutEffect(() => {
		if (!Capacitor.isNativePlatform() || notifiedRef.current) return;
		notifiedRef.current = true;
		notifyOtaAppReady().catch((error) => {
			captureDiagnosticError(error, {
				source: "runtime",
				code: "OTA_APP_READY_FAILED",
				stage: "startup",
			});
			if (getDeveloperMode()) {
				console.error("Failed to confirm OTA bundle readiness:", error);
			}
		});
	}, []);

	return null;
}
