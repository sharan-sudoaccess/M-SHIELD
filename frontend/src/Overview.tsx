import {
  ArrowUpRight,
  Smartphone,
  ScanSearch,
  ShieldAlert,
  AlarmClock,
  ChevronRight,
  ArrowRight,
} from "lucide-react";
import { levels, active, late, date, type Row, type Data } from "./data.ts";
export function Badge({ value }: { value: string }) {
  return (
    <span className={"badge b" + value.replaceAll(" ", "")}>
      <i />
      {value}
    </span>
  );
}
export function counter(d: Data) {
  const unresolved = d.findings.filter(
    (x) => !["Fixed", "Accepted"].includes(x.state),
  );
  const open = d.incidents.filter(active);
  const counts = levels.map(
    (l) => unresolved.filter((x) => x.severity === l).length,
  );
  return { unresolved, open, counts };
}
export function Trend({ rows }: { rows: Row[] }) {
  const labels = Array.from({ length: 14 }, (_, i) =>
    new Date(Date.parse(date()) - (13 - i) * 86400000)
      .toISOString()
      .slice(0, 10),
  );
  const series = ["created_at", "resolved_at"].map((key) =>
    labels.map(
      (day) => rows.filter((r) => r[key]?.slice(0, 10) === day).length,
    ),
  );
  const max = Math.max(3, ...series.flat()),
    step = Math.ceil(max / 3);
  return (
    <div className="trend">
      <div className="between">
        <h3>Incident activity</h3>
        <small>Last 14 days · UTC</small>
      </div>
      <div className="legend">
        <span>
          <i />
          Opened
        </span>
        <span>
          <i />
          Resolved
        </span>
      </div>
      <svg
        viewBox="0 0 580 163"
        role="img"
        aria-label={
          "Daily opened: " +
          series[0].join(", ") +
          ". Daily resolved: " +
          series[1].join(", ")
        }
      >
        {[0, 1, 2, 3].map((n) => (
          <g key={n}>
            <text x="1" y={132 - 39 * n}>
              {n * step}
            </text>
            <path
              d={"M23 " + (127 - 39 * n) + "H578"}
              stroke="var(--border)"
              strokeDasharray="4 4"
            />
          </g>
        ))}
        {labels.map((day, i) => (
          <g key={day}>
            <title>
              {day} · {series[0][i]} opened, {series[1][i]} resolved
            </title>
            {series.map((a, j) => {
              const h = (39 * a[i]) / step;
              return (
                <rect
                  key={j}
                  x={31 + i * 39 + j * 12}
                  y={127 - h}
                  width="10"
                  height={h}
                  rx="2.5"
                  fill={j ? "var(--violet)" : "var(--mint)"}
                />
              );
            })}
            {i % 2 === 1 && (
              <text x={42 + i * 39} y="153" textAnchor="middle">
                {new Date(day + "T00:00Z").toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  timeZone: "UTC",
                })}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
export function Overview({
  d,
  go,
  openCase,
}: {
  d: Data;
  go: (page: string, filter?: string) => void;
  openCase: (r: Row) => void;
}) {
  const { unresolved, open, counts } = counter(d);
  const cards = [
    {
      icon: Smartphone,
      label: "Devices",
      value: d.devices.length,
      page: "devices",
      hint: d.devices.filter((x) => x.status === "Active").length + " active",
    },
    {
      icon: ScanSearch,
      label: "Open findings",
      value: unresolved.length,
      page: "findings",
      filter: "Unresolved",
      hint: counts[0] + " critical",
    },
    {
      icon: ShieldAlert,
      label: "Active incidents",
      value: open.length,
      page: "incidents",
      filter: "Active cases",
      hint: open.filter((x) => !x.assigned_analyst_id).length + " unassigned",
    },
    {
      icon: AlarmClock,
      label: "Overdue",
      value: open.filter(late).length,
      page: "incidents",
      filter: "Overdue",
      hint: "Past due date",
    },
  ];
  const colors = ["#fb7282", "#f4a565", "#edcc65", "#65a7f8"];
  let offset = 0;
  const highest = [...open]
    .sort(
      (a, b) =>
        levels.indexOf(a.severity) - levels.indexOf(b.severity) ||
        (a.due_date || "9999").localeCompare(b.due_date || "9999"),
    )
    .slice(0, 5);
  return (
    <>
      <section className="metrics">
        {cards.map((a, i) => (
          <button key={a.page + i} onClick={() => go(a.page, a.filter)}>
            <div>
              <a.icon size={18} />
              {a.label}
              <ArrowUpRight className="arrow" size={15} />
            </div>
            <strong>{a.value}</strong>
            <small>{a.hint}</small>
          </button>
        ))}
      </section>
      <section className="graphs">
        <Trend rows={d.incidents} />
        <div>
          <h3>Findings by severity</h3>
          <div className="breakdown">
            <div className="ring">
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth="12"
                />
                {counts.map((n, i) => {
                  const len = (100 * n) / (unresolved.length || 1),
                    start = offset;
                  offset += len;
                  return (
                    <circle
                      key={i}
                      transform="rotate(-90 60 60)"
                      cx="60"
                      cy="60"
                      r="50"
                      pathLength="100"
                      fill="none"
                      stroke={colors[i]}
                      strokeWidth="12"
                      strokeDasharray={Math.max(0, len - 0.7) + " 100"}
                      strokeDashoffset={-start}
                    />
                  );
                })}
              </svg>
              <div>
                <strong>{unresolved.length}</strong>
                <small>Unresolved</small>
              </div>
            </div>
            <div className="severity">
              {levels.map((level, i) => (
                <button
                  key={level}
                  onClick={() => go("findings", "Open · " + level)}
                >
                  <i style={{ background: colors[i] }} />
                  {level}
                  <b>{counts[i]}</b>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="panel">
        <div className="panelhead">
          <h3>Needs attention</h3>
          <button
            className="link"
            onClick={() => go("incidents", "Active cases")}
          >
            All active incidents <ArrowRight size={15} />
          </button>
        </div>
        {highest.map((r) => (
          <button
            className="queue"
            key={r.incident_id}
            onClick={() => openCase(r)}
          >
            <code>INC-{String(r.incident_id).padStart(3, "0")}</code>
            <b>{r.title}</b>
            <Badge value={r.severity} />
            <Badge value={r.status} />
            <span>{r.analyst}</span>
            <ChevronRight size={16} />
          </button>
        ))}
        {!highest.length && (
          <p className="empty">
            No active incidents. New cases will appear here.
          </p>
        )}
      </section>
    </>
  );
}
