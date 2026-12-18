---
name: 🐛 Bug report
about: Something in the simulation, data, API or UI behaves wrongly
title: "[BUG] <area>: <short symptom>"
labels: ["bug", "scope:v1"]
---

<!--
Plain, direct sentences. Say what is wrong first. No em dashes, no filler.
Add one `area:*` label (data, aircraft, airports-routes, scheduling, simulation, catch-up, progression, contracts, partner, finance, api, persistence, ui, quality, foundation) and a priority (P0 to P2) when you file it.
-->

## 🐛 What is wrong

<!-- One or two sentences. Expected behavior versus actual behavior. -->

**Expected:**

**Actual:**

## 🔁 How to reproduce

<!-- Exact steps, input values or a failing test. A minimal vitest case that fails is best. -->

1. 
2. 
3. 

**Code involved:** <!-- files and functions, for example packages/game-core/src/index.ts `validateScheduledFlight` -->

**Design doc that defines the correct behavior:** <!-- for example docs/TimeSystem.md, or "none found" -->

## 💥 Impact

- [ ] Breaks the founder-to-partner trunk path
- [ ] Produces wrong money, time or save data
- [ ] Wrong message or error shown to the player
- [ ] Edge case only, trunk path still works

## 🧪 Suggested test

<!-- Behavior-first test that would catch this. Bug fixes must ship with a test that reproduces the failure. -->

## 🧾 Environment

- Commit or branch:
- Command run, with output if it failed:

Authored by: <model ID> via <harness>
