import test from "node:test";
import assert from "node:assert/strict";
import { AuthSessionMissingError } from "@supabase/supabase-js";
import { createWorkspaceSync } from "../src/lib/workspace-sync.ts";

function setup(overrides = {}) {
  const events = [],
    calls = [];
  const state = { user: { id: "a" }, day: "2026-12-31" };
  const source = {
    currentUser: async () => state.user,
    today: () => state.day,
    bootstrap: async () => calls.push("boot"),
    ensureDay: async (id) => calls.push(id + " " + state.day),
    load: async (id) => id,
    ...overrides,
  };
  const sync = createWorkspaceSync(source, {
    reset: (id) => events.push(["reset", id]),
    ready: (value) => events.push(["ready", value]),
    failed: (error) => events.push(["failed", error.message]),
    settled: () => events.push(["settled"]),
  });
  sync.start();
  return { sync, source, events, calls, state };
}

test("late sign-out or failed identity lookup cannot clear a newer workspace", async () => {
  for (const fail of [false, true]) {
    const pending = Promise.withResolvers();
    const { sync, source, events } = setup({
      currentUser: () => pending.promise,
    });
    const old = sync.refresh();
    source.currentUser = async () => ({ id: "b" });
    await sync.refresh();
    if (fail) pending.reject(new Error("late"));
    else pending.resolve(null);
    await old;
    assert.deepEqual(events, [["reset", "b"], ["ready", "b"], ["settled"]]);
  }
});

test("initialization is isolated between accounts even while the previous bootstrap is pending", async () => {
  const pending = Promise.withResolvers(),
    started = Promise.withResolvers();
  const { sync, source, events, calls, state } = setup({
    bootstrap: () => {
      started.resolve();
      return pending.promise;
    },
  });
  const old = sync.refresh();
  await started.promise;
  state.user = { id: "b" };
  source.bootstrap = async () => calls.push("b boot");
  await sync.refresh();
  pending.resolve();
  await old;
  assert.deepEqual(calls, ["b boot", "b 2026-12-31"]);
  assert.deepEqual(events, [
    ["reset", "a"],
    ["reset", "b"],
    ["ready", "b"],
    ["settled"],
  ]);
});

test("concurrent refresh shares one journey and discards stale reads", async () => {
  const pending = Promise.withResolvers(),
    started = Promise.withResolvers();
  const { sync, source, calls, events } = setup({
    ensureDay: () => {
      calls.push("journey");
      started.resolve();
      return pending.promise;
    },
  });
  const first = sync.refresh();
  await started.promise;
  const second = sync.refresh();
  pending.resolve();
  await Promise.all([first, second]);
  const oldLoad = Promise.withResolvers(),
    loading = Promise.withResolvers();
  source.load = () => {
    loading.resolve();
    return oldLoad.promise;
  };
  const old = sync.refresh();
  await loading.promise;
  source.load = async () => "new";
  await sync.refresh();
  oldLoad.resolve("old");
  await old;
  assert.deepEqual(calls, ["boot", "journey"]);
  assert.deepEqual(events, [
    ["reset", "a"],
    ["ready", "a"],
    ["settled"],
    ["ready", "new"],
    ["settled"],
  ]);
});

test("sign-out and unmount invalidate pending loads and release initialization", async () => {
  const { sync, source, state, calls, events } = setup();
  await sync.refresh();
  state.user = null;
  await sync.refresh();
  assert.deepEqual(events.slice(-2), [["reset", null], ["settled"]]);
  state.user = { id: "a" };
  const pending = Promise.withResolvers(),
    started = Promise.withResolvers();
  source.load = () => {
    started.resolve();
    return pending.promise;
  };
  const old = sync.refresh();
  await started.promise;
  sync.stop();
  await sync.refresh();
  events.length = 0;
  pending.reject(new Error("late"));
  await old;
  assert.deepEqual(events, []);
  sync.start();
  source.load = async () => "restored";
  await sync.refresh();
  assert.deepEqual(events, [
    ["reset", "a"],
    ["ready", "restored"],
    ["settled"],
  ]);
  assert.equal(calls.filter((x) => x === "boot").length, 3);
});

test("failed setup retries only the failed stage and reports the error", async () => {
  for (const stage of ["bootstrap", "ensureDay"]) {
    const { sync, source, calls, events } = setup();
    const run = source[stage];
    let n = 0;
    source[stage] = async (...args) => {
      if (++n === 1) throw new Error("offline");
      return run(...args);
    };
    await sync.refresh();
    assert.deepEqual(events.slice(-2), [["failed", "offline"], ["settled"]]);
    await sync.refresh();
    assert.deepEqual(events.slice(-2), [["ready", "a"], ["settled"]]);
    assert.deepEqual(calls, ["boot", "a 2026-12-31"]);
  }
});

test("civil midnight during preparation or load never publishes yesterday as today", async () => {
  for (const stage of ["ensureDay", "load"]) {
    const { sync, state, source, calls, events } = setup();
    const run = source[stage];
    source[stage] = async (id) => {
      const day = state.day;
      await run(id);
      state.day = "2027-01-01";
      return day;
    };
    if (stage === "ensureDay") source.load = async () => state.day;
    await sync.refresh();
    assert.deepEqual(calls, ["boot", "a 2026-12-31", "a 2027-01-01"]);
    assert.deepEqual(events, [
      ["reset", "a"],
      ["ready", "2027-01-01"],
      ["settled"],
    ]);
  }
});

test("missing session clears the current account, transient network errors do not", async () => {
  const { sync, source, events } = setup();
  await sync.refresh();
  events.length = 0;
  source.currentUser = async () => {
    throw new Error("offline");
  };
  await sync.refresh();
  assert.deepEqual(events, [["failed", "offline"], ["settled"]]);
  events.length = 0;
  source.currentUser = async () => {
    throw new AuthSessionMissingError();
  };
  await sync.refresh();
  assert.deepEqual(events, [["reset", null], ["settled"]]);
});

test("a stale Supabase session error cannot clear a newer login", async () => {
  const pending = Promise.withResolvers();
  const { sync, source, events } = setup({
    currentUser: () => pending.promise,
  });
  const old = sync.refresh();
  source.currentUser = async () => ({ id: "b" });
  await sync.refresh();
  pending.reject(new AuthSessionMissingError());
  await old;
  assert.deepEqual(events, [["reset", "b"], ["ready", "b"], ["settled"]]);
});
