import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Netlify serves from the site root (base "/").
// For GitHub Pages (subpath /daily-checklist/) build with:
//   VITE_BASE=./ VITE_API_BASE=https://housekeeping-checkin-tt.netlify.app npm run build
export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE || "/",
  build: { outDir: "dist" },
});
