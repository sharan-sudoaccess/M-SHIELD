import { Review } from "./Review.tsx";
import { Intelligence } from "./Intelligence.tsx";
import { Security } from "./Security.tsx";
import { Assessment, Alerts, Targets } from "./Workflows.tsx";
import { states, sla } from "../../backend/sla.ts";
import { useState, useEffect, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  Radar,
  LayoutDashboard,
  Smartphone,
  Blocks,
  KeyRound,
  ScanSearch,
  ShieldAlert,
  UsersRound,
  ChartColumn,
  History,
  UserCog,
  LogOut,
  Sun,
  Moon,
  ChevronRight,
  Plus,
  Menu,
  Download,
  Upload,
  Search,
  RefreshCw,
  ArrowRight,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
} from "lucide-react";
import {
  api,
  date,
  types,
  levels,
  active,
  late,
  fields,
  formatDate,
  csv,
  download,
  enrich,
  type Row,
  type Data,
} from "./data.ts";
import { Overview, Badge, Trend } from "./Overview.tsx";
import { Editor, type EditorTarget } from "./Editor.tsx";
import "./style.css";
const nav = {
  overview: LayoutDashboard,
  incidents: ShieldAlert,
  findings: ScanSearch,
  intelligence: Radar,
  devices: Smartphone,
  apps: Blocks,
  permissions: KeyRound,
  analysts: UsersRound,
  reports: ChartColumn,
  activity: History,
  accounts: UserCog,
};
const names: Record<string, string> = {
  overview: "Overview",
  intelligence: "Intelligence",
  reports: "Reports",
  ...Object.fromEntries(Object.entries(types).map(([k, v]) => [k, v[0]])),
};
function Logo() {
  return (
    <div className="logo">
      <svg
        width="32"
        height="35"
        viewBox="0 0 32 35"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M2 6L16 1l14 5v12c0 7-7 12-14 16C9 30 2 25 2 18Z"
          fill="currentColor"
        />
        <path
          d="M9 21V11l7 7 7-7v10"
          stroke="#102321"
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeWidth="3.3"
        />
      </svg>
      <b>M-SHIELD</b>
    </div>
  );
}
function Login({ load }: { load: () => Promise<void> }) {
  const [err, error] = useState(""),
    [busy, pending] = useState(false);
  const [challenge, ask] = useState(false);
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    pending(true);
    error("");
    try {
      const result = await api(
        "login",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      if (result.mfaRequired) {
        ask(true);
        return;
      }
      await load();
    } catch (e) {
      error((e as Error).message);
    } finally {
      pending(false);
    }
  }
  return (
    <div className="login">
      <section>
        <Logo />
        <h1>Sign in</h1>
        <p>Manage mobile devices, findings and incidents.</p>
        <form onSubmit={login}>
          <label>
            Username
            <input name="username" autoComplete="username" required autoFocus />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
            />
          </label>
          {challenge && (
            <label>
              Authenticator or recovery code
              <input
                autoFocus
                name="code"
                required
                autoComplete="one-time-code"
                maxLength={32}
              />
            </label>
          )}
          {err && (
            <div role="alert" className="error">
              {err}
            </div>
          )}
          <button disabled={busy} className="primary">
            {busy ? "Signing in…" : "Sign in"}
            <ArrowRight size={17} />
          </button>
        </form>
      </section>
    </div>
  );
}
function Reports({
  d,
  go,
}: {
  d: Data;
  go: (page: string, filter: string) => void;
}) {
  const resolved = d.incidents.filter((x) => x.resolved_at);
  const hours = resolved.reduce(
    (a, x) =>
      a +
      (Date.parse(x.resolved_at.replace(" ", "T") + "Z") -
        Date.parse(x.created_at.replace(" ", "T") + "Z")) /
        3600000,
    0,
  );
  return (
    <div className="reports">
      <Targets d={d} go={go} />
      {d.user.role === "admin" && <Review />}
      <Trend rows={d.incidents} />
      <section className="panel">
        <h3>Mean time to resolution</h3>
        <h1>
          {resolved.length
            ? (hours / resolved.length).toFixed(1) + " hours"
            : "—"}
        </h1>
        <p>Across {resolved.length} resolved or closed incidents.</p>
        <button
          onClick={() =>
            download(
              "incidents.csv",
              csv(d.incidents, [
                ...types.incidents[4],
                "created_at",
                "resolved_at",
                "resolution",
              ]),
            )
          }
        >
          <Download size={15} /> Download report
        </button>
      </section>
      <section className="panel">
        <h3>Analyst workload</h3>
        {d.analysts.map((a) => (
          <p className="between" key={a.analyst_id}>
            {a.name}
            <b>{a.workload} active</b>
          </p>
        ))}
      </section>
      <section className="panel">
        <h3>Application risk</h3>
        {[...d.apps]
          .sort((a, b) => b.score - a.score)
          .map((a) => (
            <p className="between" key={a.app_id}>
              {a.app_name}
              <span>
                {a.risk} · {a.score}
              </span>
            </p>
          ))}
        <small>
          Review aid based on requested permissions and unresolved findings.
        </small>
      </section>
    </div>
  );
}
function App() {
  const [d, data] = useState<Data | null>(),
    [page, setPage] = useState("overview"),
    [target, editor] = useState<EditorTarget>(),
    [query, search] = useState(""),
    [filter, select] = useState(""),
    [index, paginate] = useState(0),
    [err, error] = useState(""),
    [notice, notify] = useState(""),
    [theme, toggle] = useState(localStorage.theme || "dark"),
    [show, menu] = useState(false),
    [compact, collapse] = useState(false);
  useEffect(() => {
    let day = date();
    const check = () => {
      const today = date();
      if (day === today) return;
      day = today;
      data((current) => {
        if (!current) return current;
        const updated = Object.assign({}, current);
        updated.incidents = current.incidents.map((r) => ({
          ...r,
          sla: sla(r, today),
        }));
        return updated;
      });
    };
    const timer = setInterval(check, 30000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, []);
  const edit = (k: string, r?: Row) => {
    error("");
    editor({ k, r });
  };
  async function load() {
    try {
      data(enrich(await api("workspace")));
      error("");
    } catch (e) {
      error((e as Error).message);
    }
  }
  function go(p: string, f = "") {
    setPage(p);
    select(f);
    search("");
    paginate(0);
    editor(undefined);
    menu(false);
    error("");
  }
  function expired() {
    go("overview");
    data(null);
  }
  useEffect(() => {
    window.addEventListener("expired", expired);
    void load();
    return () => window.removeEventListener("expired", expired);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.theme = theme;
  }, [theme]);
  useEffect(() => {
    const t = setTimeout(() => notify(""), 3200);
    return () => clearTimeout(t);
  }, [notice]);
  if (d === undefined)
    return (
      <main>
        {err || "Loading workspace…"}
        {err && <button onClick={load}>Retry</button>}
      </main>
    );
  if (!d) return <Login load={load} />;
  const admin = d.user.role === "admin",
    def = types[page],
    title = names[page];
  const collection = d[page] || [];
  const options =
    page === "incidents"
      ? ["Active cases", "Pending handoff", ...states, "Unassigned", ...levels]
      : page === "findings"
        ? ["Unresolved", ...levels.map((l) => "Open · " + l)]
        : [];
  const filters = [
    ...new Set([
      ...options,
      ...collection.flatMap((x) =>
        [
          x.status,
          x.state,
          x.role,
          x.os_type,
          x.risk_level,
          x.risk,
          x.severity,
          x.entity,
        ].filter(Boolean),
      ),
    ]),
  ];
  const filtered = def
    ? collection.filter((r) => {
        if (
          !JSON.stringify(Object.values(r))
            .toLowerCase()
            .includes(query.toLowerCase().trim()) &&
          !("inc-" + String(r.incident_id).padStart(3, "0")).includes(
            query.toLowerCase(),
          )
        )
          return false;
        if (filter === "Pending handoff") return !!r.handoff_to;
        if (filter === "Active cases") return active(r);
        if (page === "incidents" && filter === r.sla) return true;
        if (filter === "Unassigned") return !r.assigned_analyst_id;
        if (filter === "Unresolved" || filter.startsWith("Open · "))
          return (
            !["Fixed", "Accepted"].includes(r.state) &&
            (filter === "Unresolved" || r.severity === filter.slice(7))
          );
        return (
          !filter ||
          [
            r.status,
            r.state,
            r.role,
            r.os_type,
            r.risk_level,
            r.risk,
            r.severity,
            r.entity,
          ].includes(filter)
        );
      })
    : [];
  const start =
    Math.min(index, Math.max(0, Math.floor((filtered.length - 1) / 10))) * 10;
  function exportRows(format: string) {
    const keys =
      page === "devices"
        ? fields.devices.map((x) => x[0])
        : Object.keys(filtered[0] || {});
    const records = filtered.map((r) =>
      Object.fromEntries(keys.map((key) => [key, r[key]])),
    );
    download(
      page + "." + format,
      format === "csv" ? csv(records, keys) : JSON.stringify(records, null, 2),
    );
  }
  const create = page === "overview" ? "incidents" : page;
  const writable =
    fields[create] &&
    (admin || (create === "incidents" && d.user.role === "analyst"));
  return (
    <div className={"layout" + (compact ? " compact" : "")}>
      {show && (
        <button
          aria-label="Dismiss navigation"
          className="shade"
          onClick={() => menu(false)}
        />
      )}
      <aside className={show ? "show" : ""}>
        <Logo />
        <nav>
          {Object.entries(nav).map(([k, Icon]) =>
            !admin && ["activity", "accounts"].includes(k) ? null : (
              <div key={k}>
                {["overview", "devices", "analysts", "activity"].includes(
                  k,
                ) && (
                  <small>
                    {
                      {
                        overview: "Workspace",
                        devices: "Inventory",
                        analysts: "Operations",
                        activity: "Administration",
                      }[k]
                    }
                  </small>
                )}
                <button
                  title={names[k]}
                  className={page === k ? "active" : ""}
                  onClick={() => go(k)}
                >
                  <Icon size={18} />
                  <span>{names[k]}</span>
                  {k === "incidents" && (
                    <em>{d.incidents.filter(active).length}</em>
                  )}
                </button>
              </div>
            ),
          )}
        </nav>
        <footer>
          <div className="avatar">
            {d.user.username.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <b>{d.user.username}</b>
            <small>
              {d.user.role === "admin" ? "Administrator" : d.user.role}
            </small>
          </div>
          <button
            title="Sign out"
            aria-label="Sign out"
            className="icon"
            onClick={async () => {
              try {
                await api("logout", {});
                expired();
              } catch (e) {
                error((e as Error).message);
              }
            }}
          >
            <LogOut size={17} />
          </button>
        </footer>
      </aside>
      <main>
        <header className="top">
          <button
            aria-label="Navigation"
            className="icon mobile"
            onClick={() => menu(true)}
          >
            <Menu size={20} />
          </button>
          <button
            aria-label="Collapse navigation"
            className="icon collapse"
            onClick={() => collapse(!compact)}
          >
            {compact ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
          </button>
          <span className="crumb">
            Console <ChevronRight size={14} />
          </span>
          <b>{title}</b>
          <div className="spacer" />
          {d.demo && <span className="demo">Demo data</span>}
          <Alerts d={d} edit={edit} />
          <button title="Refresh data" className="icon" onClick={load}>
            <RefreshCw size={17} />
          </button>
          <button
            className="icon"
            title="Change theme"
            onClick={() => toggle(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <Security
            user={d.user}
            password={() => edit("password")}
            reload={load}
            expired={expired}
          />
        </header>
        <div className="body">
          <div className="heading">
            <div>
              <h1>{page === "overview" ? "Security overview" : title}</h1>
              <p>
                {page === "overview"
                  ? "Mobile inventory and incident response at a glance."
                  : page === "reports"
                    ? "Activity, workload and remediation across the fleet."
                    : page === "intelligence"
                      ? "Coverage and remediation of recorded findings."
                      : page === "activity"
                        ? "Latest 500 events · UTC"
                        : collection.length + " records"}
              </p>
            </div>
            {writable && (
              <button className="primary" onClick={() => edit(create)}>
                <Plus size={18} />
                New {types[create][1]}
              </button>
            )}
          </div>
          {err && <div className="error">{err}</div>}
          {page === "overview" ? (
            <Overview d={d} go={go} openCase={(r) => edit("incidents", r)} />
          ) : page === "reports" ? (
            <Reports d={d} go={go} />
          ) : page === "intelligence" ? (
            <Intelligence d={d} edit={edit} />
          ) : (
            <>
              <div className="toolbar">
                <label className="search">
                  <Search size={17} />
                  <input
                    aria-label="Search"
                    value={query}
                    placeholder={"Search " + title.toLowerCase()}
                    onChange={(e) => {
                      search(e.target.value);
                      paginate(0);
                    }}
                  />
                </label>
                <select
                  aria-label="Filter"
                  value={filter}
                  onChange={(e) => {
                    select(e.target.value);
                    paginate(0);
                  }}
                >
                  <option value="">All records</option>
                  {filters.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <div className="spacer" />
                {admin && page === "findings" && (
                  <Assessment
                    d={d}
                    done={(s) => {
                      notify(s);
                      void load();
                    }}
                  />
                )}
                {admin && page === "devices" && (
                  <button onClick={() => edit("import")}>
                    <Upload size={15} />
                    Import
                  </button>
                )}
                {["csv", "json"].map((f) => (
                  <button
                    disabled={!filtered.length}
                    key={f}
                    onClick={() => exportRows(f)}
                  >
                    <Download size={15} />
                    {f.toUpperCase()}
                  </button>
                ))}
              </div>
              <section className="panel">
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        {def[4].map((key) => (
                          <th key={key}>
                            {(
                              {
                                sla: "SLA",
                                incident_id: "ID",
                                os_type: "Platform",
                                os_version: "OS",
                                owner_name: "Owner",
                                app_name: "Application",
                                workload: "Active cases",
                              } as Row
                            )[key] || key.replaceAll("_", " ")}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.slice(start, start + 10).map((r) => (
                        <tr key={r[def[2]]} onClick={() => edit(page, r)}>
                          {def[4].map((key, i) => {
                            const v = r[key];
                            const display =
                              key === "incident_id"
                                ? "INC-" + String(v).padStart(3, "0")
                                : key === "enabled"
                                  ? v
                                    ? "Active"
                                    : "Disabled"
                                  : key === "permissions"
                                    ? v.length
                                    : key.endsWith("_date") && v
                                      ? formatDate(v)
                                      : v || String(v ?? "—");
                            return (
                              <td
                                data-field={key}
                                key={key}
                                className={
                                  key === "due_date" && late(r) ? "over" : ""
                                }
                              >
                                {!i ? (
                                  <button className="link">{display}</button>
                                ) : [
                                    "status",
                                    "severity",
                                    "state",
                                    "risk",
                                    "risk_level",
                                  ].includes(key) ? (
                                  <Badge value={v} />
                                ) : (
                                  display
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!filtered.length && (
                  <p className="empty">No matching records.</p>
                )}
                <div className="pages">
                  <small>
                    {filtered.length ? start + 1 : 0}–
                    {Math.min(start + 10, filtered.length)} of {filtered.length}
                  </small>
                  <button
                    disabled={!start}
                    onClick={() => paginate(start / 10 - 1)}
                  >
                    Previous
                  </button>
                  <button
                    disabled={start + 10 >= filtered.length}
                    onClick={() => paginate(start / 10 + 1)}
                  >
                    Next
                  </button>
                </div>
              </section>
            </>
          )}
        </div>
      </main>
      {target && (
        <Editor
          key={target.k + JSON.stringify(target.r)}
          target={target}
          d={d}
          edit={edit}
          close={() => editor(undefined)}
          done={(s) => {
            editor(undefined);
            notify(s);
            void load();
          }}
        />
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
