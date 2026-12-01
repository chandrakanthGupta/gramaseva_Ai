import React from "react";
import { LoaderCircle } from "lucide-react";
import { useLocale } from "./shared";

export default function Loader({ label }) {
  const { t } = useLocale();
  return (
    <p role="status" className="notice">
      <LoaderCircle size={20} className="spin" aria-hidden="true" />
      <span>{label || t.common.loading}</span>
    </p>
  );
}
