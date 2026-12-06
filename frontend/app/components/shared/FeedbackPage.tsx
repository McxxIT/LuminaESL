"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Image from "next/image";

import Icon from "../Icon";
import Modal from "./Modal";
import { useCurrentUser } from "../../lib/hooks/useCurrentUser";
import { isApiDataMode } from "../../lib/auth/mode";
import {
  downloadAttachmentFile,
  useAttachmentObjectUrl,
} from "../../lib/school/attachment-download";
import { readFileAsync, validateUploadFile } from "../../lib/school/files";
import { formatTimestamp } from "../../lib/scheduling";
import type { SchoolRole } from "../../lib/school/types";
import type { Account } from "../../lib/types";
import {
  allowedFeedbackTransitions,
  feedbackActionLabel,
  feedbackNoteRequired,
} from "../../lib/feedback/policy";
import { useFeedback } from "../../lib/feedback/useFeedback";
import {
  FEEDBACK_ROLE_LABELS,
  FEEDBACK_STATUSES,
  FEEDBACK_STATUS_LABELS,
  MAX_FEEDBACK_FILES,
  type FeedbackAttachment,
  type FeedbackItem,
  type FeedbackStatus,
} from "../../lib/feedback/types";

function StatusBadge({ status }: { status: FeedbackStatus }) {
  return <span className={`feedback-status feedback-status-${status}`}>{FEEDBACK_STATUS_LABELS[status]}</span>;
}

/** Preview URL for an attachment in either mode (authenticated API blob or demo IndexedDB). */
function useFeedbackAttachmentUrl(attachment: FeedbackAttachment) {
  const isImage = attachment.type.startsWith("image/");
  const apiUrl = useAttachmentObjectUrl(isImage && isApiDataMode() ? attachment.id : undefined);
  const [localUrl, setLocalUrl] = useState<string>();

  useEffect(() => {
    if (isApiDataMode() || !isImage || !attachment.storageKey) return;
    let active = true;
    readFileAsync(attachment.storageKey).then((url) => {
      if (active) setLocalUrl(url);
    }).catch(() => {
      // Preview is optional; the download button reports failures.
    });
    return () => { active = false; };
  }, [attachment.storageKey, isImage]);

  return apiUrl ?? localUrl;
}

function AttachmentChip({ attachment, onNotice }: {
  attachment: FeedbackAttachment;
  onNotice: (message: string) => void;
}) {
  const previewUrl = useFeedbackAttachmentUrl(attachment);
  const isImage = attachment.type.startsWith("image/");

  async function download() {
    try {
      if (!(await downloadAttachmentFile(attachment))) onNotice(`${attachment.name} is not available on this device yet.`);
    } catch {
      onNotice(`Could not download ${attachment.name}. Try again.`);
    }
  }

  return <div className="feedback-attachment">
    {isImage && previewUrl
      ? <a href={previewUrl} target="_blank" rel="noreferrer" download={attachment.name} className="feedback-attachment-preview">
          <Image src={previewUrl} alt={attachment.name} width={220} height={140} unoptimized />
        </a>
      : <button type="button" className="icon-text-button" onClick={() => void download()}><Icon name="file" size={14} /> {attachment.name}</button>}
    <span className="feedback-attachment-meta">{attachment.name} · {Math.max(1, Math.round(attachment.size / 1024))} KB</span>
  </div>;
}

function FeedbackDetail({ item, actorRole, onClose, onTransition, onNotice }: {
  item: FeedbackItem;
  actorRole: SchoolRole;
  onClose: () => void;
  onTransition: (next: FeedbackStatus) => void;
  onNotice: (message: string) => void;
}) {
  const allowed = allowedFeedbackTransitions(actorRole, item.status);
  const events = item.events ?? [];

  return <Modal
    eyebrow={actorRole === "admin" ? "FEEDBACK INBOX" : "YOUR FEEDBACK"}
    title={item.title}
    description={`${item.submitter.name} (${FEEDBACK_ROLE_LABELS[item.submitter.role]}) · ${formatTimestamp(item.createdAt) || "just now"}`}
    onClose={onClose}
    size="wide"
    footer={<>
      <button type="button" className="cancel-button" onClick={onClose}>Close</button>
      {allowed.map((next) => <button
        key={next}
        type="button"
        className={next === "rejected" || next === "reopened" ? "danger-outline-button" : "primary-button"}
        onClick={() => onTransition(next)}
      >{feedbackActionLabel(next)}</button>)}
    </>}
  >
    <div className="feedback-detail-meta">
      <StatusBadge status={item.status} />
      <span>{item.attachments.length} attachment{item.attachments.length === 1 ? "" : "s"}</span>
    </div>

    <section className="lesson-detail-section">
      <span className="eyebrow">WHAT HAPPENED</span>
      <p className="feedback-copy">{item.description}</p>
    </section>

    <section className="lesson-detail-section">
      <span className="eyebrow">EXPECTED RESULT</span>
      <p className="feedback-copy">{item.expectedResult}</p>
    </section>

    {item.attachments.length > 0 && <section className="lesson-detail-section">
      <span className="eyebrow">ATTACHMENTS</span>
      <div className="feedback-attachment-grid">
        {item.attachments.map((attachment) => <AttachmentChip key={attachment.id} attachment={attachment} onNotice={onNotice} />)}
      </div>
    </section>}

    <section className="lesson-detail-section">
      <span className="eyebrow">HISTORY</span>
      <ol className="feedback-timeline">
        {events.map((event) => <li key={event.id}>
          <div className="feedback-timeline-head">
            <StatusBadge status={event.toStatus} />
            <small>{event.actorName ?? "Someone"} · {formatTimestamp(event.createdAt) || "just now"}</small>
          </div>
          {event.note && <p>{event.note}</p>}
        </li>)}
      </ol>
    </section>
  </Modal>;
}

export default function FeedbackPage({ account, onNotice }: {
  account: Account;
  onNotice: (message: string) => void;
}) {
  const user = useCurrentUser(account);
  const actor = useMemo(() => user ? {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatarColor: user.avatarColor,
  } : undefined, [user]);
  const feedback = useFeedback(actor);
  const isAdmin = user?.role === "admin";

  const [statusFilter, setStatusFilter] = useState<FeedbackStatus | "all">("all");
  const [roleFilter, setRoleFilter] = useState<SchoolRole | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [transition, setTransition] = useState<{ id: string; next: FeedbackStatus } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [expectedResult, setExpectedResult] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const selected = feedback.items.find((item) => item.id === selectedId) ?? null;
  const target = transition ? feedback.items.find((item) => item.id === transition.id) ?? null : null;

  if (!user) {
    return <div className="role-workspace"><div className="student-empty-inline"><Icon name="clock" /><p>Loading your feedback…</p></div></div>;
  }

  const visible = feedback.items.filter((item) =>
    (statusFilter === "all" || item.status === statusFilter) &&
    (roleFilter === "all" || item.submittedRole === roleFilter),
  );
  const openCount = feedback.items.filter((item) => item.status !== "done" && item.status !== "rejected").length;

  function resetForm() {
    setTitle("");
    setDescription("");
    setExpectedResult("");
    setFiles([]);
    setFileError(null);
    setFormError(null);
  }

  function addFiles(list: FileList | null) {
    if (!list?.length) return;
    setFileError(null);
    const next = [...files];
    for (const file of Array.from(list)) {
      if (next.length >= MAX_FEEDBACK_FILES) {
        setFileError(`Attach up to ${MAX_FEEDBACK_FILES} files.`);
        break;
      }
      const invalid = validateUploadFile(file);
      if (invalid) {
        setFileError(invalid);
        continue;
      }
      if (!next.some((existing) => existing.name === file.name && existing.size === file.size)) next.push(file);
    }
    setFiles(next);
  }

  async function submitFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (title.trim().length < 3) return setFormError("Give the issue a short title (at least 3 characters).");
    if (!description.trim()) return setFormError("Describe what happened.");
    if (!expectedResult.trim()) return setFormError("Describe what you expected to happen.");
    setBusy(true);
    try {
      const result = await feedback.submit({ title, description, expectedResult, files });
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      onNotice("Feedback sent. You can follow its status here.");
      setCreateOpen(false);
      resetForm();
    } finally {
      setBusy(false);
    }
  }

  async function confirmTransition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!transition) return;
    setBusy(true);
    try {
      const result = await feedback.changeStatus(transition.id, transition.next, note);
      if (!result.ok) {
        onNotice(result.error);
        return;
      }
      onNotice(`Feedback moved to ${FEEDBACK_STATUS_LABELS[transition.next].toLowerCase()}.`);
      setTransition(null);
      setNote("");
    } finally {
      setBusy(false);
    }
  }

  return <div className="role-workspace">
    <section className="page-heading student-page-heading">
      <div>
        <p className="eyebrow">{isAdmin ? "SCHOOL FEEDBACK" : "SUPPORT"}</p>
        <h1>Feedback</h1>
        <p className="subheading">
          {isAdmin
            ? "Bug reports and requests from every role. Only the admin sees the full inbox."
            : "Report a bug or request a change. You will see updates here; only the admin sees everyone's feedback."}
        </p>
      </div>
      <div className="page-heading-actions">
        <span className="setting-count manager-heading-count">{feedback.loading ? "Loading…" : isAdmin ? `${openCount} open` : `${feedback.items.length} submitted`}</span>
        <button type="button" className="primary-button" onClick={() => { resetForm(); setCreateOpen(true); }}><Icon name="plus" size={14} /> New feedback</button>
      </div>
    </section>

    {feedback.error && <div className="form-error"><Icon name="x" size={14} /> {feedback.error}</div>}

    <section className="panel feedback-panel manager-first-panel">
      <div className="panel-header">
        <div><h2>{isAdmin ? "All feedback" : "My feedback"}</h2><p>{isAdmin ? "Grouped by the role that submitted it." : "Items you sent to the admin."}</p></div>
        <div className="feedback-filters">
          <label className="feedback-filter">Status
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as FeedbackStatus | "all")}>
              <option value="all">All statuses</option>
              {FEEDBACK_STATUSES.map((status) => <option key={status} value={status}>{FEEDBACK_STATUS_LABELS[status]}</option>)}
            </select>
          </label>
          {isAdmin && <label className="feedback-filter">Role
            <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value as SchoolRole | "all")}>
              <option value="all">All roles</option>
              {(Object.keys(FEEDBACK_ROLE_LABELS) as SchoolRole[]).map((role) => <option key={role} value={role}>{FEEDBACK_ROLE_LABELS[role]}</option>)}
            </select>
          </label>}
          <button type="button" className="icon-text-button" onClick={() => void feedback.refresh()}><Icon name="repeat" size={14} /> Refresh</button>
        </div>
      </div>

      <div className="feedback-list">
        {visible.map((item) => <button type="button" className="feedback-row" key={item.id} onClick={() => setSelectedId(item.id)}>
          <div className="feedback-row-top">
            <StatusBadge status={item.status} />
            <span className="feedback-row-role">{FEEDBACK_ROLE_LABELS[item.submittedRole]}</span>
            {item.attachments.length > 0 && <span className="feedback-row-files"><Icon name="file" size={12} /> {item.attachments.length}</span>}
          </div>
          <strong>{item.title}</strong>
          <span className="feedback-row-copy">{item.description}</span>
          <small>{isAdmin ? `${item.submitter.name} · ` : ""}{formatTimestamp(item.createdAt) || "just now"}</small>
        </button>)}
        {!feedback.loading && visible.length === 0 && <div className="student-empty-inline">
          <Icon name="message" />
          <p>{feedback.items.length ? "No feedback matches these filters." : isAdmin ? "No feedback yet. Reports from teachers, managers and students will appear here." : "You have not sent any feedback yet."}</p>
        </div>}
      </div>
    </section>

    {selected && <FeedbackDetail
      item={selected}
      actorRole={user.role}
      onClose={() => setSelectedId(null)}
      onNotice={onNotice}
      onTransition={(next) => {
        setNote("");
        setTransition({ id: selected.id, next });
        setSelectedId(null);
      }}
    />}

    {createOpen && <Modal
      eyebrow="NEW FEEDBACK"
      title="Report an issue"
      description="Screenshots help a lot. You can attach up to three files (4 MB each)."
      onClose={() => setCreateOpen(false)}
      size="wide"
      footer={<>
        <button type="button" className="cancel-button" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</button>
        <button type="submit" form="feedback-create-form" className="primary-button" disabled={busy}>{busy ? "Sending…" : "Send feedback"}</button>
      </>}
    >
      <form id="feedback-create-form" onSubmit={submitFeedback} className="feedback-form">
        <label className="student-field">Title
          <input value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Lesson booking ignores my selected slot" autoFocus />
        </label>
        <label className="student-field">What happened?
          <textarea rows={4} value={description} maxLength={5000} onChange={(event) => setDescription(event.target.value)} placeholder="Steps to reproduce, what you clicked, and what you saw." />
        </label>
        <label className="student-field">Expected result
          <textarea rows={3} value={expectedResult} maxLength={5000} onChange={(event) => setExpectedResult(event.target.value)} placeholder="What should have happened instead?" />
        </label>
        <label className="student-field">Screenshots or files (optional)
          <input type="file" multiple accept="image/*,.pdf,.doc,.docx,.ppt,.pptx" onChange={(event) => { addFiles(event.target.files); event.currentTarget.value = ""; }} />
          <small>Up to {MAX_FEEDBACK_FILES} files, 4 MB each.</small>
        </label>
        {files.length > 0 && <div className="feedback-file-list">
          {files.map((file) => <span key={`${file.name}-${file.size}`} className="feedback-file-chip">
            <Icon name="file" size={12} /> {file.name}
            <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles((current) => current.filter((candidate) => candidate !== file))}><Icon name="x" size={11} /></button>
          </span>)}
        </div>}
        {fileError && <p className="form-error"><Icon name="x" size={14} /> {fileError}</p>}
        {formError && <p className="form-error"><Icon name="x" size={14} /> {formError}</p>}
      </form>
    </Modal>}

    {target && transition && <Modal
      eyebrow="CHANGE STATUS"
      title={`${feedbackActionLabel(transition.next)}?`}
      description={target.title}
      onClose={() => setTransition(null)}
      footer={<>
        <button type="button" className="cancel-button" onClick={() => setTransition(null)} disabled={busy}>Cancel</button>
        <button type="submit" form="feedback-status-form" className={transition.next === "rejected" || transition.next === "reopened" ? "danger-button" : "primary-button"} disabled={busy}>{busy ? "Saving…" : feedbackActionLabel(transition.next)}</button>
      </>}
    >
      <form id="feedback-status-form" onSubmit={confirmTransition}>
        <label className="student-field">{feedbackNoteRequired(transition.next) ? "Note (required)" : "Note (optional)"}
          <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder={transition.next === "reopened" ? "What still fails?" : transition.next === "rejected" ? "Why is this being declined?" : "Context for the other side."} />
        </label>
        <div className={`lesson-callout ${transition.next === "rejected" || transition.next === "reopened" ? "warning" : ""}`}>
          <Icon name={transition.next === "rejected" || transition.next === "reopened" ? "x" : "check"} size={16} />
          <div><strong>{FEEDBACK_STATUS_LABELS[target.status]} → {FEEDBACK_STATUS_LABELS[transition.next]}</strong><p>{target.submitter.name} will see this change and your note in the feedback history.</p></div>
        </div>
      </form>
    </Modal>}
  </div>;
}
