"use client";

import type { ReactNode } from "react";
import type { ShiftRecord, TaskRecord } from "@/domain/operations";
import type { AppState } from "@/lib/initial-data";
import DashboardPage from "@/app/views/dashboard-page";
import SchedulePage from "@/app/views/schedule-page";
import TasksPage from "@/app/views/tasks-page";

type OperationalPage = "home" | "schedule" | "tasks";

type Props = {
  page: OperationalPage;
  state: AppState;
  dayGroups: [string, ShiftRecord[]][];
  today: string;
  plannerOffset: number;
  targetShiftId?: string;
  currentUserId: string;
  currentUserName: string;
  isAdmin: boolean;
  nextShift?: ShiftRecord;
  myNextShift?: ShiftRecord;
  openTasks: TaskRecord[];
  todayShifts: ShiftRecord[];
  underfilled: number;
  noteOpen: string | null;
  handoverOpen: boolean;
  handoverText: string;
  handoverPhoto?: string;
  scheduleAdmin?: ReactNode;
  onOffset: (days: number) => void;
  onOpenShift: (shiftId: string) => void;
  onAssign: (shiftId: string) => void;
  onComplete: (taskId: string) => void;
  onReopen: (taskId: string) => void;
  onSaveNote: (taskId: string) => void;
  onEditTask: (input: {
    taskId: string;
    title: string;
    description?: string;
    priority: TaskRecord["priority"];
  }) => void;
  onCreateExtraTask: (input: {
    shiftId: string;
    title: string;
    description?: string;
    priority: TaskRecord["priority"];
  }) => void;
  onCloseTask: (taskId: string) => void;
  onCloseOverdueTasks: () => void;
  onNavigate: (
    page: OperationalPage | "care" | "communication" | "admin",
  ) => void;
  setNoteOpen: (taskId: string | null) => void;
  setTaskNote: (taskId: string, value: string) => void;
  setHandoverOpen: (open: boolean) => void;
  setHandoverText: (value: string) => void;
  setHandoverPhoto: (value: string | undefined) => void;
  onPhotoError: (message: string) => void;
  onHandover: (shiftId: string) => void;
  onSendHandover: (shiftId: string, text: string) => void;
};

export default function OperationalContent(props: Props) {
  if (props.page === "schedule") {
    return (
      <>
        <SchedulePage
          state={props.state}
          groups={props.dayGroups}
          today={props.today}
          offset={props.plannerOffset}
          targetShiftId={props.targetShiftId}
          currentUserId={props.currentUserId}
          isAdmin={props.isAdmin}
          onOffset={props.onOffset}
          onAssign={props.onAssign}
          onComplete={props.onComplete}
          onReopen={props.onReopen}
          onSendHandover={props.onSendHandover}
        />
        {props.scheduleAdmin}
      </>
    );
  }

  if (props.page === "tasks") {
    return (
      <TasksPage
        state={props.state}
        isAdmin={props.isAdmin}
        currentShiftId={props.nextShift?.id ?? ""}
        onComplete={props.onComplete}
        onSaveNote={props.onSaveNote}
        onEditTask={props.onEditTask}
        onCreateExtraTask={props.onCreateExtraTask}
        onCloseTask={props.onCloseTask}
        onCloseOverdueTasks={props.onCloseOverdueTasks}
        noteOpen={props.noteOpen}
        setNoteOpen={props.setNoteOpen}
        setTaskNote={props.setTaskNote}
      />
    );
  }

  return (
    <DashboardPage
      state={props.state}
      today={props.today}
      todayShifts={props.todayShifts}
      nextShift={props.nextShift}
      myNextShift={props.myNextShift}
      openTasks={props.openTasks}
      underfilled={props.underfilled}
      currentUserId={props.currentUserId}
      currentUserName={props.currentUserName}
      onNavigate={props.onNavigate}
      onOpenShift={props.onOpenShift}
      onAssign={props.onAssign}
      onComplete={props.onComplete}
      onSaveNote={props.onSaveNote}
      noteOpen={props.noteOpen}
      setNoteOpen={props.setNoteOpen}
      setTaskNote={props.setTaskNote}
      handoverOpen={props.handoverOpen}
      setHandoverOpen={props.setHandoverOpen}
      handoverText={props.handoverText}
      setHandoverText={props.setHandoverText}
      handoverPhoto={props.handoverPhoto}
      setHandoverPhoto={props.setHandoverPhoto}
      onPhotoError={props.onPhotoError}
      onHandover={props.onHandover}
    />
  );
}
