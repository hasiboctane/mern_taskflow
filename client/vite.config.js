import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Vite config for the React frontend.
// - plugin-react enables JSX and React Fast Refresh (instant hot reload).
// - In production `npm run build` bundles everything for static hosts.
// Later (Phase 15 API integration) we'll add a dev proxy so the frontend
// can call the Express API on localhost:5000 without CORS friction.
export default defineConfig({
  plugins: [react()],
});