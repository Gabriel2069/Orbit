import {
  Orbit,
  Compass,
  PanelRight,
  Bell,
  Ellipsis,
  Settings2,
  RefreshCw,
  Plus,
  Search,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { NexModuleBridge } from "./NexModuleBridge";
import { WorkspaceRail } from "./WorkspaceRail";
import { OrbitSettings } from "./OrbitSettings";
import { useOverlay } from "../lib/use-overlay";
import { useNexus } from "../context/NexusContext";
import { isCurrentDestination, navigation } from "../data/navigation";
import { emitUI } from "../lib/ui-events";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type TopbarProps = {
  pathname: string;
  railOpen?: boolean;
  onToggleRail?: () => void;
};

export function Topbar({ pathname, railOpen, onToggleRail }: TopbarProps) {
  const { workspace, notifications } = useNexus();
  const preferences = useOverlay("shellPreferences");
  const [settingsSection, setSettingsSection] = useState<"general" | "updates">(
    "general",
  );
  function openSettings(section: "general" | "updates") {
    setSettingsSection(section);
    preferences.show();
  }
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(
    null,
  );
  const route = useMemo(() => {
    for (const group of navigation) {
      const item = group.items.find((candidate) =>
        isCurrentDestination(candidate.path, pathname),
      );
      if (item)
        return { group: group.label, label: item.label, Icon: item.icon };
    }
    return { group: "Orbit", label: "Sistema", Icon: Compass };
  }, [pathname]);
  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);
  async function install() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }
  const name = workspace.profile?.display_name || "Seu espaço";
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const avatarUrl = workspace.profile?.avatar_url;
  return (
    <header className="orbit-bar" data-motion-shell="topbar">
      <button
        className="bar-location"
        aria-label="Explorar áreas e itens"
        onClick={() => emitUI("command")}
      >
        <route.Icon size={19} />
        <strong>{route.label}</strong>
        <img src="/nexos-mark.svg" alt="Orbit" />
        <Search size={16} />
      </button>
      <WorkspaceRail pathname={pathname} />
      <div className="bar-actions">
        <button className="bar-create" onClick={() => emitUI("quickAdd")}>
          <Plus size={17} /> Novo
        </button>
        {onToggleRail && (
          <button
            className="bar-context"
            onClick={onToggleRail}
            aria-pressed={railOpen}
            aria-label="Painel contextual do ORB"
          >
            <PanelRight size={18} />
          </button>
        )}
        {pathname !== "/nex" && (
          <button onClick={() => emitUI("nex")} aria-label="Abrir ORB">
            <Orbit size={21} />
          </button>
        )}
        <button
          className="bar-notices"
          onClick={() => emitUI("notifications")}
          aria-label={`Notificações${notifications.length ? ": " + notifications.length + " lembretes" : ""}`}
        >
          <Bell size={18} />
          {notifications.length > 0 && <i />}
        </button>
        <button
          className="bar-update"
          onClick={() => openSettings("updates")}
          aria-label="Atualizar Orbit"
          title="Atualizar Orbit"
        >
          <RefreshCw size={16} />
        </button>
        <button
          onClick={() => openSettings("general")}
          aria-label="Ajustes do Orbit"
          title="Ajustes do Orbit"
          data-orbit-settings-trigger
          aria-haspopup="dialog"
        >
          <Settings2 size={19} />
        </button>
        <button
          popoverTarget="station-tools"
          aria-label="Ferramentas da área"
          title="Ferramentas da área"
        >
          <Ellipsis size={20} />
        </button>
        <div
          key={pathname}
          id="station-tools"
          className="station-tools"
          popover="auto"
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("button"))
              event.currentTarget.hidePopover();
          }}
        >
          <strong>{route.label}</strong>
          <NexModuleBridge pathname={pathname} />
          <button
            className="tools-update"
            onClick={() => openSettings("updates")}
          >
            <RefreshCw size={16} />
            Atualizar Orbit
          </button>
          <button onClick={() => emitUI("command")}>
            <Search size={16} />
            Buscar no Orbit
          </button>
        </div>
        <button
          className="bar-profile"
          title={name}
          onClick={() => emitUI("profile")}
          aria-label="Editar perfil"
        >
          {avatarUrl ? <img src={avatarUrl} alt="" /> : initials}
        </button>
      </div>
      {preferences.open && (
        <OrbitSettings
          initialSection={settingsSection}
          onClose={preferences.close}
          onInstall={installPrompt ? install : undefined}
        />
      )}
    </header>
  );
}
