import React, { useState } from "react";
import { AlertTriangle, ScanLine } from "lucide-react";
import { Photo, useLocale, useRequest } from "../components/shared";
import Loader from "../components/Loader";
import ErrorMessage from "../components/ErrorMessage";
import VoiceButton from "../components/VoiceButton";

function FieldCount({ labels }) {
  const [checked, setChecked] = useState("");
  const [affected, setAffected] = useState("");
  const total = Number(checked);
  const count = Number(affected);
  const complete = checked !== "" && affected !== "";
  const valid = Number.isSafeInteger(total) && total > 0 && Number.isSafeInteger(count) && count >= 0 && count <= total;
  return <details className="panel stack">
    <summary>{labels.fieldCount}</summary>
    <p>{labels.countHelp}</p>
    <div className="form-grid">
      <label>{labels.checked}<input type="number" min="1" step="1" value={checked} onChange={e=>setChecked(e.target.value)} /></label>
      <label>{labels.affected}<input type="number" min="0" step="1" value={affected} onChange={e=>setAffected(e.target.value)} /></label>
    </div>
    {complete && <p aria-live="polite">{valid ? labels.observed + " " + Number((100 * count / total).toFixed(1)) + "%" : labels.checkCounts}</p>}
  </details>;
}

export default function CropDetector() {
  const { t, lang } = useLocale();
  const req = useRequest();
  const [file, setFile] = useState(null);
  const [crop, setCrop] = useState("");

  function detect() {
    if (!file || !crop) return;
    const data = new FormData();
    data.set("file", file);
    data.set("crop", crop);
    req.run("/predict", { method: "POST", body: data });
  }

  const result = req.data?.disease ? req.data : null;
  const diseaseName = result
    ? t.crop.diseases?.[result.disease] ||
      result.disease.replace(/___/g, " · ").replace(/_/g, " ")
    : "";
  const confidencePct = result ? Math.round((result.confidence || 0) * 100) : 0;
  const lowConfidence = Boolean(result && result.confidence < 0.6);
  const treatment = result ? result["treatment_" + lang] || result.treatment_en : "";

  const action = result?.mock ? t.crop.demoNext : lowConfidence ? t.crop.retake :
    /healthy/i.test(result?.disease || "") ? t.crop.healthyNext : t.crop.watch;
  const speechText = result?.mock ? action : lowConfidence ? [t.crop.lowConfidence, action].join(". ") :
    [diseaseName, treatment, action, t.crop.riskNote].join(". ");

  return (
    <>
      <section className="panel stack">
        <p>{t.crop.note}</p>
        <Photo liveCamera label={t.crop.leaf} file={file} onChange={(selected) => {
          req.reset();
          setFile(selected);
        }} />
        <label htmlFor="crop-kind">{t.crop.chooseCrop}</label>
        <select id="crop-kind" value={crop} onChange={(e) => {
          req.reset();
          setCrop(e.target.value);
        }}>
          <option value="">{t.common.choose}</option>
          {Object.entries(t.crop.kinds).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
        {crop === "Chilli" && <aside className="stack" aria-live="polite">
          <h2>{t.crop.chilliHeading}</h2>
          <p>{t.crop.chilliNote}</p>
          <ul className="list-disc pl-6">{t.crop.signs.map(sign => <li key={sign}>{sign}</li>)}</ul>
          <a className="underline" href="https://agritech.tnau.ac.in/crop_protection/chilli_diseases_7.html">{t.crop.guideLink}</a>
        </aside>}
        {(!file || !crop) && <small id="detect-help" role="status">
          {!file ? t.crop.needPhoto : t.crop.needCrop}
        </small>}
        <button
          type="button"
          className="primary"
          disabled={!crop || !file || req.busy}
          aria-describedby={!file || !crop ? "detect-help" : undefined}
          onClick={detect}
        >
          <ScanLine size={18} aria-hidden="true" />
          <span>{t.crop.detect}</span>
        </button>
      </section>
      <details className="panel">
        <summary>{t.crop.samples}</summary>
        <p>{t.crop.sampleHelp}</p>
        <ul className="list-disc pl-6">
          {[
            ["Corn___Common_rust", "maize-common-rust"],
            ["Tomato___Late_blight", "tomato-late-blight"],
            ["Pepper,_bell___Bacterial_spot", "bell-pepper-bacterial-spot"],
          ].map(([key, name]) => <li key={key}><a className="underline" download href={"/leaf-samples/" + name + ".jpg"}>{t.crop.diseases[key]}</a></li>)}
        </ul>
        <small><a href="https://data.mendeley.com/datasets/tywbtsjrjv/1">PlantVillage · Mendeley Data</a></small>
      </details>

      {req.busy && <Loader />}
      <ErrorMessage errorKey={req.error} onRetry={req.retry} />
      {req.data?.status && <p className="notice" role="status">{req.data.status === "crop_mismatch" ? t.crop.mismatch : t.crop.unsupported} {t.crop.retake}</p>}

      {result && (
        <article className="panel stack results">
          <h2>{t.crop.result}</h2>
          {result.mock && <strong className="notice">{t.crop.demo}</strong>}
          <h3>{diseaseName}</h3>
          {!result.mock && <p className="badge-pill">
            {t.crop.confidence}: <strong>{confidencePct}%</strong>
          </p>}

          {lowConfidence && (
            <div role="alert" className="notice error">
              <AlertTriangle size={20} aria-hidden="true" />
              <strong>{t.crop.lowConfidence}</strong>
            </div>
          )}

          {!lowConfidence && !result.mock && <div>
            <strong>{t.crop.treatment}</strong>
            <p>{treatment}</p>
          </div>}

          <h3>{t.crop.next}</h3>
          <p>{action}</p>
          {!result.mock && <p>{t.crop.riskNote}</p>}
          <VoiceButton mode="speak" text={speechText} />
        </article>
      )}
      {(result || req.data?.status) && <FieldCount key={crop} labels={t.crop} />}
    </>
  );
}
