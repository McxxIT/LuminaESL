"use client";

import { useEffect, useState } from "react";
import Icon from "../Icon";
import { ApiError, API_BASE_URL, request } from "../../lib/api/client";
import { isApiDataMode } from "../../lib/auth/mode";

/**
 * Mirrors `GET /auth/google/status`; the refresh token itself never leaves the
 * server. An admin manages the single school account (`scope: "school"`); a
 * teacher manages a personal fallback unless the school account is live.
 */
type GoogleCalendarStatus = {
  configured: boolean;
  scope: "school" | "teacher";
  connected: boolean;
  accountEmail: string | null;
  connectedAt: string | null;
  schoolManaged: boolean;
};

type GoogleCalendarCardProps = {
  onNotice?: (message: string) => void;
};

/**
 * Google Calendar connection card shared by teacher settings and admin
 * settings. Connecting navigates the whole page to the API's OAuth start route
 * (the refresh cookie is sent for `/api/v1/auth`), and the callback returns
 * here with `?google=connected`.
 */
export default function GoogleCalendarCard({ onNotice }: GoogleCalendarCardProps) {
  const apiMode = isApiDataMode();
  const [status, setStatus] = useState<GoogleCalendarStatus | null>(null);
  const [loading, setLoading] = useState(apiMode);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!apiMode) return;
    let cancelled = false;

    request<GoogleCalendarStatus>("/auth/google/status")
      .then((next) => {
        if (!cancelled) {
          setStatus(next);
          setError(null);
        }
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setError(
          cause instanceof ApiError
            ? cause.message
            : "Could not check the Google Calendar connection.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [apiMode]);

  function connect() {
    // Full navigation, not fetch: Google's consent screen cannot be framed.
    // The target is an API route that 302s to Google, so a client-side router
    // push would break the flow.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`${API_BASE_URL}/auth/google/connect`);
  }

  async function disconnect() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await request<{ success: boolean }>("/auth/google/disconnect", {
        method: "POST",
      });
      setStatus((current) =>
        current && {
          ...current,
          connected: false,
          accountEmail: null,
          connectedAt: null,
          // Disconnecting the school account switches every teacher back to
          // their personal link, so the managed note no longer applies.
          schoolManaged: current.scope === "school" ? false : current.schoolManaged,
        },
      );
      const message =
        status?.scope === "school"
          ? "School Google account disconnected. Lessons now fall back to each teacher's personal meeting link."
          : status?.schoolManaged
            ? "Fallback Google connection removed. The school account still creates every Meet link."
            : "Google Calendar disconnected. Lessons now use your personal meeting link.";
      onNotice?.(message);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Could not disconnect Google Calendar. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const schoolScope = status?.scope === "school";

  let body;
  if (!apiMode) {
    body = (
      <p className="student-form-note">
        Google Calendar connections are available when the workspace runs on the Lumina API.
      </p>
    );
  } else if (loading) {
    body = <p className="student-form-note">Checking the Google Calendar connection…</p>;
  } else if (error && !status) {
    body = (
      <div className="student-settings-note">
        <Icon name="shield" size={16} />
        <span>{error}</span>
      </div>
    );
  } else if (status && !status.configured) {
    body = (
      <p className="student-form-note">
        Google Meet links are not enabled on this server yet. Lessons use the personal meeting
        link.
      </p>
    );
  } else if (!schoolScope && status?.schoolManaged) {
    // Teacher view when the school account is live: no personal connection is
    // needed, and the school token takes precedence anyway. A leftover personal
    // token is only a fallback, so offer to remove it without hiding the state.
    body = (
      <div className="student-settings-list">
        <div className="student-settings-note">
          <Icon name="check" size={16} />
          <span>
            Your school manages Google Meet links for every lesson. You do not need to connect a
            Google account.
          </span>
        </div>
        {status.connected && (
          <div className="student-form-actions">
            <button type="button" className="secondary-button" onClick={disconnect} disabled={busy}>
              <Icon name="x" size={15} />{" "}
              {busy ? "Removing…" : "Remove my fallback connection"}
            </button>
          </div>
        )}
        {error && <p className="student-form-note">{error}</p>}
      </div>
    );
  } else if (status?.connected) {
    body = (
      <div className="student-settings-list">
        <div className="student-settings-note">
          <Icon name="check" size={16} />
          <span>
            {schoolScope ? "School account" : "Connected as"}{" "}
            <strong>
              {status.accountEmail ??
                (schoolScope ? "the school Google account" : "your Google account")}
            </strong>
            {status.connectedAt
              ? ` since ${new Date(status.connectedAt).toLocaleDateString()}`
              : ""}
            . Each lesson creates its own Google Meet link.
          </span>
        </div>
        <div className="student-form-actions">
          <button type="button" className="secondary-button" onClick={disconnect} disabled={busy}>
            <Icon name="x" size={15} />{" "}
            {busy ? "Disconnecting…" : schoolScope ? "Disconnect school account" : "Disconnect"}
          </button>
        </div>
        {error && <p className="student-form-note">{error}</p>}
      </div>
    );
  } else if (schoolScope) {
    body = (
      <div className="student-settings-list">
        <div className="student-settings-note">
          <Icon name="video" size={16} />
          <span>
            Connect the school Gmail account once. Every lesson then gets its own Google Meet link
            from that account, and teachers do not need to connect Google.
          </span>
        </div>
        <div className="student-form-actions">
          <button type="button" className="primary-button" onClick={connect}>
            <Icon name="calendar" size={15} /> Connect school Google account
          </button>
        </div>
        <p className="student-form-note">
          Sign in with the central school account that should own the calendar events. You can
          disconnect it at any time.
        </p>
        {error && <p className="student-form-note">{error}</p>}
      </div>
    );
  } else {
    body = (
      <div className="student-settings-list">
        <div className="student-settings-note">
          <Icon name="video" size={16} />
          <span>
            Connect the Google account you teach from. Every lesson then gets its own Google Meet
            link, and the event appears on your calendar with the student invited.
          </span>
        </div>
        <div className="student-form-actions">
          <button type="button" className="primary-button" onClick={connect}>
            <Icon name="calendar" size={15} /> Connect Google Calendar
          </button>
        </div>
        <p className="student-form-note">
          Without a connection, lessons fall back to your personal meeting link. You can disconnect
          at any time.
        </p>
        {error && <p className="student-form-note">{error}</p>}
      </div>
    );
  }

  return (
    <section className="panel student-panel student-settings-card">
      <div className="panel-header">
        <div>
          <h2>{schoolScope ? "School Google account" : "Google Calendar"}</h2>
          <p>
            {schoolScope
              ? "One school account creates every Meet link"
              : "Automatic per-lesson Google Meet links"}
          </p>
        </div>
        {status?.connected && <span className="metric-icon green"><Icon name="check" /></span>}
      </div>
      {body}
    </section>
  );
}
