"use client";

import { useState, type InputHTMLAttributes } from "react";

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

// Password field with a show/hide toggle. The input comes first so a wrapping
// <label> still names it; the button's accessible name is just "Show"/"Hide".
export function PasswordInput(props: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="password-field">
      <input {...props} type={visible ? "text" : "password"} />
      <button type="button" className="password-toggle" aria-pressed={visible} onClick={() => setVisible((value) => !value)}>
        {visible ? "Hide" : "Show"}
      </button>
    </span>
  );
}
