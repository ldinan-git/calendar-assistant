import { useCallback, useEffect, useRef, useState } from "react";

// Muse (simulated). A chat, and nothing else, until you ask it to open the Calendar Agent tool.
// This page imports nothing from the rest of the project. It reaches the tool only through:
//   /api/muse/*   its own server
//   /auth.html    the tool's sign-in page, in a pop-up (the password is typed there, never here)
//   <url>         the dashboard address the connector's open_dashboard tool returns, shown in a pop-up

const STEPS = [
  { n: 1, title: "See where Muse runs out", note: "Muse isn't connected to anything yet.", prompts: ["What's on my calendar this week?", "When is Jake free on Thursday?", "Tell me about my Partner review", "Who are the important people in my schedule?", "Can you connect to the Calendar Agent tool?"] },
  { n: 2, title: "Sign in, then open the tool", note: "In the tool, type some rules, then close it.", prompts: ["Pull up the calendar assistant dashboard"] },
  { n: 3, title: "Back in Muse, with context", note: "Same questions as step 1, different answers.", prompts: ["What rules have I set in Calendar Agent?", "What do you know about Jake?", "When is Jake free on Thursday?", "Tell me about my Partner review", "Set up 45 minutes with Jake this week"] },
];

async function call(path, method = "GET", body) {
  const r = await fetch(path, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok && !data.messages) throw new Error(data.message || data.error || r.statusText);
  return data;
}

/** **bold**, *italic*, and "- " bullets. Nothing from the server is ever inserted as HTML. */
function Rich({ text }) {
  const inline = (line, key) =>
    line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean).map((p, i) =>
      p.startsWith("**") ? <strong key={key + i}>{p.slice(2, -2)}</strong> : p.startsWith("*") && p.length > 2 ? <em key={key + i}>{p.slice(1, -1)}</em> : <span key={key + i}>{p}</span>
    );
  const blocks = [];
  let list = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={"u" + blocks.length}>{list.map((l, i) => <li key={i}>{inline(l, "li" + i)}</li>)}</ul>);
    list = [];
  };
  text.split("\n").forEach((line, i) => {
    if (line.startsWith("- ")) list.push(line.slice(2));
    else {
      flush();
      if (line.trim()) blocks.push(<p key={"p" + i}>{inline(line, "p" + i)}</p>);
    }
  });
  flush();
  return <div className="mu-rich">{blocks}</div>;
}

function Steps({ steps }) {
  if (!steps || !steps.length) return null;
  return (
    <details className="mu-steps">
      <summary>Asked Calendar Agent {steps.length} time{steps.length === 1 ? "" : "s"}: {steps.map((s) => s.tool).join(", ")}</summary>
      <ol>
        {steps.map((s, i) => (
          <li key={i} className={s.is_error ? "err" : ""}>
            <code>{s.tool}</code> <span className="mu-dim">{s.ms} ms</span>
            <details><summary>arguments and result</summary><pre>{JSON.stringify(s.args, null, 2)}</pre><pre>{s.result}</pre></details>
          </li>
        ))}
      </ol>
    </details>
  );
}

export function Message({ m, connected, onSend, onSignIn, busy }) {
  if (m.role === "system") return <div className="mu-system">{m.text}</div>;
  if (m.role === "user") return <div className="mu-msg user"><div className="mu-bubble">{m.text}</div></div>;
  return (
    <div className="mu-msg muse">
      <div className="mu-avatar" aria-hidden="true">M</div>
      <div className="mu-col">
        <div className="mu-bubble">
          {m.auto && <div className="mu-auto">Muse checked back by itself</div>}
          <Rich text={m.text} />
          {m.signin && !connected && <button className="mu-btn primary" disabled={busy} onClick={onSignIn}>Sign in to Calendar Agent</button>}
          {m.options && (
            <div className="mu-opts">
              {m.options.map((o) => (
                <div key={o.n} className="mu-opt">
                  <b>{o.n}. {o.when}</b>
                  <div className="mu-dim">{o.headline}</div>
                  {o.reasoning && <p>{o.reasoning}</p>}
                  {o.tags.length > 0 && <div className="mu-tags">{o.tags.map((t) => <span key={t}>{t}</span>)}</div>}
                  <button className="mu-btn" disabled={busy} onClick={() => onSend(`Go with option ${o.n}`)}>Choose option {o.n}</button>
                </div>
              ))}
            </div>
          )}
          {m.card && (
            <div className="mu-card">
              <b>Proposal: {m.card.title}</b>
              <div>{m.card.when}</div>
              {m.card.move && <div className="mu-move">Also moves {m.card.move.title} to {m.card.move.to.when}</div>}
              <div className="mu-dim">Nothing is booked until you approve it in Calendar Agent.</div>
            </div>
          )}
          {m.actions && m.actions.length > 0 && (
            <div className="mu-actions">{m.actions.map((a) => <button key={a.label} className="mu-chip" disabled={busy} onClick={() => onSend(a.send)}>{a.label}</button>)}</div>
          )}
        </div>
        {m.note && <div className="mu-note">{m.note}</div>}
        <Steps steps={m.steps} />
      </div>
    </div>
  );
}

export default function MuseApp() {
  const [messages, setMessages] = useState([]);
  const [session, setSession] = useState({ connected: false, scopes: [] });
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [dash, setDash] = useState(null);
  const [used, setUsed] = useState({});
  const [error, setError] = useState("");
  const busyRef = useRef(false);
  const lastOpened = useRef(undefined); // undefined until the first load, so a page reload never re-opens an old dashboard
  const end = useRef(null);

  const apply = useCallback((msgs, sess) => {
    setMessages(msgs);
    if (sess) setSession(sess);
    const latest = [...msgs].reverse().find((m) => m.openDashboard);
    if (lastOpened.current === undefined) lastOpened.current = latest ? latest.id : null;
    else if (latest && latest.id !== lastOpened.current) {
      lastOpened.current = latest.id;
      const u = new URL(latest.openDashboard.url);
      setDash({ src: window.location.origin + u.pathname + u.hash, view: latest.openDashboard.view });
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const r = await call("/api/muse/messages");
      if (!busyRef.current) apply(r.messages, r.session);
      setError("");
    } catch {
      setError("Lost connection to the demo server. Is `npm run demo` still running?");
    }
  }, [apply]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 1500);
    return () => clearInterval(t);
  }, [refresh]);

  useEffect(() => { end.current && end.current.scrollIntoView({ block: "end" }); }, [messages.length, busy]);

  const send = useCallback(async (t) => {
    const s = t.trim();
    if (!s || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setUsed((u) => ({ ...u, [s]: true }));
    try {
      const r = await call("/api/muse/chat", "POST", { message: s });
      apply(r.messages, r.session);
    } catch (e) {
      setError(e.message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [apply]);

  // The tool's sign-in page hands the browser a one-time code. We pass it to Muse's server, which exchanges it for a token.
  useEffect(() => {
    const onMsg = async (e) => {
      if (e.origin !== window.location.origin || !e.data) return;
      if (e.data.type === "calendar-agent-auth-cancel") setAuthOpen(false);
      if (e.data.type === "calendar-agent-auth" && e.data.code) {
        setAuthOpen(false);
        busyRef.current = true;
        setBusy(true);
        try {
          const r = await call("/api/muse/connect", "POST", { code: e.data.code });
          apply(r.messages, r.session);
        } catch (err) {
          setError(err.message);
        } finally {
          busyRef.current = false;
          setBusy(false);
        }
      }
    };
    const onKey = (e) => { if (e.key === "Escape") { setAuthOpen(false); setDash(null); } };
    window.addEventListener("message", onMsg);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("message", onMsg); window.removeEventListener("keydown", onKey); };
  }, [apply]);

  const reset = async () => {
    await call("/api/reset", "POST"); // demo control: resets the calendar, the tool's rules and connections, and this chat
    lastOpened.current = null;
    setDash(null);
    setAuthOpen(false);
    setUsed({});
    setMessages([]);
    setSession({ connected: false, scopes: [] });
  };
  const disconnect = async () => { const r = await call("/api/muse/disconnect", "POST"); apply(r.messages, r.session); };
  const submit = () => { if (text.trim()) { send(text); setText(""); } };

  return (
    <div className="mu">
      <header className="mu-top">
        <div className="mu-brand">
          <div className="mu-logo" aria-hidden="true">M</div>
          <div>
            <h1>Muse <span className="mu-sim">simulated</span></h1>
            <p>A personal AI agent. Replies are scripted. No real Muse, no model, no key.</p>
          </div>
        </div>
        <div className="mu-top-right">
          <span className={"mu-conn " + (session.connected ? "on" : "")}><i />Calendar Agent: {session.connected ? "connected" : "not connected"}</span>
          {session.connected && <button className="mu-btn ghost" onClick={disconnect}>Disconnect</button>}
          <button className="mu-btn ghost" onClick={reset}>Reset demo</button>
        </div>
      </header>
      {error && <div className="mu-error" role="alert">{error}</div>}

      <div className="mu-shell">
        <section className="mu-chat" aria-label="Chat with Muse">
          <div className="mu-thread" role="log" aria-live="polite">
            {messages.length === 0 && (
              <div className="mu-empty">
                <h2>Hi, I'm Muse.</h2>
                <p>Ask me about your calendar. Use the demo script on the right to see where I run out, then connect me to the Calendar Agent tool.</p>
              </div>
            )}
            {messages.map((m) => <Message key={m.id} m={m} connected={session.connected} onSend={send} onSignIn={() => setAuthOpen(true)} busy={busy} />)}
            {busy && <div className="mu-typing">Muse is thinking…</div>}
            <div ref={end} />
          </div>
          <div className="mu-compose">
            <textarea rows={2} value={text} placeholder="Message Muse" aria-label="Message Muse" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }} />
            <button className="mu-btn primary" disabled={busy || !text.trim()} onClick={submit}>Send</button>
          </div>
        </section>

        <aside className="mu-script" aria-label="Demo script">
          <h2>Demo script</h2>
          {STEPS.map((s) => (
            <div key={s.n} className="mu-step">
              <div className="mu-step-head"><span>{s.n}</span><b>{s.title}</b></div>
              <p className="mu-dim">{s.note}</p>
              <div className="mu-prompts">
                {s.prompts.map((p) => (
                  <button key={p} className={"mu-prompt" + (used[p] ? " used" : "")} disabled={busy} onClick={() => send(p)}>{used[p] ? "✓ " : ""}{p}</button>
                ))}
              </div>
            </div>
          ))}
        </aside>
      </div>

      {authOpen && (
        <div className="mu-modal" role="dialog" aria-modal="true" aria-label="Sign in to Calendar Agent">
          <div className="mu-modal-card">
            <div className="mu-modal-head"><b>Calendar Agent sign-in</b><button className="mu-x" aria-label="Close" onClick={() => setAuthOpen(false)}>×</button></div>
            <iframe title="Calendar Agent sign-in" src="/auth.html?client=Muse%20(simulated)" />
          </div>
        </div>
      )}

      {dash && (
        <div className="mu-drawer-wrap">
          <div className="mu-backdrop" onClick={() => setDash(null)} />
          <aside className="mu-drawer" aria-label="Calendar Agent dashboard">
            <div className="mu-drawer-head">
              <b>calendar-agent</b>
              <span className="mu-dim">opened by Muse</span>
              <span className="mu-spacer" />
              <a className="mu-btn ghost" href={dash.src} target="_blank" rel="noreferrer">Open in a new tab</a>
              <button className="mu-btn primary" onClick={() => setDash(null)}>Close dashboard</button>
            </div>
            <iframe title="calendar-agent dashboard" src={dash.src} />
          </aside>
        </div>
      )}
    </div>
  );
}
