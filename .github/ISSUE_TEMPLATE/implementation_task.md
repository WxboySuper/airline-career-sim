---
name: 🛠️ Implementation task
about: A focused slice of the Version 1.0 trunk (code, tests, data, docs or architecture)
title: "[AREA-NN] <outcome>"
labels: ["scope:v1"]
---

<!--
Plain, direct sentences. Keep it to one PR worth of work. No em dashes, no filler.
Set labels: one `type:*` (implementation, architecture, testing, docs, content, data, research), one `area:*`, a priority (P0 to P2) and a size (size:S, size:M, size:L). Add `issue-ready` once every section below is filled in.
-->

## 🎯 Parent tracker

- <!-- for example [SIM-00] Implement shared manual operations simulation engine -->

## 📚 Design references

<!-- Docs to read first, for example README.md, docs/Vision.md, docs/OperationsCatchup.md. If no doc covers this area, say so and list your assumptions. -->

- 

## 🏁 Outcome

<!-- One or two sentences. What exists after this issue that did not before. -->

## 🔗 Dependencies

- None.

## ✅ Implementation checklist

- [ ] 

## 🚫 Non-goals

- Do not implement unrelated future branch features.
- Do not silently add major mechanics outside the documented Version 1.0 trunk.

## 📏 Acceptance criteria

- [ ] The behavior is implemented or documented in the intended subsystem.
- [ ] The change follows the design references and AGENTS.md guardrails.
- [ ] Failure states are explicit and actionable for the next implementer or player-facing UI.

## 🧪 Verification

- [ ] Behavior-first tests that assert intent, not only that code runs.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass.
- [ ] Simulation logic stays in `packages/game-core`.
