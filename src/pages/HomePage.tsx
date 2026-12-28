import { executionCandidates } from "../lib/execution-plan";
import {
  ArrowUpRight,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  Circle,
  Clock3,
  Focus,
  Inbox,
  ListChecks,
  Mountain,
  Play,
  Plus,
  Repeat2,
  SunMedium,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { DayCompass } from "../components/DayCompass";
import { OrbitDayMap } from "../components/OrbitDayMap";
import { PageLoading } from "../components/PageLoading";
import { WorkspaceFeedback } from "../components/WorkspaceFeedback";
import { destinations, useNavigation } from "../context/NavigationContext";
import { useNexus } from "../context/NexusContext";
import { APP_TIMEZONE, civilDate, dateKey, shiftDate } from "../lib/dates";
import { entityPath } from "../lib/navigation-state";
import { navigate } from "../lib/router";
import { getRoutineContext, occurrencesForDay } from "../lib/routine-context";
import { emitUI } from "../lib/ui-events";

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("pt-BR", { ...options, timeZone: APP_TIMEZONE })
    .format;
const longDate = format({ weekday: "long", day: "numeric", month: "long" });
const shortDate = format({ day: "numeric", month: "short" });
const clock = format({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const days = ["D", "S", "T", "Q", "Q", "S", "S"];
const priority = { Crítica: 0, Alta: 1, Média: 2, Baixa: 3 };

export function HomePage() {
  const {
    workspace,
    loading,
    error,
    refresh,
    completeMission,
    setRoutineItem,
  } = useNexus();
  const { pinned, recent } = useNavigation();
  const [now, setNow] = useState(() => new Date());
  const [dayOffset, chooseDay] = useState(0);
  const [filter, setFilter] = useState<"open" | "due">("open");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(""), 3500);
    return () => window.clearTimeout(id);
  }, [notice]);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  const context = useMemo(
    () => getRoutineContext(workspace, now),
    [workspace, now],
  );
  const today = dateKey(now),
    base = civilDate(today),
    weekday = base.getUTCDay();
  const agendaKey = dateKey(shiftDate(base, dayOffset));
  const week = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const date = shiftDate(civilDate(today), index),
          key = dateKey(date);
        const events = occurrencesForDay(workspace.calendarCommitments, date);
        const due = workspace.missions.filter(
          (m) =>
            m.due_at &&
            dateKey(new Date(m.due_at)) === key &&
            ["A fazer", "Em andamento", "Bloqueada"].includes(m.status),
        );
        return { date, key, events, due };
      }),
    [today, workspace],
  );
  const agenda = week[dayOffset];
  const focus = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const day = shiftDate(civilDate(today), i - 6),
          key = dateKey(day);
        const minutes = workspace.focusSessions.reduce(
          (sum, s) =>
            s.status === "completed" && dateKey(new Date(s.started_at)) === key
              ? sum + (s.actual_minutes ?? 0)
              : sum,
          0,
        );
        return { day, minutes };
      }),
    [today, workspace.focusSessions],
  );
  const peak = Math.max(1, ...focus.map((d) => d.minutes));
  const open = executionCandidates(workspace).sort(
    (a, b) =>
      (a.due_at ? Date.parse(a.due_at) : Infinity) -
        (b.due_at ? Date.parse(b.due_at) : Infinity) ||
      priority[a.priority] - priority[b.priority],
  );
  const queue =
    filter === "open"
      ? open
      : open.filter((m) => m.due_at && dateKey(new Date(m.due_at)) <= today);
  const inboxCount = workspace.missions.filter(
    (m) => m.status === "Inbox",
  ).length;
  const habits = workspace.routines
    .filter(
      (r) =>
        r.is_active &&
        (!r.days_of_week.length || r.days_of_week.includes(weekday)),
    )
    .flatMap((r) => r.routine_items ?? []);
  const done = new Set(
    workspace.routineCompletions
      .filter((c) => c.completion_date === today)
      .map((c) => c.routine_item_id),
  );
  const count = habits.filter((h) => done.has(h.id)).length;
  const projects = workspace.projects.filter((p) => p.status === "Ativo");
  const hour = Number(clock(now).slice(0, 2));
  const name = workspace.profile?.display_name?.trim().split(/\s+/)[0];
  const suggestion = context.suggestion;
  const links = [...new Set([...pinned, ...recent])].filter((p) => p !== "/");
  async function save(action: () => Promise<unknown>, message: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setFailure("");
    setNotice("");
    try {
      await action();
      setNotice(message);
    } catch (e) {
      setFailure(
        e instanceof Error ? e.message : "Falha ao salvar. Tente novamente.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (loading) return <PageLoading />;
  if (error) return <WorkspaceFeedback error={error} retry={refresh} />;
  return (
    <div className="page-stack daily-page">
      <header className="daily-heading">
        <div>
          <time dateTime={today}>{longDate(now)}</time>
          <h1>
            {hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite"}
            {name ? ", " + name : ""}.
          </h1>
        </div>
        <div>
          <button
            aria-label={"Caixa de entrada · " + inboxCount}
            title="Caixa de entrada"
            onClick={() => navigate("/inbox")}
          >
            <Inbox size={17} />
            Entrada <b>{inboxCount}</b>
          </button>
          <button
            aria-label="Check-in pessoal"
            title="Check-in pessoal"
            onClick={() => navigate("/hoje?view=checkin")}
          >
            <SunMedium size={17} />
            {workspace.checkin?.checkin_date === today ? "Meu dia" : "Check-in"}
          </button>
        </div>
      </header>
      {failure && (
        <p role="alert" className="orbital-action-error">
          {failure}
        </p>
      )}
      <div className="observatory-scene daily-grid">
        <section className="daily-tile daily-now">
          <div>
            <small>{context.current ? "Em andamento" : "Agora"}</small>
            <h2>{suggestion.title}</h2>
            <p>{suggestion.detail}</p>
            <button
              className="daily-cta"
              onClick={() =>
                navigate(
                  suggestion.actionPath ??
                    (context.current ? "/calendario" : "/hoje"),
                )
              }
            >
              {suggestion.actionLabel ??
                (context.current ? "Ver compromisso" : "Meu dia")}
              <ArrowRight size={16} />
            </button>
          </div>
          <button
            className="daily-clock"
            onClick={() => navigate("/calendario")}
            aria-label={"Ver agenda de hoje, " + clock(now)}
          >
            <DayCompass
              now={now}
              events={context.today.filter(
                (e) => !e.isOptional && +e.end - +e.start < 72000000,
              )}
            />
          </button>
        </section>
        <section className="daily-tile daily-tasks">
          <header>
            <h2>
              <ListChecks />
              Missões
            </h2>
            <button
              onClick={() =>
                emitUI("quickAdd", { type: "mission", dueDate: today })
              }
              aria-label="Nova missão para hoje"
            >
              <Plus />
            </button>
          </header>
          <div className="daily-tabs">
            <button
              aria-pressed={filter === "open"}
              onClick={() => setFilter("open")}
            >
              Disponíveis · {open.length}
            </button>
            <button
              aria-pressed={filter === "due"}
              onClick={() => setFilter("due")}
            >
              Até hoje
            </button>
          </div>
          {queue.slice(0, 4).map((m) => {
            const key = m.due_at ? dateKey(new Date(m.due_at)) : null;
            const duration = m.duration_minutes ?? 45;
            return (
              <div key={m.id} className="daily-row">
                <button
                  aria-label={"Concluir " + m.title}
                  disabled={busy}
                  onClick={() =>
                    void save(() => completeMission(m.id), "Missão concluída")
                  }
                >
                  <Circle />
                </button>
                <button onClick={() => navigate(entityPath("mission", m.id))}>
                  <strong>{m.title}</strong>
                  <small data-late={key !== null && key < today}>
                    {key
                      ? key === today
                        ? "Hoje"
                        : (key < today ? "Atrasada · " : "") +
                          shortDate(civilDate(key))
                      : "Prioridade " + m.priority.toLowerCase()}{" "}
                    · {duration} min{m.duration_minutes ? "" : " estimados"}
                  </small>
                </button>
                <button
                  aria-label={"Preparar foco para " + m.title}
                  onClick={() =>
                    navigate(
                      "/foco?" +
                        new URLSearchParams({
                          mission: m.id,
                          minutes: String(Math.min(240, Math.max(1, duration))),
                        }),
                    )
                  }
                >
                  <Play size={16} />
                </button>
              </div>
            );
          })}
          {!queue.length && (
            <p>
              {filter === "due"
                ? "Sem missões vencidas ou para hoje."
                : "Fila em dia."}
            </p>
          )}
          <footer>
            <button onClick={() => navigate("/missoes")}>
              Ver todas <ArrowUpRight size={15} />
            </button>
            <small role="status">{notice}</small>
          </footer>
        </section>
        <section className="daily-tile daily-agenda">
          <header>
            <h2>
              <CalendarDays />
              Agenda
            </h2>
            <button
              aria-label="Abrir calendário"
              onClick={() => navigate("/calendario?date=" + agendaKey)}
            >
              <ArrowUpRight />
            </button>
          </header>
          <div className="daily-days">
            {week.map(({ date, key, events, due }, i) => (
              <button
                key={key}
                aria-label={longDate(date)}
                onClick={() => chooseDay(i)}
                aria-pressed={dayOffset === i}
              >
                <small>{days[date.getUTCDay()]}</small>
                {date.getUTCDate()}
                <i data-event={events.length + due.length > 0} />
              </button>
            ))}
          </div>
          <div className="daily-divider">
            {dayOffset === 0
              ? "Hoje"
              : dayOffset === 1
                ? "Amanhã"
                : longDate(agenda.date)}
          </div>
          {agenda.events.slice(0, 4).map((e) => (
            <button
              className="daily-event"
              key={e.id}
              onClick={() => navigate("/calendario?date=" + agendaKey)}
            >
              <time>
                {dateKey(e.start) < agendaKey ? "00:00" : clock(e.start)}
              </time>
              <span>
                <strong>{e.title}</strong>
                <small>
                  {e.isOptional ? "Opcional · " : ""}Até{" "}
                  {dateKey(e.end) > agendaKey ? "24:00" : clock(e.end)}
                </small>
              </span>
            </button>
          ))}
          {agenda.due.slice(0, 3).map((m) => (
            <button
              className="daily-event"
              key={m.id}
              onClick={() => navigate(entityPath("mission", m.id))}
            >
              <time>Prazo</time>
              <span>
                <strong>{m.title}</strong>
              </span>
            </button>
          ))}
          {!agenda.events.length && !agenda.due.length && (
            <p>Sem compromissos ou prazos nesse dia.</p>
          )}
          {agenda.events.length > 4 || agenda.due.length > 3 ? (
            <button onClick={() => navigate("/calendario?date=" + agendaKey)}>
              Ver dia completo <ChevronRight />
            </button>
          ) : null}
          <footer>
            <button
              onClick={() =>
                emitUI("quickAdd", { type: "mission", dueDate: agendaKey })
              }
            >
              <Plus size={16} />
              Missão para {shortDate(agenda.date)}
            </button>
          </footer>
        </section>
        <section className="daily-tile daily-focus">
          <header>
            <h2>
              <Focus />
              Foco
            </h2>
            <button
              onClick={() => navigate("/foco")}
              aria-label="Abrir cronômetro"
            >
              <ArrowUpRight />
            </button>
          </header>
          <div className="daily-focus-graph">
            <div>
              <strong>{focus[6].minutes}</strong>
              <small>min hoje</small>
            </div>
            <div
              className="daily-bars"
              role="img"
              aria-label={focus
                .map((f) => shortDate(f.day) + ": " + f.minutes + " min")
                .join(", ")}
            >
              {focus.map(({ day, minutes }) => (
                <div
                  title={shortDate(day) + " · " + minutes + " min"}
                  key={day.toISOString()}
                >
                  <i style={{ height: (minutes / peak) * 100 + "%" }} />
                  {days[day.getUTCDay()]}
                </div>
              ))}
            </div>
          </div>
          <footer>
            {[25, 45, 90].map((n) => (
              <button key={n} onClick={() => navigate("/foco?minutes=" + n)}>
                <Clock3 size={14} />
                {n} min
              </button>
            ))}
          </footer>
        </section>
        <section className="daily-tile daily-habits">
          <header>
            <h2>
              <Repeat2 />
              Rotinas
            </h2>
            <button
              onClick={() => navigate("/rotinas")}
              aria-label="Abrir rotinas"
            >
              {count}/{habits.length}
              <ArrowUpRight />
            </button>
          </header>
          {habits.length > 0 ? (
            <progress
              max={habits.length}
              value={count}
              aria-label="Rotinas de hoje"
            />
          ) : (
            <p>Nenhuma rotina prevista hoje.</p>
          )}
          {habits.slice(0, 4).map((h) => (
            <button
              className="daily-habit"
              key={h.id}
              aria-pressed={done.has(h.id)}
              disabled={busy}
              onClick={() =>
                void save(
                  () => setRoutineItem(h.id, !done.has(h.id)),
                  "Rotina atualizada",
                )
              }
            >
              {done.has(h.id) ? <Check /> : <Circle />}
              <span>{h.title}</span>
            </button>
          ))}
          <footer>
            <button onClick={() => navigate("/hoje")}>
              Organizar meu dia <ChevronRight size={16} />
            </button>
          </footer>
        </section>
        <section className="daily-tile daily-projects">
          <header>
            <h2>
              <Mountain />
              Projetos
            </h2>
            <button onClick={() => navigate("/metas")}>
              Metas <ArrowUpRight />
            </button>
          </header>
          {projects.slice(0, 3).map((p) => (
            <button
              key={p.id}
              className="daily-project"
              onClick={() => navigate(entityPath("project", p.id))}
            >
              <strong>{p.name}</strong>
              <small>{p.progress}%</small>
              <progress max="100" value={p.progress} />
            </button>
          ))}
          {!projects.length && <p>Nenhum projeto ativo.</p>}
          <footer>
            <button onClick={() => navigate("/projetos")}>
              Todos os projetos <ChevronRight size={16} />
            </button>
          </footer>
        </section>
      </div>
      {context.today.length > 0 && (
        <OrbitDayMap now={now} events={context.today} />
      )}
      <details className="daily-more">
        <summary>Atalhos e próximos passos</summary>
        <nav>
          {links.map((path) => {
            const item = destinations.find((d) => d.path === path);
            return (
              item && (
                <button key={path} onClick={() => navigate(path)}>
                  <item.icon size={16} />
                  {item.label}
                </button>
              )
            );
          })}
          <button onClick={() => emitUI("command")}>
            Todas as áreas <ArrowUpRight size={16} />
          </button>
          <button onClick={() => navigate("/life-rpg")}>
            {workspace.profile
              ? "Nível " +
                workspace.profile.level +
                " · " +
                workspace.profile.xp_total +
                " XP · " +
                workspace.profile.nexus_coins +
                " moedas"
              : "Life RPG"}
          </button>
        </nav>
        {context.later && (
          <p>
            Depois · {context.later.title} · {context.later.detail}
          </p>
        )}
        {context.nextExam && (
          <button
            onClick={() =>
              navigate("/calendario?date=" + dateKey(context.nextExam!.start))
            }
          >
            {context.nextExam.title} · {shortDate(context.nextExam.start)}
          </button>
        )}
      </details>
    </div>
  );
}
