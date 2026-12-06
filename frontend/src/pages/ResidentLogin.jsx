import React, { useState } from "react";
import { useLocale } from "../components/shared";

export default function ResidentLogin({ onLogin, request, initialError }) {
  const { t } = useLocale();
  const [step, setStep] = useState("login");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [ticket, setTicket] = useState("");
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);

  function choose(next) {
    setStep(next); setPassword(""); setCode(""); setTicket(""); setError("");
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const digits = phone.replace(/[ ()-]/g, "");
      const number = /^\d{10}$/.test(digits) ? "+91" + digits : digits;
      if (step === "phone" && !/^\+[1-9]\d{7,14}$/.test(number)) throw new Error("invalidPhone");
      const flows = {
        phone: ["otp", { phone: number }, "verify"],
        verify: ["verify", { phone: number, code }, "register"],
        register: ["register", { username, password, ticket }],
        login: ["login", { username, password }],
        forgot: ["forgot", { username }, "reset"],
        reset: ["reset", { username, code, password }]
      };
      const [route, body, next] = flows[step];
      const result = await request("/resident/" + route, {
        method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
      });
      if (result.ticket) setTicket(result.ticket);
      if (next) setStep(next);
      else onLogin(result.token);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  const titles = {login:t.waste.login, phone:t.waste.register, verify:t.waste.verifyPhone,
                  register:t.waste.chooseLogin, forgot:t.waste.forgot, reset:t.waste.reset};
  const actions = {login:t.waste.login, phone:t.waste.sendOtp, verify:t.waste.verifyPhone,
                   register:t.waste.register, forgot:t.waste.sendOtp, reset:t.waste.reset};
  return <form className="panel stack" onSubmit={submit}>
    <h2>{titles[step]}</h2>
    {step==="phone" && <label>{t.waste.phone}<input type="tel" autoComplete="tel" required placeholder="+91" value={phone} onChange={e=>setPhone(e.target.value)}/></label>}
    {step==="verify" && <p>{t.waste.codeSent} {phone}</p>}
    {step==="reset" && <p>{t.waste.resetHint}</p>}
    {["login","register","forgot"].includes(step) && <label>{t.waste.username}<input required autoComplete="username" pattern="[a-zA-Z0-9_]{3,40}" title={t.common.usernameRules} value={username} onChange={e=>setUsername(e.target.value)}/></label>}
    {["verify","reset"].includes(step) && <label>{t.waste.code}<input required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value)}/></label>}
    {["login","register","reset"].includes(step) && <label>{t.waste.password}<input type="password" required autoComplete={step==="login"?"current-password":"new-password"} minLength={8} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/></label>}
    <button className="primary" disabled={busy}>{actions[step]}</button>
    {step==="login" ? <div className="flex flex-wrap gap-3">
      <button className="soft" type="button" disabled={busy} onClick={()=>choose("phone")}>{t.waste.register}</button>
      <button className="soft" type="button" disabled={busy} onClick={()=>choose("forgot")}>{t.waste.forgot}</button></div> :
      <button className="soft" type="button" disabled={busy} onClick={()=>choose("login")}>{t.waste.backLogin}</button>}
    {error && <p role="alert">{t.common[error] || t.common.apiError}</p>}
  </form>;
}
