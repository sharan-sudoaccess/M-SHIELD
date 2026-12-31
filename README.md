# M-SHIELD

Track mobile devices, the applications installed on them, and the work needed to resolve security findings. M-SHIELD is a self-hosted web application for a single team. Enter findings manually or import an authorized assessment, assign an analyst and track resolution deadlines.

[![CI](https://github.com/sharan-sudoaccess/M-SHIELD/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/sharan-sudoaccess/M-SHIELD/actions/workflows/ci.yml)
[![Latest stable release](https://img.shields.io/github/v/release/sharan-sudoaccess/M-SHIELD?color=16866b)](https://github.com/sharan-sudoaccess/M-SHIELD/releases/latest)
[![MIT license](https://img.shields.io/badge/license-MIT-536579)](LICENSE)

[Setup and recovery](docs/operations.md) · [Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)

![M-SHIELD dashboard showing active incidents, severity distribution and the triage queue with fictional data](docs/screenshots/overview.png)

**1.0 release candidate** · For local evaluation with synthetic data. Stable 1.0 awaits an independent security review. Read the [threat model](docs/threat-model.md) and [upgrade notes](docs/operations.md#upgrading-from-03-to-10-rc).

## Try it locally

Install Docker with Compose v2, Bash and OpenSSL. From a terminal on your own machine, run

```bash
git clone https://github.com/sharan-sudoaccess/M-SHIELD.git
cd M-SHIELD
DEMO=1 ./scripts/init.sh
docker compose up -d --build
docker compose ps -a
```

The migration container should exit with code 0. Open [localhost:3000](http://localhost:3000) and sign in as **admin**. Read the generated password privately with `grep '^ADMIN_PASSWORD=' .env`. Select the lock icon and choose **Change password**. The initial password in the file stops working once changed.

For an empty workspace, run `./scripts/init.sh` without `DEMO=1` on a fresh installation. Each installation needs its own database and private `.env`. Changing the demo flag later leaves existing records intact.

Stop with `docker compose down`. Start again with `docker compose up -d`. Keep the database volume and your credentials.

## Account security

Open the lock icon and select **Set up authenticator**. Confirm your password, scan the QR code with an authenticator app, enter the six-digit code and save all eight recovery codes. Enrollment is optional and signs out your other sessions.

**Upgrading from v0.2.0?** Back up the database first. Keep your existing `.env` and follow the [MFA upgrade and recovery guide](docs/operations.md#upgrading-to-030). Your original MFA key is needed to restore authenticator access.

## First investigation

<details>
<summary>Watch a 14-second demo of incident triage</summary>

![An administrator searches for ClearVale, moves a case to Investigating, saves the change and opens Reports](docs/screenshots/demo.gif)

</details>

1. In **Devices**, open a device and follow an installed application to its findings.
2. In **Incidents**, open a case. Choose an analyst, set a due date and save.
3. Reopen the case, add a note and move it to **Investigating**. Include a resolution summary before resolving or closing it.
4. Check **Reports** for resolution times and application risk. Use **Audit log** to review changes.

Starting empty? Create a device, application and finding in that order. Create an analyst profile before linking it to a login in **Users**.

| Role | Access |
| --- | --- |
| Viewer | Read inventory, reports, cases and notes. Export visible records. |
| Analyst | Open cases assigned to themselves, update their own cases and access evidence only on those cases. |
| Administrator | Manage inventory, assignments, accounts, imports and archives. Review audit activity. |

## Assessment and reporting

- **Intelligence** shows cached CVSS, CISA KEV dates and FIRST EPSS scores for recorded CVE references. [Refreshing the cache](docs/intelligence.md) requires an explicit operator command.
- **Incidents** supports handoff requests. An administrator approves the ownership and evidence access change.
- **Reports** exports current deadlines to a calendar. Administrators can generate a date-filtered event log and a separate snapshot of control gaps.

- **Findings → Import report** lets administrators preview CSV or JSON findings before saving. Try the [sample CSV](docs/example-assessment.csv).
- **Incidents** shows each case’s SLA status. The bell lists overdue cases and deadlines due today. [Optional email and webhook digests](docs/workflows.md#optional-delivery) run separately.
- **Reports** shows the on-time resolution rate. Select any count to see the matching cases or download a one-page executive PDF.

See [import formats, deadline rules and notification setup](docs/workflows.md).

## Scope

Designed for small inventories and local evaluation with synthetic data. The dashboard loads the active workspace into the browser. Device imports accept CSV or JSON. M-SHIELD does not inspect phones, scan applications or enforce device policies.

Review [security limitations](SECURITY.md) before entering sensitive information. See the [changelog](CHANGELOG.md) and [roadmap](ROADMAP.md) for what's included and what's planned.
