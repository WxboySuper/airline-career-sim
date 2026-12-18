<!--
Fill in every section. Delete the guidance comments when you are done.
Write plain, direct sentences. State the key result first. No em dashes, no filler.
Branch from current main. Merge with a merge commit. Commit messages use Conventional Commits.
-->

## 🎯 Scope

<!-- Required. Write this before you start work. -->

**Covers:**

- 

**Does not cover:**

- 

Work outside this scope goes in a separate PR or a GitHub issue, never in this PR.
Every review comment, including automated review (OCR), is checked against this section.

**Linked issue:** Closes #<!-- number --> <!-- or "Refs #n" if the PR only part-delivers the issue -->

**Design docs read:** <!-- e.g. docs/Aircraft.md, docs/OperationsCatchup.md. If none exists for this area, say so and list your assumptions. -->

**Trunk check** (AGENTS.md, "When Unsure"):

- [ ] Supports the founder-to-regional-partner career path (V1 trunk)
- [ ] Adds no branch feature (airport expansion, alliances, cargo, weather, subsidiaries, stock market) and no silent new mechanic. Ideas go in a TODO or an issue.
- [ ] Catch-up still does not accept contracts, buy or lease aircraft, open routes or force story decisions, and shares the engine with manual time advancement

## 🔧 What changed and why

<!-- Open with one or two sentences giving the result. Then short sections, lists or tables.
Name specific code (files, functions) where it helps the reviewer. -->

| Area | Change | Why |
| --- | --- | --- |
|  |  |  |

**What it affects:**

- 

<!-- Simulation rules stay in packages/game-core. Say so here if this PR touches apps/game, apps/server, packages/game-data or persistence. -->

## ✅ How it was tested

<!-- List what you ran and the result. Paste failures as they are. -->

| Check | Command | Result |
| --- | --- | --- |
| Lint | `pnpm lint` |  |
| Typecheck | `pnpm typecheck` |  |
| Tests | `pnpm test` |  |
| Build | `pnpm build` |  |

- [ ] New or changed behavior has behavior-first tests that assert intent, not only that code runs (AGENTS.md, Testing Standards)
- [ ] Bug fixes include a test that reproduced the failure
- [ ] Simulation logic keeps 90% statement and 80% branch coverage
- [ ] Data changes (catalogs, story content) pass schema and consistency tests
- [ ] Simulation logic is not in `apps/*`, and the server does not duplicate `packages/game-core` rules
- [ ] Exported functions, types and classes have JSDoc. No `any`, no `!` non-null assertions, no string-matching on IDs for core decisions
- [ ] Relevant docs in `docs/` updated if behavior or design changed

## 🔁 Review comments and follow-ups

Handle each review comment by checking it against the Scope section:

| Comment is | Action |
| --- | --- |
| In scope and valid | Fix it, reply, resolve. |
| In scope and not valid | Reply with why, resolve. |
| Out of scope and valid | Open a GitHub issue through the GraphQL API (`gh api graphql`) with every field filled in the way the repo organizes issues (labels, type, project, milestone). Reply "Out of scope for this PR, tracked in #N", then resolve. |
| Out of scope and not valid | Reply with why, resolve. |

Do not let a review comment widen the PR.

**Labels set:** <!-- priority (P0 to P2), size, type:*, area:*, and scope:v1 or scope:future -->

**Follow-up issues opened:**

- <!-- "Out of scope for this PR, tracked in #N" -->

<!-- Last line of the description. Fill in your real model ID and harness (Claude Code, Codex CLI or OpenCode).
Do not add a "Generated with ..." line. -->

Authored by: <model ID> via <harness>
