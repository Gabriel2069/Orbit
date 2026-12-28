// Divide each overlapping group independently. Touching intervals can reuse the same lane.
export function weekLayout<T extends { start: Date; end: Date }>(
  midnight: Date,
  events: T[],
) {
  const minute = (d: Date) => (+d - +midnight) / 60000;
  const spans = events
    .filter(
      (e) =>
        Number.isFinite(+e.start) && Number.isFinite(+e.end) && e.start < e.end,
    )
    .map((event) => ({
      event,
      from: Math.max(0, minute(event.start)),
      to: Math.min(1440, minute(event.end)),
      lane: 0,
      lanes: 1,
    }))
    .filter((e) => e.to > e.from)
    .sort((a, b) => a.from - b.from || b.to - a.to);
  const ends: number[] = [];
  let first = 0,
    last = 0;
  function finish(end: number) {
    for (let i = first; i < end; i++) spans[i].lanes = ends.length;
  }
  spans.forEach((e, i) => {
    if (e.from >= last) {
      finish(i);
      first = i;
      ends.length = 0;
    }
    const available = ends.findIndex((end) => end <= e.from);
    e.lane = available < 0 ? ends.length : available;
    ends[e.lane] = e.to;
    last = Math.max(last, e.to);
  });
  finish(spans.length);
  return spans;
}
