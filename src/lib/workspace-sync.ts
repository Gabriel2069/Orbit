import { isAuthSessionMissingError } from "@supabase/supabase-js";

type Source<T> = {
  currentUser: () => Promise<{ id: string } | null>;
  today: () => string;
  bootstrap: () => Promise<void>;
  ensureDay: (userId: string) => Promise<unknown>;
  load: (userId: string) => Promise<T>;
};
type Sink<T> = {
  reset: (userId: string | null) => void;
  ready: (workspace: T) => void;
  failed: (error: unknown) => void;
  settled: () => void;
};

// Share in-flight work and cache success only within one account or civil day.
function once(run: () => Promise<unknown>) {
  let pending: Promise<unknown> | undefined;
  return () =>
    (pending ??= run().catch((error) => {
      pending = undefined;
      throw error;
    }));
}

export function createWorkspaceSync<T>(source: Source<T>, sink: Sink<T>) {
  let revision = 0;
  let active = false;
  let session:
    | {
        id: string;
        bootstrap: ReturnType<typeof once>;
        journey?: { day: string; ensure: ReturnType<typeof once> };
      }
    | undefined;

  async function refresh() {
    if (!active) return;
    const ticket = ++revision;
    const current = () => ticket === revision;
    try {
      const user = await source.currentUser().catch((error: unknown) => {
        // Supabase may report a missing session without emitting SIGNED_OUT.
        if (isAuthSessionMissingError(error)) return null;
        throw error;
      });
      if (!current()) return;
      if (!user) {
        session = undefined;
        sink.reset(null);
        return;
      }
      const { id } = user;
      if (session?.id !== id) {
        session = { id, bootstrap: once(source.bootstrap) };
        sink.reset(id);
      }
      const owner = session;
      await owner.bootstrap();
      if (!current()) return;
      // If a request straddles midnight, prepare the new day before displaying it.
      for (let attempt = 0; attempt < 2; attempt++) {
        const day = source.today();
        if (owner.journey?.day !== day) {
          owner.journey = { day, ensure: once(() => source.ensureDay(id)) };
        }
        await owner.journey.ensure();
        if (!current()) return;
        if (day !== source.today()) continue;
        const result = await source.load(id);
        if (!current()) return;
        if (day !== source.today()) continue;
        sink.ready(result);
        return;
      }
      throw new Error("A data mudou durante a atualização. Tente novamente.");
    } catch (error) {
      if (current()) sink.failed(error);
    } finally {
      if (current()) sink.settled();
    }
  }

  return {
    refresh,
    start() {
      active = true;
    },
    stop() {
      active = false;
      revision++;
      session = undefined;
    },
  };
}
