import { test } from "node:test";
import assert from "node:assert/strict";
import { weekLayout } from "../src/lib/week-layout.ts";
const midnight = new Date("2026-12-26T00:00:00-03:00");
const at = (mins) => new Date(+midnight + mins * 60000);
const span = (a, b) => ({ start: at(a), end: at(b) });
test("week clips overnight spans at Brasília midnight and excludes boundaries and reversed ranges", () => {
  assert.deepEqual(
    weekLayout(midnight, [
      span(-20, 0),
      span(-55, 30),
      span(100, 0),
      span(1300, 1600),
      span(1440, 1600),
    ]).map(({ from, to }) => [from, to]),
    [
      [0, 30],
      [1300, 1440],
    ],
  );
});
test("week shares space only inside overlapping groups, reusing released lanes", () => {
  const events = [span(15, 20), span(0, 18), span(5, 15), span(20, 31)];
  assert.deepEqual(
    weekLayout(midnight, events).map(({ lane, lanes }) => [lane, lanes]),
    [
      [0, 2],
      [1, 2],
      [1, 2],
      [0, 1],
    ],
  );
  assert.equal(events[0].start.getTime(), +at(15));
});
