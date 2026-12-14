# Endpoints Hub Self-Hosted — pilot plan

Status: design baseline; not an installer or a release.

## Scope and branch policy

- Keep Railway on `release/final-stable`. Develop and review the on-premises edition on `release/self-hosted` in both the frontend and API repositories. Bring shared fixes across deliberately with tests; do not deploy the internal edition to Railway.
- Baselines: Web `ba42388823f6e356f52562c5296dccac25ed7e57`; API `59526edf64d0d26e464ebfde1a0e588ef7b7d588`.
- Pilot: one customer-managed internal server, one organization/team, one QC system, and synthetic data. No production APIs, internet dependency, public registration, billing integration, or automatic upgrades.

## 1. Start here: prove a fresh offline install

1. Add a separate frontend build targeting same-origin `/api` and `/hubs`. Put the UI and a private API behind one internal HTTPS origin. Keep the current cloud build unchanged. Audit fonts, assets, email, telemetry and any outbound connection at runtime.
2. Package pinned Web/API container images with an install manifest, configuration template and health checks. Start with a separately provisioned SQL Server test database; runtime identity is least-privilege, credentials are provided by the installer, and migrations run explicitly before readiness. No hosted connection strings or default credentials.
3. Define a supported first-admin bootstrap that only works for a fresh installation, takes local administrator authorization, and cannot be reused. Add the initial organization owner as a separate role. Keep mail optional; cloud email and billing are not prerequisites for local sign-in.
4. Verify clean database install, local sign-in, organization selection, and team → system → environment → endpoint. Restart and confirm persistence. Run the browser and API with public internet egress denied and verify the browser never attempts to use the cloud API.

## 2. Prove one internal QC workflow

- Start with manual OpenAPI upload and validation. For URL sync, accept only exact internal sources approved by the installation administrator. Keep location checks and network boundaries; use a restricted path to the test source rather than enabling arbitrary intranet access. No DNS ownership challenge for the customer-approved internal source.
- Sync a synthetic document twice, change one operation, then resync. Confirm no duplicates, updates are correct, and endpoint standards report a match and a mismatch. Show permission failures and sync errors clearly. Keep automated scheduling and outbound request execution off until separately reviewed and tested.
- Confirm access separation for owner vs member and check that organization data, credentials, and logs do not leave the internal network.

## 3. Prove updates and recovery before the pilot handoff

- Produce a versioned offline bundle with a signed manifest containing the paired Web/API image digests. Document how an administrator verifies and imports it, backs up the database, applies migrations, and confirms health.
- Rehearse backup/restore on a disposable SQL Server target and validate the previous application/database combination after a failed upgrade. Do not assume an older application binary can run against the upgraded schema.
- Call it a pilot candidate only when clean install, offline usage, QC import/sync, and upgrade/recovery have passed with synthetic data. Internal stakeholders must approve any trial on their network. No customer production commitments before these gates.
