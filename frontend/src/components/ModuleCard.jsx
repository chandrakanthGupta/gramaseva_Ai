import React from "react";

export default function ModuleCard({ id, icon: Icon, art: Art, title, description, actionLabel }) {
  return (
    <a href={"#" + id} className={"service-card " + id}>
      <div className="card-art" aria-hidden="true">
        <i />
        <i />
        <Art strokeWidth={1.1} />
      </div>
      <span className="module-icon" aria-hidden="true">
        <Icon />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      <span className="card-action">{actionLabel}</span>
    </a>
  );
}
