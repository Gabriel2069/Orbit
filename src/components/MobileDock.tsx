import { LayoutGrid, Plus } from "lucide-react";
import { mobileNavigation, isCurrentDestination } from "../data/navigation";
import { navigate } from "../lib/router";
import { emitUI } from "../lib/ui-events";

export function MobileDock({ pathname }: { pathname: string }) {
  const links = mobileNavigation.filter((item) => item.path !== "/hoje");
  return (
    <nav className="pocket-nav" aria-label="Navegação móvel">
      {links.map(({ path, label, shortLabel, icon: Icon }) => (
        <button
          key={path}
          onClick={() => navigate(path)}
          aria-current={
            isCurrentDestination(path, pathname) ? "page" : undefined
          }
        >
          <Icon size={20} />
          {shortLabel ?? label}
        </button>
      ))}
      <button
        className="pocket-add"
        onClick={() => emitUI("quickAdd")}
        aria-label="Captura rápida"
      >
        <Plus size={24} />
      </button>
      <button aria-haspopup="dialog" onClick={() => emitUI("command")}>
        <LayoutGrid size={19} />
        Áreas
      </button>
    </nav>
  );
}
