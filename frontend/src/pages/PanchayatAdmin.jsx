import React, { useState } from "react";
import { API_BASE, useLocale } from "../components/shared";
import ErrorMessage from "../components/ErrorMessage";
import { request } from "./ResidentReports";
import { ReportsList } from "./WasteHub";

function Recovery({adminKey}) {
  const { t } = useLocale();
  const [username,setUsername] = useState("");
  const [code,setCode] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  async function issue(e) {
    e.preventDefault(); setBusy(true); setCode(""); setError("");
    try {
      const data = await request("/admin/recovery-code",{method:"POST",headers:{"Content-Type":"application/json","X-Admin-Key":adminKey},body:JSON.stringify({username})});
      setCode(data.code);
    } catch(e) {setError(e.message);} finally {setBusy(false);}
  }
  return <details className="panel"><summary>{t.waste.recoveryCode}</summary><form className="stack" onSubmit={issue}>
    <p>{t.waste.operatorHelp}</p><label>{t.waste.username}<input required disabled={busy} value={username} onChange={e=>{setUsername(e.target.value);setCode("");}}/></label>
    <button className="soft" disabled={busy}>{t.waste.issueCode}</button>
    {code && <output>{code}</output>}<ErrorMessage errorKey={error}/>
  </form></details>;
}

export default function PanchayatAdmin() {
  const { t } = useLocale();
  const [password, setPassword] = useState("");
  const [adminKey, setAdminKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function login(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(API_BASE + "/admin/login", {
        method: "POST", headers: { "X-Admin-Key": password }, cache: "no-store",
      });
      if (!res.ok) {
        setError(res.status === 403 ? "adminDenied" : "apiError");
        return;
      }
      setAdminKey(password);
      setPassword("");
      window.location.hash = "admin";
    } catch {
      setError("apiError");
    } finally {
      setBusy(false);
    }
  }

  return <section className="stack admin-page">
    <h1>{adminKey ? t.admin.dashboard : t.admin.login}</h1>
    <p>{t.admin.intro}</p>
    {adminKey ? <>
      <button className="soft" onClick={() => { setAdminKey(""); window.location.hash = "login"; }}>{t.admin.signOut}</button>
      <Recovery adminKey={adminKey}/>
      <ReportsList adminKey={adminKey} />
    </> : <form className="panel stack admin-login" onSubmit={login}>
      <label htmlFor="admin-password">{t.admin.password}</label>
      <input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
      <button className="primary" disabled={busy}>{t.admin.signIn}</button>
      <ErrorMessage errorKey={error} />
      <a className="underline" href="#waste">{t.admin.resident}</a>
    </form>}
  </section>;
}
