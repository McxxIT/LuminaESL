"use client";

import Icon from "../Icon";
import type { ThemePreference } from "../../lib/theme";

const THEME_OPTIONS: { value: ThemePreference; label: string; description: string }[] = [
  { value: "light", label: "Light", description: "Bright, focused workspace" },
  { value: "dark", label: "Dark", description: "Low-light, easier on the eyes" },
  { value: "system", label: "System", description: "Follow your device setting" },
];

/** The Light / Dark / System picker shared by the student and teacher Settings cards. */
export default function ThemeOptions({ value, onChange }: {
  value: ThemePreference;
  onChange: (value: ThemePreference) => void;
}) {
  return <div className="student-theme-options" role="radiogroup" aria-label="Color theme">
    {THEME_OPTIONS.map((option) => <button
      key={option.value}
      type="button"
      role="radio"
      aria-checked={value === option.value}
      className={`theme-option ${value === option.value ? "active" : ""}`}
      onClick={() => onChange(option.value)}
    >
      <span className={`theme-preview ${option.value}`}><i /><i /><i /></span>
      <span><strong>{option.label}</strong><small>{option.description}</small></span>
      {value === option.value && <Icon name="check" size={16} />}
    </button>)}
  </div>;
}
