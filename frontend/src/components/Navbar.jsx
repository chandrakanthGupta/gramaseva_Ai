import React from "react";
import { Sprout, House, LayoutGrid, CircleHelp, Shield, LogIn } from "lucide-react";
import { useLocale } from "./shared";
import LanguageToggle from "./LanguageToggle";

export default function Navbar({ route, activeModule }) {
  const { t, lang } = useLocale();

  return (
    <header>
      <div className="shell nav">
        <a className="brand" href="#home">
          <span className="brand-icon" aria-hidden="true">
            <Sprout size={26} />
          </span>
          <span>
            {t.common.brand}
            <small>{t.common.brandSub}</small>
          </span>
        </a>
        <nav aria-label={t.common.portal}>
          {[
            ["home", House],
            ["services", LayoutGrid],
            ["help", CircleHelp],
            ["resident", LogIn],
            ["admin", Shield],
          ].map(([key, Icon]) => (
            <a
              key={key}
              href={"#" + key}
              aria-current={
                route === key || (key === "services" && activeModule) ? "page" : undefined
              }
            >
              <Icon size={18} aria-hidden="true" />
              <span>{key === "resident" ? (lang === "te" ? "ప్రవేశించండి" : "Sign in") : t.nav[key]}</span>
            </a>
          ))}
        </nav>
        <LanguageToggle />
      </div>
    </header>
  );
}
