import React, { useState } from "react";
import { Search, ExternalLink } from "lucide-react";
import { useLocale, useRequest } from "../components/shared";
import Loader from "../components/Loader";
import ErrorMessage from "../components/ErrorMessage";
import VoiceButton from "../components/VoiceButton";

const GENDERS = ["female", "male", "other"];
const OCCUPATIONS = [
  "farmer",
  "laborer",
  "student",
  "self-employed",
  "homemaker",
  "other",
];

function matchOption(spoken, options, labelsMap) {
  const clean = spoken.toLowerCase().trim();
  return options.find((opt) => {
    const label = (labelsMap[opt] || opt).toLowerCase();
    return clean.includes(opt.toLowerCase()) || clean.includes(label) || label.includes(clean);
  });
}

export default function Schemes() {
  const { t, lang } = useLocale();
  const req = useRequest();

  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const [occupation, setOccupation] = useState("");
  const [income, setIncome] = useState("");
  const [state, setState] = useState("");

  function submit(e) {
    e.preventDefault();
    const params = new URLSearchParams({
      age,
      gender,
      occupation,
      income,
      state,
    });
    req.run("/schemes?" + params);
  }

  function applyNumericSpeech(setter) {
    return (spoken) => {
      const digits = spoken.replace(/[^\d]/g, "");
      if (digits) setter(digits);
    };
  }

  const stateKeys = Object.keys(t.scheme.states);

  return (
    <>
      <form className="panel stack" onSubmit={submit}>
        <div className="form-grid">
          <div className="field-block">
            <label htmlFor="scheme-age">{t.scheme.age}</label>
            <div className="field-row">
              <input
                id="scheme-age"
                required
                type="number"
                name="age"
                min="0"
                max="125"
                value={age}
                onChange={(e) => setAge(e.target.value)}
              />
              <VoiceButton
                mode="listen"
                onResult={applyNumericSpeech(setAge)}
                label={t.common.voiceInput}
              />
            </div>
          </div>

          <div className="field-block">
            <label htmlFor="scheme-gender">{t.scheme.gender}</label>
            <div className="field-row">
              <select
                id="scheme-gender"
                required
                name="gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
              >
                <option disabled value="">
                  {t.common.choose}
                </option>
                {GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {t.scheme[g]}
                  </option>
                ))}
              </select>
              <VoiceButton
                mode="listen"
                onResult={(spoken) => {
                  const found = matchOption(spoken, GENDERS, t.scheme);
                  if (found) setGender(found);
                }}
              />
            </div>
          </div>

          <div className="field-block">
            <label htmlFor="scheme-occupation">{t.scheme.occupation}</label>
            <div className="field-row">
              <select
                id="scheme-occupation"
                required
                name="occupation"
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
              >
                <option disabled value="">
                  {t.common.choose}
                </option>
                {OCCUPATIONS.map((occ) => (
                  <option key={occ} value={occ}>
                    {t.scheme[occ]}
                  </option>
                ))}
              </select>
              <VoiceButton
                mode="listen"
                onResult={(spoken) => {
                  const found = matchOption(spoken, OCCUPATIONS, t.scheme);
                  if (found) setOccupation(found);
                }}
              />
            </div>
          </div>

          <div className="field-block">
            <label htmlFor="scheme-income">{t.scheme.income}</label>
            <div className="field-row">
              <input
                id="scheme-income"
                required
                type="number"
                name="income"
                min="0"
                max="1000000000000"
                value={income}
                onChange={(e) => setIncome(e.target.value)}
              />
              <VoiceButton
                mode="listen"
                onResult={applyNumericSpeech(setIncome)}
              />
            </div>
          </div>

          <div className="field-block field-span">
            <label htmlFor="scheme-state">{t.scheme.state}</label>
            <div className="field-row">
              <select
                id="scheme-state"
                required
                name="state"
                value={state}
                onChange={(e) => setState(e.target.value)}
              >
                <option disabled value="">
                  {t.common.choose}
                </option>
                {stateKeys.map((st) => (
                  <option key={st} value={st}>
                    {t.scheme.states[st]}
                  </option>
                ))}
              </select>
              <VoiceButton
                mode="listen"
                onResult={(spoken) => {
                  const found = matchOption(spoken, stateKeys, t.scheme.states);
                  if (found) setState(found);
                }}
              />
            </div>
          </div>
        </div>

        <button type="submit" disabled={req.busy} className="primary">
          <Search size={18} aria-hidden="true" />
          <span>{t.scheme.submit}</span>
        </button>
      </form>

      {req.busy && <Loader />}
      <ErrorMessage errorKey={req.error} onRetry={req.retry} />

      {req.data && (
        <section className="stack results">
          <h2>
            {t.scheme.results} ({req.data.length})
          </h2>
          <p>{req.data.length ? t.scheme.matchHint : t.scheme.empty}</p>

          {req.data.map((row) => {
            const suffix = lang === "te" ? "_te" : "_en";
            const name = row["name" + suffix] || row.name_en;
            const eligibility = row["eligibility" + suffix] || row.eligibility_en;
            const benefits = row["benefits" + suffix] || row.benefits_en;
            const documents = row["documents" + suffix] || row.documents_en;
            const howToApply = row["how_to_apply" + suffix] || row.how_to_apply_en;

            const speechText = [
              name,
              `${t.scheme.eligibility}: ${eligibility}`,
              `${t.scheme.benefits}: ${benefits}`,
              `${t.scheme.documents}: ${documents}`,
              `${t.scheme.howToApply}: ${howToApply}`,
            ].join(". ");

            return (
              <article className="panel stack" key={row.id}>
                <h3>{name}</h3>
                <div>
                  <strong>{t.scheme.eligibility}</strong>
                  <p>{eligibility}</p>
                </div>
                <div>
                  <strong>{t.scheme.benefits}</strong>
                  <p>{benefits}</p>
                </div>
                <div>
                  <strong>{t.scheme.documents}</strong>
                  <p>{documents}</p>
                </div>
                <div>
                  <strong>{t.scheme.howToApply}</strong>
                  <p>{howToApply}</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <VoiceButton mode="speak" text={speechText} />
                  {row.official_url && (
                    <a
                      className="soft"
                      target="_blank"
                      rel="noreferrer"
                      href={row.official_url}
                    >
                      <span>{t.scheme.official}</span>
                      <ExternalLink size={16} aria-hidden="true" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </>
  );
}
