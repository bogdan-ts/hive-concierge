# Integration discovery handoff

Sources: supplied ChatGPT conversation “Agentplace take-home assignment” and the third Builder verification report supplied by the project owner on 2026-12-04. These are reported Preview executions and source observations, not Agentplace tests performed from this repository.

This page records the pre-release discovery phase. See the [execution record](test-results.md) for the later deployment and public verification.

## Reported executed in Preview

- The configured `gpt-6-luna` called fixed Postman Echo GET and POST probes, receiving HTTP 200 with the expected marker and header. This did not access Hive inventory.
- Runtime session context was available. A hashed fingerprint repeated across two turns and changed in a fresh session; the diagnostic exposed no raw session ID. The tool's strict input was empty. The supplied source excerpt reads `ctx.sessionId` from `ToolExecuteContext.sessionId?: string` in `agent-dev-server/vendor/agent-library/tools/tool-model.ts`.
- The Cedar card action carried the exact synthetic room ID. `inspectAgentTurnContext` returned allowlisted action fields marked `untrusted_context_only`; the subsequent, separate `RenderSurface` call used the selected ID. Model-authored rendering is not deterministic data binding or proof of consent.
- Three synthetic cards and the changed selection were visually checked. Builder corrected a wrapping defect.
- The Preview marker presence check returned false. Its value was not exposed. Preview configuration is under Configure → Environment; the supplied source says `settings.ts` loads `.env.runtime` at startup. Published inheritance remains unknown.
- The latest Builder build reported zero errors/warnings and runtime health passed. Previously run focused checks passed 24 tests. Full server/client suites and server typecheck had timed out at 50 seconds; client typecheck was not run.

## Source observations and remaining limits

The supplied excerpts describe `SyntheticRoomResults.tsx` creating action context, `SurfaceRenderer.tsx` sending `metadata.a2uiAction`, `messaging.service.ts` attaching metadata to the turn, and `a2ui-action-block.ts` stating that selection does not authorize a business commitment. Treat this metadata as untrusted input. Session context can support binding after the integration establishes a trusted server-to-server transport; a session ID alone is not authentication.

The agent was unpublished during this discovery phase. Reported visibility options are public, restricted and private; no separate unlisted option was found. Public deployment and its environment setup have not been executed. The account report showed Free and 1,000 wallet credits, but it does not establish model-specific free allowance/billing. No local Agentplace Git repository or CI workflow was found; export/download, Git connection and clean-repository reproducibility remain unverified.

## Backend consequences

Use REST custom backend tools calling the independent service. Keep business invariants and later confirmation/idempotency in PostgreSQL. No external MCP server is required. Runtime session availability is now reported verified in Preview, but this backend has no session transport or authentication implemented yet. Do not promote untrusted action metadata to booking authorization. The current slice exposes only read behavior.

Before integration, configure and check server-side API credentials without exposing values. Verify published environment behavior separately. Publishing requires an owner-selected visibility and confirmation; no publication or account changes were made here. The final public customer journey and source export workflow remain later work.
