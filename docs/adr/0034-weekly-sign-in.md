# 0034. A sign-in lasts seven days

- **Status:** Accepted
- **Date:** 2026-12-27

## Context

Access tokens last 10 minutes (ADR-0015), but the app renewed them with no end date, so a device that signed in once stayed signed in. The owner wants everyone to sign in weekly.

## Decision

- The auth service ends each session 7 days after it began (`GOTRUE_SESSIONS_TIMEBOX: 168h`), however much it is used. Nothing in the app keeps its own clock.
- A device that is offline keeps working and is asked at its next connection (NFR-4).
- The device keeps its data and unsynced edits, as for any session the server ends. A different person signing in still wipes them.
- No grace period: on deploy, sessions older than 7 days are refused at their next renewal.

## Alternatives considered

- **Inactivity timeout:** regular users would never be asked.
- **Locking the app offline:** needs a clock on the device and can strand someone mid-cook.
- **Erasing the device's data at expiry:** loses edits not yet uploaded, and downloads everything again each week.

## Consequences

- One sign-in email per device per week, within the existing email limits (ADR-0030).
- This doesn't protect a lost phone's copy: it stops syncing within 7 days, but the recipes on it stay.
