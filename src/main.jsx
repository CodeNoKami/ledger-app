import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/theme.css";
import "./index.css";
import "./custom-controls.css";
import "./styles/layout-primitives.css";
import "./styles/materials.css";
import App from "./App.jsx";
import OtaReadinessSignal from "./components/OtaReadinessSignal";
import { I18nProvider } from "./i18n";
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
    <I18nProvider>
      <App />
      <OtaReadinessSignal />
    </I18nProvider>
  </StrictMode>,
);
