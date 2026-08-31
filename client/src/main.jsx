import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";

// Phase 14 — the React entry point.
// createRoot() mounts our <App /> into the #root div from index.html.
// StrictMode is a dev-only safety net that double-invokes render to
// surface side-effect bugs early (harmless in production).
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);