# Backlog Plans

This folder holds deferred or future plans for this feature.

## What Goes Here

- Plans that are not yet ready for implementation
- Ideas that need more research before becoming active plans
- Work deferred from active plans (scope reduction)

## Lifecycle

When ready to start, move the plan to `active/`.

## Required Metadata

Every `*_NOTE_*.md` file starts with YAML frontmatter so
`vc-audit-plans/scripts/validate-backlog-notes.mjs` can parse it:

```yaml
---
status: done-with-gap   # or BLOCKED
item: Short name of the deferred item
reason: Why it is deferred and what unblocks it
---
```

Use `done-with-gap` for scope deliberately deferred from a completed phase and `BLOCKED` when the
item cannot proceed at all.
