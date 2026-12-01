import React, { useState } from "react";
import { AlertTriangle, ScanLine } from "lucide-react";
import { Photo, useLocale, useRequest } from "../components/shared";
import Loader from "../components/Loader";
import ErrorMessage from "../components/ErrorMessage";
import VoiceButton from "../components/VoiceButton";

export default function CropDetector() {
  const { t, lang } = useLocale();
  const req = useRequest();
  const [file, setFile] = useState(null);

  function detect() {
    if (!file) return;
    const data = new FormData();
    data.set("file", file);
    req.run("/predict", { method: "POST", body: data });
  }

  const result = req.data;
  const diseaseName = result
    ? t.crop.diseases?.[result.disease] ||
      result.disease.replace(/___/g, " · ").replace(/_/g, " ")
    : "";
  const confidencePct = result ? Math.round((result.confidence || 0) * 100) : 0;
  const lowConfidence = Boolean(result && result.confidence < 0.6);
  const treatment = result ? result["treatment_" + lang] || result.treatment_en : "";

  const speechText = result
    ? lowConfidence
      ? t.crop.lowConfidence
      : `${diseaseName}. ${t.crop.confidence} ${confidencePct}%. ${t.crop.treatment}: ${treatment}`
    : "";

  return (
    <>
      <section className="panel stack">
        <p>{t.crop.note}</p>
        <Photo
          label={t.crop.leaf}
          file={file}
          onChange={(selected) => {
            req.reset();
            setFile(selected);
          }}
        />
        <button
          type="button"
          className="primary"
          disabled={!file || req.busy}
          onClick={detect}
        >
          <ScanLine size={18} aria-hidden="true" />
          <span>{t.crop.detect}</span>
        </button>
      </section>

      {req.busy && <Loader />}
      <ErrorMessage errorKey={req.error} onRetry={req.retry} />

      {result && (
        <article className="panel stack results">
          <h2>{t.crop.result}</h2>
          {result.mock && <strong className="notice">{t.crop.demo}</strong>}
          <h3>{diseaseName}</h3>
          <p className="badge-pill">
            {t.crop.confidence}: <strong>{confidencePct}%</strong>
          </p>

          {lowConfidence && (
            <div role="alert" className="notice error">
              <AlertTriangle size={20} aria-hidden="true" />
              <strong>{t.crop.lowConfidence}</strong>
            </div>
          )}

          {!lowConfidence && <div>
            <strong>{t.crop.treatment}</strong>
            <p>{treatment}</p>
          </div>}

          <VoiceButton mode="speak" text={[result.mock && t.crop.demo, speechText].filter(Boolean).join(". ")} />
        </article>
      )}
    </>
  );
}
