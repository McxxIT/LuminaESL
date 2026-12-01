"use client";

import Icon from "../Icon";
import { formatTimestamp, slotEnd } from "../../lib/scheduling";
import { formatLessonDate } from "../../lib/student";
import type { ResolvedRequestRow } from "./useApprovals";

const REASON_CLAMP = 160;

function clamp(text: string, limit = REASON_CLAMP) {
  return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;
}

function subjectOf(row: ResolvedRequestRow) {
  if (row.type === "slot-closure") return `Slot closure · ${formatLessonDate(row.date)} · ${row.time}–${slotEnd(row.time)}`;
  if (row.lessonMissing) return "Lesson no longer exists";
  return `${row.lessonTitle ?? "Lesson"} · ${formatLessonDate(row.date)} · ${row.time}`;
}

/** "Recently resolved": decided requests stay visible with outcome, reviewer, date and note. */
export default function RequestHistoryPanel({ rows, loaded }: { rows: ResolvedRequestRow[]; loaded: boolean }) {
  return <section className="panel request-history-panel" aria-labelledby="request-history-heading">
    <div className="panel-header">
      <div><h2 id="request-history-heading">Recently resolved</h2><p>Decided slot closures and lesson cancellations stay here with who decided and when.</p></div>
      <span className="setting-count">{rows.length} resolved</span>
    </div>
    {loaded && rows.length === 0
      ? <div className="student-empty-inline request-history-empty"><Icon name="check" /><p>Nothing resolved yet. Decisions you make will stay here.</p></div>
      : <ul className="request-history-list">
        {rows.map((row) => {
          const long = row.reason.length > REASON_CLAMP;
          return <li className="request-history-row" key={row.id}>
            <span className={`request-history-badge ${row.status}`} data-status={row.status}>{row.status === "approved" ? "Approved" : "Rejected"}</span>
            <div className="request-history-copy">
              <strong>{row.teacherName} · {subjectOf(row)}</strong>
              <span className="request-history-reason" title={row.reason}>{clamp(row.reason)}</span>
              {long && <details className="request-history-detail"><summary>Full reason</summary><p>{row.reason}</p></details>}
              {row.note && <span className="request-history-note">Note: {row.note}</span>}
              <small>{row.status === "approved" ? "Approved" : "Declined"} by {row.reviewerName} · {formatTimestamp(row.decidedAt) || "date unknown"}</small>
            </div>
          </li>;
        })}
      </ul>}
  </section>;
}
