"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { StatusMessage } from "@/components/ui/StatusMessage";

export type ChecklistItem = {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
};

export const CHECKLIST_ITEMS: readonly ChecklistItem[] = [
  {
    id: "checklist.pause",
    label: "Pause before you act on urgency",
    detail: "A deadline is a pressure tactic, not proof that something is real.",
  },
  {
    id: "checklist.verify",
    label: "Verify through an app or number you already trust",
    detail: "Do not use a link, number, or account from the message itself.",
  },
  {
    id: "checklist.credentials",
    label: "Never share an OTP, PIN, password, or card code",
    detail: "No legitimate support agent needs these to help you.",
  },
  {
    id: "checklist.address",
    label: "Open official sites by typing the address yourself",
    detail: "A saved bookmark you created earlier is safer than a message link.",
  },
  {
    id: "checklist.trusted",
    label: "Talk to someone you trust before sending money",
    detail: "A second person can spot pressure or details you might miss.",
  },
];

/** Keyboard-operable checklist. State stays in this component; nothing is saved. */
export function Checklist() {
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());

  const toggle = (id: string): void => {
    setDone((previous) => {
      const next = new Set(previous);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <section className="checklist" aria-labelledby="checklist-heading">
      <h2 id="checklist-heading">Your prevention checklist</h2>
      <p className="field-hint">
        Tick the habits you already follow. This list is not saved, and nothing
        is sent anywhere.
      </p>

      <ul className="checklist-items">
        {CHECKLIST_ITEMS.map((item) => (
          <li key={item.id}>
            <label className="checklist-label">
              <input
                type="checkbox"
                checked={done.has(item.id)}
                onChange={() => toggle(item.id)}
              />
              <span>
                <strong>{item.label}</strong>
                <span className="checklist-detail">{item.detail}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>

      <StatusMessage>
        {done.size} of {CHECKLIST_ITEMS.length} steps marked done.
      </StatusMessage>

      <Button onClick={() => setDone(new Set())} disabled={done.size === 0}>
        Reset checklist
      </Button>
    </section>
  );
}
