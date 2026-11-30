---
name: note:pvl-high-risk-pack-instruction
description: "Harness gap: PVL requires a high-risk pack but never tells the execute agent to produce one, so auth-surface work hands off without review-decision.json"
date: 26-11-26
feature: launch-readiness
---

# PVL high-risk pack is required but not delegated

status: OPEN — harness/template fix, surfaced by `public-self-register-disable` (26-11-26)
item: process quality
priority: LOW (process; no product impact)

## Gap

`vc-validate-agent` correctly records "High-risk pack: required" in the Validate Contract, and `vc-risk-evidence-pack` defines the 5-artifact schema. But the contract's **Execute-agent instructions** never include "create the pack", and EXECUTE is scoped to S1-S4 (code, tests, docs). Result: the follow-up reached EVL with **no** `harness/<task>/review-decision.json`, and the pack had to be reconstructed by the orchestrator during EVL.

That means the reviewer's verdict is written by whoever notices the omission — on a high-risk auth change, that is the wrong order (review after hand-off rather than as a precondition for "ready").

## Options

- Add one execute-agent instruction template line: "create `harness/<task>/{risk-gate,context-snippets,verification,adversarial-validation}.json`; `review-decision.json` is written by the reviewer at EVL" — and make the EVL/HANDOFF checklist fail when a required artifact is absent.
- Move pack authorship entirely into EVL and say so in the contract, so EXECUTE never owns it.
- Leave as is and rely on the orchestrator noticing.

## Where to fix

`.claude/skills/vc-validate-findings/SKILL.md` (instruction list template), `.claude/agents/vc-execute-agent.md` (hand-off checklist) and the mirrored `.agents/skills/` / `.codex/agents/` copies, then run `vc-audit-vc`.

## Evidence

`completed/public-self-register-disable_26-11-26/harness/public-self-register-disable/review-decision.json` N7 records the finding; the pack exists now.
