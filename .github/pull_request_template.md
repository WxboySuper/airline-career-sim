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

## 🔧 What changed and why

<!-- Open with one or two sentences giving the result. Then short sections, lists or tables.
Name specific code (files, functions) where it helps the reviewer. -->

| Area | Change | Why |
| --- | --- | --- |
|  |  |  |

**What it affects:**

- 

<!-- Simulation rules stay in packages/game-core. Say so here if this PR touches UI, API, persistence or data. -->

## ✅ How it was tested

<!-- List what you ran and the result. Paste failures as they are. -->

| Check | Command | Result |
| --- | --- | --- |
| Lint | `pnpm lint` |  |
| Typecheck | `pnpm typecheck` |  |
| Tests | `pnpm test` |  |
| Build | `pnpm build` |  |

- [ ] New or changed behavior has behavior-first tests (see AGENTS.md, Testing Standards)
- [ ] Bug fixes include a test that reproduced the failure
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

**Follow-up issues opened:**

- <!-- "Out of scope for this PR, tracked in #N" -->

<!-- Last line of the description. Fill in your real model ID and harness (Claude Code, Codex CLI or OpenCode).
Do not add a "Generated with ..." line. -->

Authored by: <model ID> via <harness>
