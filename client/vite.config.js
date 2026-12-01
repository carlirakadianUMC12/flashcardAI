import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Saat `npm run dev`, Vite melayani React di port 5173 dan meneruskan
 * semua permintaan /api ke server Express di port 4000.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:4000",
    },
  },
});
