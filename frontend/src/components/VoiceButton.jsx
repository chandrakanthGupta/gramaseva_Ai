import React, { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import { useLocale } from "./shared";

/**
 * Optional Web Speech API helper.
 * - mode="speak": reads `text` aloud; silently does nothing if speech or Telugu voice is unavailable.
 * - mode="listen": captures speech-to-text and calls `onResult(transcript)` safely without error popups.
 */
export default function VoiceButton({
  mode = "speak",
  text = "",
  label,
  onResult,
  className = "soft",
}) {
  const { lang, t } = useLocale();
  const [active, setActive] = useState(false);
  const recognitionRef = useRef(null);

  useEffect(() => {
    setActive(false);
    return () => {
      try {
        window.speechSynthesis?.cancel();
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors on unsupported browsers.
      }
    };
  }, [lang]);

  function handleSpeak() {
    try {
      const synth = window.speechSynthesis;
      if (!synth || !window.SpeechSynthesisUtterance || !text) return;

      if (active) {
        synth.cancel();
        setActive(false);
        return;
      }

      const voices = synth.getVoices();
      const voice = voices.find((v) => v.lang.toLowerCase().startsWith(lang));
      // Silent fallback if Telugu voice is not installed on the device.
      if (lang === "te" && !voice) return;

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === "te" ? "te-IN" : "en-IN";
      if (voice) utterance.voice = voice;
      utterance.onstart = () => setActive(true);
      utterance.onend = () => setActive(false);
      utterance.onerror = () => setActive(false);
      synth.cancel();
      synth.speak(utterance);
    } catch {
      setActive(false);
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
  return (
    <button
      type="button"
      className={className + " voice-btn"}
      onClick={handleSpeak}
      aria-label={buttonLabel}
    >
      {active ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
      <span>{buttonLabel}</span>
    </button>
  );
}
