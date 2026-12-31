import { useState } from "react";
import { api, type Data, type Row } from "./data.ts";
export function Handoff({
  d,
  row,
  done,
}: {
  d: Data;
  row: Row;
  done: (s: string) => void;
}) {
  const [to, select] = useState(""),
    [why, reason] = useState(""),
    [err, error] = useState(""),
    [busy, set] = useState(false);
  const choices = d.analysts.filter(
    (a) => a.analyst_id !== row.assigned_analyst_id,
  );
  async function change(action: string) {
    set(true);
    try {
      await api("incidents/" + row.incident_id + "/handoff", {
        action,
        revision: row.revision,
        ...(action === "request" ? { to: Number(to), reason: why } : {}),
      });
      done("Handoff updated");
    } catch (e) {
      error((e as Error).message);
    } finally {
      set(false);
    }
  }
  if (!row.handoff_to && !choices.length) return null;
  return (
    <section>
      <h3>Case handoff</h3>
      <p>
        Save any case edits first. The current analyst retains access until an
        administrator approves.
      </p>
      {row.handoff_to ? (
        <>
          <p>
            {row.handoff_by} requested{" "}
            {choices.find((a) => a.analyst_id === row.handoff_to)?.name}
          </p>
          <p>{row.handoff_reason}</p>
          <div className="between">
            <button disabled={busy} onClick={() => change("cancel")}>
              Cancel request
            </button>
            {d.user.role === "admin" && (
              <button
                className="primary"
                disabled={busy}
                onClick={() => change("approve")}
              >
                Approve handoff
              </button>
            )}
          </div>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void change("request");
          }}
        >
          <label>
            Proposed analyst
            <select
              required
              value={to}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">Choose an analyst</option>
              {choices.map((a) => (
                <option key={a.analyst_id} value={a.analyst_id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Reason
            <textarea
              required
              value={why}
              onChange={(e) => reason(e.target.value)}
              maxLength={500}
            />
          </label>
          <button disabled={busy || !to || !why.trim()}>Request handoff</button>
        </form>
      )}
      {err && (
        <p role="alert" className="error">
          {err}
        </p>
      )}
    </section>
  );
}
