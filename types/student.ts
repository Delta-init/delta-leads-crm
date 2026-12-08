import { z } from "zod";
import type { User } from "@/types";
import type { Course } from "@/types/course";
import type { Team } from "@/types/team";
import type { InitialLeadResponse, PrimaryConcern, FollowupStrategyType } from "@/types/lead";

export type StudentStatus  = "active" | "inactive" | "graduated" | "dropped";
export type FeeStatus      = "paid" | "partial" | "pending";

export interface Student {
  _id: string;
  enrollmentNumber: string;
  name: string;
  phone?: string;
  email?: string;
  course?: Course | string | null;
  team?:   Team   | string | null;
  assignedTo?: User | string | null;
  leadId?: { _id: string; name: string; phone?: string; status: string } | string | null;

  initialLeadResponse?:  InitialLeadResponse  | null;
  primaryConcern?:       PrimaryConcern        | null;
  followupStrategyType?: FollowupStrategyType  | null;
  demoScheduled: boolean;
  demoAttended:  boolean;
  firstContactTime?: string | null;
  lastFollowupDate?: string | null;

  enrollmentDate: string;
  feeStatus:      FeeStatus;
  totalFee:       number;
  paidAmount:     number;
  pendingAmount:  number;
  status:         StudentStatus;
  notes?: string;
  /** Taken at the close, and required there. Absent on older enrolments. */
  language?: string;
  paymentMethod?: string;
  paymentReceipt?: { name: string; url: string; key: string; size?: number; mimeType?: string } | null;
  /** Each payment taken at the close, when the client paid in more than one way. Absent on older enrolments. */
  payments?: StudentPayment[];
  /** Whether a bonus was given at the close. Absent on enrolments from before it was asked. */
  hasBonus?: boolean | null;
  /** The bonus, in the fee's currency; 0 when none. Never part of the balance. */
  bonusAmount?: number;
  /** Which academy it was closed for — its fee and payments are INR when Bangalore. Absent (Dubai) on older enrolments. */
  academy?: Academy;
  /** The invoice it became in finance, once delivered. */
  financeInvoiceNumber?: string | null;
  /** Course changes asked of finance after it approved the enrolment (2026-11-23), oldest first. */
  courseChanges?: CourseChange[];
  createdAt: string;
  updatedAt: string;
}

/**
 * A course change asked of finance once it approved the enrolment (2026-11-23): the new course and fee, why, and what
 * finance made of it. Approved, the enrolment and the lead move to it; rejected, `rejectReason` says why.
 */
export interface CourseChange {
  externalId: string;
  /** Null for one taken from finance whose course isn't a course here (its record here was lost). */
  courseId: string | null;
  courseName: string;
  /** In the enrolment's currency (INR for Bangalore). */
  fee: number;
  reason: string;
  status: "pending" | "approved" | "rejected";
  requestedBy?: { id?: string | null; name?: string };
  requestedAt: string;
  decidedBy?: string;
  decidedAt?: string;
  note?: string;
  rejectReason?: string;
  appliedAt?: string;
}

/**
 * Which academy a close is for (the user, 2026-10-10): Dubai — as it always
 * was — or Bangalore: INR, the course's Bangalore price, finance's Bangalore
 * org. Chosen at the close and never changed after.
 */
export const ACADEMIES = ["dubai", "bangalore"] as const;
export type Academy = (typeof ACADEMIES)[number];
export const ACADEMY_LABELS: Record<Academy, string> = { dubai: "Dubai", bangalore: "Bangalore" };
/** An enrolment's academy — Dubai when it has none (everything from before the choice). */
export const academyOf = (v: unknown): Academy => (v === "bangalore" ? "bangalore" : "dubai");

/**
 * Whether finance will take this as the client's email (2026-10-10).
 *
 * Finance's intake checks `customer.email` with zod's `z.string().email()` —
 * this app's zod is the same version — and refuses the whole enrolment
 * otherwise. The server makes the same check at the close, at a correction
 * and when an email is added to a close finance refused, so the forms ask
 * exactly that rather than a looser "x@y.z", which let through addresses
 * finance turns away.
 */
const FINANCE_EMAIL = z.string().email();
export const isFinanceEmail = (v: string | null | undefined): boolean => FINANCE_EMAIL.safeParse((v ?? "").trim()).success;

/**
 * Whether an email is free for this client — one email, one client
 * (2026-10-10). Finance files an enrolment under whichever customer already
 * has its email, so the close, the correction and the add-email box refuse an
 * address another client here holds (a different phone — or, with a phone
 * missing, a different name). GET /students/email-check answers this; saving
 * is checked again by the server.
 */
export interface ClientEmailCheck {
  ok: boolean;
  /** Who holds it: a student by name and code, a lead by name — never a phone. */
  takenBy?: { name: string; code?: string; kind: "student" | "lead" };
  /** "This email is already used by … (STU-0021), a different client — enter Halif's own email." */
  message?: string;
}

/** The server refusing an email another client holds — its 409 says so in these words. */
export const isTakenEmailMessage = (m: string | null | undefined): boolean => /^This email is already used by /.test(m ?? "");

export interface StudentFilters {
  search?: string;
  status?: string;
  feeStatus?: string;
  course?: string;
  team?: string;
  assignedTo?: string;
  initialLeadResponse?: string;
  primaryConcern?: string;
  followupStrategyType?: string;
  demoScheduled?: string;
  demoAttended?: string;
  enrollmentFrom?: string;
  enrollmentTo?: string;
  page?: number;
  limit?: number;
}

export interface CreateStudentInput {
  leadId: string;
  name: string;
  phone?: string;
  email?: string;
  course?: string | null;
  team?: string | null;
  assignedTo?: string | null;
  initialLeadResponse?: string | null;
  primaryConcern?: string | null;
  followupStrategyType?: string | null;
  demoScheduled?: boolean;
  demoAttended?: boolean;
  firstContactTime?: string | null;
  lastFollowupDate?: string | null;
  enrollmentDate?: string;
  status?: StudentStatus;
  feeStatus?: FeeStatus;
  totalFee?: number;
  paidAmount?: number;
  notes?: string;
  language?: string;
  paymentMethod?: string;
  paymentReceipt?: { name: string; url: string; key: string; size?: number; mimeType?: string } | null;
  /** Each payment taken now (and the money already on the lead, as one). They add up to paidAmount. */
  payments?: StudentPayment[];
  hasBonus?: boolean;
  bonusAmount?: number;
  /** Dubai (the default) or Bangalore. */
  academy?: Academy;
  /**
   * Who held the mentor's meeting the sale was made with (2026-11-18): None, or one of the held meetings offered —
   * the server checks it against the LMS and takes the mentor and day from there.
   */
  mentorMeeting?: CloseMentorMeeting;
}

/** The close's answer to "Meeting done by" (2026-11-18). */
export type CloseMentorMeeting =
  | { none: true }
  | { meetingId: string; mentorEmail: string; mentorName: string; at: string };

/** A meeting with a mentor that has been held, booked by the person closing (or the lead's owner), the last 60 days. */
export interface HeldMeeting {
  id: string;
  title: string;
  kind: string;
  startsAt: string;
  durationMins: number;
  attendeeNames: string[];
  bookedByEmail: string;
  mentor: { id: string; name: string; email: string };
  /** An attendee's name is the client's. */
  client: boolean;
}

/**
 * What a course is taught in, and how the money came in.
 *
 * Fixed lists, not typed boxes. Finance already holds enrolments whose language
 * reads "MALAYALAM", "Malayalam" and "malayalam" — three answers to one
 * question, which nothing can count across. The payment methods are spelled the
 * way finance spells them, because the value is sent straight into its
 * `declaredPaymentMethod` and a mismatch is refused at the far end.
 */
export const ENROLMENT_LANGUAGES = ["English", "Malayalam", "Hindi/Urdu", "Tamil"] as const;
export type EnrolmentLanguage = (typeof ENROLMENT_LANGUAGES)[number];

export const ENROLMENT_PAYMENT_METHODS = [
  "cash", "bank_transfer", "cheque", "card",
  // The card machine (the user, 2026-11-13) — beside Card, and taken the same way. Finance's `pos`.
  "pos",
  "easebuzz_emi", "tabby", "tabby_dgo", "tamara", "tamara_ksa", "miles_wallet", "billexpro", // tamara_ksa: Tamara's Saudi account (2026-11-17); tabby_dgo: Tabby's DGO account (2026-11-18)
  // Rupees into the INR account (the user, 2026-10-13) — finance's "INR Bank Account".
  "inr_bank_account",
  // Razorpay pays out in rupees (the user, 2026-11-13): taken as INR Transfer is — RUPEE_METHODS. Finance's `razorpay`.
  "razorpay",
] as const;
export type EnrolmentPaymentMethod = (typeof ENROLMENT_PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<EnrolmentPaymentMethod, string> = {
  cash: "Cash",
  bank_transfer: "Bank Transfer",
  cheque: "Cheque",
  card: "Card",
  pos: "POS",
  easebuzz_emi: "Easebuzz EMI",
  tabby: "Tabby",
  tabby_dgo: "Tabby DGO",
  tamara: "Tamara",
  tamara_ksa: "Tamara KSA",
  miles_wallet: "Miles Wallet", // 2026-12-08
  billexpro: "BillExPro",
  inr_bank_account: "INR Transfer",
  razorpay: "Razorpay",
};

/**
 * The methods that are rupees (2026-11-13): INR Transfer, and Razorpay, which pays out in rupees. Whatever treats a
 * payment as rupees by its method reads this one list, so Razorpay is taken exactly as INR Transfer is.
 */
export const RUPEE_METHODS: readonly EnrolmentPaymentMethod[] = ["inr_bank_account", "razorpay"];

/** A receipt, once it is in storage. */
export interface StoredReceipt {
  name: string;
  url: string;
  key: string;
  size?: number;
  mimeType?: string;
}

/**
 * One payment taken at the close — a client may pay part in cash and part by
 * card, each with its own receipt. They add up to the enrolment's paidAmount.
 */
export interface StudentPayment {
  method: string;
  amount: number;
  receipt: StoredReceipt;
  paidAt: string;
  /** The money already on the lead before the close, as one payment. */
  collectedBefore?: boolean;
  /** A Bangalore close's payment taken in AED: the AED and its rate (INR for 1 AED); `amount` is the INR it came to. */
  original?: PaymentOriginal;
}

/**
 * A payment handed over in the other currency: AED on a Bangalore close, or INR on a Dubai one
 * (the user, 2026-10-13). `rate` is how much of the close's currency one unit of it bought —
 * INR for 1 AED, or AED for 1 INR.
 */
export interface PaymentOriginal {
  currency: "AED" | "INR";
  amount: number;
  rate: number;
}
