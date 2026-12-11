<!-- YXZYS | saeng-il ai [integration] — © YXZYS @ saengil.ai -->
<!-- yxzys:sg:ai -->

# Bridge Access and Recovery (Antigravity)

Read this when Premiere MCP tools are unavailable, a connection check fails, a call times out, or Premiere returns `HOST_RECOVERY_REQUIRED`.

## Missing tools or host connection

- **Verify plugin & MCP registration first.** Check that the `dental` plugin is installed and enabled (`agy plugin list`) and that `ppro` (or `premiere-pro-leancoderkavy`) appears in the active session's `<mcp_servers>` list. Do not dump environment variables or credentials into the conversation.
- **Verify prerequisites on a new machine.** The Premiere bridge requires Node.js `>=20.19.0` on `PATH` and the Adobe Premiere CEP panel installed via `scripts/setup-premiere-cep.sh` (or `npx -y premiere-pro-mcp@1.31.0 --install-cep`).
- **Distinguish config readiness from live host access.** A configured server, successful tool listing, or `--doctor` result establishes only its stated readiness boundary. Require a live `verify_premiere_connection` result for host access. A reachable host with no open project/sequence is a different state from a disconnected connector.
- **Locate the CEP extension.** On macOS, the CEP extension normally installs under `~/Library/Application Support/Adobe/CEP/extensions/MCPBridgeCEP`; inside Premiere Pro, open **Window > Extensions > MCP for Adobe Premiere Pro**. These are local discovery hints, not authorization to reinstall or restart Premiere without consent.
- **Diagnose stalls safely.** Use `get_bridge_telemetry` when CEP stalls: it reads bridge status without queuing another host command. A modal dialog, stopped panel, busy export, and dead connector need different responses. Resolve the reported condition within the user's scope; never force-quit Premiere or dismiss a dialog that would discard work.
- **Preserve unsaved work before restarts.** A newly installed panel may require restarting Premiere. Preserve unsaved work in a verified working copy and obtain restart/destination approval before restarting.
- **Avoid one-shot MCP subprocesses.** Prefer reconnecting the configured Antigravity MCP server. Never spawn disposable per-operation MCP subprocesses against a live Premiere host: abandoned process leases can block subsequent saves.
- **Respect capability boundaries.** Missing capability is not permission to enable `unsafe-script`, broaden tool authority, install another server, or bypass a host refusal through UI automation.

## Timed-out or uncertain operations

1. **Stop dependent mutations.** A request timeout does not cancel accepted Premiere/AME work. Call `get_last_operations`; inspect both recent history and all reported running operations. Never resend an operation that is running or already succeeded. Server history is process-local, so empty history after reconnect is not proof of nonexecution.
2. **Inspect host recovery state.** Call `inspect_operation_recovery` for the backend used. Keep its exact recovery and host-state revisions. Inspect the intended project and affected sequence/clip identities, timeline/source tick ranges, and relevant properties against the last verified snapshot and requested operation.
3. **Reconcile explicitly.** Determine whether the operation landed, partially landed, or remains unknown. Report uncertainty rather than claiming a rollback. Never replay a consumed operation ID or delete recovery/ledger files.
4. **User-reviewed acknowledgement.** `acknowledge_operation_recovery` acknowledges **user-reviewed reconciliation**. Present the reconciliation and obtain user review before calling it. A general request to save or edit is not evidence that uncertain execution was reviewed.
5. **Acknowledge exact revisions.** Only after user review and current-state reconciliation, acknowledge the exact latest revisions with `reviewed: true` and any required backend revision fields. If host state changed, inspect again. Acknowledgement neither undoes an operation nor authorizes replay.
6. **Resume cleanly.** A verified `not_applied` operation may be retried per its idempotency contract; a running, applied, partial, or unknown operation must not be blindly repeated. Regenerate any single-use preview whose token or target state expired.

For a confirmed stale `abandoned_process_lease`, the sequence can match the last verified state while the connector still blocks a save. Reconcile and review the stale lease through the same contract, then issue the still-needed save. Do not infer a damaged project from the lease alone.

If telemetry or inspection cannot resolve the condition, stop host mutations and report the specific blocker and last verified save. Ask only for the missing user action or decision; do not retry a failed call in a loop.

## Receipt discrepancies

Some operations may return handler-level `data.verified: true` with a generic `committed_unverified` receipt. Read back the exact affected property independently (e.g., track names after `rename_track`). Preserve both evidence boundaries; never treat a handler flag as proof of every side effect or rendered behavior.
