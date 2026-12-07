"use client";

import type { ReactNode } from "react";
import Icon from "../Icon";

/** Only absolute http(s) URLs become links; anything else falls back to a notice. */
export function safeMeetingHref(value?: string | null): string | null {
  const candidate = value?.trim();
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch {
    // Not a URL: no link.
  }
  return null;
}

type JoinMeetingButtonProps = {
  /** `lesson.meetingUrl` from the shared store or the API. */
  meetingUrl?: string | null;
  className?: string;
  iconSize?: number;
  children?: ReactNode;
  disabled?: boolean;
  testId?: string;
  /** Called when no usable link exists, so the caller can show its own guidance. */
  onUnavailable: () => void;
};

/**
 * The Join affordance shared by student and teacher lesson views. With a link it
 * is a real anchor that opens in a new tab with `rel="noopener noreferrer"`;
 * without one it stays a button that explains what to do next.
 */
export default function JoinMeetingButton({
  meetingUrl,
  className = "primary-button compact-button",
  iconSize = 14,
  children = "Join",
  disabled,
  testId,
  onUnavailable,
}: JoinMeetingButtonProps) {
  const href = safeMeetingHref(meetingUrl);
  if (href && !disabled) {
    return (
      <a
        className={className}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        data-testid={testId}
      >
        <Icon name="video" size={iconSize} /> {children}
      </a>
    );
  }
  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      data-testid={testId}
      onClick={onUnavailable}
    >
      <Icon name="video" size={iconSize} /> {children}
    </button>
  );
}
