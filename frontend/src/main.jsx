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
import EmailLogin from "./pages/EmailLogin";
import ResidentLogin from "./pages/ResidentLogin";
import { request } from "./pages/ResidentReports";
import { recoveryLink, supabase } from "./supabase";
import { Locale, getSaved, save } from "./components/shared";
import en from "./i18n/en.json";
import te from "./i18n/te.json";
import "./style.css";

function currentRoute() {
  return location.hash.slice(1) || (sessionStorage.getItem("sanitation-session") ? "home" : "resident");
}

function App() {
  const [lang, setLang] = useState(
    getSaved("grama-lang", "en") === "te" ? "te" : "en",
  );
  const [pace, setPace] = useState(() => {
    const saved = getSaved("grama-speech-pace", "gentle");
    return ["gentle", "regular", "slow"].includes(saved) ? saved : "gentle";
  });
  useEffect(() => { save("grama-speech-pace", pace); }, [pace]);
  const [route, setRoute] = useState(currentRoute);
  const [recovering, setRecovering] = useState(false);
  const t = lang === "te" ? te : en;

  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (event === "INITIAL_SESSION" && recoveryLink && session)) {
        setRecovering(true);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const sync = () => setRoute(currentRoute());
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
  const [usernameLogin, setUsernameLogin] = useState(false);
  const useEmail = supabase && !usernameLogin;
  function finishSignIn(token) {
    sessionStorage.setItem("sanitation-session", token);
    location.hash = "home";
  }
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
        {recovering ? <EmailLogin recovery /> : route === "resident" ? (
          <div className="stack">
            {useEmail
              ? <EmailLogin request={request} onLogin={finishSignIn} />
              : <ResidentLogin request={request} onLogin={finishSignIn} />}
            {supabase && <button className="soft" onClick={() => setUsernameLogin(!usernameLogin)}>
              {useEmail ? (lang === "te" ? "వినియోగదారు పేరుతో ప్రవేశించండి" : "Sign in with a username")
                : (lang === "te" ? "ఇమెయిల్‌తో ప్రవేశించండి" : "Sign in with email")}
            </button>}
            <a className="back" href="#home">{lang === "te" ? "అతిథిగా కొనసాగండి" : "Continue as guest"}</a>
          </div>
        ) : Page ? (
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
