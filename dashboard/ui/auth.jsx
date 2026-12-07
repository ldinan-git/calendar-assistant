import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { api } from "./api.js";
import "../../src/styles.css";
import "./dashboard.css";

// A SIMULATED sign-in and consent page, shown when a personal agent asks to connect. You type your password here, on the tool's own page;
// the agent only ever receives a one-time code. Not real OAuth: one demo account, no PKCE.
const SCOPES = [
  "See your calendars and events, including the context notes you add",
  "See the scheduling rules you set",
  "Check teammates' free/busy (never what they're doing)",
  "Propose meetings. You approve each one yourself; the agent can't change your calendar",
];

function AuthApp() {
  const client = new URLSearchParams(window.location.search).get("client") || "Muse (simulated)";
  const [email, setEmail] = useState("you@company.com");
  const [password, setPassword] = useState("demo");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const target = window.parent !== window ? window.parent : window.opener;
  const tell = (msg) => target && target.postMessage(msg, window.location.origin);

  async function allow() {
    setBusy(true);
    setErr("");
    try {
      const r = await api.authorize({ email, password, client });
      setDone(true);
      tell({ type: "calendar-agent-auth", code: r.code });
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="mg auth">
      <div className="auth-card">
        <h1>calendar-agent</h1>
        <h2><b>{client}</b> wants to connect</h2>
        <p className="mg-small">Sign in to your calendar-agent account to let it:</p>
        <ul className="auth-scopes">{SCOPES.map((s) => <li key={s}>{s}</li>)}</ul>
        {done ? (
          <p className="mg-msg">Signed in. Returning you to {client}…</p>
        ) : (
          <div className="dm-form">
            <label>Email<input value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
            <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></label>
            <p className="mg-small">Demo account: the values are prefilled.</p>
            {err && <p className="mg-err" role="alert">{err}</p>}
            <div className="mg-row">
              <button className="mg-btn" disabled={busy} onClick={allow}>Sign in and allow</button>
              <button className="mg-btn ghost" onClick={() => tell({ type: "calendar-agent-auth-cancel" })}>Cancel</button>
            </div>
          </div>
        )}
        <p className="mg-small auth-sim">Simulated sign-in for the demo. Not real OAuth.</p>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<AuthApp />);
