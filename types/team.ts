import type { User } from "@/types";

export interface TeamSettings {
  autoAssign: boolean;
  splitMode: "round_robin" | "equal_load";
  roundRobinIndex: number;
  includedMembers: string[];
  splitTime?: string | null;
  splitStrategy?: "scheduled" | "live";
  roundRobinStartDate?: string | null;
  lastSplitAt?: string | null;
  slaMinutes?: number | null;
  sourceExclusions?: Record<string, string[]>; // userId → sources never auto-assigned to them
  availableSources?: string[];                 // distinct sources in this team's leads (GET only)
  attendanceSplit?: boolean;                   // in the 10:00–19:00 GST shift, only members clocked in on the HRMS
}

/** Where a member is now, for the live split by HRMS attendance. */
export type Presence = "in" | "break" | "out" | "leave" | "unknown";
export interface TeamAttendance {
  enabled: boolean;
  /** Whether it is the main shift now (10:00–19:00 GST). */
  inShift: boolean;
  shift: { from: string; to: string; timeZone: string };
  /** False when the HRMS is not linked or did not answer — `message` says which. */
  available: boolean;
  message?: string;
  members: Record<string, { state: Presence; since: string | null; leave: { type: string; halfDay: boolean } | null }>;
}

export interface AbsentEntry {
  userId: string;
  date: string;
}

export interface Team {
  _id: string;
  name: string;
  description?: string;
  leaders: User[];
  members: User[];
  status: "active" | "inactive";
  /** Member IDs excluded from auto-assignment within this team (team-scoped) */
  inactiveMembers: string[];
  /** Members absent today (date-scoped, cleared automatically) */
  absentToday?: AbsentEntry[];
  settings?: TeamSettings;
  leadStats?: {
    teamId: string;
    total: number;
    unassigned: number;
    thisMonth: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface TeamFilters {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export interface TeamMemberStat {
  user: Pick<User, "_id" | "name" | "email" | "designation">;
  total: number;
  assigned: number;
  pending_response: number;
  followup: number;
  closed: number;
  lost: number;
  not_connected: number;
  mia: number;
  repeated: number;
  callback: number;
  cnc: number;
  language_barrier?: number; // 2026-12-14
  totalPayments: number;
}

export interface TeamAutoAssignResult {
  assigned: number;
  results: { leadId: string; assignedTo: string }[];
}

export interface TeamMemberRanking {
  user: Pick<User, "_id" | "name" | "email" | "designation">;
  isLeader: boolean;
  total: number;
  assigned: number;
  pending_response: number;
  followup: number;
  closed: number;
  lost: number;
  not_connected: number;
  mia: number;
  repeated: number;
  callback: number;
  cnc: number;
  language_barrier?: number; // 2026-12-14
  totalPayments: number;
  closureRate: number;
}

export interface TeamDashboard {
  statusDistribution: {
    total: number;
    new: number;
    assigned: number;
    pending_response: number;
    followup: number;
    closed: number;
    lost: number;
    not_connected: number;
    mia: number;
    repeated: number;
    callback: number;
    cnc: number;
    language_barrier?: number; // 2026-12-14
    unassigned: number;
  };
  memberRankings: TeamMemberRanking[];
}

// ── Team Reminder ─────────────────────────────────────────────────────────────
export interface TeamReminderItem {
  reminder: {
    _id: string;
    title?: string;
    note?: string;
    remindAt: string;
    isDone: boolean;
    createdBy?: { _id: string; name: string } | string;
    /** Marking done needs a note: what happened, when, and who. */
    doneNote?: string;
    doneAt?: string | null;
    doneBy?: { _id: string; name: string } | string | null;
    notifiedAt?: string;
    warnedAt?: string;
    createdAt?: string;
  };
  lead: {
    _id: string;
    name: string;
    phone?: string;
    status: import("@/types/lead").LeadStatus;
    assignedTo?: { _id: string; name: string; email: string; designation?: string } | null;
  };
}

export interface TeamLog {
  _id: string;
  action: string;
  description: string;
  performedBy: { _id: string; name: string; email: string } | string;
  leadId: string;
  leadName: string;
  changes?: Record<string, { from: unknown; to: unknown }>;
  createdAt: string;
}

/** A chat message posted by a team member */
export interface TeamMessageItem {
  _id:       string;
  type:      "message";
  team:      string;
  author:    { _id: string; name: string; email: string; designation?: string };
  content:   string;
  createdAt: string;
  updatedAt: string;
}

/** A lead activity event surfaced in the updates feed */
export interface TeamActivityItem {
  _id:         string;
  type:        "activity";
  action:      string;
  description: string;
  performedBy: { _id: string; name: string; email: string } | null;
  leadId:      string;
  leadName:    string;
  changes?:    Record<string, { from: unknown; to: unknown }>;
  createdAt:   string;
}

export type TeamUpdateItem = TeamMessageItem | TeamActivityItem;
