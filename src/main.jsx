import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./custom-controls.css";
import App from "./App.jsx";

window.addEventListener("error", (e) => {
  document.body.innerHTML = `<pre style="color:#fff;background:#900;padding:16px;white-space:pre-wrap">${e.error?.stack || e.message}</pre>`;
});
window.addEventListener("unhandledrejection", (e) => {
  document.body.innerHTML = `<pre style="color:#fff;background:#900;padding:16px;white-space:pre-wrap">${e.reason?.stack || e.reason}</pre>`;
});

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
