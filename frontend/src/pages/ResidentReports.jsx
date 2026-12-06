import ResidentLogin from "./ResidentLogin";
import EmailLogin from "./EmailLogin";
import { supabase } from "../supabase";
import React, { useEffect, useState } from "react";
import { API_BASE, Photo, useLocale } from "../components/shared";

export const statuses = ["Pending", "Accepted", "NeedsPhoto", "SiteCheck", "Resolved"];

export async function request(path, options = {}) {
  const response = await fetch(API_BASE + path, { cache: "no-store", ...options });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "apiError");
  return data;
}

function auth(token) { return { Authorization: "Bearer " + token }; }

function Correction({ report, token, refresh }) {
  const { t } = useLocale();
  const [photo, setPhoto] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    setMessage("");
    const data = new FormData();
    data.set("photo", photo);
    try {
      await request("/resident/reports/" + report.id + "/photo", { method: "POST", headers: auth(token), body: data });
      refresh();
    } catch (e) { setMessage(t.common[e.message] || t.common.apiError); }
    finally { setBusy(false); }
  }
  return <div className="stack"><Photo file={photo} onChange={setPhoto} label={t.waste.replacePhoto}/>
    <button className="soft" disabled={!photo || busy} onClick={send}>{t.waste.replacePhoto}</button>
    {message && <p role="alert">{message}</p>}</div>;
}

export function ResidentPanel({children}) {
  const { t, lang } = useLocale();
  const [legacy, setLegacy] = useState(false);
  const [token, setToken] = useState(() => sessionStorage.getItem("sanitation-session") || "");
  const [info, setInfo] = useState(null);
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  function session(value) {
    sessionStorage.setItem("sanitation-session",value);
    setToken(value); setInfo(null); setOffset(0);
  }
  function refresh() { setRevision(x => x + 1); }
  useEffect(() => {
    let live = true;
    if (token) request("/resident/reports?offset=" + offset, {headers:auth(token)})
      .then(value => {if (live) {setInfo(value); setError("");}})
      .catch(e => {if (live) {if (e.message === "loginRequired") session(""); setError(e.message);}});
    return () => { live = false; };
  },[token,offset,revision]);
  const errorLine = error && <p role="alert">{t.common[error] || t.common.apiError}</p>;
  if (!token && supabase && !legacy) return <div className="stack">
    <EmailLogin request={request} onLogin={session} />
    <button className="soft" onClick={() => setLegacy(true)}>{lang === "te" ? "వినియోగదారు పేరుతో ప్రవేశించండి" : "Sign in with a username"}</button>
  </div>;
  if (!token) return <div className="stack">
    <ResidentLogin request={request} onLogin={session} initialError={error}/>
    {supabase && <button className="soft" onClick={() => setLegacy(false)}>{lang === "te" ? "ఇమెయిల్‌తో ప్రవేశించండి" : "Sign in with email"}</button>}
  </div>;
  return <div className="stack"><section className="panel stack"><strong>{info?.username}</strong><p>{t.waste.quota}</p>
    <button className="soft" onClick={async()=>{try {await request("/resident/logout",{method:"POST",headers:auth(token)});} catch(e){if(e.message!=="loginRequired"){setError(e.message);return;}} session("");setError("");}}>{t.admin.signOut}</button>
    {errorLine}{info?.suspended && <p role="status">{t.common.reportSuspended} {info.reason}</p>}</section>
    {info && !info.suspended && children(token, refresh)}
    <section className="panel stack"><h2>{t.waste.mine}</h2><button className="soft" onClick={refresh}>{t.admin.refresh}</button>
    {info?.reports.length===0 && <p>{t.waste.empty}</p>}
    {info?.reports.map(r=><article className="panel stack" key={r.id}><strong>{r.location} · {t.waste[r.status]}</strong><p>{r.description}</p>
      {r.review_note && <p>{r.review_note}</p>}{r.status==="NeedsPhoto" && !info.suspended && <Correction report={r} token={token} refresh={refresh}/>}</article>)}
    {offset>0 && <button className="soft" onClick={()=>setOffset(offset-20)}>{t.common.previous}</button>}
    {info?.reports.length===20 && <button className="soft" onClick={()=>setOffset(offset+20)}>{t.common.next}</button>}</section></div>;
}

export function ReviewControls({ report, adminKey, refresh }) {
  const { t } = useLocale();
  const [status, setStatus] = useState(report.status);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const account = report.residents;
  useEffect(()=>{setStatus(report.status);},[report.status]);
  async function save(access) {
    const suspend = access && !account?.suspended;
    if ((suspend || (!access && status==="NeedsPhoto")) && !reason.trim()) { setError("reasonRequired"); return; }
    setBusy(true); setError("");
    try {
      await request(access ? "/admin/residents/"+report.resident_id : "/reports/"+report.id+"/status",{
        method:"PATCH",headers:{"Content-Type":"application/json","X-Admin-Key":adminKey},
        body:JSON.stringify(access ? {suspended:suspend,reason} : {status,reason})});
      setReason("");refresh();
    } catch(e){setError(e.message);} finally {setBusy(false);}
  }
  return <div className="stack">{account && <strong>{account.username}</strong>}
    {account?.suspended && <small>{t.common.reportSuspended} {account.reason}</small>}
    {report.review_note && <small>{report.review_note}</small>}
    <select aria-label={t.admin.status} value={status} onChange={e=>setStatus(e.target.value)}>{statuses.map(s=><option key={s} value={s}>{t.waste[s]}</option>)}</select>
    <label>{t.waste.reason}<input maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <button className="soft" disabled={busy} onClick={()=>save(false)}>{t.waste.saveReview}</button>
    {account && <button className="soft" disabled={busy} onClick={()=>save(true)}>{account.suspended ? t.waste.restore : t.waste.suspend}</button>}
    {error && <small role="alert">{t.common[error] || t.common.apiError}</small>}</div>;
}
