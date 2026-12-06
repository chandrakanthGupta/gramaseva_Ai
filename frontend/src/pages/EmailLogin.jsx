import React, { useState } from "react";
import { useLocale } from "../components/shared";
import { supabase } from "../supabase";

export default function EmailLogin({ request, onLogin, recovery = false }) {
  const { t, lang } = useLocale();
  const telugu = lang === "te";
  const [mode, setMode] = useState(recovery ? "update" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const titles = { login: t.waste.login, register: t.waste.register, reset: t.waste.forgot, update: t.waste.reset };

  function choose(next) {
    setMode(next);
    setNotice(null);
    setPassword("");
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    const redirectTo = location.origin + "/";
    try {
      if (mode === "register") {
        const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
        if (error) throw error;
        setNotice({ text: telugu ? "ధృవీకరణ లింక్ కోసం మీ ఇమెయిల్ చూడండి." : "Check your email for the confirmation link." });
      } else if (mode === "reset") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;
        setNotice({ text: telugu ? "పాస్‌వర్డ్ మార్చే లింక్ కోసం మీ ఇమెయిల్ చూడండి." : "If this email is registered, you’ll receive a password reset link." });
      } else if (mode === "update") {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        await supabase.auth.signOut({ scope: "local" });
        sessionStorage.removeItem("sanitation-session");
        location.replace(location.origin + "/#waste");
        location.reload();
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const result = await request("/resident/email-session", {
          method: "POST",
          headers: { Authorization: "Bearer " + data.session.access_token },
        });
        await supabase.auth.signOut({ scope: "local" });
        onLogin(result.token);
      }
    } catch (error) {
      setNotice({ error: true, text: error.code === "invalid_credentials" ? t.common.invalidLogin : t.common.apiError });
    } finally {
      setBusy(false);
    }
  }

  return <form className="panel stack" onSubmit={submit}>
    <h2>{titles[mode]}</h2>
    {mode !== "update" && <label>{telugu ? "ఇమెయిల్" : "Email"}
      <input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} />
    </label>}
    {mode !== "reset" && <label>{t.waste.password}
      <input type="password" minLength={8} required autoComplete={mode === "login" ? "current-password" : "new-password"}
        value={password} onChange={event => setPassword(event.target.value)} />
    </label>}
    <button className="primary" disabled={busy}>{titles[mode]}</button>
    {mode === "login" && <div className="flex flex-wrap gap-3">
      <button type="button" className="soft" disabled={busy} onClick={() => choose("register")}>{t.waste.register}</button>
      <button type="button" className="soft" disabled={busy} onClick={() => choose("reset")}>{t.waste.forgot}</button>
    </div>}
    {(mode === "register" || mode === "reset") &&
      <button type="button" className="soft" disabled={busy} onClick={() => choose("login")}>{t.waste.backLogin}</button>}
    {notice && <p role={notice.error ? "alert" : "status"}>{notice.text}</p>}
  </form>;
}
