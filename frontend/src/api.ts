import type {
  Application,
  ApplicationDetail,
  ApplicationInput,
  JobResults,
  Stats,
  Status,
  User,
} from "./types";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Validation errors by field name, when the server reported any. */
    public fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

const FIELD_MESSAGES: Record<string, string> = {
  company: "Enter a company name.",
  title: "Enter a job title.",
  url: "Enter a valid link, like https://example.com/job.",
  deadline: "Enter a valid date.",
  email: "Enter a valid email address.",
  password: "Use 8 to 128 characters.",
};

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }
  if (response.ok) return (response.status === 204 ? undefined : await response.json()) as T;

  const detail = (await response.json().catch(() => null))?.detail;
  if (Array.isArray(detail)) {
    const fields: Record<string, string> = {};
    for (const { loc } of detail as { loc: (string | number)[] }[]) {
      const field = String(loc[1]);
      fields[field] = FIELD_MESSAGES[field] ?? "Check this value.";
    }
    throw new ApiError(response.status, "Some fields need fixing.", fields);
  }
  throw new ApiError(
    response.status,
    typeof detail === "string" ? detail : "Something went wrong on the server. Try again.",
  );
}

export interface Filters {
  q: string;
  status: Status | null;
  deadlineFrom: string | null;
  deadlineTo: string | null;
}

export const NO_FILTERS: Filters = { q: "", status: null, deadlineFrom: null, deadlineTo: null };

export interface JobSearch {
  q: string;
  country: string; // Two letters, such as JO, or empty for worldwide.
  internshipsOnly: boolean;
}

export const api = {
  me: () => request<User>("GET", "/auth/me"),
  register: (email: string, password: string) =>
    request<User>("POST", "/auth/register", { email, password }),
  login: (email: string, password: string) =>
    request<User>("POST", "/auth/login", { email, password }),
  logout: () => request<void>("POST", "/auth/logout"),
  forgotPassword: (email: string) => request<void>("POST", "/auth/forgot-password", { email }),
  resetPassword: (token: string, password: string) =>
    request<User>("POST", "/auth/reset-password", { token, password }),

  list: ({ q, status, deadlineFrom, deadlineTo }: Filters) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    if (deadlineFrom) params.set("deadline_from", deadlineFrom);
    if (deadlineTo) params.set("deadline_to", deadlineTo);
    return request<Application[]>("GET", `/applications?${params}`);
  },
  get: (id: number) => request<ApplicationDetail>("GET", `/applications/${id}`),
  create: (input: ApplicationInput) =>
    request<ApplicationDetail>("POST", "/applications", input),
  update: (id: number, changes: Partial<ApplicationInput>) =>
    request<ApplicationDetail>("PATCH", `/applications/${id}`, changes),
  remove: (id: number) => request<void>("DELETE", `/applications/${id}`),
  jobs: ({ q, country, internshipsOnly }: JobSearch, page: number) => {
    const params = new URLSearchParams({
      q,
      country,
      internships_only: String(internshipsOnly),
      page: String(page),
    });
    return request<JobResults>("GET", `/jobs?${params}`);
  },
  stats: (today: string) => request<Stats>("GET", `/stats?today=${today}`),
};
