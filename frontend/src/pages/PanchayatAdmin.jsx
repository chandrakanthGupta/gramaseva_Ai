import React, { useState } from "react";
import { API_BASE, useLocale } from "../components/shared";
import ErrorMessage from "../components/ErrorMessage";
import { ReportsList } from "./WasteHub";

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
