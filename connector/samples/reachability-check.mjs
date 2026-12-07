// Run this against any MCP URL BEFORE giving it to Muse. It does what Muse reportedly does on its cloud VM:
// connect over streamable HTTP with the official MCP SDK, then list the tools.
//   node connector/samples/reachability-check.mjs https://your-host.example/mcp YOUR_KEY
// If this fails from a machine that is not yours, Muse will fail too (localhost and stdio servers are unreachable from Meta's cloud).
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const [url, key] = process.argv.slice(2);
if (!url) {
  console.error("usage: node reachability-check.mjs <mcp-url> [bearer-key]");
  process.exit(2);
}
if (/^https?:\/\/(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(url)) {
  console.warn("WARNING: this is a local address. It works for this check but is NOT reachable from Muse's cloud.");
}
if (url.startsWith("http://") && !/localhost|127\./.test(url)) console.warn("WARNING: not HTTPS.");

const client = new Client({ name: "reachability-check", version: "1.0.0" });
try {
  await client.connect(new StreamableHTTPClientTransport(new URL(url), key ? { requestInit: { headers: { Authorization: `Bearer ${key}` } } } : undefined));
  const { tools } = await client.listTools();
  console.log(`OK: connected, ${tools.length} tools`);
  for (const t of tools) console.log(`  ${t.name.padEnd(26)} ${(t.annotations?.readOnlyHint ? "read-only" : "writes").padEnd(10)} ${t.description.slice(0, 70).replace(/\s+/g, " ")}...`);
  await client.close();
} catch (err) {
  console.error("FAILED:", err.message);
  process.exit(1);
}
