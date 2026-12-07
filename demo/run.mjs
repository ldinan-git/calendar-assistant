// npm run demo        starts everything and opens the browser
// npm run demo -- --no-open    starts without opening a browser
import { spawn } from "node:child_process";
import { startDemo } from "./server.js";

const port = Number(process.env.PORT || 8788);
let demo;
try {
  demo = await startDemo({ port });
} catch (e) {
  if (e && e.code === "EADDRINUSE") {
    console.error(`Port ${port} is already in use (is "npm run connector" or another demo running?). Try: PORT=8800 npm run demo`);
    process.exit(1);
  }
  throw e;
}

console.log(`\n  calendar-agent demo is running\n`);
console.log(`  Muse (start here):      ${demo.url}/`);
console.log(`  Calendar Agent tool:    ${demo.url}/dashboard.html   (Muse opens this for you)`);
console.log(`  MCP connector:          ${demo.url}/mcp   (Authorization: Bearer ${demo.apiKey})`);
const det = await demo.ollama.detect();
console.log(`\n  Rule interpretation in the tool: ${det.available ? `Ollama, model ${det.model}` : `built-in fixtures (Ollama not detected: ${det.reason})`}`);
console.log(`  Everything else is simulated: the calendars, Muse, and Muse's replies (a script, no key needed).`);
console.log(`  Ctrl+C to stop.\n`);

if (!process.argv.includes("--no-open")) {
  const url = `${demo.url}/`;
  const [cmd, args] = process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  try {
    spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => console.log(`  Could not open a browser. Open ${url} yourself.`)).unref();
  } catch {
    console.log(`  Could not open a browser. Open ${url} yourself.`);
  }
}

process.on("SIGINT", async () => {
  await demo.close();
  process.exit(0);
});
