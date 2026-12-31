# Reviewing findings

In Findings, enter a single CVE reference on an existing finding. The Intelligence view shows unresolved findings, missing references, cache coverage, KEV listings and saved remediation checks. Unknown scores appear as a dash. CVSS and EPSS are separate from the team's severity and application risk score.

## Operator-controlled refresh

```bash
docker compose exec -T app node backend/refresh.ts
```

This counts eligible IDs without sending anything. If your disclosure rules permit sending existing CVE IDs and the source IP to both providers, append `--fetch`. Do not configure this for confidential references. The command reads active inventory only and sends no names, notes or evidence. It uses fixed HTTPS destinations, a database lock and batches of up to 25 with delays between batches. There is no automatic background job.

The cache retains the last successful values for each provider when the other fails. Refresh eligibility is based on a missing provider timestamp or a check older than 24 hours. A provider may omit a record or return an older score. Check both retrieval times and the EPSS score date. Missing KEV or score data is inconclusive.

- [NVD CVE API](https://nvd.nist.gov/developers/vulnerabilities) supplies CVSS and the CISA KEV date through cisaExploitAdd. Preferred metric order is 4.0, 3.1, 3.0, then 2.0 with primary scores preferred within each version.
- [FIRST EPSS](https://api.first.org/epss) supplies the probability and date. CSV exports keep the raw fraction.

This product uses data from the NVD API but is not endorsed or certified by the NVD.

## Confirming a fix

As an administrator, save the finding as Fixed with remediation details. Review the result, reopen the saved record, check the verification box and save. Changing the finding clears verification. This records an administrator's attestation and does not independently validate a fix.
