// Composition: wires the three separate pieces into one process, one port.
//   connector/   the MCP server and the shared calendar store          (the tool's agent-facing door)
//   dashboard/   the tool's own API, AI (Ollama or fixtures) and sign-in (the tool's human-facing door)
//   muse/        the simulated personal agent                          (knows the tool only through HTTP)
// The only code that knows about all three is this file. Muse and the dashboard never import each other.
import { fileURLToPath } from "node:url";
import express from "express";
import { startServer } from "../connector/server.js";
import { registerDashboardApi } from "../dashboard/server/api.js";
import { createToolAI } from "../dashboard/server/ai.js";
import { createAuth } from "../dashboard/server/auth.js";
import { createOllama } from "../dashboard/server/ollama.js";
import { rateAll } from "../dashboard/server/ratings.js";
import { createMuse } from "../muse/server/agent.js";
import { registerMuseRoutes } from "../muse/server/routes.js";

// ui: false         no pages (tests)
//     true | "dev"  pages served by Vite running inside this process (what `npm run demo` uses)
//     "static"      pages served from the built `dist/` folder (what `npm run host` uses; no dev tooling at runtime)
export async function startDemo({ port = 8788, host = "127.0.0.1", apiKey = "demo-key-change-me", ui = true, staticDir, publicBaseUrl, allowedHosts, env = process.env } = {}) {
  let vite = null;
  let muse = null;
  const ollama = createOllama({ env });
  const ai = createToolAI({ ollama });
  const auth = createAuth({ onRevoked: () => muse && muse.onDisconnected() });

  const srv = await startServer({
    port,
    host,
    apiKey,
    publicBaseUrl,
    allowedHosts,
    profile: "demo",
    dashboardPath: "/dashboard.html",
    acceptToken: auth.acceptToken,
    extend: async ({ app, store, getLocalUrl }) => {
      rateAll(store); // the tool rates the week itself, with no rules yet
      // Muse reaches the tool over loopback even when the public address is something else (a hosted deploy)
      muse = createMuse({ getBaseUrl: getLocalUrl });
      auth.register(app);
      registerDashboardApi(app, store, {
        ai,
        ollama,
        auth,
        hooks: {
          onProposalDecided: (id) => muse.checkBack(id),
          onReset: () => muse.reset(),
        },
      });
      registerMuseRoutes(app, muse);
      if (ui === "static") {
        if (!staticDir) throw new Error('ui: "static" needs staticDir (the folder `npm run build` creates)');
        app.get("/", (_req, res) => res.redirect("/muse.html"));
        app.use(express.static(staticDir, { index: false }));
      } else if (ui) {
        app.get("/", (_req, res) => res.redirect("/muse.html"));
        // Vite runs inside this same server in middleware mode: nothing else to start, no proxy to configure.
        // Imported here, not at the top, so a hosted deploy never needs the dev tooling at runtime.
        const { createServer: createVite } = await import("vite");
        vite = await createVite({ root: fileURLToPath(new URL("../", import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false }, appType: "spa", logLevel: "warn" });
        app.use(vite.middlewares);
      }
    },
  });

  return {
    ...srv,
    muse,
    ollama,
    close: async () => {
      if (muse) await muse.close();
      // Vite 5's close() can stall if its dependency optimizer is mid-run; give it a bounded moment, then move on.
      if (vite) await Promise.race([vite.close().catch(() => {}), new Promise((r) => setTimeout(r, 2000))]);
      await srv.close();
    },
  };
}
