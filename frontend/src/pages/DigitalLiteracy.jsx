import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Lock,
  MessageSquareWarning,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Wallet,
} from "lucide-react";
import { getSaved, save, useLocale, useRequest } from "../components/shared";
import Loader from "../components/Loader";
import ErrorMessage from "../components/ErrorMessage";
import VoiceButton from "../components/VoiceButton";

function UpiSimulator() {
  const { t } = useLocale();
  const initialAccounts = t.literacy.accounts;
  const [accountId, setAccountId] = useState(initialAccounts[0].id);
  const [balances, setBalances] = useState(() =>
    Object.fromEntries(initialAccounts.map((a) => [a.id, a.balance])),
  );
  const [step, setStep] = useState(1);
  const [mobile, setMobile] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [amount, setAmount] = useState("");
  const [remark, setRemark] = useState("");
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState(false);
  const [txnId, setTxnId] = useState("");

  const currentAccount =
    initialAccounts.find((a) => a.id === accountId) || initialAccounts[0];
  const currentBalance = balances[currentAccount.id] ?? currentAccount.balance;

  function confirmPayment(e) {
    e.preventDefault();
    if (!/^\d{4}$/.test(pin)) {
      setPinError(true);
      return;
    }
    setPinError(false);
    const numAmount = Number(amount);
    if (!Number.isSafeInteger(numAmount) || numAmount < 1 || numAmount > currentBalance) {
      setStep(2);
      return;
    }
    setBalances((prev) => ({
      ...prev,
      [currentAccount.id]: Math.max(0, (prev[currentAccount.id] ?? 0) - numAmount),
    }));
    setTxnId("DEMO" + String(Date.now()).slice(-6));
    setStep(5);
  }

  function resetSim() {
    setStep(1);
    setMobile("");
    setRecipientName("");
    setAmount("");
    setRemark("");
    setPin("");
    setPinError(false);
  }

  const stepTip = t.literacy.tips[Math.min(step - 1, t.literacy.tips.length - 1)];

  return (
    <section className="panel stack">
      <div className="flex items-center gap-2">
        <Wallet size={22} aria-hidden="true" />
        <h2>{t.literacy.tabUpi}</h2>
      </div>

      <div className="field-block">
        <label htmlFor="demo-account">{t.literacy.selectAccount}</label>
        <select
          id="demo-account"
          value={accountId}
          disabled={step > 2}
          onChange={(e) => setAccountId(e.target.value)}
        >
          {initialAccounts.map((acc) => (
            <option key={acc.id} value={acc.id}>
              {acc.label} — ₹{(balances[acc.id] ?? acc.balance).toLocaleString("en-IN")}
            </option>
          ))}
        </select>
        <small>
          {t.literacy.balance}: <strong>₹{currentBalance.toLocaleString("en-IN")}</strong>
        </small>
      </div>

      {step < 5 && (
        <div className="notice tip-banner">
          <ShieldCheck size={20} aria-hidden="true" />
          <span>{stepTip}</span>
        </div>
      )}

      {step === 1 && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            setStep(2);
          }}
        >
          <h3>{t.literacy.step1}</h3>
          <div className="field-block">
            <label htmlFor="upi-mobile">{t.literacy.mobile}</label>
            <div className="field-row">
              <input
                id="upi-mobile"
                required
                type="tel"
                pattern="[0-9]{10}"
                maxLength="10"
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value.replace(/[^\d]/g, ""));
                  setRecipientName("");
                }}
              />
              <VoiceButton
                mode="listen"
                onResult={(spoken) => {
                  const digits = spoken.replace(/[^\d]/g, "").slice(0, 10);
                  if (digits) {
                    setMobile(digits);
                    setRecipientName("");
                  }
                }}
              />
            </div>
          </div>
          <small>{t.literacy.mobileHint}</small>
          <div className="flex flex-wrap gap-2">
            {t.literacy.contacts.map((c) => (
              <button
                key={c.mobile}
                type="button"
                className="soft"
                onClick={() => {
                  setMobile(c.mobile);
                  setRecipientName(c.name);
                }}
              >
                <Smartphone size={16} aria-hidden="true" />
                <span>
                  {c.name} ({c.mobile})
                </span>
              </button>
            ))}
          </div>
          <button type="submit" className="primary">
            <span>{t.common.next}</span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </form>
      )}

      {step === 2 && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            setStep(3);
          }}
        >
          <h3>{t.literacy.step2}</h3>
          <div className="field-block">
            <label htmlFor="upi-amount">{t.literacy.amount}</label>
            <div className="field-row">
              <input
                id="upi-amount"
                required
                type="number"
                min="1"
                max={currentBalance}
                step="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <VoiceButton
                mode="listen"
                onResult={(spoken) => {
                  const digits = spoken.replace(/[^\d]/g, "");
                  if (digits) setAmount(digits);
                }}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="soft" onClick={() => setStep(1)}>
              <ArrowLeft size={18} aria-hidden="true" />
              <span>{t.common.previous}</span>
            </button>
            <button type="submit" className="primary">
              <span>{t.common.next}</span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </form>
      )}

      {step === 3 && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            setStep(4);
          }}
        >
          <h3>{t.literacy.step3}</h3>
          <div className="field-block">
            <label htmlFor="upi-remark">{t.literacy.remark}</label>
            <div className="field-row">
              <input
                id="upi-remark"
                maxLength="60"
                placeholder={t.literacy.remarkPlaceholder}
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
              />
              <VoiceButton
                mode="listen"
                onResult={(spoken) => setRemark(spoken)}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="soft" onClick={() => setStep(2)}>
              <ArrowLeft size={18} aria-hidden="true" />
              <span>{t.common.previous}</span>
            </button>
            <button type="submit" className="primary">
              <span>{t.common.next}</span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </form>
      )}

      {step === 4 && (
        <form className="stack" onSubmit={confirmPayment}>
          <h3>{t.literacy.step4}</h3>
          <p>
            {t.literacy.paidTo}: <strong>{recipientName || mobile}</strong> ({mobile}) ·{" "}
            <strong>₹{Number(amount).toLocaleString("en-IN")}</strong>
          </p>
          <div className="field-block">
            <label htmlFor="upi-pin">{t.literacy.pin}</label>
            <input
              id="upi-pin"
              required
              type="password"
              inputMode="numeric"
              maxLength="4"
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/[^\d]/g, ""));
                setPinError(false);
              }}
            />
            {pinError && <small className="error-text">{t.literacy.pinError}</small>}
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="soft" onClick={() => setStep(3)}>
              <ArrowLeft size={18} aria-hidden="true" />
              <span>{t.common.previous}</span>
            </button>
            <button type="submit" className="primary">
              <Lock size={18} aria-hidden="true" />
              <span>{t.literacy.confirmPay}</span>
            </button>
          </div>
        </form>
      )}

      {step === 5 && (
        <div className="stack receipt-box">
          <CheckCircle2 size={32} className="text-green-700" aria-hidden="true" />
          <h3>{t.literacy.step5}</h3>
          <p>
            {t.literacy.txnId}: <strong>{txnId}</strong>
          </p>
          <p>
            {t.literacy.paidTo}: <strong>{recipientName || mobile}</strong> ({mobile})
          </p>
          <p>
            {t.literacy.amount}: <strong>₹{Number(amount).toLocaleString("en-IN")}</strong>
            {remark ? ` (${remark})` : ""}
          </p>
          <p>
            {t.literacy.fromAccount}: {currentAccount.label}
          </p>
          <p>
            {t.literacy.updatedBalance}:{" "}
            <strong>₹{currentBalance.toLocaleString("en-IN")}</strong>
          </p>
          <div className="flex flex-wrap gap-3">
            <VoiceButton
              mode="speak"
              text={`${t.literacy.step5}. ${t.literacy.paidTo} ${recipientName || mobile}. ${t.literacy.amount} ${amount}.`}
            />
            <button type="button" className="primary" onClick={resetSim}>
              {t.literacy.practiceAgain}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function SafetyGame({ game, items }) {
  const { t, lang } = useLocale();
  const scoreReq = useRequest();
  const storageKey = "grama-best-" + game;

  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(getSaved(storageKey, 0)) || 0);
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
    scoreReq.reset();
  }

  if (!total) return null;

  if (isFinished) {
    const badge =
      score >= 8
        ? t.literacy.badgeGold
        : score >= 5
          ? t.literacy.badgeSilver
          : t.literacy.badgeBronze;
    const summaryText = `${t.literacy.quizComplete} ${t.literacy.scoreLabel} ${score} ${t.literacy.of} ${total}. ${badge}`;

    return (
      <section className="panel stack">
        <Award size={36} aria-hidden="true" />
        <h2>{t.literacy.quizComplete}</h2>
        <p className="badge-pill">{badge}</p>
        <p>
          {t.literacy.scoreLabel}:{" "}
          <strong>
            {score} / {total}
          </strong>{" "}
          · {t.literacy.bestLabel}:{" "}
          <strong>
            {best} / {total}
          </strong>
        </p>

        {scoreReq.busy && <Loader label={t.literacy.savingScore} />}
        <ErrorMessage errorKey={scoreReq.error} onRetry={scoreReq.retry} />
        {scoreReq.data && <p className="notice">{t.literacy.scoreSaved}</p>}

        <div className="flex flex-wrap gap-3">
          <VoiceButton mode="speak" text={summaryText} />
          <button type="button" className="primary" onClick={restart}>
            {t.literacy.playAgain}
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
        <h2>{isPhishing ? t.literacy.tabPhishing : t.literacy.tabOtp}</h2>
      </div>

      <small>
        {t.literacy.scoreLabel}: {score}/{total} · {t.literacy.bestLabel}: {best}/{total}
      </small>

      <strong>
        {t.literacy.question} {index + 1} {t.literacy.of} {total}
      </strong>

      {isPhishing && (
        <div className="sms-card stack">
          <small>
            {t.literacy.sender}: <strong>{item.sender}</strong>
          </small>
          <p>{promptText}</p>
        </div>
      )}

      {!isPhishing && <h3>{promptText}</h3>}

      <VoiceButton mode="speak" text={promptText} />

      {isPhishing ? (
        <div className="flex flex-wrap gap-3">
          {[false, true].map((scamChoice) => {
            const label = scamChoice ? t.literacy.markScam : t.literacy.markSafe;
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
              <strong>{answeredCorrect ? t.literacy.correct : t.literacy.incorrect}</strong>{" "}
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
  const [mode, setMode] = useState("upi");
  const quizReq = useRequest();

  useEffect(() => {
    if (mode !== "upi" && !quizReq.data && !quizReq.busy) {
      quizReq.run("/quiz-data");
    }
  }, [mode]);

  const tabs = [
    { id: "upi", label: t.literacy.tabUpi, Icon: Wallet },
    { id: "phishing", label: t.literacy.tabPhishing, Icon: MessageSquareWarning },
    { id: "otp", label: t.literacy.tabOtp, Icon: ShieldCheck },
  ];

  return (
    <>
      <div role="note" className="notice practice-banner">
        <ShieldCheck size={20} aria-hidden="true" />
        <strong>{t.literacy.banner}</strong>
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

      {mode === "upi" ? (
        <UpiSimulator />
      ) : (
        <>
          {quizReq.busy && <Loader />}
          <ErrorMessage errorKey={quizReq.error} onRetry={quizReq.retry} />
          {quizReq.data && (
            <SafetyGame
              key={mode}
              game={mode}
              items={quizReq.data[mode] || []}
            />
          )}
        </>
      )}
    </>
  );
}
