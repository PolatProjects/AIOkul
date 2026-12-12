"use client";

import { useTransition } from "react";
import { setTopic, setTopicNote } from "../student-actions";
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

export function TopicNote({ subject, topic, value }: { subject: string; topic: string; value: string }) {
  const [pending, start] = useTransition();
  return (
    <input
      className="topic-note"
      aria-label={`${topic} için kendi notun`}
      placeholder="Kendine not…"
      defaultValue={value}
      maxLength={600}
      disabled={pending}
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (v !== value) start(() => setTopicNote(subject, topic, v));
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}
