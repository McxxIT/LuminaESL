"use client";

import Icon from "../Icon";
import PasswordChangeCard from "./PasswordChangeCard";

/** Dedicated in-app page for updating the signed-in user's password. */
export default function ChangePasswordPage({
  onBack,
  onNotice,
}: {
  onBack: () => void;
  onNotice: (message: string) => void;
}) {
  return (
    <div className="role-workspace student-page">
      <section className="page-heading student-page-heading">
        <div>
          <p className="eyebrow">SECURITY</p>
          <h1>Change password</h1>
          <p className="subheading">
            Keep your Lumina account protected with a strong, unique password.
          </p>
        </div>
        <div className="page-heading-actions">
          <button type="button" className="secondary-button" onClick={onBack}>
            <Icon name="arrowLeft" size={15} /> Back to Settings
          </button>
        </div>
      </section>

      <div className="student-settings-layout">
        <div className="student-settings-main">
          <PasswordChangeCard onNotice={onNotice} />
        </div>

        <aside className="student-settings-side">
          <section className="panel student-panel">
            <div className="panel-header">
              <div>
                <h2>Password guidelines</h2>
                <p>What to expect when you save</p>
              </div>
            </div>
            <div className="student-settings-summary">
              <div>
                <Icon name="lock" size={15} />
                <span>Minimum length</span>
                <strong>10 characters</strong>
              </div>
              <div>
                <Icon name="shield" size={15} />
                <span>Maximum length</span>
                <strong>128 characters</strong>
              </div>
              <div>
                <Icon name="check" size={15} />
                <span>Current session</span>
                <strong>Stays signed in</strong>
              </div>
            </div>
          </section>

          <section className="panel student-panel student-settings-tip">
            <span className="metric-icon green">
              <Icon name="shield" />
            </span>
            <div>
              <strong>Other devices sign out</strong>
              <p>
                After changing your password, any other browser or device signed in to your
                account will need to sign in again.
              </p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
