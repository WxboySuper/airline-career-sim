import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
const airports = JSON.parse(
  readFileSync(new URL("../../data/curated/airports.json", import.meta.url), "utf8")
);
function setup() {
  const elements = {};
  for (const [, id] of html.matchAll(/ id="([^"]+)"/g))
    elements[id] = {
      style: {},
      children: [],
      append(child) {
        this.children.push(child);
      }
    };
  elements.load.value = "4";
  let tick;
  const context = {
    document: {
      getElementById: (id) => elements[id],
      createElement: () => ({ setAttribute() {} })
    },
    setInterval(fn) {
      tick = fn;
      return 1;
    },
    clearInterval() {
      tick = null;
    }
  };
  runInNewContext(html.split("<script>")[1].split("</script>")[0], context);
  return {
    elements,
    advance(n) {
      for (let i = 0; i < n; i++) tick?.();
    },
    catalog: JSON.parse(runInNewContext("JSON.stringify(airports)", context))
  };
}
test("all displayed locations match curated coordinates", () => {
  for (const [code, record] of Object.entries(setup().catalog)) {
    const a = airports["K" + code];
    assert.deepEqual(record, [a.city, a.latitude, a.longitude]);
  }
});
test("dispatch locks the plan and settles only once after returning", () => {
  const { elements: e, advance } = setup();
  assert.match(e.clock.textContent, /Paused/);
  assert.equal(e.net.textContent, "$140");
  e.run.onclick();
  assert.ok(e.load.disabled);
  advance(13);
  assert.match(e.status.textContent, /Turning/);
  e.run.onclick();
  advance(50);
  assert.match(e.clock.textContent, /09:05/);
  e.run.onclick();
  advance(18);
  assert.equal(e.cash.textContent, "$18,500");
  advance(10);
  assert.equal(e.cash.textContent, "$18,640");
  assert.ok(e.run.disabled);
  e.reset.onclick();
  assert.equal(e.cash.textContent, "$18,500");
  assert.equal(e.load.disabled, false);
});
test("changing destination and load updates the rotation and warns of losses", () => {
  const { elements: e, advance } = setup();
  e.choices.children[0].onclick();
  assert.match(e.back.textContent, /09:40/);
  e.load.value = "2";
  e.load.oninput();
  assert.equal(e.net.textContent, "-$130");
  assert.match(e.risk.textContent, /loses cash/);
  e.run.onclick();
  advance(20);
  assert.equal(e.cash.textContent, "$18,370");
});
