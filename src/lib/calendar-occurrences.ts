import type { CalendarCommitment } from "../types/nexus";
import {
  APP_TIMEZONE as TZ,
  dateKey as localYmd,
  civilDate,
  shiftDate,
} from "./dates";
export type CalendarOccurrence = {
  id: string;
  sourceId: string;
  title: string;
  category: string;
  note: string | null;
  start: Date;
  end: Date;
  isFixed: boolean;
  isOptional: boolean;
};
function localWeekday(date: Date) {
  const key = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    weekday: "short",
  }).format(date);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(key);
}
export function atTime(ymd: string, value: string) {
  return new Date(
    `${ymd}T${value.length === 5 ? value + ":00" : value.slice(0, 8)}-03:00`,
  );
}
function recurringOccurrence(
  item: CalendarCommitment,
  day: Date,
): CalendarOccurrence | null {
  if (!item.start_time || !item.end_time || !item.weekdays.length) return null;
  const ymd = localYmd(day);
  if (item.active_from && ymd < item.active_from) return null;
  if (item.active_until && ymd > item.active_until) return null;
  if (!item.weekdays.includes(localWeekday(day))) return null;
  return {
    id: `${item.id}:${ymd}`,
    sourceId: item.id,
    title: item.title,
    category: item.category,
    note: item.note,
    start: atTime(ymd, item.start_time),
    end: atTime(ymd, item.end_time),
    isFixed: item.is_fixed,
    isOptional: item.is_optional,
  };
}
export function occurrencesForDay(
  commitments: CalendarCommitment[],
  day: Date,
) {
  const ymd = localYmd(day),
    output: CalendarOccurrence[] = [];
  commitments.forEach((item) => {
    if (item.starts_at && item.ends_at) {
      const start = new Date(item.starts_at),
        end = new Date(item.ends_at),
        endProbe = new Date(end.getTime() - 1000);
      if (
        Number.isFinite(+start) &&
        Number.isFinite(+end) &&
        end > start &&
        ymd >= localYmd(start) &&
        ymd <= localYmd(endProbe)
      )
        output.push({
          id: item.id,
          sourceId: item.id,
          title: item.title,
          category: item.category,
          note: item.note,
          start,
          end,
          isFixed: item.is_fixed,
          isOptional: item.is_optional,
        });
      return;
    }
    const occurrence = recurringOccurrence(item, day);
    if (occurrence && occurrence.end > occurrence.start)
      output.push(occurrence);
  });
  return output.sort((a, b) => a.start.getTime() - b.start.getTime());
}
export function upcomingOccurrences(
  commitments: CalendarCommitment[],
  now = new Date(),
  days = 8,
) {
  const output: CalendarOccurrence[] = [];
  for (let index = 0; index < days; index += 1) {
    const day = shiftDate(civilDate(localYmd(now)), index);
    occurrencesForDay(commitments, day).forEach((item) => {
      if (item.end > now) output.push(item);
    });
  }
  return output.sort((a, b) => a.start.getTime() - b.start.getTime());
}
