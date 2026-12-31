# Roadmap

## Delivered on main

| Milestone | Workflow |
| --- | --- |
| 0.1–0.3 | Inventory, incident response, reviewed imports, SLA tracking, MFA and tested recovery |
| 0.4 | Cached CVE intelligence and remediation verification |
| 0.5 | Administrator-approved handoffs and calendar export |
| 0.6 | Date-filtered activity exports and current control snapshots |
| 1.0 release candidate | Integrated upgrade, recovery, offline and browser checks |

The 0.4–0.6 milestones are included in the 1.0 candidate. They are development commits, not separate published packages.

## Before stable 1.0

- Obtain an independent security review of the [threat model](docs/threat-model.md) and implementation. Resolve or document findings and retest.
- Gather operator feedback on upgrade, factor recovery and rollback. Validate provider compatibility using approved public references.
- Document the reviewed deployment scope and residual risks. No production-readiness claim has been made.

## Contributor work

- [Keyboard navigation guide](https://github.com/sharan-sudoaccess/M-SHIELD/issues/4)
- [Clear search without losing filters](https://github.com/sharan-sudoaccess/M-SHIELD/issues/5)
- Longer-term work includes server-side pagination, accessible charts, retention controls and organization isolation.
