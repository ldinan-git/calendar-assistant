// HTTP routes for the Muse chat. Everything under /api/muse.
export function registerMuseRoutes(app, muse) {
  app.get("/api/muse/messages", (_req, res) => res.json({ messages: muse.conv.messages, session: muse.info() }));

  app.post("/api/muse/chat", async (req, res) => {
    const message = (req.body || {}).message;
    if (typeof message !== "string" || !message.trim() || message.length > 500) return res.status(400).json({ error: "invalid", message: "Message must be 1 to 500 characters." });
    const reply = await muse.turn(message.trim());
    res.json({ message: reply, messages: muse.conv.messages, session: muse.info() });
  });

  // The browser hands Muse the one-time code that Calendar Agent's sign-in page produced.
  app.post("/api/muse/connect", async (req, res) => {
    const code = (req.body || {}).code;
    if (typeof code !== "string" || !code) return res.status(400).json({ error: "invalid", message: "Missing code." });
    const r = await muse.connect(code);
    res.status(r.ok ? 200 : 400).json({ ok: r.ok, message: r.message, messages: muse.conv.messages, session: muse.info() });
  });

  app.post("/api/muse/disconnect", async (_req, res) => {
    await muse.disconnect();
    res.json({ ok: true, messages: muse.conv.messages, session: muse.info() });
  });

  app.post("/api/muse/reset", async (_req, res) => {
    await muse.reset();
    res.json({ ok: true });
  });
}
