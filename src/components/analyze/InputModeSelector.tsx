"use client";

import type { AnalyzeDraftMode } from "@/lib/client-validation";

const MODES = [
  { value: "message", label: "Message" },
  { value: "email", label: "Email" },
  { value: "offer", label: "Offer" },
  { value: "url", label: "Website" },
] as const satisfies ReadonlyArray<{
  value: AnalyzeDraftMode;
  label: string;
}>;

export type InputModeSelectorProps = {
  value: AnalyzeDraftMode;
  onChange: (mode: AnalyzeDraftMode) => void;
  disabled?: boolean;
};

export function InputModeSelector({
  value,
  onChange,
  disabled = false,
}: InputModeSelectorProps) {
  return (
    <fieldset className="mode-selector" disabled={disabled}>
      <legend>What are you checking?</legend>
      <div className="mode-options">
        {MODES.map((mode) => (
          <label className="mode-option" key={mode.value}>
            <input
              type="radio"
              name="analyze-mode"
              value={mode.value}
              checked={value === mode.value}
              onChange={() => onChange(mode.value)}
            />
            <span>{mode.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
