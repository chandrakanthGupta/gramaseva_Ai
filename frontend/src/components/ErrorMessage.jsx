import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { useLocale } from "./shared";

export default function ErrorMessage({ errorKey, onRetry }) {
  const { t } = useLocale();
  if (!errorKey) return null;

  return (
    <div role="alert" className="notice error error-box">
      <div className="flex items-center gap-2">
        <AlertTriangle size={20} aria-hidden="true" />
        <span>{t.common[errorKey] || t.common.apiError}</span>
      </div>
      {onRetry && (
        <button type="button" className="soft" onClick={onRetry}>
          <RotateCcw size={17} aria-hidden="true" />
          <span>{t.common.retry}</span>
        </button>
      )}
    </div>
  );
}
