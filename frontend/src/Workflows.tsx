import { calendar } from "./calendar.ts";
import { useEffect, useRef, useState } from "react";
import { Bell, FileDown, FileUp, X } from "lucide-react";
import { summary } from "../../backend/sla.ts";
import { api, download, date, type Data, type Row } from "./data.ts";
function Drawer({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <header>
        <h2>{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X size={20} />
        </button>
      </header>
      <div className="drawer">{children}</div>
    </dialog>
  );
}
export function Alerts({
  d,
  edit,
}: {
  d: Data;
  edit: (key: string, r: Row) => void;
}) {
  const [shown, show] = useState(false);
  const items = d.incidents
    .filter((i) => ["Overdue", "Due today"].includes(i.sla))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
  return (
    <>
      <button
        className="icon bell"
        aria-label={"Deadline alerts: " + items.length}
        title="Deadline alerts"
        onClick={() => show(true)}
      >
        <Bell size={17} />
        {items.length > 0 && <b>{items.length}</b>}
      </button>
      {shown && (
        <Drawer title="Deadline alerts" close={() => show(false)}>
          <p>Team cases due today or overdue · {date()} UTC</p>
          {!items.length && <h3>No deadlines need attention.</h3>}
          {items.map((r) => (
            <button
              key={r.incident_id}
              className="alertItem"
              onClick={() => {
                show(false);
                edit("incidents", r);
              }}
            >
              <small>
                {r.sla} · {r.due_date}
              </small>
              <strong>{r.title}</strong>
              <span>
                INC-{r.incident_id} · {r.analyst}
              </span>
            </button>
          ))}
        </Drawer>
      )}
    </>
  );
}
export function Targets({
  d,
  go,
}: {
  d: Data;
  go: (page: string, filter: string) => void;
}) {
  const { counts, rate } = summary(d.incidents, date());
  return (
    <section className="panel targets">
      <h3>Resolution SLA</h3>
      <h1>{rate === "N/A" ? "No measured resolutions" : rate + " on time"}</h1>
      <p>
        Completed cases with known deadlines and resolution times. Targets
        expire at the end of the UTC day.
      </p>
      <div>
        {Object.entries(counts).map(([s, n]) => (
          <button key={s} disabled={!n} onClick={() => go("incidents", s)}>
            {s} <b>{n}</b>
          </button>
        ))}
      </div>
      <div>
        <button
          onClick={() =>
            download("mshield-deadlines.ics", calendar(d.incidents))
          }
        >
          Export deadlines (.ics)
        </button>
        <button onClick={() => go("incidents", "Pending handoff")}>
          Pending handoffs · {d.incidents.filter((r) => r.handoff_to).length}
        </button>
      </div>
      <a href="/api/reports/executive.pdf" download>
        <FileDown size={16} />
        Download executive PDF
      </a>
    </section>
  );
}
export function Assessment({
  d,
  done,
}: {
  d: Data;
  done: (s: string) => void;
}) {
  const [shown, show] = useState(false);
  return (
    <>
      <button onClick={() => show(true)}>
        <FileUp size={15} />
        Import report
      </button>
      {shown && <ImportForm d={d} close={() => show(false)} done={done} />}
    </>
  );
}
function ImportForm({
  d,
  close,
  done,
}: {
  d: Data;
  close: () => void;
  done: (s: string) => void;
}) {
  const [app, select] = useState(""),
    [file, pick] = useState<File>(),
    [plan, set] = useState<{ preview: Row[]; token: string }>(),
    [busy, pending] = useState(false),
    [error, fail] = useState("");
  const count = plan?.preview.filter((x) => !x.duplicate).length || 0;
  async function submit() {
    if (!file || !app || busy) return;
    pending(true);
    fail("");
    try {
      if (file.size > 250000) throw Error("Maximum file size is 250 KB");
      const result = await api("assessments", {
        app_id: Number(app),
        format: file.name.toLowerCase().endsWith(".csv") ? "csv" : "json",
        text: await file.text(),
        confirmation: plan?.token,
      });
      if (!plan) set(result);
      else {
        close();
        done(
          "Imported " +
            result.count +
            " findings · " +
            result.skipped +
            " duplicates skipped",
        );
      }
    } catch (e) {
      fail((e as Error).message);
      set(undefined);
    } finally {
      pending(false);
    }
  }
  return (
    <Drawer title="Import assessment" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p>
          Use authorized CSV or JSON reports. Each row needs title, severity and
          discovered_date (YYYY-MM-DD). Severity is Critical, High, Medium or
          Low.
        </p>
        <label>
          Target application
          <select
            disabled={busy}
            required
            value={app}
            onChange={(e) => {
              select(e.target.value);
              set(undefined);
            }}
          >
            <option value="">Select application</option>
            {d.apps.map((a) => (
              <option key={a.app_id} value={a.app_id}>
                {a.app_name} {a.version} · {a.device} · #{a.app_id}
              </option>
            ))}
          </select>
        </label>
        <label>
          Report file
          <input
            required
            disabled={busy}
            type="file"
            accept=".csv,.json"
            onChange={(e) => {
              pick(e.target.files?.[0]);
              set(undefined);
            }}
          />
        </label>
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        {plan && (
          <>
            <b>
              {count} new · {plan.preview.length - count} duplicates skipped
            </b>
            <div className="review">
              {plan.preview.map((r, i) => (
                <details key={i}>
                  <summary>
                    {r.duplicate ? "Skip" : r.severity} · {r.title}
                  </summary>
                  <p>
                    {r.discovered_date} {r.cve_ref}
                  </p>
                  <p>{r.description}</p>
                  <p>{r.remediation}</p>
                </details>
              ))}
            </div>
          </>
        )}
        <button className="primary" disabled={busy || (!!plan && !count)}>
          {plan
            ? "Import " + count + (count === 1 ? " finding" : " findings")
            : "Preview findings"}
        </button>
      </form>
    </Drawer>
  );
}
