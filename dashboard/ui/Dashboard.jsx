import { useEffect, useState } from "react";
import CalendarView from "../../src/components/CalendarView.jsx";
import { DAYS, slotLabel } from "../../src/lib/time.js";
import { PEOPLE, PERSON_COLORS } from "../../src/data/mock.js";
import { api, hhmm } from "./api.js";

const EVENT_TYPES = ["flight", "client_meeting", "internal_meeting", "one_on_one", "focus_block", "standup", "social", "other"];
const LEVELS = ["high", "medium", "low"];
const providerName = { google: "Google", outlook: "Outlook" };

/* ------------------------------ event editor ------------------------------ */
function EventEditor({ ev, calendars, rating, onDone }) {
  const [f, setF] = useState(() =>
    ev
      ? { title: ev.title, calendar: ev.calendar || "work", day: ev.day, start_time: hhmm(ev.start), end_time: hhmm(ev.end), attendees: ev.attendees.filter((a) => a !== "You"), notes: ev.notes || "" }
      : { title: "", calendar: "work", day: 0, start_time: "10:00", end_time: "11:00", attendees: [], notes: "" }
  );
  const [r, setR] = useState(rating || null);
  const [rDirty, setRDirty] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const rate = (k, v) => {
    setR((p) => ({ priority: "medium", flexibility: "medium", type: "other", ...(p || {}), [k]: v, reason: "Set in dashboard" }));
    setRDirty(true);
  };
  const toggle = (name) => set("attendees", f.attendees.includes(name) ? f.attendees.filter((a) => a !== name) : [...f.attendees, name]);

  async function save() {
    setBusy(true);
    setErr("");
    try {
      if (ev) await api.updateEvent(ev.id, { ...f, ...(rDirty && r ? { rating: r } : {}) });
      else await api.createEvent(f);
      onDone();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function del() {
    setBusy(true);
    try {
      await api.deleteEvent(ev.id);
      onDone(true);
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <section className="mg-card">
      <h2>{ev ? "Edit event" : "New event"}</h2>
      <div className="dm-form">
        <label>Title<input value={f.title} onChange={(e) => set("title", e.target.value)} /></label>
        <div className="dm-row2">
          <label>Calendar
            <select value={f.calendar} onChange={(e) => set("calendar", e.target.value)}>
              {calendars.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.account})</option>)}
            </select>
          </label>
          <label>Day
            <select value={f.day} onChange={(e) => set("day", Number(e.target.value))}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
          </label>
        </div>
        <div className="dm-row2">
          <label>Start<input type="time" step="900" value={f.start_time} onChange={(e) => set("start_time", e.target.value)} /></label>
          <label>End<input type="time" step="900" value={f.end_time} onChange={(e) => set("end_time", e.target.value)} /></label>
        </div>
        <fieldset>
          <legend>With</legend>
          {PEOPLE.map((p) => (
            <label key={p} className="dm-check"><input type="checkbox" checked={f.attendees.includes(p)} onChange={() => toggle(p)} />{p}</label>
          ))}
        </fieldset>
        <label>Context (Muse reads this; your calendar provider never stores it)
          <textarea rows={3} value={f.notes} placeholder="Agenda, background, what you need from it" onChange={(e) => set("notes", e.target.value)} />
        </label>
        {ev && (
          <fieldset>
            <legend>Rating {r ? "" : "(not rated yet)"}</legend>
            <div className="dm-row3">
              <label>Priority<select value={r ? r.priority : ""} onChange={(e) => rate("priority", e.target.value)}>{!r && <option value="">unrated</option>}{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label>
              <label>Flexibility<select value={r ? r.flexibility : ""} onChange={(e) => rate("flexibility", e.target.value)}>{!r && <option value="">unrated</option>}{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label>
              <label>Type<select value={r ? r.type : ""} onChange={(e) => rate("type", e.target.value)}>{!r && <option value="">unrated</option>}{EVENT_TYPES.map((l) => <option key={l}>{l}</option>)}</select></label>
            </div>
            {r && r.reason && <div className="mg-small">Why: {r.reason}</div>}
          </fieldset>
        )}
        {err && <p className="mg-err">{err}</p>}
        <div className="mg-row">
          <button className="mg-btn" disabled={busy || !f.title.trim()} onClick={save}>{ev ? "Save changes" : "Add event"}</button>
          <button className="mg-btn ghost" onClick={() => onDone()}>Cancel</button>
          {ev && <button className="mg-btn ghost dm-danger" disabled={busy} onClick={del}>Delete</button>}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ taught rules ------------------------------ */
function Rules({ facts, onChange }) {
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [person, setPerson] = useState({ name: "Jake", role: "", priority: "high", flexibility: "low" });
  const [buf, setBuf] = useState({ event_type: "flight", before: 60, after: 60, severity: "warning" });
  const [pref, setPref] = useState("");
  const add = async (fact) => {
    setErr("");
    try {
      await api.addFact(fact);
      setMsg("Saved, and your events were re-rated with it.");
      onChange();
    } catch (e) {
      setErr(e.message);
    }
  };
  return (
    <section className="mg-card">
      <h2>What I know</h2>
      <p className="mg-small">Every rule you've set. Muse can read these once you've connected it, so it never has to be told twice.</p>
      {facts.length === 0 && <p className="mg-empty">No rules yet.</p>}
      <ul className="mg-facts">
        {facts.map((f) => (
          <li key={f.id}>
            <div>
              <div className="mg-fact-sum">{f.summary}</div>
              <div className="mg-fact-meta">{f.interpreted_by && <span className={"db-by " + f.interpreted_by.split(":")[0]}>{f.interpreted_by === "form" ? "added with a form" : f.interpreted_by.startsWith("ollama") ? `read by ${f.interpreted_by.replace("ollama:", "Ollama ")}` : "built-in fixtures"}</span>} {f.type.replace("_", " ")}{f.priority ? `, priority ${f.priority}` : ""}{f.flexibility ? `, flexibility ${f.flexibility}` : ""}{f.buffer_before_min != null ? `, ${f.buffer_before_min}/${f.buffer_after_min} min` : ""}</div>
            </div>
            <button className="mg-x" aria-label={"Delete rule: " + f.summary} onClick={async () => { await api.deleteFact(f.id); onChange(); }}>×</button>
          </li>
        ))}
      </ul>

      <details className="dm-addrule">
        <summary>Or add a person rule with a form</summary>
        <div className="dm-form">
          <div className="dm-row2">
            <label>Who<select value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })}>{PEOPLE.map((p) => <option key={p}>{p}</option>)}</select></label>
            <label>Role (optional)<input value={person.role} placeholder="partner, friend…" onChange={(e) => setPerson({ ...person, role: e.target.value })} /></label>
          </div>
          <div className="dm-row2">
            <label>Priority<select value={person.priority} onChange={(e) => setPerson({ ...person, priority: e.target.value })}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label>
            <label>Flexibility<select value={person.flexibility} onChange={(e) => setPerson({ ...person, flexibility: e.target.value })}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label>
          </div>
          <button className="mg-btn small" onClick={() => {
            const role = person.role.trim();
            const summary = `${person.name} is ${role ? "a " + role : "a contact"}, ${person.priority} priority${person.flexibility === "high" ? ", meetings can move" : ""}`.slice(0, 140);
            add({ type: "person", summary, name: person.name, ...(role ? { attributes: { role } } : {}), priority: person.priority, flexibility: person.flexibility, source_text: `Added in dashboard: ${summary}` });
          }}>Save rule</button>
        </div>
      </details>

      <details className="dm-addrule">
        <summary>Add a buffer rule</summary>
        <div className="dm-form">
          <div className="dm-row3">
            <label>Around<select value={buf.event_type} onChange={(e) => setBuf({ ...buf, event_type: e.target.value })}>{EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label>Before (min)<input type="number" min="0" max="480" value={buf.before} onChange={(e) => setBuf({ ...buf, before: Number(e.target.value) })} /></label>
            <label>After (min)<input type="number" min="0" max="480" value={buf.after} onChange={(e) => setBuf({ ...buf, after: Number(e.target.value) })} /></label>
          </div>
          <label>If someone books inside it<select value={buf.severity} onChange={(e) => setBuf({ ...buf, severity: e.target.value })}><option value="warning">warn me</option><option value="hard">never offer that time</option></select></label>
          <button className="mg-btn small" onClick={() => {
            const summary = `${buf.event_type.replace("_", " ")} gets a ${buf.before}/${buf.after}-minute buffer (${buf.severity})`;
            add({ type: "buffer_rule", summary, trigger: { event_type: buf.event_type }, buffer_before_min: buf.before, buffer_after_min: buf.after, severity: buf.severity, source_text: `Added in dashboard: ${summary}` });
          }}>Save rule</button>
        </div>
      </details>

      <details className="dm-addrule">
        <summary>Add a preference</summary>
        <div className="dm-form">
          <label>In plain words<input value={pref} placeholder="Avoid meetings before 10am" onChange={(e) => setPref(e.target.value)} /></label>
          <button className="mg-btn small" disabled={pref.trim().length < 3} onClick={() => { add({ type: "preference", summary: pref.trim().slice(0, 140), rule: pref.trim().slice(0, 200), strength: "soft", source_text: pref.trim() }); setPref(""); }}>Save preference</button>
        </div>
      </details>

      {err && <p className="mg-err">{err}</p>}
      {msg && <p className="mg-msg">{msg}</p>}
    </section>
  );
}


/* ------------------------------ say a rule in plain English (the tool's own AI) ------------------------------ */
const RULE_PROMPTS = [
  "Jake is a partner, anything with him is high priority",
  "Josh is a team member who is my friend, anything with him can be rescheduled",
  "When you see a flight, add an hour buffer warning period",
  "I try to avoid meetings before 10am",
];

function Teach({ onChange, innerRef }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState("");
  const [ai, setAi] = useState(null);

  useEffect(() => {
    let live = true;
    const load = () => api.toolAI().then((r) => live && setAi(r.ollama)).catch(() => {});
    load();
    const t = setInterval(load, 8000);
    return () => { live = false; clearInterval(t); };
  }, []);

  async function submit(sentence) {
    const s = (sentence ?? text).trim();
    if (s.length < 3 || busy) return;
    setBusy(true);
    setErr("");
    setResult(null);
    try {
      const r = await api.interpretRule(s);
      setResult(r);
      setText("");
      onChange();
    } catch (e) {
      setErr(e.message + (e.data && e.data.note ? " " + e.data.note : ""));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mg-card db-teach" ref={innerRef}>
      <h2>Tell calendar-agent a rule</h2>
      <p className="mg-small">Say it in plain English. The tool's own AI turns it into a structured rule and re-rates your week.</p>
      <div className={"db-ai " + (ai ? (ai.available ? "on" : "off") : "")} aria-live="polite">
        {!ai ? "Checking for Ollama…" : ai.available ? `Interpreting with Ollama (${ai.model}), running locally` : `Ollama isn't running (${ai.reason}). Using the built-in fixtures instead.`}
      </div>
      <div className="dm-form">
        <textarea rows={2} value={text} placeholder="For example: Jake is a partner, anything with him is high priority" aria-label="A rule in plain English" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }} />
        <div className="mg-row">
          <button className="mg-btn" disabled={busy || text.trim().length < 3} onClick={() => submit()}>{busy ? "Working…" : "Set rule"}</button>
        </div>
      </div>
      <div className="mg-chips">
        {RULE_PROMPTS.map((p) => <button key={p} className="mg-chip" disabled={busy} onClick={() => submit(p)}>{p}</button>)}
      </div>
      {err && <p className="mg-err">{err}</p>}
      {result && (
        <div className="db-result">
          <p className="mg-msg">{result.confirmation}</p>
          <div className="mg-small">
            Read by {result.interpreter.kind === "ollama" ? <b>Ollama ({result.interpreter.model})</b> : <b>the built-in fixtures</b>}. Re-rated {result.re_rated} events.
            {result.interpreter.note && <span> {result.interpreter.note}</span>}
          </div>
          <details><summary>The rule it saved</summary><pre>{JSON.stringify(result.fact, null, 2)}</pre></details>
        </div>
      )}
    </section>
  );
}

/* ------------------------------ agents connected to this tool ------------------------------ */
function ConnectedAgents({ agents, onChange }) {
  const [err, setErr] = useState("");
  return (
    <section className="mg-card">
      <h2>Connected agents</h2>
      <p className="mg-small">Personal AI agents that can reach your calendar through this tool. You control each connection.</p>
      {agents.length === 0 && <p className="mg-empty">None connected. Sign in from an agent like Muse to connect one.</p>}
      {agents.map((a) => (
        <div key={a.id} className="db-agent">
          <div>
            <b>{a.name}</b> <span className="db-live">connected</span>
            <div className="mg-small">Since {new Date(a.connected_at).toLocaleTimeString()}. Can: see calendars and events, see your rules, check teammates' free/busy, propose meetings. Cannot: change your calendar.</div>
          </div>
          <button className="mg-btn small ghost dm-danger" onClick={async () => { setErr(""); try { await api.disconnectAgent(a.id); } catch (e) { setErr(e.message); } onChange(); }}>Disconnect</button>
        </div>
      ))}
      {err && <p className="mg-err">{err}</p>}
    </section>
  );
}

/* ------------------------------ proposals ------------------------------ */
function Proposals({ proposals, onChange, flash, innerRef }) {
  const [err, setErr] = useState("");
  const pending = proposals.filter((p) => p.status === "pending_approval");
  const past = proposals.filter((p) => p.status !== "pending_approval");
  const decide = async (fn, id) => {
    setErr("");
    try {
      await fn(id);
    } catch (e) {
      setErr(e.message);
    }
    onChange();
  };
  return (
    <section className={"mg-card" + (flash ? " dm-flash" : "")} ref={innerRef}>
      <h2>Proposals from Muse</h2>
      <p className="mg-small">Muse can only propose. Nothing changes until you approve here.</p>
      {pending.length === 0 && <p className="mg-empty">Nothing waiting for you.</p>}
      {pending.map((p) => (
        <div key={p.id} className="dm-proposal">
          <b>{p.title}</b>
          <div>{slotLabel(p.slot)}{p.attendees.length ? `, with ${p.attendees.join(", ")}` : ""}</div>
          {p.move && <div className="dm-move">Also moves {p.move.title}: {p.move.from.when} to {p.move.to.when}</div>}
          {p.warnings.length > 0 && <div className="mg-small">{p.warnings.join(". ")}</div>}
          <div className="mg-small">Why: {p.rationale}</div>
          <div className="mg-row">
            <button className="mg-btn small" onClick={() => decide(api.approve, p.id)}>Approve</button>
            <button className="mg-btn small ghost" onClick={() => decide(api.reject, p.id)}>Reject</button>
          </div>
        </div>
      ))}
      {err && <p className="mg-err">{err}</p>}
      {past.length > 0 && (
        <ul className="dm-past">
          {past.map((p) => <li key={p.id}>{p.title}, {slotLabel(p.slot)}: <b>{p.status.replace("_", " ")}</b></li>)}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------ main ------------------------------ */
export default function Dashboard({ state, selected, setSelected, onChange, overlay, setOverlay, flashProposals, proposalsRef, teachRef }) {
  const [hidden, setHidden] = useState({});
  const [creating, setCreating] = useState(false);
  const calendarColors = Object.fromEntries(state.calendars.map((c) => [c.id, c.color]));
  const visible = state.events.filter((e) => !hidden[e.calendar || "work"]);
  const selEvent = state.events.find((e) => e.id === selected);
  const closeEditor = (deleted) => {
    setCreating(false);
    if (deleted) setSelected(null);
    onChange();
  };
  const unrated = state.events.filter((e) => !state.analysis[e.id]).length;

  return (
    <div className="dm-dash">
      <div className="db-top">
        <Teach onChange={onChange} innerRef={teachRef} />
        <ConnectedAgents agents={state.agents || []} onChange={onChange} />
      </div>

      <section className="mg-card">
        <div className="dm-calbar-head">
          <h2>Your calendars, in one place</h2>
          <button className="mg-btn small" onClick={() => { setSelected(null); setCreating(true); }}>New event</button>
        </div>
        <div className="dm-cals">
          {state.calendars.map((c) => (
            <label key={c.id} className="dm-cal">
              <input type="checkbox" checked={!hidden[c.id]} onChange={() => setHidden({ ...hidden, [c.id]: !hidden[c.id] })} />
              <i style={{ background: c.color }} />
              <span>
                <b>{c.name}</b>, {providerName[c.provider]}
                <span className="mg-small"> {c.account}, {c.events} events</span>
              </span>
            </label>
          ))}
        </div>
        <div className="mg-overlays" role="group" aria-label="Show teammates' busy time">
          <span className="mg-small">Teammates' busy time (free/busy only)</span>
          {PEOPLE.map((p) => (
            <button key={p} className={"mg-pill" + (overlay[p] ? " on" : "")} style={overlay[p] ? { background: PERSON_COLORS[p], borderColor: PERSON_COLORS[p] } : { borderColor: PERSON_COLORS[p], color: PERSON_COLORS[p] }} onClick={() => setOverlay((o) => ({ ...o, [p]: !o[p] }))} aria-pressed={overlay[p]}>{p}</button>
          ))}
        </div>
      </section>

      <section className="mg-card mg-calcard">
        <div className="mg-legend">
          <span><i className="sw high" />High priority</span>
          <span><i className="sw med" />Medium</span>
          <span><i className="sw low" />Low</span>
          <span><i className="sw zone" />Buffer zone</span>
          <span>Left stripe = calendar</span>
          {unrated > 0 && <span>{unrated} unrated</span>}
        </div>
        <CalendarView events={visible} analysis={state.analysis} flags={state.flags} zones={state.zones} overlay={overlay} selected={selected} onSelect={(id) => { setCreating(false); setSelected(id); }} calendarColors={calendarColors} />
      </section>

      <div className="dm-two">
        <div className="dm-stack">
          {(creating || selEvent) ? (
            <EventEditor key={creating ? "new" : selEvent.id} ev={creating ? null : selEvent} calendars={state.calendars} rating={creating || !selEvent ? null : state.analysis[selEvent.id]} onDone={closeEditor} />
          ) : (
            <section className="mg-card">
              <h2>Event</h2>
              <p className="mg-empty">Click an event to edit it, add context, or change its rating. Or add a new one.</p>
            </section>
          )}
          <Proposals proposals={state.proposals} onChange={onChange} flash={flashProposals} innerRef={proposalsRef} />
        </div>
        <div className="dm-stack">
          <Rules facts={state.facts} onChange={onChange} />
          <section className="mg-card">
            <h2>Heads-up</h2>
            {state.issues.length === 0 && <p className="mg-empty">No overlaps, back-to-backs, or buffer problems.</p>}
            <ul className="mg-heads">{state.issues.map((h, i) => <li key={i} className={h.kind}>{h.text}</li>)}</ul>
          </section>
        </div>
      </div>

      <section className="mg-card">
        <h2>Activity</h2>
        <p className="mg-small">Everything that touched your calendar and who did it.</p>
        {state.audit.length === 0 && <p className="mg-empty">Nothing yet.</p>}
        <ul className="dm-activity">
          {state.audit.map((a, i) => (
            <li key={i}>
              <span className="mg-small">{new Date(a.at).toLocaleTimeString()}</span>
              <span className={"dm-actor " + (a.actor || "").split(" ")[0]}>{a.actor}</span>
              <code>{a.tool}</code>
              <span className="mg-small dm-args">{a.args && a.args.length > 70 ? a.args.slice(0, 70) + "…" : a.args}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
