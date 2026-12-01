import React from "react";
import {
  Landmark,
  Sprout,
  Recycle,
  Smartphone,
  Headphones,
  Info,
  Leaf,
  HandCoins,
  MonitorSmartphone,
  Layers3,
} from "lucide-react";
import { useLocale } from "../components/shared";
import ModuleCard from "../components/ModuleCard";
import VoiceButton from "../components/VoiceButton";

export const modules = [
  { id: "scheme", icon: Landmark, art: HandCoins },
  { id: "crop", icon: Sprout, art: Leaf },
  { id: "waste", icon: Recycle, art: Recycle },
  { id: "digital", icon: Smartphone, art: MonitorSmartphone },
];

export default function Home() {
  const { t } = useLocale();
  const introSpeech = [t.home.heroA, t.home.heroB, t.home.intro].join(" ");

  return (
    <>
      <section className="hero">
        <div className="hero-content">
          <span className="hero-tag">
            <Sprout size={15} aria-hidden="true" />
            <span>{t.home.heroTag}</span>
          </span>
          <h1>
            {t.home.heroA}
            <br />
            <em>{t.home.heroB}</em>
          </h1>
          <p>{t.home.intro}</p>
          <VoiceButton
            mode="speak"
            text={introSpeech}
            label={t.home.listen}
            className="listen"
          />
        </div>
      </section>

      <section id="service-list" className="service-section">
        <div className="section-heading">
          <div>
            <h2>{t.home.serviceTitle}</h2>
            <p>{t.home.serviceSub}</p>
          </div>
          <span className="count">
            <Layers3 size={15} aria-hidden="true" />
            <span>{t.home.serviceCount}</span>
          </span>
        </div>

        <div className="cards">
          {modules.map(({ id, icon, art }) => (
            <ModuleCard
              key={id}
              id={id}
              icon={icon}
              art={art}
              title={t[id].title}
              description={t[id].desc}
              actionLabel={t[id].go}
            />
          ))}
        </div>
      </section>

      <aside className="help-strip">
        <span className="help-icon" aria-hidden="true">
          <Headphones size={20} />
        </span>
        <div>
          <h3>{t.home.helpTitle}</h3>
          <p>{t.home.helpSub}</p>
        </div>
        <a className="soft" href="#help">
          <Info size={18} aria-hidden="true" />
          <span>{t.home.helpGo}</span>
        </a>
      </aside>
    </>
  );
}
