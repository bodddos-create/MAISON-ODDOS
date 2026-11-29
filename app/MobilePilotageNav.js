"use client";

import { useRef } from "react";
import { navigation } from "./pilotageNavigation";

export default function MobilePilotageNav({ current, onNavigate }) {
  const menu = useRef(null);

  function link(item, label) {
    const active = item.key === current;
    return (
      <a
        key={item.key}
        href={item.href}
        className={active ? "active" : undefined}
        aria-current={active ? "page" : undefined}
        onClick={(event) => {
          menu.current.open = false;
          if (!onNavigate || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          onNavigate(item.key);
        }}
      >
        <span aria-hidden="true">{item.icon}</span>
        {label}
      </a>
    );
  }

  return (
    <nav className="mobileNav" aria-label="Navigation mobile">
      {navigation.slice(0, 5).map((item) =>
        link(item, item.key === "direction" ? "Accueil" : item.label.split(" ")[0]),
      )}
      <details ref={menu} className="mobileNavMenu" onKeyDown={(event) => {
        if (event.key !== "Escape" || !menu.current.open) return;
        menu.current.open = false;
        menu.current.querySelector("summary").focus();
      }}>
        <summary><span aria-hidden="true">☰</span>Menu</summary>
        <div className="mobileNavPanel">
          {navigation.map((item) => link(item, item.label))}
        </div>
      </details>
    </nav>
  );
}
