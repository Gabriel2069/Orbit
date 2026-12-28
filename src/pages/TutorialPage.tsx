import { SectionSwitch } from "../components/SectionSwitch";
import { useState } from "react";
import { OrbitStationArt } from "../components/OrbitStationArt";
import { StellarSpark } from "../components/CosmicEnvironment";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  CircleHelp,
  Coins,
  Command,
  Crosshair,
  Focus,
  Inbox,
  Keyboard,
  ListChecks,
  Repeat2,
  Sparkles,
  Target,
} from "lucide-react";
import { SurfaceCard } from "../components/SurfaceCard";
import { navigation } from "../data/navigation";
import { navigate } from "../lib/router";
import { emitUI } from "../lib/ui-events";

const coreFlow = [
  {
    icon: Crosshair,
    title: "1. Abra Agora",
    body: "Confira a agenda dos próximos sete dias. Toque no círculo de uma missão para concluí-la ou no triângulo para preparar o foco.",
    action: "Abrir Agora",
    path: "/",
  },
  {
    icon: Focus,
    title: "2. Escolha um bloco",
    body: "Escolha 25, 45 ou 90 minutos em Agora. Confira a missão antes de iniciar o cronômetro.",
    action: "Abrir Foco",
    path: "/foco",
  },
  {
    icon: Inbox,
    title: "3. Capture o que surgir",
    body: "No celular, toque em +. No computador, pressione N. Escolha a caixa de entrada se ainda precisar decidir o prazo.",
    action: "Abrir entrada",
    path: "/inbox",
  },
  {
    icon: CheckCircle2,
    title: "4. Feche e revise",
    body: "Feche o dia em dois minutos. A revisão semanal serve para ajustar o sistema, não para reconstruir sua semana.",
    action: "Abrir Revisão",
    path: "/revisao",
  },
];

const descriptions: Record<string, string> = {
  "/": "Seu próximo passo, conforme o contexto do momento.",
  "/hoje": "Check-in, agenda e espaço livre do dia.",
  "/calendario": "Compromissos e prazos em uma consulta.",
  "/inbox": "Capturas esperando uma decisão.",
  "/missoes": "Ações executáveis e seus detalhes.",
  "/rotinas": "Pequenos passos recorrentes.",
  "/foco": "Um bloco de atenção com tempo e pausa.",
  "/projetos": "Resultados que precisam de várias ações.",
  "/life-rpg": "Atributos, temporada e recompensas.",
  "/metas": "Direção dos projetos e próximas ações.",
  "/insights": "Tendências nos registros carregados.",
  "/revisao": "Aprendizados e decisões para a próxima semana.",
  "/estudos": "Grade e compromissos acadêmicos.",
  "/saude": "Energia, sono e agenda de saúde.",
  "/financas": "Resumo mensal e entradas ou saídas registradas.",
  "/conhecimento": "Capturas e notas com contexto.",
  "/planejamento": "Compromissos, dependências e decisões.",
  "/historico": "Atividade e revisões preservadas.",
  "/biblioteca": "Consulta de notas e aprendizados registrados.",
};
const destinations = navigation
  .flatMap((group) => group.items)
  .filter((item) => item.path !== "/tutorial")
  .map((item) => [
    item.label,
    descriptions[item.path] ?? "Consulte esta área quando precisar.",
    item.path,
  ]);

export function TutorialPage() {
  const [panel, setPanel] = useState(0);

  return (
    <div className="page-stack tutorial-page">
      <section
        className="orbital-heading page-hero--green tutorial-hero orbit-station-heading"
        data-station="tutorial"
      >
        <OrbitStationArt station="tutorial" />
        <div>
          <span className="eyebrow">Comece aqui</span>
          <h1>
            <StellarSpark />
            Como usar o Orbit
          </h1>
          <p>
            Você não precisa navegar pelo sistema para descobrir o que fazer.
            Abra Agora, siga o contexto do momento e entre nas outras abas só
            quando precisar de mais detalhe.
          </p>
        </div>
        <button className="primary-button" onClick={() => navigate("/")}>
          <Crosshair size={16} /> Abrir Agora
        </button>
      </section>

      <section className="flight-manual">
        <SectionSwitch
          label="Ajuda"
          items={["Primeiros passos", "Atalhos", "Áreas", "Life RPG"]}
          value={panel}
          onChange={setPanel}
        />
        {panel === 0 && (
          <SurfaceCard
            tone="green"
            eyebrow="O essencial"
            title="O fluxo diário cabe nestes quatro passos"
          >
            <div className="tutorial-flow">
              {coreFlow.map(
                ({ icon: Icon, title, body, action, path }, index) => (
                  <article className="tutorial-step" key={title}>
                    <span className="tutorial-step__icon">
                      <small>{String(index + 1).padStart(2, "0")}</small>
                      <Icon size={18} />
                    </span>
                    <div>
                      <strong>{title}</strong>
                      <p>{body}</p>
                      <button
                        className="text-button"
                        onClick={() => navigate(path)}
                      >
                        {action}
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  </article>
                ),
              )}
            </div>
          </SurfaceCard>
        )}

        {panel === 1 && (
          <section className="tutorial-grid">
            <SurfaceCard
              tone="blue"
              eyebrow="Regra prática"
              title="Onde cada coisa entra"
            >
              <div className="tutorial-rules">
                <div>
                  <ListChecks size={16} />
                  <span>
                    <strong>É uma ação?</strong> Missão.
                  </span>
                </div>
                <div>
                  <Target size={16} />
                  <span>
                    <strong>Precisa de várias ações?</strong> Projeto.
                  </span>
                </div>
                <div>
                  <CalendarDays size={16} />
                  <span>
                    <strong>Tem dia ou horário?</strong> Calendário.
                  </span>
                </div>
                <div>
                  <Repeat2 size={16} />
                  <span>
                    <strong>Se repete e vale marcar?</strong> Rotina.
                  </span>
                </div>
                <div>
                  <Inbox size={16} />
                  <span>
                    <strong>Ainda não sabe?</strong> Inbox.
                  </span>
                </div>
              </div>
            </SurfaceCard>
            <SurfaceCard
              tone="violet"
              eyebrow="Atalhos"
              title="Duas formas rápidas de sair de qualquer tela"
            >
              <div className="tutorial-shortcuts">
                <button onClick={() => emitUI("command")}>
                  <span>
                    <Command size={15} /> K
                  </span>
                  <div>
                    <strong>Buscar e abrir</strong>
                    <small>Encontre qualquer área sem caçar no menu.</small>
                  </div>
                </button>
                <button onClick={() => emitUI("quickAdd")}>
                  <span>
                    <Keyboard size={15} /> N
                  </span>
                  <div>
                    <strong>Captura rápida</strong>
                    <small>
                      Anote algo sem abandonar o que estava fazendo.
                    </small>
                  </div>
                </button>
              </div>
            </SurfaceCard>
          </section>
        )}
      </section>
      {panel === 2 && (
        <SurfaceCard
          eyebrow="Referência"
          title="Quando vale abrir as outras abas"
        >
          <div className="tutorial-destinations">
            {destinations.map(([title, body, path]) => (
              <button key={path} onClick={() => navigate(path)}>
                <div>
                  <strong>{title}</strong>
                  <span>{body}</span>
                </div>
                <ArrowRight size={14} />
              </button>
            ))}
          </div>
        </SurfaceCard>
      )}

      {panel === 3 && (
        <section className="tutorial-grid">
          <SurfaceCard
            tone="violet"
            eyebrow="Life RPG"
            title="A gamificação acompanha sua vida"
          >
            <div className="tutorial-rpg">
              <div>
                <Sparkles size={16} />
                <p>
                  <strong>XP</strong> vem do que você já conclui no Orbit,
                  especialmente missões e o pequeno ciclo diário.
                </p>
              </div>
              <div>
                <Coins size={16} />
                <p>
                  <strong>Coins</strong> servem para recompensas, sem
                  transformar descanso ou vida social em obrigação.
                </p>
              </div>
              <div>
                <Target size={16} />
                <p>
                  <strong>Atributos e temporada</strong> mostram progresso
                  acumulado; você não precisa gerenciá-los no dia a dia.
                </p>
              </div>
            </div>
            <button
              className="text-button"
              onClick={() => navigate("/life-rpg")}
            >
              Ver meu progresso
              <ArrowRight size={13} />
            </button>
          </SurfaceCard>
          <SurfaceCard
            tone="slate"
            eyebrow="Importante"
            title="O Orbit não deve preencher todo o seu tempo"
          >
            <div className="tutorial-ignore">
              <CircleHelp size={18} />
              <p>
                A sugestão considera a agenda e as aulas carregadas. Se houver
                um compromisso fora do Orbit, escolha outro horário ou ajuste a
                duração em Foco.
              </p>
            </div>
          </SurfaceCard>
        </section>
      )}
    </div>
  );
}
