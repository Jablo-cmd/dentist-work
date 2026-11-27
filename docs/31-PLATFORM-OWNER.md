# 31 — Platform owner (operator access)

Status: implemented 2026-11-27, tested against synthetic data only. Not yet used against client data.

## What it is

`PLATFORM_OWNER` is the role for the operator of the whole platform (Auris Nexus). It holds every permission,
organisation-wide, plus `platform.manage`, which no other role has. Each client is its own organisation; ordinary roles,
including `ORGANISATION_OWNER`, can never see outside theirs.

## How it works

- A platform owner belongs to a home organisation like any user. The **Organisations** page (`/platform`) lists every
  organisation and lets them **Enter** one. Entering sets `sessions.actingOrganisationId` for that session only; the rest of
  the application is unchanged because it already scopes every query by the session's organisation.
- A banner shows while acting in a client organisation; **Return home** ends it.
- The role is re-checked on every request: removing it ends acting immediately, even inside an open session.
- API: `GET/POST /api/v1/platform/organisations`, `POST /api/v1/platform/organisations/{id}/enter` (all `platform.manage`).

## Safeguards (so the client can trust the operator)

- **Audited in the client's own trail:** `platform.organisation_enter` is written to the organisation being entered, before
  access is granted (no record, no access). Every action afterwards is recorded in that organisation with the platform
  owner's user id as actor.
- **Not grantable through the application:** the users API refuses to grant or create `PLATFORM_OWNER`. It is granted only
  with the command line: `pnpm --filter @dpms/api admin:grant-platform-owner <email>` (audited as `user.grant_platform_owner`).
- **MFA is mandatory in production:** the production policy refuses to start unless `PLATFORM_OWNER` is in `MFA_REQUIRED_ROLES`.
- Per session: acting in one organisation never leaks to another session of the same user.
- Tests: `test/platform.int-spec.ts`, `access/permissions.spec.ts`, `config/env.spec.ts`, and the route sweep in `test/authz-matrix.int-spec.ts`.

## Things to decide before client data exists

- Operator access to patient data must be covered by the operator agreement with each client and the privacy notice (POPIA);
  this is a legal decision, not something the code settles (docs 23, 25).
- Keep the number of platform owners very small, and prefer entering a client only when needed (support, onboarding).
- Creating a client's first owner: create the organisation, **Enter** it, then add the owner under Staff. (A dedicated
  onboarding flow is not built.)

## Rollback

`prisma/migrations/20261127120000_platform_owner/rollback.sql`. PostgreSQL cannot drop an enum value, so the `PLATFORM_OWNER`
value stays in the type but is inert once the assignments are deleted.
