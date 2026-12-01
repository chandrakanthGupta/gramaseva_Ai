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
          error: err.message === "invalidFile" ? "invalidFile" : "apiError",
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

export function Photo({ file, onChange, label }) {
  const { t } = useLocale();
  const [url, setUrl] = useState("");
  const [error, setError] = useState(false);
  const picker = useRef();
  const camera = useRef();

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
        <button type="button" className="soft" onClick={() => camera.current.click()}>
          <Camera size={18} />
          <span>{t.common.camera}</span>
        </button>
      </div>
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
