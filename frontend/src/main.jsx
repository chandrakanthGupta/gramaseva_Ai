import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ChevronLeft, Sprout } from "lucide-react";
import Home, { modules } from "./pages/Home";
import Schemes from "./pages/Schemes";
import CropDetector from "./pages/CropDetector";
import WasteHub from "./pages/WasteHub";
import DigitalLiteracy from "./pages/DigitalLiteracy";
import PanchayatAdmin from "./pages/PanchayatAdmin";
import Navbar from "./components/Navbar";
import { Locale, getSaved, save } from "./components/shared";
import en from "./i18n/en.json";
import te from "./i18n/te.json";
import "./style.css";

function App() {
  const [lang, setLang] = useState(
    getSaved("grama-lang", "en") === "te" ? "te" : "en",
  );
  const [pace, setPace] = useState(() => {
    const saved = getSaved("grama-speech-pace", "gentle");
    return ["gentle", "regular", "slow"].includes(saved) ? saved : "gentle";
  });
  useEffect(() => { save("grama-speech-pace", pace); }, [pace]);
  const [route, setRoute] = useState(location.hash.slice(1) || "home");
  const t = lang === "te" ? te : en;

  useEffect(() => {
    const sync = () => setRoute(location.hash.slice(1) || "home");
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    save("grama-lang", lang);
    document.title = t.common.portal;
  }, [lang, t]);

  useEffect(() => {
    if (route === "services") {
      document.getElementById("service-list")?.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
    }
  }, [route]);

  const activeModule = modules.find((m) => m.id === route);
  const Page = {
    scheme: Schemes,
    crop: CropDetector,
    waste: WasteHub,
    digital: DigitalLiteracy,
  }[route];

  return (
    <Locale.Provider value={{ t, lang, setLang, pace, setPace }}>
      <Navbar route={route} activeModule={activeModule} />

      <main className="shell">
        {Page ? (
          <>
            <a className="back" href="#home">
              <ChevronLeft size={18} aria-hidden="true" />
              <span>{t.common.back}</span>
            </a>
            <div className={"page-title " + route}>
              <span className="module-icon" aria-hidden="true">
                <activeModule.icon />
              </span>
              <div>
                <h1>{t[route].title}</h1>
                <p>{t[route].desc}</p>
              </div>
            </div>
            <Page key={route} />
          </>
        ) : route === "admin" || route === "login" ? (
          <PanchayatAdmin route={route} />
        ) : route === "help" || route === "about" ? (
          <>
            <a className="back" href="#home">
              <ChevronLeft size={18} aria-hidden="true" />
              <span>{t.common.back}</span>
            </a>
            {route === "about" ? <article className="panel stack">
              <h1>{t.about.title}</h1>
              <p>{t.about.intro}</p>
              <h2>{t.about.services}</h2>
              <ul className="about-services">
                {modules.map(({ id }) => <li key={id}><a href={"#" + id}>{t[id].title}</a><p>{t[id].desc}</p></li>)}
              </ul>
              <p>{t.about.access}</p>
            </article> : <article className="panel stack">
              <h1>{t.help.title}</h1>
              <p>{t.help.voiceHelp}</p>
              <p>{t.help.voiceTip}</p>
              <p>{t.help.more}</p>
            </article>}
          </>
        ) : (
          <Home />
        )}
      </main>

      <footer className="shell">
        <Sprout size={17} aria-hidden="true" />
        <span>{t.common.portal}</span>
        <a href="#about">{t.about.title}</a>
      </footer>
    </Locale.Provider>
  );
}

createRoot(document.getElementById("root")).render(<App />);
