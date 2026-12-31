import tls from "node:tls";
import https from "node:https";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { deliver, alerts } from "../backend/delivery.ts";
const options = {
  cert: readFileSync(process.env.NODE_EXTRA_CA_CERTS),
  key: readFileSync(process.env.TEST_KEY),
};
let email = "",
  web = "";
const hook = https.createServer(options, (req, res) => {
  req.on("data", (part) => (web += part));
  req.on("end", () => res.end("ok"));
});
const smtp = tls.createServer(options, (s) => {
  s.write("220 localhost ready\r\n");
  let buf = "",
    data = false;
  s.on("data", (chunk) => {
    buf += chunk.toString();
    while (buf.includes("\r\n")) {
      const i = buf.indexOf("\r\n"),
        line = buf.slice(0, i);
      buf = buf.slice(i + 2);
      if (data && line !== ".") {
        email += line + "\n";
        continue;
      }
      if (line === ".") data = false;
      if (line === "DATA") {
        data = true;
        s.write("354 Send data\r\n");
      } else if (line === "QUIT") s.end("221 Bye\r\n");
      else s.write("250 OK\r\n");
    }
  });
});
for (const server of [hook, smtp])
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
try {
  const today = "2026-12-31";
  const items = alerts(
    [
      {
        incident_id: 17,
        status: "Open",
        priority: "High",
        title: "SECRET",
        due_date: today,
      },
    ],
    today,
  );
  await deliver(items, today, {
    ALERT_WEBHOOK: "https://127.0.0.1:" + hook.address().port,
    SMTP_URL: "smtps://localhost:" + smtp.address().port,
    ALERT_FROM: "example@example.org",
    ALERT_TO: "test@example.org",
  });
  assert.deepEqual(JSON.parse(web).items, items);
  assert.match(email, /INC-17/);
  assert.ok(!(email + web).includes("SECRET"));
  console.log("HTTPS + SMTPS test passed");
} finally {
  smtp.close();
  hook.close();
}
