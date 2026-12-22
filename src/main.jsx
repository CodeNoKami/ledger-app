import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./custom-controls.css";
import App from "./App.jsx";
import OtaReadinessSignal from "./components/OtaReadinessSignal";
import { captureDiagnosticError } from "./utils/developerDiagnostics";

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
    <OtaReadinessSignal />
  </StrictMode>,
);
