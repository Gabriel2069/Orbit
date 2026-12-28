import type { NexusWorkspace } from "../types/nexus";
import { buildExecutionPlan } from "./execution-plan";
import { APP_TIMEZONE as TZ, dateKey, civilDate, shiftDate } from "./dates";
import { capacityBetween } from "./time-capacity";
import {
  atTime,
  occurrencesForDay,
  upcomingOccurrences,
  type CalendarOccurrence,
} from "./calendar-occurrences";
export { occurrencesForDay, upcomingOccurrences, type CalendarOccurrence };
export type RoutineSuggestion = {
  kind:
    | "commitment"
    | "focus"
    | "transition"
    | "recovery"
    | "personal"
    | "social"
    | "hair"
    | "family"
    | "shutdown"
    | "free";
  title: string;
  detail: string;
  durationMinutes?: number;
  missionId?: string;
  actionPath?: string;
  actionLabel?: string;
  optional?: boolean;
};
export type RoutineContext = {
  now: Date;
  current: CalendarOccurrence | null;
  next: CalendarOccurrence | null;
  today: CalendarOccurrence[];
  upcoming: CalendarOccurrence[];
  freeMinutes: number;
  loadMinutes: number;
  load: "leve" | "normal" | "cheio";
  nextExam: CalendarOccurrence | null;
  daysToExam: number | null;
  suggestion: RoutineSuggestion;
  later: RoutineSuggestion | null;
};
function clock(value: Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}
function isTimedCommitment(event: CalendarOccurrence) {
  return event.end.getTime() - event.start.getTime() < 20 * 60 * 60_000;
}
function isBlocking(event: CalendarOccurrence) {
  return !event.isOptional && isTimedCommitment(event);
}
export function formatOccurrenceTime(event: CalendarOccurrence) {
  const sameDay = dateKey(event.start) === dateKey(event.end),
    date = new Intl.DateTimeFormat("pt-BR", {
      timeZone: TZ,
      weekday: "short",
      day: "2-digit",
      month: "short",
    })
      .format(event.start)
      .replace(".", "");
  if (!isTimedCommitment(event)) return date;
  return sameDay ? `${clock(event.start)}–${clock(event.end)}` : date;
}
function suggestionForWindow(
  plan: ReturnType<typeof buildExecutionPlan> | null,
  now: Date,
  free: number,
  load: RoutineContext["load"],
): RoutineSuggestion {
  const cutoff = atTime(dateKey(now), "22:00");
  if (!plan || now >= cutoff)
    return {
      kind: "shutdown",
      title: "Fim do dia",
      detail: "Confira o que ficou em aberto e organize amanhã.",
      actionLabel: "Ver rotinas",
      actionPath: "/hoje?view=rotinas",
    };
  const boundary = plan.blocker;
  if (boundary && boundary.start <= now)
    return {
      kind: "commitment",
      title: boundary.title,
      detail: "Até " + clock(boundary.end),
      actionLabel: "Ver horários",
      actionPath: "/estudos?view=horarios",
    };
  if (boundary && boundary.start < cutoff && plan.available < 15)
    return {
      kind: "transition",
      title: boundary.title,
      detail:
        "Começa às " +
        clock(boundary.start) +
        ". Você tem " +
        plan.available +
        " min até lá.",
      actionPath:
        boundary.source === "Estudos"
          ? "/estudos?view=horarios"
          : "/calendario",
      actionLabel: "Ver horários",
    };
  const step = plan.steps.find(
    (s) => s.minutes <= free && s.minutes <= plan.readiness.focusMinutes,
  );
  if (step && load !== "cheio") {
    const params = new URLSearchParams({
      minutes: String(step.minutes),
      mission: step.mission.id,
    });
    return {
      kind: "focus",
      title: step.mission.title,
      detail:
        step.reason +
        " · " +
        step.minutes +
        (step.estimated ? " min estimados" : " min") +
        (step.project ? " · " + step.project.name : ""),
      durationMinutes: step.minutes,
      missionId: step.mission.id,
      actionPath: "/foco?" + params,
      actionLabel: "Preparar foco",
    };
  }
  if (plan.inbox)
    return {
      kind: "free",
      title: "Caixa de entrada",
      detail:
        plan.inbox === 1
          ? "Uma ideia aguarda decisão."
          : plan.inbox + " entradas aguardam decisão.",
      actionPath: "/inbox",
      actionLabel: "Organizar",
    };
  return {
    kind: "free",
    title:
      load === "cheio"
        ? "Agenda cheia"
        : plan.candidateCount
          ? "Planeje o próximo bloco"
          : "Agenda aberta",
    detail:
      boundary && boundary.start < cutoff
        ? "Próximo compromisso às " +
          clock(boundary.start) +
          " · " +
          boundary.title
        : plan.candidateCount
          ? "Ajuste o tempo disponível e escolha uma missão."
          : "Consulte os próximos dias ou reserve um tempo para você.",
    actionPath: plan.candidateCount ? "/planejamento" : "/calendario",
    actionLabel: plan.candidateCount ? "Planejar" : "Ver semana",
  };
}
export function getRoutineContext(
  workspace: NexusWorkspace,
  now = new Date(),
): RoutineContext {
  const key = dateKey(now),
    today = occurrencesForDay(workspace.calendarCommitments, now),
    upcoming = upcomingOccurrences(workspace.calendarCommitments, now, 10);
  const current =
    today.find((e) => isBlocking(e) && e.start <= now && e.end > now) ?? null;
  const next = upcoming.find((e) => isBlocking(e) && e.start > now) ?? null;
  const cutoff = atTime(key, "22:00");
  const untilCutoff = Math.floor((+cutoff - +now) / 60000);
  const plan =
    current || now >= cutoff
      ? null
      : buildExecutionPlan(
          workspace,
          Math.min(90, untilCutoff),
          undefined,
          now,
        );
  const freeMinutes = !plan
    ? 0
    : Math.max(
        0,
        Math.floor(
          (Math.min(+cutoff, +(plan.blocker?.start ?? cutoff)) - +now) / 60000,
        ),
      );
  const loadMinutes = capacityBetween(
    today
      .filter(
        (e) => isBlocking(e) && !["sleep", "recovery"].includes(e.category),
      )
      .map((e) => ({ start: +e.start, end: +e.end })),
    +atTime(key, "00:00"),
    +atTime(dateKey(shiftDate(civilDate(key), 1)), "00:00"),
  ).busyMinutes;
  const load =
    loadMinutes >= 570 ? "cheio" : loadMinutes >= 390 ? "normal" : "leve";
  const nextExam =
    upcoming.find(
      (e) => !e.isOptional && e.category === "exam" && e.start > now,
    ) ?? null;
  const daysToExam = nextExam
    ? Math.round(
        (+civilDate(dateKey(nextExam.start)) - +civilDate(key)) / 86400000,
      )
    : null;
  const suggestion: RoutineSuggestion = current
    ? {
        kind: "commitment",
        title: current.title,
        detail: "Até " + clock(current.end),
        actionPath: "/calendario?date=" + key,
        actionLabel: "Ver compromisso",
      }
    : suggestionForWindow(plan, now, freeMinutes, load);
  const later: RoutineSuggestion | null = next
    ? {
        kind: "commitment",
        title: next.title,
        detail: formatOccurrenceTime(next),
      }
    : null;
  return {
    now,
    today,
    upcoming,
    current,
    next,
    freeMinutes,
    loadMinutes,
    load,
    nextExam,
    daysToExam,
    suggestion,
    later,
  };
}
