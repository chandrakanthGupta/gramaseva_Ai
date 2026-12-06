import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { Camera, ImagePlus } from "lucide-react";

export const Locale = createContext(null);
export const useLocale = () => useContext(Locale);

export function getSaved(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in private browsing modes.
  }
}

export const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

export function useRequest() {
  const [state, setState] = useState({ busy: false, error: "", data: null });
  const active = useRef(null);
  const lastCall = useRef(null);

  useEffect(() => () => active.current?.abort(), []);

  function reset() {
    active.current?.abort();
    setState({ busy: false, error: "", data: null });
  }

  async function run(path, options = {}) {
    lastCall.current = { path, options };
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setState({ busy: true, error: "", data: null });
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 45000);

    try {
      const response = await fetch(API_BASE + path, {
        ...options,
        signal: controller.signal,
      });
      if (!response.ok) {
        if (path === "/reports" && options.method === "POST") {
          const problem = await response.json().catch(() => ({}));
          if (["dailyLimit", "reportSuspended", "loginRequired"].includes(problem.detail)) throw new Error(problem.detail);
        }
        throw new Error(
          [413, 422].includes(response.status) &&
            options.body instanceof FormData &&
            path === "/predict"
            ? "invalidFile"
            : "apiError",
        );
      }
      const data = await response.json();
      if (!controller.signal.aborted) {
        setState({ busy: false, error: "", data });
      }
      return data;
    } catch (err) {
      if ((!controller.signal.aborted || timedOut) && active.current === controller) {
        setState({
          busy: false,
          error: ["invalidFile", "dailyLimit", "reportSuspended", "loginRequired"].includes(err.message) ? err.message : "apiError",
          data: null,
        });
      }
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  function retry() {
    if (lastCall.current) {
      return run(lastCall.current.path, lastCall.current.options);
    }
    return null;
  }

  return { ...state, run, retry, reset };
}

export function Photo({ file, onChange, label, liveCamera = false }) {
  const { t } = useLocale();
  const [url, setUrl] = useState("");
  const [error, setError] = useState(false);
  const picker = useRef();
  const camera = useRef();
  const video = useRef();
  const [opening, setOpening] = useState(false);
  const [ready, setReady] = useState(false);
  const [cameraError, setCameraError] = useState(false);

  useEffect(() => {
    if (!opening) return;
    let active = true;
    let stream;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })
      .then((media) => {
        if (!active) { media.getTracks().forEach(track => track.stop()); return; }
        stream = media;
        video.current.srcObject = media;
      }).catch(() => {
        if (active) { setOpening(false); setCameraError(true); }
      });
    return () => { active = false; stream?.getTracks().forEach(track => track.stop()); };
  }, [opening]);

  function openCamera() {
    if (!liveCamera || !navigator.mediaDevices?.getUserMedia) { camera.current.click(); return; }
    setCameraError(false);
    setReady(false);
    setOpening(true);
  }

  function capture() {
    const frame = document.createElement("canvas");
    const v = video.current;
    const scale = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight));
    frame.width = Math.round(v.videoWidth * scale);
    frame.height = Math.round(v.videoHeight * scale);
    frame.getContext("2d").drawImage(v, 0, 0, frame.width, frame.height);
    frame.toBlob(blob => {
      if (v !== video.current) return;
      if (blob) { setError(false); onChange(new File([blob], "leaf.jpg", {type: "image/jpeg"})); }
      else setCameraError(true);
      setOpening(false);
    }, "image/jpeg", 0.9);
  }

  useEffect(() => {
    if (!file) {
      setUrl("");
      return undefined;
    }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  function choose(e) {
    const selected = e.target.files[0];
    e.target.value = "";
    if (!selected) return;
    const invalid =
      selected.size > 5 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(selected.type);
    setError(invalid);
    onChange(invalid ? null : selected);
  }

  return (
    <fieldset className="photo">
      <legend>{label}</legend>
      {url && <img src={url} alt={label} />}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="soft" onClick={() => picker.current.click()}>
          <ImagePlus size={18} />
          <span>{t.common.upload}</span>
        </button>
        <button type="button" className="soft" disabled={opening} onClick={openCamera}>
          <Camera size={18} />
          <span>{t.common.camera}</span>
        </button>
      </div>
      {opening && <div className="stack">
        <video ref={video} autoPlay muted playsInline onLoadedData={() => setReady(true)} style={{maxWidth: "100%"}} />
        <div className="flex flex-wrap gap-3">
          <button type="button" className="primary" disabled={!ready} onClick={capture}>{t.crop.takePhoto}</button>
          <button type="button" className="soft" onClick={() => setOpening(false)}>{t.common.close}</button>
        </div>
      </div>}
      {cameraError && <p role="alert">{t.crop.cameraHelp}</p>}
      <input
        hidden
        ref={picker}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={choose}
      />
      <input
        hidden
        ref={camera}
        type="file"
        capture="environment"
        accept="image/jpeg,image/png,image/webp"
        onChange={choose}
      />
      <small>{t.common.photoHelp}</small>
      {error && <p role="alert" className="notice error">{t.common.invalidFile}</p>}
    </fieldset>
  );
}
