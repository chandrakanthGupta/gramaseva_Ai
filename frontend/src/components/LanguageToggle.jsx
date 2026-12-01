import React from "react";
import { Languages } from "lucide-react";
import { useLocale } from "./shared";

export default function LanguageToggle() {
  const { lang, setLang, t } = useLocale();

  return (
    <div className="language" role="group" aria-label={t.nav.language}>
      <Languages size={18} aria-hidden="true" />
      {["en", "te"].map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={lang === code}
          onClick={() => setLang(code)}
        >
          {code === "en" ? "English" : "తెలుగు"}
        </button>
      ))}
    </div>
  );
}
