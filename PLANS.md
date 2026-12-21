# F4T Studio update plan

Goal: Improve reliability and operator/customer workflows in three stages while preserving the existing Node.js HTTP server, vanilla frontend, PostgreSQL schema, service catalogue, and stored customer/order data.
Users and use: Studio admins manage bookings and payments; customers place orders, send files, and follow progress.
Must have:
- Stage 1: document and enforce valid order/payment transitions; harden webhook validation/idempotency; protect schedule overlap under concurrent requests; add admin audit history; add regression coverage.
- Stage 2: add server-side admin pagination and filters; make create-order retry safe; improve email/push backlog visibility and retry operations; add structured request/order correlation and health diagnostics without exposing secrets or customer data.
- Stage 3: add customer order timeline and useful admin workflow helpers (quote templates/filters) within the current design; improve network/loading/error and keyboard/accessibility states.
- Use additive PostgreSQL migrations and preserve existing orders/users/files. Keep existing price rules and auth model unless a verified defect requires a narrow fix.
Non-goals: framework rewrite, live deployment, destructive migration, new payment provider, AI chatbot, unrelated course-platform work.
Constraints: source is C:/Users/Admin/Downloads/F4T--main/F4T--main; existing stack is Node.js 24, PostgreSQL, plain HTML/CSS/JS; no secrets or production database access.
Done when:
- Existing and added automated tests pass locally.
- API tests cover state transitions, concurrent/overlapping booking guards, webhook auth/idempotency/amount matching, pagination, and retry-safe order creation.
- The user-facing order timeline and admin changes work at desktop/mobile sizes and expose loading/error states.
- Schema changes are additive and documented; deployment and production DB remain untouched.
Pieces (build order):
1. Stage 1: state model, transactional schedule/payment fixes, audit history, webhook regression tests, update operational docs.
2. Stage 2: admin pagination/filter contract, request idempotency, outbox/health diagnostics, regression tests.
3. Stage 3: create and review static UI mockup, then implement customer timeline and admin workflow improvements, validate interactions/responsive states.
Open questions:
- Assumed payment provider remains the existing SePay/Casso-compatible endpoint; no credentials or live sandbox calls.
- Assumed schema changes are applied only by the app's existing startup schema flow in a later deployment; no production DB writes.
- UI mockup review is needed before real UI changes under the astra-spec-first workflow.

## Implementation status

- Stage 1 implemented order history and stricter webhook amount validation. Booking still uses the existing PostgreSQL transaction lock and overlap check.
- Stage 2 implemented request idempotency, server pagination and filtering, admin diagnostics and notification retry.
- Stage 3 implemented the approved timeline, due date filter, quote note templates and admin history view.
- The mockup was approved. Production deployment and provider delivery require access to the target Render service and its configured integrations.
