"use client";

import { useState } from "react";
import { DEFAULT_SCHOOL_NAME } from "../../lib/branding";

type BrandProps = {
  /** Admin-saved name; falls back to the shared default while loading. */
  schoolName?: string | null;
  /** Logo URL (API path, public bucket URL, or demo data URL). */
  logoUrl?: string | null;
  /** `sidebar` keeps the compact app-shell layout; `auth` is the larger card brand. */
  variant?: "sidebar" | "auth";
};

/**
 * The single brand mark shared by the app shell and the auth screens. A school
 * logo replaces the letter mark when one is uploaded; the letter mark uses the
 * first letter of the school name so it stays correct after a rename.
 */
export default function Brand({ schoolName, logoUrl, variant = "sidebar" }: BrandProps) {
  const name = schoolName?.trim() || DEFAULT_SCHOOL_NAME;
  // A logo can disappear between a cached payload and storage (removed in
  // another tab, or a stale cached URL). Show the letter mark instead of a
  // broken image; a changed URL gets a fresh attempt automatically.
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
  const showLogo = Boolean(logoUrl) && failedLogoUrl !== logoUrl;
  const mark = showLogo
    ? (
      <img
        className="brand-logo"
        src={logoUrl ?? undefined}
        alt=""
        onError={() => setFailedLogoUrl(logoUrl ?? null)}
      />
    )
    : <div className="brand-mark" aria-hidden="true">{name.charAt(0).toUpperCase()}</div>;

  if (variant === "auth") {
    return <div className="auth-brand">{mark}<strong>{name}</strong></div>;
  }

  return <div className="brand">{mark}<span className="brand-name">{name}</span></div>;
}
