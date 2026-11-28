import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/axios";
import { toast } from "@/lib/toast";
import { EMAIL_CHECK_KEY } from "@/hooks/useStudents";
import type { Academy, HeldMeeting, PaymentOriginal, StoredReceipt, Student } from "@/types/student";
import { isTakenEmailMessage } from "@/types/student";

const KEY = ["enrolments"] as const;

/** What the outbox knows: whether the enrolment reached finance at all. */
export interface Handover {
  status: "pending" | "sent" | "failed";
  /** What the outbox last heard from finance — available even when finance is not. */
  approvalState: "pending" | "approved" | "returned" | "not_required" | "unknown";
  returnedReason: string;
  returnedAt: string | null;
  /** When it was last sent again after a send-back, and how many times; absent from a server from before. */
  resentAt?: string | null;
  resends?: number;
  attempts: number;
  lastError: string;
  invoiceId: string;
  invoiceNumber: string;
  flags: string[];
  sentAt: string | null;
  /**
   * Refused by finance for want of the client's email — not delivered, its
   * email missing or not one finance takes: the screens ask for it
   * (useAddEnrolmentEmail). Absent from a server from before, which then
   * offers nothing.
   */
  needsClientEmail?: boolean;
  /**
   * With needsClientEmail: what to start the field from — the enrolment's
   * email where finance would take it, else the lead's (people were adding it
   * there by hand), else "". Only a start: nothing is sent until Send again.
   */
  suggestedEmail?: string;
}

/**
 * What finance knows: whether anybody has approved it.
 *
 * Null when finance could not be reached. That is different from "nobody has
 * looked yet", and the screen says so rather than guessing.
 */
export interface InvoiceState {
  externalId: string;
  invoiceId: string;
  invoiceNumber: string;
  status: string;
  approval: "pending" | "approved" | "returned" | "not_required";
  returnedReason: string;
  issueDate: string;
  currency: string;
  totalMinor: number;
  amountPaidMinor: number;
  balanceMinor: number;
  /** Once approved, what the Delta LMS made of the student. Null before; absent from a finance that did not say. */
  lms?: EnrolmentLms | null;
  /** …and who looks after them in CS Portal: their code, CS and CS team. */
  commission?: EnrolmentCommission | null;
}

/** Whether the LMS took the student — a new account or theirs — and on which courses, or why not yet. */
export interface EnrolmentLms {
  state: "created" | "existing" | "waiting" | "unmapped" | "failed";
  detail?: string;
  courses: string[];
}

/** Whether they went on to CS Portal, and who looks after them there (asked of it live unless `live` is false). */
export interface EnrolmentCommission {
  state: "sent" | "waiting" | "skipped" | "failed" | "not_sent";
  detail?: string;
  code?: string;
  /** Their CS; "" while they wait in Delta Open Students. */
  cs?: string;
  team?: string;
  live?: boolean;
  /** Their welcome went (CS Portal onboarded them); absent when it couldn't be asked. */
  onboarded?: { done: boolean; at?: string; by?: string };
  /** The MT5 bonus promised at the close, and its broker-admin approval ("none": no bonus, nothing to approve). */
  bonus?: { state: "none" | "not_requested" | "pending" | "approved" | "rejected" | "unknown"; amount?: number; currency?: string; at?: string; by?: string; reason?: string };
}

/**
 * One of an enrolment's five steps after the close — finance approved, LMS
 * account, CS assigned, onboarded, MT5 bonus — as the server works them out.
 * done green, waiting yellow, failed red; unknown and skipped grey.
 */
export interface EnrolmentStep {
  key: "finance" | "lms" | "cs" | "onboarded" | "bonus";
  label: string;
  state: "done" | "waiting" | "failed" | "unknown" | "skipped";
  detail?: string;
  at?: string;
  by?: string;
}

export interface Enrolment extends Student {
  handover: Handover | null;
  invoice: InvoiceState | null;
  /** Its five steps; absent from a server from before they were shown. */
  steps?: EnrolmentStep[];
}

/** One enrolment, for its own page: its steps, and its commission as the viewer may see it. */
export interface EnrolmentDetail extends Enrolment {
  /** Who held the mentor's meeting can be changed by this viewer (a Super Admin, 2026-11-28). */
  canEditMeeting?: boolean;
  /** As stored on the close: None, or the mentor and meeting (with its day and title once checked). */
  mentorMeeting?: { none?: boolean; meetingId?: string; mentorEmail?: string; mentorName?: string; at?: string | null; title?: string; checked?: boolean } | null;
  commission: {
    state: "progress" | "counted" | "waiting" | "excluded" | "reversed";
    reason: string;
    month: string;
    countedAt: string | null;
    paidShare?: number;
    lines: { role: "sales" | "tl" | "sm"; userName: string; amount: number; earned?: number; balance?: number; amountInr?: number; earnedInr?: number; note: string }[];
  } | null;
}

export interface EnrolmentCounts {
  total: number;
  onThisPage: number;
  approved: number;
  pending: number;
  returned: number;
  notInvoiced: number;
  failed: number;
  flagged: number;
}

export const useMyEnrolments = (filters: { mine?: boolean; search?: string; state?: string; page?: number; limit?: number }) =>
  useQuery({
    queryKey: [...KEY, filters],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filters.mine === false) params.set("mine", "false");
      if (filters.search) params.set("search", filters.search);
      if (filters.state) params.set("state", filters.state);
      if (filters.page) params.set("page", String(filters.page));
      if (filters.limit) params.set("limit", String(filters.limit));
      const res = await api.get<{
        success: boolean;
        data: Enrolment[];
        counts: EnrolmentCounts;
        pagination: { page: number; limit: number; total: number; pages: number };
      }>(`/students/enrolments/mine?${params.toString()}`);
      return res.data;
    },
    // Approval happens in another system, on somebody else's schedule — but
    // one on its way to finance (sent, or sent again) is looked at again in a
    // moment, so "Sending…" turns into what finance said without a reload.
    refetchInterval: (q) => ((q.state.data?.data ?? []).some((e) => e.handover?.status === "pending") ? 3_000 : 30_000),
  });

/** One enrolment, for its own page. */
export const useEnrolment = (id: string) =>
  useQuery({
    queryKey: [...KEY, "one", id],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: EnrolmentDetail }>(`/students/enrolments/${id}`);
      return res.data.data;
    },
    enabled: Boolean(id),
    // Sooner while it is on its way to finance, as on the list.
    refetchInterval: (q) => (q.state.data?.handover?.status === "pending" ? 3_000 : 30_000),
  });

export const useRequestInvoice = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (studentId: string) => {
      const res = await api.post<{ message: string }>(`/students/${studentId}/invoice`);
      return res.data;
    },
    onSuccess: (d) => {
      toast.success(d.message ?? "Sent to finance");
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ["students"] });
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        ?? "Could not send this to finance";
      toast.error(msg);
    },
  });
};

/**
 * What correcting a sent-back enrolment starts from: the enrolment, whether
 * finance has it sent back and why, the money the lead holds of its own (a
 * payment of its own on the form, at that figure), and — for whoever may move
 * a sale — the counsellors and teams.
 */
export interface EnrolmentCorrectionStart {
  sentBack: boolean;
  returnedReason: string;
  invoiceNumber: string;
  /** What the outbox last heard, and when it was last sent again — for the student page. */
  approvalState?: Handover["approvalState"];
  resentAt?: string | null;
  resends?: number;
  /** Whether it reached finance at all (the outbox's status); null when nothing was queued. */
  deliveryStatus?: Handover["status"] | null;
  /** Never reached finance for want of the client's email — the student page asks for it. */
  needsClientEmail?: boolean;
  /** With needsClientEmail: the email to start the field from (see Handover.suggestedEmail). */
  suggestedEmail?: string;
  mayMove: boolean;
  ownOnLead: number;
  /** Its academy now, and the ones it may be corrected for (2026-10-26) — absent from a server before the choice. */
  academy?: Academy;
  academies?: Academy[];
  counsellors?: { _id: string; name: string }[];
  teams?: { _id: string; name: string }[];
  student: Student;
}

/** Everything a close took, sent again as the correction. */
export interface EnrolmentCorrectionInput {
  name: string;
  phone: string;
  email: string;
  course: string;
  team?: string | null;
  assignedTo?: string | null;
  enrollmentDate: string;
  feeStatus: string;
  totalFee: number;
  paidAmount: number;
  notes: string;
  language: string;
  payments: { method: string; amount: number; receipt: StoredReceipt | null; paidAt: string; collectedBefore?: boolean; original?: PaymentOriginal }[];
  hasBonus: boolean;
  bonusAmount: number;
  /** Another academy: it moves to that academy's finance books when sent (2026-10-26). */
  academy?: Academy;
}

/**
 * The correction's starting point — only asked for while the dialog is open.
 * `followDelivery` (the student page) asks again every few seconds while the
 * enrolment is on its way to finance.
 */
export const useEnrolmentCorrection = (studentId: string, enabled = true, opts: { followDelivery?: boolean } = {}) =>
  useQuery({
    queryKey: [...KEY, "correction", studentId],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: EnrolmentCorrectionStart }>(`/students/${studentId}/correction`);
      return res.data.data;
    },
    enabled: Boolean(studentId) && enabled,
    // A 403 (not theirs) or 404 is an answer, not something to retry.
    retry: false,
    staleTime: 0,
    refetchInterval: (q) => (opts.followDelivery && q.state.data?.deliveryStatus === "pending" ? 3_000 : false),
  });

/** Save the correction and send it to finance again, in one step. */
export const useCorrectEnrolment = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: EnrolmentCorrectionInput }) => {
      const res = await api.put<{ message: string; data: Student }>(`/students/${id}/correction`, data);
      return res.data;
    },
    onSuccess: (d) => {
      toast.success(d.message ?? "Corrected and sent to finance");
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        ?? "Could not save the correction";
      toast.error(msg);
      // Refused for an email another client holds: the dialog's check asks again.
      if (isTakenEmailMessage(msg)) qc.invalidateQueries({ queryKey: EMAIL_CHECK_KEY });
    },
  });
};

/**
 * Add the client's email to a close finance refused for want of one, and send
 * it again at once — the same enrolment, to the same finance organization
 * (2026-10-10). Saved on the enrolment, the lead and what finance is sent.
 * Only for one not yet delivered; the closer their own, whoever may edit
 * students any (the server decides).
 */
export const useAddEnrolmentEmail = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, email }: { id: string; email: string }) => {
      const res = await api.post<{ message: string; data: { queued: boolean; email: string } }>(`/students/${id}/enrolment/email`, { email });
      return res.data;
    },
    onSuccess: (d) => {
      toast.success(d.message ?? "Email added — sending it to finance again");
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        ?? "Could not add the email";
      toast.error(msg);
      // Refused for an email another client holds: the box's check asks again.
      if (isTakenEmailMessage(msg)) qc.invalidateQueries({ queryKey: EMAIL_CHECK_KEY });
    },
  });
};

/**
 * Where a send-back stands, from what finance says and what the outbox knows:
 * on its way back to finance (finance still says "returned" until it
 * arrives), sent back, or sent again since — the user, 2026-10-05: "if send
 * again show that also".
 */
export function sendBackState(e: Pick<Enrolment, "invoice" | "handover">) {
  const h = e.handover;
  const resending = h?.status === "pending" && Boolean(h?.resentAt);
  const sentBack = !resending && (e.invoice?.approval ?? h?.approvalState) === "returned";
  return {
    resending,
    sentBack,
    /** Sent again at least once and not sent back since. */
    sentAgain: !sentBack && Boolean(h?.resentAt),
    reason: e.invoice?.returnedReason || h?.returnedReason || "",
  };
}

/** "5 Oct, 3:42 pm", in the UAE — put together from parts, which read the same in every browser. */
const UAE_TIME = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
export function uaeTime(iso?: string | null): string {
  if (!iso) return "";
  const p = Object.fromEntries(UAE_TIME.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.day} ${p.month}, ${p.hour}:${p.minute} ${String(p.dayPeriod ?? "").toLowerCase()}`.trim();
}

/* ── Who held the mentor's meeting, changed afterwards (2026-11-28, Super Admin only) ─────────────────────────────── */

/** The closer's and the lead owner's held meetings, to pick from — asked only when the editor opens. */
export const useEnrolmentMeetingChoices = (studentId: string, enabled: boolean) =>
  useQuery({
    queryKey: [...KEY, "meeting-choices", studentId],
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data: { meetings: HeldMeeting[] } }>(`/students/${studentId}/meeting`);
      return res.data.data.meetings;
    },
    enabled: enabled && Boolean(studentId),
    staleTime: 60_000,
  });

/** Saves it: None, or one meeting. The commission is counted again within two minutes, so the page looks again. */
export const useSetEnrolmentMeeting = (studentId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { none: true } | { meetingId: string }) => {
      const res = await api.put<{ success: boolean; data: { recount: boolean } }>(`/students/${studentId}/meeting`, body);
      return res.data.data;
    },
    onSuccess: (r) => {
      toast.success(r.recount ? "Saved — the commission is counted again in about two minutes" : "Saved");
      qc.invalidateQueries({ queryKey: KEY });
      // The sweep recounts it shortly: look again then, so the new lines show without a reload.
      setTimeout(() => qc.invalidateQueries({ queryKey: KEY }), 130_000);
    },
    onError: (err: unknown) => {
      toast.error((err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Couldn't save who held the meeting");
    },
  });
};
