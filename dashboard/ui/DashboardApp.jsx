import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import Dashboard from "./Dashboard.jsx";

// The calendar-agent tool, as its own page. It works on its own at /dashboard.html. Muse opens it by asking the connector's
// open_dashboard tool, and the Muse page shows this same page in a pop-up. The tool never imports anything from Muse.
export default function DashboardApp() {
  const [state, setState] = useState(null);
  const [selected, setSelected] = useState(null);
  const [overlay, setOverlay] = useState({ Jake: false, Josh: false, Priya: false });
  const [error, setError] = useState("");
  const [flash, setFlash] = useState(false);
  const proposalsRef = useRef(null);
  const teachRef = useRef(null);

  const refresh = useCallback(async () => {
    try {
      setState(await api.state());
      setError("");
    } catch {
      setError("Lost connection to the server. Is `npm run demo` still running?");
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 1500);
    return () => clearInterval(t);
  }, [refresh]);

  // Muse can open the dashboard on a specific part: #proposals or #rules
  useEffect(() => {
    if (!state) return;
    const go = () => {
      const h = window.location.hash;
      if (h === "#proposals" && proposalsRef.current) {
        proposalsRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
        setFlash(true);
        setTimeout(() => setFlash(false), 1800);
      } else if (h === "#rules" && teachRef.current) {
        teachRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
        teachRef.current.classList.add("dm-flash");
        setTimeout(() => teachRef.current && teachRef.current.classList.remove("dm-flash"), 1800);
      }
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [!!state]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!state) return <div className="mg"><p className="dm-loading">{error || "Starting…"}</p></div>;
  const agents = state.agents || [];

  return (
    <div className="mg db">
      <header className="db-head">
        <div className="mg-brand">
          <h1>calendar-agent</h1>
          <p>Your calendar tool. Personal AI agents connect here, and you stay in control.</p>
        </div>
        <span className={"db-pill " + (agents.length ? "on" : "")}>{agents.length ? `${agents.map((a) => a.name).join(", ")} connected` : "No agent connected"}</span>
      </header>
      {error && <div className="dm-error" role="alert">{error}</div>}
      <Dashboard state={state} selected={selected} setSelected={setSelected} onChange={refresh} overlay={overlay} setOverlay={setOverlay} flashProposals={flash} proposalsRef={proposalsRef} teachRef={teachRef} />
    </div>
  );
}
