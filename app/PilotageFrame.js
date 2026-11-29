"use client";

import MobilePilotageNav from "./MobilePilotageNav";
import { navigation } from "./pilotageNavigation";

export default function PilotageFrame({
  current,
  title,
  subtitle,
  children,
  actions,
}) {
  return (
    <div className="appShell">
      <aside className="dashboardSidebar">
        <div className="sideBrand">
          <img src="/maison-oddos-logo.svg" alt="Maison Oddos Restaurants" />
          <small>Espace de pilotage</small>
        </div>

        <nav className="dashboard-tabs" aria-label="Rubriques de pilotage">
          {navigation.map((item) => (
            <a
              key={item.key}
              className={current === item.key ? "active" : ""}
              href={item.href}
            >
              <span className="navIcon">{item.icon}</span>
              <span>{item.label}</span>
            </a>
          ))}
        </nav>

        <div className="sidebarFoot">
          <strong>Bruno Oddos</strong>
          <span>Direction Maison Oddos</span>
          <a href="/">Retour à l’accueil</a>
        </div>
      </aside>

      <main className="dashboardMain sectionDashboard">
        <header className="topbar sectionTopbar">
          <div>
            <div className="eyebrow">Maison Oddos · Pilotage</div>
            <h1>{title}</h1>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {actions && <div className="topbarControls">{actions}</div>}
        </header>
        {children}
      </main>

      <MobilePilotageNav current={current} />
    </div>
  );
}
