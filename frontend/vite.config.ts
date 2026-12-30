import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // The browser sees one origin, so the login cookie works and CORS is not needed.
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
});
