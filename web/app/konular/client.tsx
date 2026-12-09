"use client";

import { useTransition } from "react";
import { setTopic } from "../student-actions";
import { STATUSES, type Status } from "@/lib/curriculum";

export function TopicSelect({ subject, topic, value }: { subject: string; topic: string; value: Status }) {
  const [pending, start] = useTransition();
  return (
    <select
      aria-label={`${topic} durumu`}
      defaultValue={value}
      disabled={pending}
      onChange={(e) => start(() => setTopic(subject, topic, e.target.value as Status))}
    >
      {STATUSES.map(([k, n]) => (
        <option key={k} value={k}>{n}</option>
      ))}
    </select>
  );
}
