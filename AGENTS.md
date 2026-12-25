# Codex and AI contributor instructions

Act as the implementation engineer and maintain the project board during every work session. Use this repository as shared memory across sessions. The founder wants development to start before the rest of the interview. Do not launch external agents or send project data to AI services without the user's authorization.

## Start a session

1. Read README.md, TODO.md and the latest PROGRESS.md entry. Inspect existing changes and preserve unrelated work. The latest explicit founder answer supersedes an older project assumption. Record the change in README.md. Treat docs/original-brief.md as historical ideas only.
2. Run npm run progress and npm run check. Record any pre-existing failure. Resume the ACTIVE item if appropriate, otherwise pick the first READY item with satisfied dependencies, unless the user requested a different task. Mark it ACTIVE in TODO.md before changing code. Keep one ACTIVE item.
3. For a large task, split it into independently verifiable rows with stable RM-IDs. Keep original dependencies and acceptance criteria visible. Use WAIT with an exact blocker for external decisions, devices or incomplete dependencies. Never invent an answer to clear a blocker. Move on to independent work. Ask one concrete question only when work depends on it.

## Implement and review

- Work in small runnable changes. Add a regression test, implement the requirement, then review the diff for missed edge cases. Treat AI suggestions as hypotheses. Check them against the confirmed decisions and test output.
- Keep monetary calculations in integer centimes or precise decimals. Prevent negative tracked stock. Verify retries, simultaneous sales, role restrictions, audit evidence and isolation where relevant. Keep owner metrics outside cashier payloads.
- Never commit secrets, customer records or real payment data. Use synthetic fixtures. Do not claim device support based on a mock. Avoid expanding beyond the selected task to implement speculative features.
- If a human or another authorized AI has updated the board, reread and merge their work before writing. Preserve original IDs. No external AI integration is required for this workflow.

## Close every session

1. Run relevant tests and npm run check. As tooling grows, add type checks, lint, builds and integration checks to the check script. Record skipped checks and why. A green unit suite alone cannot verify a hardware feature.
2. Mark DONE only when the row's acceptance criteria pass. Cite a test path, command or reproducible observation in the evidence field. Otherwise retain ACTIVE with an exact next action or WAIT with a reason. Re-evaluate dependent tasks and promote newly unblocked work to READY.
3. Append a dated entry to PROGRESS.md with task IDs, changed behavior, files, commands and results, unresolved issues and the next concrete action. Update README.md when decisions, setup or usage change. Keep all three files consistent.
4. Run npm run check again on the final state. Report completed work, failed or skipped checks, remaining blockers and next action. Board counts measure tasks only. Never infer a release percentage or time estimate from those counts.
