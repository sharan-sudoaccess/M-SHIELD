import { useState } from "react";
import { api, csv, date, download, type Row } from "./data.ts";
export function Review() {
  const [from, start] = useState(date().slice(0, 8) + "01"),
    [to, end] = useState(date()),
    [busy, pending] = useState(false),
    [err, error] = useState(""),
    [result, set] = useState<Row>();
  async function generate() {
    pending(true);
    error("");
    set(undefined);
    try {
      set(await api("reports/review", { from, to }));
    } catch (e) {
      error((e as Error).message);
    } finally {
      pending(false);
    }
  }
  return (
    <section className="panel targets">
      <h3>Administrator review</h3>
      <p>
        Export activity for an inclusive UTC date range and review today’s
        outstanding controls. The snapshot reflects current data regardless of
        the dates selected.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void generate();
        }}
      >
        <div>
          <label>
            From
            <input
              type="date"
              required
              disabled={busy}
              max={to}
              value={from}
              onChange={(e) => {
                start(e.target.value);
                set(undefined);
              }}
            />
          </label>
          <label>
            Through
            <input
              type="date"
              required
              disabled={busy}
              min={from}
              max={date()}
              value={to}
              onChange={(e) => {
                end(e.target.value);
                set(undefined);
              }}
            />
          </label>
          <button disabled={busy}>Generate review</button>
        </div>
      </form>
      {err && (
        <p className="error" role="alert">
          {err}
        </p>
      )}
      {result && (
        <>
          <p>Snapshot · {result.generated}</p>
          {Object.entries(result.counts).map(([k, n]) => (
            <p className="between" key={k}>
              {k[0].toUpperCase() + k.slice(1).replaceAll("_", " ")}
              <strong>{Number(n)}</strong>
            </p>
          ))}
          <div>
            <button
              onClick={() =>
                download(
                  "activity-" + result.from + "-" + result.to + ".csv",
                  csv(result.events, [
                    "id",
                    "created_at",
                    "actor",
                    "entity",
                    "record_id",
                    "action",
                  ]),
                )
              }
            >
              Export {result.events.length} events
            </button>
            <button
              onClick={() =>
                download(
                  "review-" + result.to + ".json",
                  JSON.stringify(result, null, 2),
                )
              }
            >
              Download review JSON
            </button>
          </div>
        </>
      )}
    </section>
  );
}
