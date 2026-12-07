import recordings from "../i18n/te-audio.json";
import React, { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import { API_BASE, useLocale } from "./shared";

let stopCurrentReading = null;
const TELUGU_AUDIO_TIMEOUT_MS = 12000;

export default function VoiceButton({
  mode = "speak",
  text = "",
  label,
  onResult,
  className = "soft",
}) {
  const { lang, t, pace, setPace } = useLocale();
  const [active, setActive] = useState(false);
  const recognitionRef = useRef(null);

  const stopRef = useRef(null);
  const [speechError, setSpeechError] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const audioRef = useRef(null);

  useEffect(() => {
    setSpeechError(false);
    return () => {
      stopRef.current?.();
      recognitionRef.current?.stop();
    };
  }, [lang, text, pace]);

  async function handleSpeak() {
    if (stopRef.current) {
      stopRef.current();
      return;
    }
    if (!text) return;
    stopCurrentReading?.();
    const controller = new AbortController();
    const player = audioRef.current;
    let clipUrl;
    let utterance;
    let startupTimer;
    function stop() {
      if (controller.signal.aborted) return;
      clearTimeout(startupTimer);
      controller.abort();
      if (utterance) {
        utterance.onend = null;
        utterance.onerror = null;
        window.speechSynthesis.cancel();
      }
      if (player) {
        player.onended = null;
        player.onerror = null;
        player.pause();
        if (clipUrl || !recordings[text]) {
          player.removeAttribute("src");
          player.load();
        } else {
          player.currentTime = 0;
        }
      }
      if (clipUrl) URL.revokeObjectURL(clipUrl);
      stopRef.current = null;
      if (stopCurrentReading === stop) stopCurrentReading = null;
      setActive(false);
      setPreparing(false);
    }
    stopRef.current = stop;
    stopCurrentReading = stop;
    setSpeechError(false);
    setActive(true);
    try {
      if (lang === "te") {
        setPreparing(true);
        startupTimer = setTimeout(() => {
          setSpeechError(true);
          stop();
        }, TELUGU_AUDIO_TIMEOUT_MS);
        const recording = recordings[text];
        if (recording) {
          if (player.getAttribute("src") !== recording) player.src = recording;
          player.playbackRate = { regular: 1, gentle: 0.88, slow: 0.75 }[pace] || 1;
        } else if (window.speechSynthesis?.getVoices().some(v => v.localService && /^te(?:[-_]|$)/i.test(v.lang))) {
          const synth = window.speechSynthesis;
          utterance = new SpeechSynthesisUtterance(text);
          utterance.voice = synth.getVoices().find(v => v.localService && /^te(?:[-_]|$)/i.test(v.lang));
          utterance.lang = utterance.voice.lang;
          utterance.rate = { regular: 1, gentle: 0.88, slow: 0.75 }[pace] || 1;
          utterance.onstart = () => { clearTimeout(startupTimer); setPreparing(false); };
          utterance.onend = stop;
          utterance.onerror = () => { setSpeechError(true); stop(); };
          synth.speak(utterance);
          return;
        } else {
          const response = await fetch(API_BASE + "/speech/telugu", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text, pace }), signal: controller.signal
          });
          if (!response.ok) throw new Error("Audio unavailable");
          const clip = await response.blob();
          if (controller.signal.aborted) return;
          clipUrl = URL.createObjectURL(clip);
          player.src = clipUrl;
          player.playbackRate = 1;
        }
        player.onended = stop;
        player.onerror = () => { setSpeechError(true); stop(); };
        try {
          await player.play();
          clearTimeout(startupTimer);
          if (!controller.signal.aborted) setPreparing(false);
        } catch (error) {
          // Keep the native Play control available when autoplay requires a new tap.
          if (error.name !== "NotAllowedError") throw error;
          clearTimeout(startupTimer);
          if (!controller.signal.aborted) setPreparing(false);
        }
      } else {
        const synth = window.speechSynthesis;
        utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "en-IN";
        utterance.onend = stop;
        utterance.onerror = () => { setSpeechError(true); stop(); };
        synth.speak(utterance);
      }
    } catch {
      if (!controller.signal.aborted) {
        setSpeechError(true);
        stop();
      }
    }
  }

  function handleListen() {
    try {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec || !onResult) return;

      if (active) {
        recognitionRef.current?.stop();
        setActive(false);
        return;
      }

      const rec = new SpeechRec();
      recognitionRef.current = rec;
      rec.lang = lang === "te" ? "te-IN" : "en-IN";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onstart = () => setActive(true);
      rec.onend = () => setActive(false);
      rec.onerror = () => setActive(false);
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || "";
        if (transcript.trim()) onResult(transcript.trim());
      };
      rec.start();
    } catch {
      setActive(false);
    }
  }

  if (mode === "listen") {
    const SpeechRec =
      typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    const buttonLabel = active ? t.common.listening : label || t.common.voiceInput;
    return (
      <button
        type="button"
        className={className + " voice-btn"}
        onClick={handleListen}
        disabled={!SpeechRec}
        aria-label={buttonLabel}
        title={buttonLabel}
      >
        {active ? <MicOff size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
        <span>{buttonLabel}</span>
      </button>
    );
  }

  const buttonLabel = active ? t.common.stopSpeak : label || t.common.speak;
  return (<>
    <button
      type="button"
      className={className + " voice-btn"}
      onClick={handleSpeak}
      aria-label={buttonLabel}
    >
      {active ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
      <span>{buttonLabel}</span>
    </button>
    {lang === "te" && <>
      {preparing && <small role="status">ఆడియో సిద్ధమవుతోంది…</small>}
      <audio ref={audioRef} src={recordings[text]} preload="auto" controls hidden={!active || preparing}
        style={{ maxWidth: "100%" }} aria-label="తెలుగు ఆడియో" />
    </>}
    {lang === "te" && <label className="voice-pace">
      చదివే వేగం
      <select value={pace} onChange={e => setPace(e.target.value)}>
        <option value="slow">చాలా నెమ్మదిగా</option>
        <option value="gentle">నెమ్మదిగా</option>
        <option value="regular">సాధారణ వేగం</option>
      </select>
    </label>}
    {speechError && <small role="alert">{t.common.speechError}</small>}
  </>
  );
}
