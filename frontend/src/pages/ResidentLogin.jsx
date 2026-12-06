import React, { useState } from "react";
import { useLocale } from "../components/shared";

export default function ResidentLogin({ onLogin, request, initialError }) {
  const { t } = useLocale();
  const [step, setStep] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);

  function choose(next) {
    setStep(next); setPassword(""); setCode(""); setError("");
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = step === "reset" ? { username, password, code: code.trim() } : { username, password };
      const result = await request("/resident/" + step, {
        method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
      });
      onLogin(result.token);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  const titles = {login:t.waste.login, register:t.waste.register, reset:t.waste.reset};
  return <form className="panel stack" onSubmit={submit}>
    <h2>{titles[step]}</h2>
    {step==="reset" && <p>{t.waste.recoveryHelp}</p>}
    <label>{t.waste.username}<input required autoComplete="username" pattern="[a-zA-Z0-9_]{3,40}" title={t.common.usernameRules} value={username} onChange={e=>setUsername(e.target.value)}/></label>
    {step==="reset" && <label>{t.waste.recoveryCode}<input required autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value)}/></label>}
    <label>{t.waste.password}<input type="password" required autoComplete={step==="login"?"current-password":"new-password"} minLength={8} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/></label>
    <button className="primary" disabled={busy}>{titles[step]}</button>
    {step==="login" ? <div className="flex flex-wrap gap-3">
      <button className="soft" type="button" disabled={busy} onClick={()=>choose("register")}>{t.waste.register}</button>
      <button className="soft" type="button" disabled={busy} onClick={()=>choose("reset")}>{t.waste.forgot}</button></div> :
      <button className="soft" type="button" disabled={busy} onClick={()=>choose("login")}>{t.waste.backLogin}</button>}
    {error && <p role="alert">{t.common[error] || t.common.apiError}</p>}
  </form>;
}
