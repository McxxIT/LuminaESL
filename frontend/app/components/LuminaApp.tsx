"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import Spinner from "./shared/Spinner";
import AuthPrivacyLink from "./shared/AuthPrivacyLink";
import LoginScreen from "./LoginScreen";
import SetPasswordScreen from "./SetPasswordScreen";
import GoogleConnectPrompt from "./shared/GoogleConnectPrompt";
import ManagerWorkspace from "./manager/ManagerWorkspace";
import TeacherDashboard from "./teacher/TeacherDashboard";
import StudentDashboard from "./student/StudentDashboard";
import NotificationPanel, { type AppNotification } from "./NotificationPanel";
import { useNotifications } from "../lib/hooks/useNotifications";
import { useAuth } from "../lib/hooks/useAuth";
import { useCurrentUser } from "../lib/hooks/useCurrentUser";
import { useAvatarSrc } from "../lib/hooks/useAvatarSrc";
import { useTheme } from "../lib/hooks/useTheme";
import { useSchoolData } from "../lib/hooks/useSchool";
import { usePublicBranding } from "../lib/hooks/usePublicBranding";
import Brand from "./shared/Brand";
import { accountForUser, restoreSession, signOut } from "../lib/auth/session";
import { isApiDataMode, isDemoMode } from "../lib/auth/mode";
import { readPasswordResetToken, readSetPasswordToken } from "../lib/auth/invite-hash";
import { markGooglePromptSeen, shouldPromptForGoogle } from "../lib/auth/google-prompt";
import { API_BASE_URL, request } from "../lib/api/client";
import { loadSchoolFromApi, refreshSchoolFromApi } from "../lib/school/api/bootstrap";
import { captureLocalSnapshot } from "../lib/school/import/capture";
import { clearSchoolSnapshot } from "../lib/school/store";
import { adminNavItems, managerNavItems, studentNavItems, teacherNavItems } from "../lib/data";
import { friendlyRole, initials } from "../lib/student";
import type { Account } from "../lib/types";

type ModalName = "help" | "logout" | null;
type SchoolStatus = "idle" | "loading" | "ready" | "error";

/** Mirrors `GET /auth/google/status`; only the fields the prompt needs. */
type GoogleCalendarStatus = {
  configured: boolean;
  scope: "school" | "teacher";
  connected: boolean;
  accountEmail: string | null;
  connectedAt: string | null;
  schoolManaged: boolean;
};

export default function LuminaApp() {
  const [account, setAccount] = useState<Account | null>(null);
  const [booting, setBooting] = useState(() => !isDemoMode());
  const [schoolStatus, setSchoolStatus] = useState<SchoolStatus>("idle");
  const [schoolFor, setSchoolFor] = useState<string | null>(null);
  const [schoolAttempt, setSchoolAttempt] = useState(0);
  const [schoolStale, setSchoolStale] = useState(false);
  const [activeNav, setActiveNav] = useState("Overview");
  const [notice, setNotice] = useState("");
  const [studentCredits, setStudentCredits] = useState(24);
  const [openPopover, setOpenPopover] = useState<"notifications" | "account" | null>(null);
  const [modal, setModal] = useState<ModalName>(null);
  const [signingOut, setSigningOut] = useState(false);
  const { user: authUser } = useAuth();
  // Applies the boot cookie immediately (login, manager screens). Student and
  // teacher workspaces re-apply the stored preference once it has loaded.
  useTheme();
  const schoolData = useSchoolData();
  const publicBranding = usePublicBranding();
  // Store settings win once a school is loaded; the public fetch covers sign-in.
  const brandName = schoolData.seededAt ? schoolData.settings.schoolName : publicBranding.schoolName;
  const brandLogo = schoolData.seededAt ? schoolData.settings.logoUrl ?? null : publicBranding.logoUrl;
  useEffect(() => {
    document.title = `${brandName} | School workspace`;
  }, [brandName]);
  const apiData = isApiDataMode();
  const authEmail = authUser?.email ?? null;
  const authUserId = authUser?.id ?? null;
  const authUserRole = authUser?.role ?? null;
  const effectiveAccount = isDemoMode() ? account : authUser ? accountForUser(authUser) : null;
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications(effectiveAccount);
  const currentUser = useCurrentUser(effectiveAccount);
  const accountAvatarSrc = useAvatarSrc(currentUser?.avatarUrl);
  const noticeTimer = useRef<number | null>(null);
  const schoolRetry = useRef(0);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const notificationsMenuRef = useRef<HTMLDivElement | null>(null);
  // Invitation token from `/#set-password=<token>` (API auth only; demo ignores the hash).
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  // Password-reset token from `/#reset-password=<token>` (API auth only).
  const [resetToken, setResetToken] = useState<string | null>(null);
  // One-time Google Calendar prompt for a teacher's first sign-in (API mode only).
  const [googlePromptFor, setGooglePromptFor] = useState<string | null>(null);

  // Read in an effect, not a state initializer, so server and client render the same
  // markup. Idempotent (StrictMode-safe); `hashchange` picks up a link pasted into an
  // already-open tab. The token stays in state; the screen clears the hash on submit.
  useEffect(() => {
    if (isDemoMode()) return;
    const read = () => {
      const hash = window.location.hash;
      const reset = readPasswordResetToken(hash);
      if (reset) {
        setResetToken(reset);
        return;
      }
      const invite = readSetPasswordToken(hash);
      if (invite) setInviteToken(invite);
    };
    const initial = window.setTimeout(read, 0);
    window.addEventListener("hashchange", read);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener("hashchange", read);
    };
  }, []);

  useEffect(() => {
    if (isDemoMode()) return;
    const params = new URLSearchParams(window.location.search);
    const result = params.get("google");
    if (!result) return;

    // Strip the one-shot flag so a refresh does not replay the toast.
    params.delete("google");
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
    );

    const message =
      result === "connected"
        ? "Google Calendar connected. Every new lesson gets its own Google Meet link."
        : result === "denied"
          ? "Google Calendar connection was cancelled."
          : "Google Calendar could not be connected. Please try again.";

    // Deferred so the effect body itself never calls setState (cascading-render rule).
    const initial = window.setTimeout(() => {
      setNotice(message);
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
      noticeTimer.current = window.setTimeout(() => setNotice(""), 6000);
    }, 0);

    return () => window.clearTimeout(initial);
  }, []);

  useEffect(() => {
    if (isDemoMode()) {
      const stored = window.localStorage.getItem("lumina-account");
      const restore = window.setTimeout(() => {
        if (!stored) return;
        try {
          const parsed = JSON.parse(stored) as Account;
          if (parsed.email && parsed.role && parsed.name) {
            setAccount(parsed);
          }
        } catch {
          window.localStorage.removeItem("lumina-account");
        }
      }, 0);
      return () => window.clearTimeout(restore);
    }

    let cancelled = false;
    restoreSession()
      .then(() => {
        if (!cancelled) window.localStorage.removeItem("lumina-account");
      })
      .catch(() => {
        if (!cancelled) window.localStorage.removeItem("lumina-account");
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // API mode: fill the store from the role-scoped bootstrap once a session exists.
  useEffect(() => {
    if (!apiData || !authEmail) return;
    // Must run before `loadSchoolFromApi`: hydrating the bootstrap used to overwrite the
    // local school, which is the data the one-time import needs.
    captureLocalSnapshot();
    let cancelled = false;
    loadSchoolFromApi(authEmail)
      .then(({ source }) => {
        if (cancelled) return;
        schoolRetry.current = 0;
        setSchoolStale(source === "cache");
        setSchoolFor(authEmail);
        setSchoolStatus("ready");
      })
      .catch((error) => {
        if (cancelled) return;
        console.warn("Lumina: school bootstrap failed.", error);
        setSchoolFor(null);
        setSchoolStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [apiData, authEmail, schoolAttempt]);

  // First teacher sign-in: if the school has no central Google account and this
  // teacher has not connected their own, offer to run the OAuth consent flow once.
  // The check runs after the school bootstrap so it never races the workspace.
  useEffect(() => {
    if (!authUserId) return;
    if (!apiData || authUserRole !== "teacher") return;
    if (schoolStatus !== "ready" || schoolFor !== authEmail) return;
    if (!shouldPromptForGoogle(authUserId)) return;

    let cancelled = false;
    request<GoogleCalendarStatus>("/auth/google/status")
      .then((status) => {
        if (cancelled) return;
        if (status.configured && !status.connected && !status.schoolManaged) {
          setGooglePromptFor(authUserId);
        }
      })
      .catch(() => {
        // A status failure must not block the workspace; Settings still offers connect.
      });
    return () => {
      cancelled = true;
    };
  }, [apiData, authUserRole, authUserId, authEmail, schoolFor, schoolStatus]);

  // A transient API/proxy outage must not leave a teacher on the error card:
  // retry with backoff so the workspace (and its class-start reminders) comes
  // back on its own. The manual "Try again" still works and resets the count.
  useEffect(() => {
    schoolRetry.current = 0;
  }, [authEmail]);

  useEffect(() => {
    if (!apiData || !authEmail || schoolStatus !== "error") return;
    if (schoolRetry.current >= 5) return;
    const delay = Math.min(5_000 * 2 ** schoolRetry.current, 60_000);
    const timer = window.setTimeout(() => {
      schoolRetry.current += 1;
      setSchoolStatus("loading");
      setSchoolAttempt((attempt) => attempt + 1);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [apiData, authEmail, schoolStatus]);

  // API mode has no storage events, so re-read on focus/visibility instead.
  useEffect(() => {
    if (!apiData || !authEmail || schoolStatus !== "ready" || schoolFor !== authEmail) return;
    let lastRefresh = 0;
    const refresh = () => {
      const now = Date.now();
      if (now - lastRefresh < 15_000) return;
      lastRefresh = now;
      void refreshSchoolFromApi(authEmail)
        .then(() => setSchoolStale(false))
        .catch((error) => console.warn("Lumina: school refresh failed.", error));
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [apiData, authEmail, schoolFor, schoolStatus]);

  useEffect(() => {
    if (!openPopover) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (openPopover === "account" && accountMenuRef.current?.contains(target)) return;
      if (openPopover === "notifications" && notificationsMenuRef.current?.contains(target)) return;
      setOpenPopover(null);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [openPopover]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (openPopover) setOpenPopover(null);
      else if (modal) setModal(null);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [openPopover, modal]);

  useEffect(() => () => {
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
  }, []);

  function showNotice(message: string) {
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 2800);
  }

  function dismissGooglePrompt() {
    if (googlePromptFor) markGooglePromptSeen(googlePromptFor);
    setGooglePromptFor(null);
  }

  function connectGoogleCalendar() {
    if (googlePromptFor) markGooglePromptSeen(googlePromptFor);
    setGooglePromptFor(null);
    // Full navigation: Google's consent screen cannot be framed, and
    // /auth/google/connect authenticates with the refresh cookie.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`${API_BASE_URL}/auth/google/connect`);
  }

  function login(nextAccount: Account) {
    setAccount(nextAccount);
    setActiveNav("Overview");
    setStudentCredits(24);
    setOpenPopover(null);
    setModal(null);
    setGooglePromptFor(null);
    // `lumina-account` is the demo session blob; API mode gets its session from the JWT cookie.
    if (isDemoMode()) window.localStorage.setItem("lumina-account", JSON.stringify(nextAccount));
  }

  function updateAccount(nextAccount: Account) {
    setAccount(nextAccount);
    if (isDemoMode()) window.localStorage.setItem("lumina-account", JSON.stringify(nextAccount));
  }

  function logout() {
    if (signingOut) return;
    const finish = () => {
      setAccount(null);
      setActiveNav("Overview");
      setStudentCredits(24);
      schoolRetry.current = 0;
      window.localStorage.removeItem("lumina-account");
      setOpenPopover(null);
      setModal(null);
      setGooglePromptFor(null);
      setSigningOut(false);
      if (apiData) {
        clearSchoolSnapshot();
        setSchoolStatus("idle");
        setSchoolFor(null);
        setSchoolStale(false);
      }
    };
    if (isDemoMode()) {
      finish();
      return;
    }
    setSigningOut(true);
    void signOut().finally(finish);
  }

  function navigate(page: string) {
    setActiveNav(page);
    setOpenPopover(null);
    setModal(null);
  }

  function openNotification(notification: AppNotification) {
    markRead(notification.id);
    navigate(notification.nav);
  }

  function openProfile() {
    navigate("Profile");
  }

  function openSettings() {
    navigate("Settings");
  }

  // Checked before the session restore and the bootstrap, so an existing session cannot redirect first.
  if (resetToken && !isDemoMode()) {
    return <SetPasswordScreen token={resetToken} mode="reset" onDone={() => setResetToken(null)} />;
  }

  if (inviteToken && !isDemoMode()) {
    return <SetPasswordScreen token={inviteToken} onDone={() => setInviteToken(null)} />;
  }

  if (booting) return <main className="auth-shell"><section className="auth-card">
    <Brand variant="auth" schoolName={brandName} logoUrl={brandLogo} />
    <div className="auth-heading"><p className="eyebrow">WELCOME BACK</p><h1>Restoring your session</h1><p>Checking your Lumina account.</p></div>
    <AuthPrivacyLink />
  </section></main>;

  if (!effectiveAccount) return <LoginScreen onLogin={login} />;

  const schoolReady = schoolStatus === "ready" && schoolFor === authEmail;
  if (apiData && !schoolReady) {
    if (schoolStatus === "error") return <main className="auth-shell"><section className="auth-card">
      <Brand variant="auth" schoolName={brandName} logoUrl={brandLogo} />
      <div className="auth-heading"><p className="eyebrow">CONNECTION LOST</p><h1>Could not load your school</h1><p>The Lumina API did not return your school data. Check that the backend is running, then try again.</p></div>
      <div className="auth-form"><button type="button" className="primary-button" onClick={() => { setSchoolStatus("loading"); setSchoolAttempt((attempt) => attempt + 1); }}>Try again</button><button type="button" className="cancel-button" onClick={logout} disabled={signingOut} aria-busy={signingOut || undefined}>{signingOut ? <><Spinner />Logging out…</> : "Log out"}</button></div>
      <AuthPrivacyLink />
    </section></main>;
    return <main className="auth-shell"><section className="auth-card">
      <Brand variant="auth" schoolName={brandName} logoUrl={brandLogo} />
      <div className="auth-heading"><p className="eyebrow">LOADING</p><h1>Loading your school</h1><p>Fetching your courses, lessons, and team from the Lumina API.</p></div>
      <AuthPrivacyLink />
    </section></main>;
  }

  const roleNavItems = { student: studentNavItems, teacher: teacherNavItems, manager: managerNavItems, admin: adminNavItems }[effectiveAccount.role];
  const roleLabel = friendlyRole(effectiveAccount.role);
  const accountInitials = initials(effectiveAccount.name);

  return <div className="app-shell">
    <aside className="sidebar">
      <Brand schoolName={brandName} logoUrl={brandLogo} />
      <div className="workspace-label">WORKSPACE</div>
      <nav className="nav-list" aria-label="Primary navigation">
        {roleNavItems.map((item) => <button type="button" className={`nav-item ${activeNav === item.label ? "active" : ""}`} onClick={() => navigate(item.label)} key={item.label}><Icon name={item.icon} /><span>{item.label}</span></button>)}
      </nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-bottom">
        <div className="popover-anchor sidebar-account-anchor" ref={accountMenuRef}>
          {openPopover === "account" && (
            <div className="popover account-panel sidebar-account-menu" role="menu" aria-label="Account menu">
              <div className="account-summary">
                {accountAvatarSrc ? <img className="avatar avatar-image" src={accountAvatarSrc} alt="" /> : <div className="avatar avatar-indigo">{accountInitials}</div>}
                <div className="account-summary-copy">
                  <strong>{effectiveAccount.name}</strong>
                  <small>{effectiveAccount.email}</small>
                </div>
              </div>
              <div className="account-actions">
                <button type="button" role="menuitem" className={activeNav === "Profile" ? "is-active" : undefined} onClick={openProfile}>
                  <Icon name="user" size={15} /><span>Profile</span>
                </button>
                <button type="button" role="menuitem" className={activeNav === "Settings" ? "is-active" : undefined} onClick={openSettings}>
                  <Icon name="settings" size={15} /><span>Settings</span>
                </button>
                <button type="button" role="menuitem" onClick={() => { setOpenPopover(null); setModal("help"); }}>
                  <Icon name="help" size={15} /><span>Help center</span>
                </button>
                <div className="account-divider" role="separator" />
                <button type="button" role="menuitem" className="danger-action" onClick={() => { setOpenPopover(null); setModal("logout"); }}>
                  <Icon name="logout" size={15} /><span>Log out</span>
                </button>
              </div>
            </div>
          )}
          <button
            type="button"
            className={`profile-card profile-card-button ${openPopover === "account" || activeNav === "Profile" || activeNav === "Settings" ? "active" : ""}`}
            onClick={() => setOpenPopover(openPopover === "account" ? null : "account")}
            aria-label="Account menu"
            aria-haspopup="menu"
            aria-expanded={openPopover === "account"}
          >
            {accountAvatarSrc ? <img className="avatar avatar-image" src={accountAvatarSrc} alt="" /> : <div className="avatar avatar-indigo">{accountInitials}</div>}
            <div className="profile-card-copy"><strong>{effectiveAccount.name}</strong><small>{roleLabel}</small></div>
            <span className={`profile-card-more ${openPopover === "account" ? "is-open" : ""}`}><Icon name="chevron" size={16} /></span>
          </button>
        </div>
      </div>
    </aside>

    <main className="main-content">
      <header className="topbar">
        <div className="breadcrumb">
          <span>Workspace</span>
          <span className="breadcrumb-slash">/</span>
          <strong>{activeNav}</strong>
        </div>
        <div className="topbar-actions">
          {effectiveAccount.role === "student" && <button type="button" className="student-credit-chip" onClick={() => navigate("Billing")}><span>LESSON CREDITS</span><strong>{studentCredits.toFixed(1)} credits</strong></button>}
          <div className="popover-anchor" ref={notificationsMenuRef}>
            <button type="button" className="icon-button notification-button" aria-label="Notifications" onClick={() => setOpenPopover(openPopover === "notifications" ? null : "notifications")}><Icon name="bell" /><span className={`notification-dot ${unreadCount > 0 ? "" : "hidden-dot"}`} /></button>
            {openPopover === "notifications" && <NotificationPanel notifications={notifications} onOpen={openNotification} onMarkAllRead={markAllRead} onClose={() => setOpenPopover(null)} />}
          </div>
        </div>
      </header>
      <div className="content-wrap">
        {effectiveAccount.role === "admin" || effectiveAccount.role === "manager"
          ? <ManagerWorkspace account={effectiveAccount} activeNav={activeNav} onNavigate={navigate} onNotice={showNotice} onUpdateAccount={updateAccount} />
          : effectiveAccount.role === "teacher"
            ? <TeacherDashboard account={effectiveAccount} activeNav={activeNav} onNavigate={navigate} onNotice={showNotice} onUpdateAccount={updateAccount} />
            : <StudentDashboard account={effectiveAccount} activeNav={activeNav} onNavigate={navigate} onNotice={showNotice} onUpdateAccount={updateAccount} onCreditChange={setStudentCredits} />}
      </div>
    </main>

    {notice && <div className="toast" role="status">{notice}</div>}
    {!notice && schoolStale && <div className="toast" role="status">API unreachable — showing saved school data.</div>}

    {googlePromptFor && googlePromptFor === authUserId && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) dismissGooglePrompt(); }}>
      <GoogleConnectPrompt onConnect={connectGoogleCalendar} onSkip={dismissGooglePrompt} />
    </div>}

    {modal && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null); }}>
      <section className="general-modal" role="dialog" aria-modal="true">
        {modal === "help" && <><div className="modal-header"><div><p className="eyebrow">SUPPORT</p><h2>Help center</h2><p>Find a quick answer or contact the Lumina team.</p></div><button type="button" className="icon-button bordered" aria-label="Close help dialog" onClick={() => setModal(null)}><Icon name="x" /></button></div><div className="help-options"><button type="button" onClick={() => { setModal(null); showNotice("Getting started guide opened."); }}>Getting started <Icon name="arrow" size={14} /></button><button type="button" onClick={() => { setModal(null); showNotice("Support request form opened."); }}>Contact support <Icon name="arrow" size={14} /></button><button type="button" onClick={() => { setModal(null); navigate("Settings"); }}>Preferences <Icon name="arrow" size={14} /></button></div></>}
        {modal === "logout" && <><div className="modal-header"><div><p className="eyebrow">SIGN OUT</p><h2>Log out of Lumina?</h2><p>You can sign back in at any time with your account.</p></div><button type="button" className="icon-button bordered" aria-label="Close logout dialog" onClick={() => setModal(null)} disabled={signingOut}><Icon name="x" /></button></div><div className="modal-footer"><button type="button" className="cancel-button" onClick={() => setModal(null)} disabled={signingOut}>Stay signed in</button><button type="button" className="danger-button" onClick={logout} disabled={signingOut} aria-busy={signingOut || undefined}>{signingOut ? <><Spinner />Logging out…</> : "Log out"}</button></div></>}
      </section>
    </div>}
  </div>;
}
