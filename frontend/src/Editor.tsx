import { Handoff } from "./Handoff.tsx";
import { useState, useEffect, useRef, type FormEvent } from "react";
import { X, Archive, Paperclip, ArrowUpRight } from "lucide-react";
import {
  api,
  types,
  fields,
  nullable,
  date,
  type Data,
  type Row,
} from "./data.ts";
export type EditorTarget = { k: string; r?: Row };
type Props = {
  target: EditorTarget;
  d: Data;
  close: () => void;
  done: (s: string) => void;
  edit: (k: string, r?: Row) => void;
};
export function Editor({ target: { k, r }, d, close, done, edit }: Props) {
  const [err, error] = useState(""),
    [busy, pending] = useState(false),
    [confirm, ask] = useState(false);
  const [detail, details] = useState<Row>(),
    [note, comment] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const [, , key, label] = types[k] || [];
  const id = r?.[key];
  const admin = d.user.role === "admin";
  const readonly =
    k === "activity" ||
    (k !== "password" &&
      !admin &&
      !(
        k === "incidents" &&
        d.user.role === "analyst" &&
        (!r || r.assigned_analyst_id === d.user.analyst_id)
      )) ||
    (k === "accounts" && id === d.user.id);
  const [verified, verify] = useState(false);
  const isCase = k === "incidents" && id;
  const title =
    k === "import"
      ? "Import devices"
      : k === "password"
        ? "Change password"
        : r
          ? r[label]
          : "New " + types[k][1];
  const [draft, set] = useState<Row>(() => {
    const init: Row = {};
    for (const [name, , type] of fields[k] || [])
      init[name] =
        r?.[name] ??
        (type === "date" && name !== "due_date"
          ? date()
          : type === "permissions"
            ? []
            : type === "checkbox"
              ? !r
              : Array.isArray(type)
                ? type[0]
                : name === "assigned_analyst_id" && !admin
                  ? d.user.analyst_id
                  : "");
    if (r && k === "accounts") init.enabled = !!r.enabled;
    return init;
  });
  useEffect(() => {
    dialog.current?.showModal();
    if (isCase)
      api("incidents/" + id)
        .then(details)
        .catch((e) => error(e.message));
  }, []);
  async function run(action: () => Promise<void>) {
    pending(true);
    error("");
    try {
      await action();
    } catch (e) {
      error((e as Error).message);
    } finally {
      pending(false);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    await run(async () => {
      if (k === "import") {
        const file = (
          dialog.current!.querySelector("[type=file]") as HTMLInputElement
        ).files![0];
        if (file.size > 250000) throw Error("Maximum size is 250 KB");
        const result = await api("import", {
          text: await file.text(),
          format: file.name.toLowerCase().endsWith(".csv") ? "csv" : "json",
        });
        done("Imported " + result.count + " devices");
        return;
      }
      const payload = { ...draft };
      if (k === "findings" && verified) payload.verify_fix = true;
      for (const n of nullable) if (payload[n] === "") payload[n] = null;
      if (k === "incidents" && id) payload.revision = r!.revision;
      if (k === "accounts") {
        if (id) {
          delete payload.username;
          if (!payload.password) delete payload.password;
        } else delete payload.enabled;
      }
      await api(
        id ? k + "/" + id : k,
        payload,
        id && k !== "accounts" ? "PUT" : "POST",
      );
      done(
        k === "password"
          ? "Sign in again"
          : id
            ? "Changes saved"
            : "Record created",
      );
    });
  }
  async function post(part: string, body: Row) {
    await api("incidents/" + id + "/" + part, body);
    details(await api("incidents/" + id));
    comment("");
  }
  return (
    <dialog ref={dialog} onCancel={close} aria-label={title}>
      <header>
        <div>
          <small>
            {isCase
              ? "INC-" + String(id).padStart(3, "0")
              : (types[k]?.[0] ?? "Workspace")}
          </small>
          <h2>{title}</h2>
        </div>
        <button aria-label="Close" className="icon" onClick={close}>
          <X size={20} />
        </button>
      </header>
      {err && (
        <div className="error" role="alert">
          {err}
        </div>
      )}
      <div className="drawer">
        {k === "activity" ? (
          <>
            <p>
              {r!.actor} · {r!.created_at} UTC
            </p>
            <pre>{JSON.stringify(r!.details, null, 2)}</pre>
          </>
        ) : (
          <>
            <form onSubmit={submit}>
              {k === "import" ? (
                <>
                  <p>
                    Choose CSV with a header or a JSON array. Use name, os_type,
                    os_version, owner_name, department and status. Imports add
                    up to 500 new devices per file.
                  </p>
                  <input required type="file" accept=".json,.csv" />
                </>
              ) : (
                (fields[k] || []).map(([name, text, type, length]) => {
                  if (
                    k === "accounts" &&
                    ((!r && name === "enabled") ||
                      (readonly && name === "password"))
                  )
                    return null;
                  const value = draft[name],
                    change = (v: any) => set({ ...draft, [name]: v });
                  const disabled =
                    readonly ||
                    (k === "accounts" && id && name === "username") ||
                    (k === "incidents" &&
                      ((name === "status" && !id) ||
                        (!admin &&
                          (name === "assigned_analyst_id" ||
                            (id && name === "vuln_id")))));
                  const required =
                    !nullable.includes(name) &&
                    ![
                      "department",
                      "description",
                      "remediation",
                      "resolution",
                    ].includes(name) &&
                    !(name === "password" && id);
                  const props = {
                    disabled: !!disabled,
                    required: !!required,
                    value,
                    id: "field-" + name,
                  };
                  if (type === "permissions")
                    return (
                      <fieldset key={name}>
                        <legend>{text}</legend>
                        {d.permissions.map((p) => (
                          <label key={p.permission_id} className="tick">
                            <input
                              type="checkbox"
                              disabled={readonly}
                              checked={value.includes(p.permission_id)}
                              onChange={(e) =>
                                change(
                                  e.target.checked
                                    ? [...value, p.permission_id]
                                    : value.filter(
                                        (n: number) => n !== p.permission_id,
                                      ),
                                )
                              }
                            />
                            {p.name} · {p.risk_level}
                          </label>
                        ))}
                        {!d.permissions.length && "Add a permission first."}
                      </fieldset>
                    );
                  return (
                    <label key={name}>
                      {text}
                      {id && name === "password"
                        ? " · leave empty to keep current"
                        : ""}
                      {Array.isArray(type) ? (
                        <select
                          {...props}
                          onChange={(e) => change(e.target.value)}
                        >
                          {type.map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      ) : type && types[type] ? (
                        <select
                          {...props}
                          onChange={(e) =>
                            change(e.target.value ? Number(e.target.value) : "")
                          }
                        >
                          <option value="">
                            {required ? "Select " + types[type][1] : "None"}
                          </option>
                          {d[type]
                            .filter(
                              (x) =>
                                type !== "incidents" || x.incident_id !== id,
                            )
                            .map((x) => (
                              <option
                                key={x[types[type][2]]}
                                value={x[types[type][2]]}
                              >
                                {x[types[type][3]]}
                                {type === "apps" ? " · " + x.device : ""}
                              </option>
                            ))}
                        </select>
                      ) : type === "textarea" ? (
                        <textarea
                          {...props}
                          maxLength={length}
                          onChange={(e) => change(e.target.value)}
                        />
                      ) : type === "checkbox" ? (
                        <input
                          type="checkbox"
                          disabled={readonly}
                          checked={value}
                          onChange={(e) => change(e.target.checked)}
                        />
                      ) : (
                        <input
                          {...props}
                          type={type}
                          autoComplete={
                            type === "password" ? "new-password" : "off"
                          }
                          maxLength={length}
                          onChange={(e) => change(e.target.value)}
                        />
                      )}
                    </label>
                  );
                })
              )}
              {k === "findings" &&
                r?.state === "Fixed" &&
                draft.state === "Fixed" &&
                (r.verified_at ? (
                  <p>
                    Verified by {r.verified_by} · {r.verified_at} UTC. Changes
                    reset verification.
                  </p>
                ) : (
                  admin && (
                    <label className="tick">
                      <input
                        type="checkbox"
                        checked={verified}
                        onChange={(e) => verify(e.target.checked)}
                      />
                      I verified the saved remediation
                    </label>
                  )
                ))}
              {!readonly && (
                <div className="between">
                  <button className="primary" disabled={busy}>
                    {k === "import"
                      ? "Import devices"
                      : id || k === "password"
                        ? "Save changes"
                        : "Create " + types[k][1]}
                  </button>
                  {id && admin && k !== "accounts" && (
                    <button
                      type="button"
                      disabled={busy}
                      className="danger"
                      onClick={() =>
                        confirm
                          ? run(async () => {
                              await api(k + "/" + id, {}, "DELETE");
                              done("Record archived");
                            })
                          : ask(true)
                      }
                    >
                      <Archive size={16} />
                      {confirm ? "Confirm archive" : "Archive"}
                    </button>
                  )}
                </div>
              )}
            </form>
            {id && k === "devices" && (
              <section>
                <h3>Installed applications</h3>
                {d.apps
                  .filter((a) => a.device_id === id)
                  .map((a) => (
                    <button
                      className="link"
                      key={a.app_id}
                      onClick={() => edit("apps", a)}
                    >
                      {a.app_name} · {a.version} <ArrowUpRight size={14} />
                    </button>
                  ))}
              </section>
            )}
            {id && k === "apps" && (
              <section>
                <h3>Findings · risk score {r!.score}</h3>
                {d.findings
                  .filter((f) => f.app_id === id)
                  .map((x) => (
                    <button
                      className="link"
                      key={x.vuln_id}
                      onClick={() => edit("findings", x)}
                    >
                      {x.title}
                      <ArrowUpRight size={14} />
                    </button>
                  ))}
              </section>
            )}
            {isCase &&
              !readonly &&
              ["Open", "Investigating"].includes(r!.status) && (
                <Handoff d={d} row={r!} done={done} />
              )}
            {isCase && detail && (
              <>
                <section>
                  <h3>Investigation notes</h3>
                  {!readonly && (
                    <>
                      <textarea
                        aria-label="Note"
                        placeholder="Record an observation…"
                        value={note}
                        maxLength={4000}
                        onChange={(e) => comment(e.target.value)}
                      />
                      <button
                        disabled={busy || !note.trim()}
                        onClick={() => run(() => post("notes", { body: note }))}
                      >
                        Add note
                      </button>
                    </>
                  )}
                  {detail.notes.map((a: Row) => (
                    <article key={a.id}>
                      <small>
                        {a.author} · {a.created_at} UTC
                      </small>
                      <p>{a.body}</p>
                    </article>
                  ))}
                </section>
                {!readonly && (
                  <section>
                    <h3>Evidence</h3>
                    {!readonly && (
                      <label>
                        <Paperclip size={14} /> Attach file (1 MiB maximum)
                        <input
                          type="file"
                          disabled={busy}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file)
                              run(async () => {
                                if (file.size > 1048576 || !file.size)
                                  throw Error(
                                    "Choose a nonempty file up to 1 MiB",
                                  );
                                const reader = new FileReader();
                                const data = await new Promise<string>(
                                  (resolve, reject) => {
                                    reader.onload = () =>
                                      resolve(
                                        String(reader.result).split(",")[1],
                                      );
                                    reader.onerror = () =>
                                      reject(Error("Cannot read file"));
                                    reader.readAsDataURL(file);
                                  },
                                );
                                await post("evidence", {
                                  filename: file.name,
                                  data,
                                });
                              });
                          }}
                        />
                      </label>
                    )}
                    {detail.files.map((f: Row) => (
                      <article key={f.id}>
                        <a href={"/api/evidence/" + f.id}>{f.filename}</a>
                        <small> · {f.author}</small>
                        <p>
                          <code>SHA256 {f.digest}</code>
                        </p>
                      </article>
                    ))}
                  </section>
                )}
                <section>
                  <h3>Incident history</h3>
                  {detail.history.map((h: Row) => (
                    <article key={h.history_id}>
                      <b>
                        {h.old_status ? h.old_status + " → " : ""}
                        {h.new_status}
                      </b>
                      <p>
                        {h.changed_by} · {h.changed_at} UTC
                      </p>
                    </article>
                  ))}
                </section>
              </>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
