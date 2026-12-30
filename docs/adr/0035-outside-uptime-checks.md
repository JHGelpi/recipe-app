# 0035. Uptime is checked from outside by Cloud Monitoring

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

Nothing tells the owner the site is down. The only alert is the backup loop's, which runs on the machine that may be the thing that failed.

## Decision

- Google Cloud Monitoring checks `/api/health` and `/auth/health` on the public hostname every minute and emails after 5 minutes of failure (NFR-15). It is in the existing OpenTofu setup, with no code to run or host.
- The alert address is a required variable with no default: the repository is public.

## Alternatives considered

- **A Cloud Function on a schedule:** our own code to keep, and its own email sending.
- **A check on the production machine:** silent when the machine, its power or its internet is down.
- **A health route covering sync:** the sync service has no public health address; it needs an app change. Left for later.

## Consequences

- A sync-only failure and missed backups are not detected by these checks.
- Planned stops send alerts.
- Adding the address to the plan is now required for every `tofu apply`.
