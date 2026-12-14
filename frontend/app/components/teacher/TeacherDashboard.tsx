"use client";

import TeacherAnalytics from "./TeacherAnalytics";
import TeacherBookingSlots from "./TeacherBookingSlots";
import TeacherLessons from "./TeacherLessons";
import TeacherOverview from "./TeacherOverview";
import TeacherProfilePage from "./TeacherProfile";
import TeacherSettingsPage from "./TeacherSettings";
import TeacherStudents from "./TeacherStudents";
import useTeacherWorkspace from "./useTeacherWorkspace";
import FeedbackPage from "../shared/FeedbackPage";
import { useLiveNow } from "../../lib/hooks/useLiveNow";
import { useLessonAlarm } from "../../lib/hooks/useLessonAlarm";
import type { Account } from "../../lib/types";

type TeacherDashboardProps = {
  account: Account;
  activeNav: string;
  onNavigate: (page: string) => void;
  onNotice: (message: string) => void;
  onUpdateAccount: (account: Account) => void;
};

export default function TeacherDashboard({ account, activeNav, onNavigate, onNotice, onUpdateAccount }: TeacherDashboardProps) {
  const workspace = useTeacherWorkspace(account);
  const { state } = workspace;
  const { now, ready } = useLiveNow(1000);
  const alarm = useLessonAlarm({
    lessons: state.lessons,
    now,
    enabled: state.settings.lessonReminders,
    accountEmail: account.email,
    onNotice,
  });
  const enableReminders = () => { void workspace.updateSettings({ ...state.settings, lessonReminders: true }); };

  if (activeNav === "Booking slots") return <TeacherBookingSlots
    lessons={state.lessons}
    students={state.students}
    timezone={state.profile.timezone}
    compact={state.settings.compactSchedule}
    showTimezone={state.settings.showLocalTimezone}
    closedSlots={state.closedSlots}
    openedSlots={state.openedSlots}
    liveNow={now}
    liveReady={ready}
    alarm={alarm}
    remindersEnabled={state.settings.lessonReminders}
    onEnableReminders={enableReminders}
    onRequestSlotClosure={workspace.requestSlotClosure}
    onCancelSlotClosureRequest={workspace.cancelSlotClosureRequest}
    onOpenSlot={workspace.openSlot}
    onCompleteLesson={workspace.completeLesson}
    onRequestLessonCancellation={workspace.requestLessonCancellation}
    onWithdrawLessonCancellationRequest={workspace.withdrawLessonCancellationRequest}
    onNavigate={onNavigate}
    onNotice={onNotice}
  />;

  if (activeNav === "Lessons") return <TeacherLessons
    lessons={state.lessons}
    students={state.students}
    closedSlots={state.closedSlots}
    openedSlots={state.openedSlots}
    now={now}
    onAddLesson={workspace.addLesson}
    onRequestLessonCancellation={workspace.requestLessonCancellation}
    onWithdrawLessonCancellationRequest={workspace.withdrawLessonCancellationRequest}
    onCompleteLesson={workspace.completeLesson}
    onNavigate={onNavigate}
    onNotice={onNotice}
    compact={state.settings.compactSchedule}
    timezone={state.profile.timezone}
    showTimezone={state.settings.showLocalTimezone}
  />;

  if (activeNav === "Students") return <TeacherStudents
    students={state.students}
    lessons={state.lessons}
    now={now}
    onAddNote={workspace.addStudentNote}
    onAssignHomework={workspace.assignHomework}
    onReviewHomework={workspace.reviewHomework}
    onNotice={onNotice}
  />;

  if (activeNav === "Analytics") return <TeacherAnalytics
    lessons={state.lessons}
    onNavigate={onNavigate}
    onNotice={onNotice}
  />;

  if (activeNav === "Feedback") return <FeedbackPage account={account} onNotice={onNotice} />;

  if (activeNav === "Profile") return <TeacherProfilePage
    key={JSON.stringify(state.profile)}
    account={account}
    profile={state.profile}
    students={state.students}
    onSaveProfile={workspace.updateProfile}
    onUpdateAccount={onUpdateAccount}
    onNavigate={onNavigate}
    onNotice={onNotice}
  />;

  if (activeNav === "Settings") return <TeacherSettingsPage
    key={JSON.stringify(state.settings)}
    profile={state.profile}
    settings={state.settings}
    onSaveSettings={workspace.updateSettings}
    onResetWorkspace={workspace.resetWorkspace}
    onNavigate={onNavigate}
    onNotice={onNotice}
  />;

  return <TeacherOverview
    profile={state.profile}
    lessons={state.lessons}
    students={state.students}
    tasks={state.tasks}
    closedSlots={state.closedSlots}
    openedSlots={state.openedSlots}
    now={now}
    nowReady={ready}
    alarm={alarm}
    remindersEnabled={state.settings.lessonReminders}
    onEnableReminders={enableReminders}
    onToggleTask={workspace.toggleTask}
    onNavigate={onNavigate}
    onNotice={onNotice}
    compact={state.settings.compactSchedule}
    timezone={state.profile.timezone}
    showTimezone={state.settings.showLocalTimezone}
  />;
}
