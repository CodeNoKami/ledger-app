import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import "./index.css";
import "./custom-controls.css";
import App from "./App.jsx";
import {
	captureDiagnosticError,
	getDeveloperMode,
} from "./utils/developerDiagnostics";
import { notifyOtaAppReady } from "./services/otaUpdate.js";

if (Capacitor.isNativePlatform()) {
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
}

window.addEventListener("error", (event) => {
	captureDiagnosticError(event.error, {
		source: "runtime",
		code: "UNHANDLED_ERROR",
		stage: "runtime",
	});
});
window.addEventListener("unhandledrejection", (event) => {
	captureDiagnosticError(event.reason, {
		source: "runtime",
		code: "UNHANDLED_REJECTION",
		stage: "runtime",
	});
});

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
