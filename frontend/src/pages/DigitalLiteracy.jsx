import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Award,
  MessageSquareWarning,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { getSaved, save, useLocale, useRequest } from "../components/shared";
import Loader from "../components/Loader";
import ErrorMessage from "../components/ErrorMessage";
import VoiceButton from "../components/VoiceButton";

function SafetyGame({ game, items }) {
  const { t, lang } = useLocale();
  const scoreReq = useRequest();
  const storageKey = "grama-best-" + game;

  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(getSaved(storageKey, 0)) || 0);
  const [missed, setMissed] = useState([]);
  const [savedFlag, setSavedFlag] = useState(false);

  const total = items.length;
  const item = items[index];
  const isFinished = index >= total;

  useEffect(() => {
    if (isFinished && total > 0 && !savedFlag) {
      setSavedFlag(true);
      scoreReq.run("/scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ game, score }),
      });
    }
  }, [isFinished, total, savedFlag]);

  function handleAnswer(choice) {
    if (selected !== null) return;
    setSelected(choice);
    const isCorrect =
      game === "phishing" ? choice === item.is_scam : choice === item.answer;
    if (!isCorrect) setMissed(previous => [...previous, index]);
    const nextScore = score + (isCorrect ? 1 : 0);
    setScore(nextScore);
    if (nextScore > best) {
      setBest(nextScore);
      save(storageKey, nextScore);
    }
  }

  function restart() {
    setIndex(0);
    setSelected(null);
    setScore(0);
    setSavedFlag(false);
    setMissed([]);
    scoreReq.reset();
  }

  if (!total) return null;

  if (isFinished) {
    const badge =
      score >= 8
        ? t.digital.badgeGold
        : score >= 5
          ? t.digital.badgeSilver
          : t.digital.badgeBronze;
    const summaryText = `${t.digital.quizComplete} ${t.digital.scoreLabel} ${score} ${t.digital.of} ${total}. ${badge}`;

    return (
      <section className="panel stack">
        <Award size={36} aria-hidden="true" />
        <h2>{t.digital.quizComplete}</h2>
        <p className="badge-pill">{badge}</p>
        <p>
          {t.digital.scoreLabel}:{" "}
          <strong>
            {score} / {total}
          </strong>{" "}
          · {t.digital.bestLabel}:{" "}
          <strong>
            {best} / {total}
          </strong>
        </p>

        {missed.length > 0 && <details>
          <summary>{t.digital.review}</summary>
          <ol className="list-decimal pl-6">{missed.map(i => {
            const q = items[i];
            const sms = game === "phishing";
            return <li key={i}><strong>{q[(sms ? "message_" : "prompt_") + lang]}</strong>
              <p>{q[(sms ? "explanation_" : "tip_") + lang]}</p></li>;
          })}</ol>
        </details>}
        {scoreReq.busy && <Loader label={t.digital.savingScore} />}
        <ErrorMessage errorKey={scoreReq.error} onRetry={scoreReq.retry} />
        {scoreReq.data && <p className="notice">{t.digital.scoreSaved}</p>}

        <div className="flex flex-wrap gap-3">
          <VoiceButton mode="speak" text={summaryText} />
          <button type="button" className="primary" onClick={restart}>
            {t.digital.playAgain}
          </button>
        </div>
      </section>
    );
  }

  const suffix = lang === "te" ? "_te" : "_en";
  const isPhishing = game === "phishing";
  const promptText = isPhishing ? item["message" + suffix] : item["prompt" + suffix];
  const explanation = isPhishing ? item["explanation" + suffix] : item["tip" + suffix];
  const answeredCorrect =
    selected !== null &&
    (isPhishing ? selected === item.is_scam : selected === item.answer);

  return (
    <section className="panel stack">
      <div className="flex items-center gap-2">
        {isPhishing ? (
          <MessageSquareWarning size={22} aria-hidden="true" />
        ) : (
          <ShieldAlert size={22} aria-hidden="true" />
        )}
        <h2>{isPhishing ? t.digital.tabPhishing : t.digital.tabOtp}</h2>
      </div>

      <small>
        {t.digital.scoreLabel}: {score}/{total} · {t.digital.bestLabel}: {best}/{total}
      </small>

      <strong>
        {t.digital.question} {index + 1} {t.digital.of} {total}
      </strong>

      {isPhishing && (
        <div className="sms-card stack">
          <small>
            {t.digital.sender}: <strong>{item.sender}</strong>
          </small>
          <p>{promptText}</p>
        </div>
      )}

      {!isPhishing && <h3>{promptText}</h3>}

      <VoiceButton mode="speak" text={promptText} />

      {isPhishing ? (
        <div className="flex flex-wrap gap-3">
          {[false, true].map((scamChoice) => {
            const label = scamChoice ? t.digital.markScam : t.digital.markSafe;
            const isRight = selected !== null && scamChoice === item.is_scam;
            return (
              <button
                key={String(scamChoice)}
                type="button"
                disabled={selected !== null}
                className={"option " + (isRight ? "right" : "")}
                onClick={() => handleAnswer(scamChoice)}
              >
                {label}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="stack w-full">
          {item["options" + suffix].map((opt, idx) => (
            <button
              key={idx}
              type="button"
              disabled={selected !== null}
              className={
                "option " + (selected !== null && idx === item.answer ? "right" : "")
              }
              onClick={() => handleAnswer(idx)}
            >
              {opt}
            </button>
          ))}
        </div>
      )}

      {selected !== null && (
        <div className="stack">
          <div role="status" className={"notice " + (answeredCorrect ? "" : "error")}>
            <span>
              <strong>{answeredCorrect ? t.digital.correct : t.digital.incorrect}</strong>{" "}
              {explanation}
            </span>
          </div>
          <div className="flex flex-wrap gap-3">
            <VoiceButton mode="speak" text={explanation} />
            <button
              type="button"
              className="primary"
              onClick={() => {
                setSelected(null);
                setIndex(index + 1);
              }}
            >
              <span>{t.common.next}</span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export default function DigitalLiteracy() {
  const { t } = useLocale();
  const [mode, setMode] = useState("otp");
  const quizReq = useRequest();

  useEffect(() => {
    quizReq.run("/quiz-data");
  }, []);

  const tabs = [
    { id: "otp", label: t.digital.tabOtp, Icon: ShieldCheck },
    { id: "phishing", label: t.digital.tabPhishing, Icon: MessageSquareWarning },
  ];

  return (
    <>
      <div role="note" className="notice practice-banner">
        <ShieldCheck size={20} aria-hidden="true" />
        <strong>{t.digital.banner}</strong>
      </div>

      <div className="tabs" role="tablist">
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
          >
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {quizReq.busy && <Loader />}
      <ErrorMessage errorKey={quizReq.error} onRetry={quizReq.retry} />
      {quizReq.data && tabs.map(({ id, label }) => (
        <div role="tabpanel" aria-label={label} hidden={mode !== id} key={id}>
          <SafetyGame game={id} items={quizReq.data[id]} />
        </div>
      ))}
    </>
  );
}
