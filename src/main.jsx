import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./custom-controls.css";
import App from "./App.jsx";

function reportGlobalError(title, detail) {
	console.error(title, detail);
	let panel = document.getElementById("global-runtime-error");
	if (!panel) {
		panel = document.createElement("section");
		panel.id = "global-runtime-error";
		panel.setAttribute("role", "alert");
		panel.style.cssText =
			"position:fixed;inset:auto 12px 12px;z-index:10000;max-height:45vh;overflow:auto;padding:16px;border-radius:12px;background:#900;color:#fff;box-shadow:0 8px 32px #0008;font:14px monospace;white-space:pre-wrap";
		const close = document.createElement("button");
		close.type = "button";
		close.textContent = "Dismiss";
		close.style.cssText =
			"display:block;margin:0 0 8px auto;padding:6px 10px";
		close.addEventListener("click", () => panel.remove());
		panel.append(close);
		document.body.append(panel);
	}
	const message = document.createElement("pre");
	message.textContent = `${title}\n${detail}`;
	panel.append(message);
}

window.addEventListener("error", (event) => {
	reportGlobalError(
		"Unhandled application error",
		event.error?.stack || event.message || "Unknown error",
	);
});
window.addEventListener("unhandledrejection", (event) => {
	reportGlobalError(
		"Unhandled promise rejection",
		event.reason?.stack || String(event.reason),
	);
});

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
