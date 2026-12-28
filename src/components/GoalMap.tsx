import { ArrowUpRight, Plus, Target } from "lucide-react";
import { useState } from "react";
import { useNexus } from "../context/NexusContext";
import { navigate } from "../lib/router";
import { entityPath } from "../lib/navigation-state";
import { emitUI } from "../lib/ui-events";
import type { NexusProject } from "../types/nexus";

export function GoalMap({ projects }: { projects: NexusProject[] }) {
  const { workspace } = useNexus();
  const [chosen, choose] = useState("");
  const [page, changePage] = useState(0);
  const pages = Math.ceil(projects.length / 5);
  const current = Math.min(page, pages - 1);
  const group = projects.slice(5 * current, 5 * current + 5);
  const active = group.find((p) => p.id === chosen) ?? group[0];
  if (!active) return null;
  const open = workspace.missions.filter(
    (m) =>
      m.project_id === active.id &&
      ["A fazer", "Em andamento", "Bloqueada"].includes(m.status),
  );
  return (
    <section className="goal-map" aria-label="Mapa de metas">
      <div className="goal-sky">
        <svg viewBox="0 0 400 400" aria-hidden="true">
          <circle cx="200" cy="200" r="154" strokeDasharray="2 6" />
          <circle cx="200" cy="200" r="94" />
          {group.map((p, i) => (
            <path
              key={p.id}
              d="M200 200Q234 136 200 46"
              transform={"rotate(" + (i * 360) / group.length + " 200 200)"}
              stroke={active === p ? "var(--blue)" : "currentColor"}
            />
          ))}
        </svg>
        <div className="goal-sun">
          <Target size={24} />
          <strong>Metas</strong>
        </div>
        {group.map((p, i) => {
          const angle = (i * 2 * Math.PI) / group.length;
          return (
            <button
              key={p.id}
              aria-pressed={p === active}
              onClick={() => choose(p.id)}
              style={{
                left: 50 + Math.sin(angle) * 37 + "%",
                top: 50 - Math.cos(angle) * 37 + "%",
              }}
              title={p.name}
            >
              <b>{p.progress}%</b>
              <span>{p.name}</span>
            </button>
          );
        })}
      </div>
      <div className="goal-copy">
        {pages > 1 && (
          <div className="goal-pagination">
            <button
              disabled={current <= 0}
              onClick={() => changePage(current - 1)}
            >
              Anterior
            </button>
            {current + 1} / {pages}
            <button
              disabled={current >= pages - 1}
              onClick={() => changePage(current + 1)}
            >
              Próxima
            </button>
          </div>
        )}
        <small>
          Prioridade {active.priority.toLowerCase()} · {active.progress}%
          concluído
        </small>
        <h2 aria-live="polite">{active.name}</h2>
        <p>{active.next_action || "Escolha o próximo passo no projeto."}</p>
        <div>
          {open.slice(0, 3).map((m) => (
            <button
              className="goal-mission"
              key={m.id}
              onClick={() => navigate(entityPath("mission", m.id))}
            >
              {m.title} <ArrowUpRight size={16} />
            </button>
          ))}
        </div>
        <footer>
          <button
            className="primary-button"
            onClick={() =>
              emitUI("quickAdd", { type: "mission", projectId: active.id })
            }
          >
            <Plus size={16} />
            Nova missão
          </button>
          <button
            className="text-button"
            onClick={() => navigate(entityPath("project", active.id))}
          >
            Abrir projeto <ArrowUpRight size={16} />
          </button>
        </footer>
      </div>
    </section>
  );
}
