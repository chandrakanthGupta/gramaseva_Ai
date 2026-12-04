import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Compass,
  Droplets,
  Flame,
  Leaf,
  MapPin,
  PlusCircle,
  Recycle,
  Send,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { API_BASE, Photo, useLocale, useRequest } from "../components/shared";
import Loader from "../components/Loader";
import ErrorMessage from "../components/ErrorMessage";
import VoiceButton from "../components/VoiceButton";

const CATEGORIES = [
  "garbage_dump",
  "drainage",
  "open_defecation",
  "water_stagnation",
  "other",
];

function ReportForm({ onViewReports }) {
  const { t } = useLocale();
  const req = useRequest();
  const [file, setFile] = useState(null);
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [locBusy, setLocBusy] = useState(false);
  const [locError, setLocError] = useState(false);

  function detectLocation() {
    if (!navigator.geolocation) {
      setLocError(true);
      return;
    }
    setLocBusy(true);
    setLocError(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(5);
        const lon = pos.coords.longitude.toFixed(5);
        setLocation(`GPS: ${lat}, ${lon}`);
        setLocBusy(false);
      },
      () => {
        setLocBusy(false);
        setLocError(true);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function submit(e) {
    e.preventDefault();
    if (!file) return;
    const data = new FormData();
    data.set("photo", file);
    data.set("location", location);
    data.set("category", category);
    data.set("description", description);
    await req.run("/reports", { method: "POST", body: data });
  }

  if (req.data) {
    return (
      <div className="panel stack">
        <p role="status" className="notice">
          <CheckCircle2 size={20} aria-hidden="true" />
          <span>{t.waste.submitted}</span>
        </p>
        <button type="button" className="primary" onClick={onViewReports}>
          {t.waste.tabReports}
        </button>
        <button
          type="button"
          className="soft"
          onClick={() => {
            req.reset();
            setFile(null);
            setLocation("");
            setCategory("");
            setDescription("");
          }}
        >
          <PlusCircle size={18} aria-hidden="true" />
          <span>{t.waste.newReport}</span>
        </button>
      </div>
    );
  }

  return (
    <form className="panel stack" onSubmit={submit}>
      <p>{t.waste.publicHint}</p>
      <Photo label={t.waste.photo} file={file} onChange={setFile} />

      <div className="field-block">
        <label htmlFor="waste-location">{t.waste.location}</label>
        <div className="field-row">
          <input
            id="waste-location"
            required
            name="location"
            maxLength="160"
            placeholder={t.waste.locationPlaceholder}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
          <button
            type="button"
            className="soft"
            onClick={detectLocation}
            disabled={locBusy}
          >
            <Compass size={18} aria-hidden="true" />
            <span>{locBusy ? t.waste.detectingLocation : t.waste.detectLocation}</span>
          </button>
          <VoiceButton
            mode="listen"
            onResult={(spoken) => setLocation(spoken)}
          />
        </div>
        {locError && <small className="error-text">{t.waste.locationFailed}</small>}
      </div>

      <div className="field-block">
        <label htmlFor="waste-category">{t.waste.category}</label>
        <select
          id="waste-category"
          required
          name="category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option disabled value="">
            {t.common.choose}
          </option>
          {CATEGORIES.map((k) => (
            <option key={k} value={k}>
              {t.waste.categories[k]}
            </option>
          ))}
        </select>
      </div>

      <div className="field-block">
        <label htmlFor="waste-description">{t.waste.description}</label>
        <div className="field-row align-start">
          <textarea
            id="waste-description"
            required
            name="description"
            maxLength="1000"
            rows="3"
            placeholder={t.waste.descriptionPlaceholder}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <VoiceButton
            mode="listen"
            onResult={(spoken) =>
              setDescription((prev) => (prev ? `${prev} ${spoken}` : spoken))
            }
          />
        </div>
      </div>

      <button type="submit" className="primary" disabled={!file || req.busy}>
        <Send size={18} aria-hidden="true" />
        <span>{t.waste.submit}</span>
      </button>

      {req.busy && <Loader />}
      <ErrorMessage errorKey={req.error} onRetry={req.retry} />
    </form>
  );
}

export function ReportsList({ adminKey = "" }) {
  const { t, lang } = useLocale();
  const req = useRequest();
  const [offset, setOffset] = useState(0);
  const [catFilter, setCatFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [statusError, setStatusError] = useState("");

  function load() {
    const params = new URLSearchParams({
      offset: String(offset),
      category: catFilter,
      status: statusFilter,
    });
    req.run((adminKey ? "/admin/reports?" : "/reports?") + params, adminKey ? { headers: { "X-Admin-Key": adminKey }, cache: "no-store" } : {});
  }

  useEffect(() => {
    load();
  }, [offset, catFilter, statusFilter]);

  async function toggleStatus(report) {
    setStatusError("");
    const nextStatus = report.status === "Pending" ? "Resolved" : "Pending";
    try {
      const response = await fetch(`${API_BASE}/reports/${report.id}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Key": adminKey,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!response.ok) {
        setStatusError(response.status === 403 ? "adminDenied" : "apiError");
        return;
      }
      load();
    } catch {
      setStatusError("apiError");
    }
  }

  return (
    <div className="stack">
      <div className="panel stack filter-bar">
        <div className="form-grid">
          <div className="field-block">
            <label htmlFor="filter-category">{t.waste.filterCategory}</label>
            <select
              id="filter-category"
              value={catFilter}
              onChange={(e) => {
                setOffset(0);
                setCatFilter(e.target.value);
              }}
            >
              <option value="all">{t.common.all}</option>
              {CATEGORIES.map((k) => (
                <option key={k} value={k}>
                  {t.waste.categories[k]}
                </option>
              ))}
            </select>
          </div>
          <div className="field-block">
            <label htmlFor="filter-status">{t.waste.filterStatus}</label>
            <select
              id="filter-status"
              value={statusFilter}
              onChange={(e) => {
                setOffset(0);
                setStatusFilter(e.target.value);
              }}
            >
              <option value="all">{t.common.all}</option>
              <option value="Pending">{t.waste.Pending}</option>
              <option value="Resolved">{t.waste.Resolved}</option>
            </select>
          </div>
        </div>

        {adminKey && <button type="button" className="soft" disabled={req.busy} onClick={load}>{t.admin.refresh}</button>}
      </div>

      {req.busy && <Loader />}
      <ErrorMessage errorKey={req.error} onRetry={req.retry} />
      <ErrorMessage errorKey={statusError} />

      {req.data?.length === 0 && <p className="panel">{t.waste.empty}</p>}

      {adminKey && !!req.data?.length && <div className="panel admin-table">
        <table>
          <caption>{t.admin.complaints}</caption>
          <thead><tr>{[t.waste.photo, t.admin.details, t.admin.status, t.admin.action].map(title => <th scope="col" key={title}>{title}</th>)}</tr></thead>
          <tbody>{req.data.map(r => <tr key={r.id}>
            <td>{r.photo_url ? <a href={r.photo_url} target="_blank" rel="noreferrer"><img src={r.photo_url} alt={t.waste.photo} /></a> : "—"}</td>
            <td><strong>{t.waste.categories[r.category] || r.category}</strong><p>{r.description}</p><p>{r.location}</p><small>{new Date(r.created_at).toLocaleDateString(lang === "te" ? "te-IN" : "en-IN")}</small></td>
            <td>{t.waste[r.status]}</td>
            <td><button className="soft" onClick={() => toggleStatus(r)}>{r.status === "Pending" ? t.waste.markResolved : t.waste.markPending}</button></td>
          </tr>)}</tbody>
        </table>
      </div>}
      {!adminKey && req.data?.map((r) => (
        <article key={r.id} className="panel report">
          {r.photo_url ? (
            <img alt={t.waste.photo} src={r.photo_url} />
          ) : (
            <div className="report-placeholder" aria-hidden="true">
              <MapPin size={28} />
            </div>
          )}
          <div className="stack">
            <span
              className={
                "status-badge " + (r.status === "Resolved" ? "resolved" : "pending")
              }
            >
              {t.waste[r.status] || r.status}
            </span>
            <h3>{r.location}</h3>
            <small>
              {t.waste.categories[r.category] || r.category} ·{" "}
              {new Date(r.created_at).toLocaleDateString(
                lang === "te" ? "te-IN" : "en-IN",
              )}
            </small>
            <p>{r.description}</p>

          </div>
        </article>
      ))}

      <div className="flex flex-wrap gap-3">
        {offset > 0 && (
          <button
            type="button"
            className="soft"
            onClick={() => setOffset(offset - 20)}
          >
            {t.common.previous}
          </button>
        )}
        {req.data?.length === 20 && (
          <button
            type="button"
            className="soft"
            onClick={() => setOffset(offset + 20)}
          >
            {t.common.next}
          </button>
        )}
      </div>
    </div>
  );
}

function WasteTips() {
  const { t } = useLocale();
  const bins = [
    { key: "Wet", cls: "bin-wet", Icon: Leaf, title: t.waste.tipWetTitle, body: t.waste.tipWetBody },
    { key: "Dry", cls: "bin-dry", Icon: Recycle, title: t.waste.tipDryTitle, body: t.waste.tipDryBody },
    { key: "Hazard", cls: "bin-hazard", Icon: ShieldAlert, title: t.waste.tipHazardTitle, body: t.waste.tipHazardBody },
  ];

  const allTipsSpeech = [
    t.waste.tipsIntro,
    ...bins.map((b) => `${b.title}. ${b.body}`),
    t.waste.tipCompostTitle,
    ...t.waste.tipCompostSteps,
  ].join(". ");

  return (
    <section className="stack">
      <div className="panel stack">
        <p>{t.waste.tipsIntro}</p>
        <VoiceButton mode="speak" text={allTipsSpeech} />
      </div>

      <div className="tips-grid">
        {bins.map(({ key, cls, Icon, title, body }) => (
          <article className={"panel stack tip-card " + cls} key={key}>
            <span className="bin-badge" aria-hidden="true">
              <Icon size={24} />
            </span>
            <h3>{title}</h3>
            <p>{body}</p>
          </article>
        ))}
      </div>

      <article className="panel stack compost-card">
        <div className="flex items-center gap-3">
          <span className="bin-badge bin-wet" aria-hidden="true">
            <Droplets size={24} />
          </span>
          <h3>{t.waste.tipCompostTitle}</h3>
        </div>
        <ol className="compost-steps">
          {t.waste.tipCompostSteps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </article>
    </section>
  );
}

export default function WasteHub() {
  const { t } = useLocale();
  const [tab, setTab] = useState("report");

  const tabs = [
    { id: "report", label: t.waste.tabReport, Icon: Trash2 },
    { id: "reports", label: t.waste.tabReports, Icon: ClipboardList },
    { id: "tips", label: t.waste.tabTips, Icon: Flame },
  ];

  return (
    <>
      <div className="tabs" role="tablist">
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
          >
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>
      {tab === "report" ? (
        <ReportForm onViewReports={() => setTab("reports")} />
      ) : tab === "reports" ? (
        <ReportsList />
      ) : (
        <WasteTips />
      )}
    </>
  );
}
