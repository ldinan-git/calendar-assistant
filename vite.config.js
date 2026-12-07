import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const page = (name) => fileURLToPath(new URL(name, import.meta.url));

// Four pages: the original app, the simulated Muse, the calendar-agent tool, and its sign-in page.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: page("index.html"),
        muse: page("muse.html"),
        dashboard: page("dashboard.html"),
        auth: page("auth.html"),
      },
    },
  },
});
