"use client";

import Icon from "../Icon";

type GoogleConnectPromptProps = {
  onConnect: () => void;
  onSkip: () => void;
};

/**
 * One-time nudge shown right after a teacher's first sign-in. Google still
 * requires its own consent screen, so this explains the benefit and sends the
 * teacher there with one click instead of leaving them to find Settings.
 */
export default function GoogleConnectPrompt({ onConnect, onSkip }: GoogleConnectPromptProps) {
  return (
    <section
      className="general-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="google-connect-title"
    >
      <div className="modal-header">
        <div>
          <p className="eyebrow">GOOGLE MEET</p>
          <h2 id="google-connect-title">Turn on Google Meet links</h2>
          <p>
            Connect your Google account once. Every lesson then gets its own Meet link, and the
            event appears on your calendar with the student invited.
          </p>
        </div>
        <button
          type="button"
          className="icon-button bordered"
          aria-label="Skip Google Calendar setup"
          onClick={onSkip}
        >
          <Icon name="x" />
        </button>
      </div>
      <div className="modal-footer">
        <button type="button" className="cancel-button" onClick={onSkip}>
          Not now
        </button>
        <button type="button" className="primary-button" onClick={onConnect}>
          <Icon name="calendar" size={16} /> Connect Google
        </button>
      </div>
    </section>
  );
}
