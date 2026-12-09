"use client";

import { useTransition } from "react";
import { regeneratePlan, togglePlanItem } from "../student-actions";

export function PlanCheck({ id, label, done, tag }: { id: string; label: string; done: boolean; tag: string | null }) {
  const [pending, start] = useTransition();
  return (
    <label className={`task ${done ? "done" : ""}`}>
      <input type="checkbox" defaultChecked={done} disabled={pending} onChange={(e) => start(() => togglePlanItem(id, e.target.checked))} />
      <span>{tag && <span className="tag">{tag}</span>}{label}</span>
    </label>
  );
}

export function RegenerateButton() {
  const [pending, start] = useTransition();
  return (
    <button disabled={pending} onClick={() => start(() => regeneratePlan())}>
      {pending ? "Oluşturuluyor…" : "Planı yeniden oluştur"}
    </button>
  );
}
