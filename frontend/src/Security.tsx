import { useState, useRef, useEffect, type FormEvent } from "react";
import { LockKeyhole, X } from "lucide-react";
import { api, type Row } from "./data.ts";
type Props = {
  user: Row;
  password: () => void;
  reload: () => void;
  expired: () => void;
};
export function Security(props: Props) {
  const [shown, show] = useState(false);
  return (
    <>
      <button
        title="Account security"
        aria-label="Account security"
        className="icon"
        onClick={() => show(true)}
      >
        <LockKeyhole size={17} />
      </button>
      {shown && <Settings {...props} close={() => show(false)} />}
    </>
  );
}
function Settings({
  user,
  password,
  reload,
  expired,
  close,
}: Props & { close: () => void }) {
  const [setup, set] = useState<Row>(),
    [codes, save] = useState<string[]>(),
    [busy, pending] = useState(false),
    [err, error] = useState(""),
    [saved, ack] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const enabled = !!user.mfa;
  function dismiss() {
    if (busy || (codes && !saved)) return;
    close();
    if (codes) reload();
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    pending(true);
    error("");
    try {
      if (enabled) {
        await api("mfa", { action: "disable", ...fields });
        expired();
        return;
      }
      if (setup) {
        const { codes } = await api("mfa", {
          action: "enable",
          ticket: setup.ticket,
          ...fields,
        });
        save(codes);
        set(undefined);
      } else {
        const data = await api("mfa", { action: "start", ...fields });
        form.reset();
        set(data);
      }
    } catch (e) {
      error((e as Error).message);
    } finally {
      pending(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-label="Account security"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <header>
        <h2>Account security</h2>
        <button
          aria-label="Close"
          className="icon"
          disabled={busy || (!!codes && !saved)}
          onClick={dismiss}
        >
          <X size={18} />
        </button>
      </header>
      <div className="drawer">
        {codes ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              dismiss();
            }}
          >
            <h3>Save your recovery codes</h3>
            <p>
              Two-factor authentication is on. Store these eight single-use
              codes in a password manager. They will not be shown again. Wait
              for a fresh authenticator code before signing in again.
            </p>
            <div className="codes">
              {codes.map((c) => (
                <code key={c}>{c}</code>
              ))}
            </div>
            <label className="tick">
              <input
                required
                type="checkbox"
                checked={saved}
                onChange={(e) => ack(e.target.checked)}
              />
              I saved my recovery codes
            </label>
            <button className="primary" disabled={!saved}>
              Done
            </button>
          </form>
        ) : (
          <>
            {!setup && (
              <button
                onClick={() => {
                  close();
                  password();
                }}
              >
                Change password
              </button>
            )}
            <section>
              <h3>Two-factor authentication · {enabled ? "On" : "Off"}</h3>
              {!user.mfaConfigured && !enabled ? (
                <p>Ask the operator to configure the authenticator key.</p>
              ) : (
                <form key={setup ? "confirm" : "password"} onSubmit={submit}>
                  {setup ? (
                    <>
                      <p>
                        Scan this QR code with an authenticator app or enter the
                        setup key manually. Confirm within ten minutes.
                      </p>
                      <img
                        width="220"
                        height="220"
                        src={setup.qr}
                        alt="Authenticator setup QR code"
                      />
                      <code className="codes">{setup.secret}</code>
                    </>
                  ) : (
                    <>
                      <p>
                        {enabled
                          ? user.remaining +
                            " recovery codes left. Disabling two-factor authentication signs out every session."
                          : "Use an authenticator app for a second sign-in step. Enabling it signs out your other sessions."}
                      </p>
                      <label>
                        Current password
                        <input
                          type="password"
                          required
                          name="password"
                          autoComplete="current-password"
                        />
                      </label>
                    </>
                  )}
                  {(enabled || setup) && (
                    <label>
                      {enabled
                        ? "Authenticator or recovery code"
                        : "Six-digit code"}
                      <input
                        required
                        name="code"
                        autoComplete="one-time-code"
                        inputMode={enabled ? "text" : "numeric"}
                        maxLength={enabled ? 32 : 6}
                      />
                    </label>
                  )}
                  {err && (
                    <div role="alert" className="error">
                      {err}
                    </div>
                  )}
                  <button
                    className={enabled ? "danger" : "primary"}
                    disabled={busy}
                  >
                    {enabled
                      ? "Disable two-factor authentication"
                      : setup
                        ? "Enable two-factor authentication"
                        : "Set up authenticator"}
                  </button>
                </form>
              )}
            </section>
          </>
        )}
      </div>
    </dialog>
  );
}
