// These mirror backend/app/schemas.py.

export const STATUSES = ["saved", "applied", "interview", "offer", "rejected"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  saved: "Saved",
  applied: "Applied",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
};

export interface User {
  id: number;
  email: string;
}

export interface Application {
  id: number;
  company: string;
  title: string;
  url: string | null;
  location: string | null;
  deadline: string | null; // YYYY-MM-DD
  notes: string;
  status: Status;
  created_at: string;
  updated_at: string;
}

export interface StatusChange {
  from_status: Status | null;
  to_status: Status;
  changed_at: string;
}

export interface ApplicationDetail extends Application {
  history: StatusChange[];
}

export type ApplicationInput = Pick<
  Application,
  "company" | "title" | "url" | "location" | "deadline" | "notes" | "status"
>;

/** A position found by the job search, not yet on the board. */
export interface Job {
  title: string;
  company: string;
  location: string | null;
  url: string;
  employment_type: string | null;
  summary: string;
  source: string;
}

export interface JobResults {
  jobs: Job[];
  has_more: boolean;
  failed_sources: string[];
}

export interface Stats {
  total: number;
  by_status: Record<Status, number>;
  response_rate: number | null;
  upcoming_deadlines: Application[];
}
