import { Plus } from "lucide-react";
import type { ReactNode } from "react";

import { NO_FILTERS } from "./api";
import { Avatar } from "./Avatar";
import { daysSince, daysUntil, describeDeadline } from "./dates";
import { useApplications, useStats } from "./queries";
import { STATUS_LABEL, STATUSES, type Application, type Status } from "./types";

const QUIET_DAYS = 14;

interface Props {
  onOpen: (id: number) => void;
  onAdd: () => void;
  onShowStatus: (status: Status) => void;
}

export function OverviewPage({ onOpen, onAdd, onShowStatus }: Props) {
  const stats = useStats();
  const applications = useApplications(NO_FILTERS);
  const error = stats.error ?? applications.error;

  // updated_at also moves when notes are edited, so this means "nothing changed", not "no reply".
  const quiet = (applications.data ?? [])
    .filter((a) => a.status === "applied" && daysSince(a.updated_at) >= QUIET_DAYS)
    .sort((a, b) => a.updated_at.localeCompare(b.updated_at));

  return (
    <>
      <header className="page-head">
        <h1>Overview</h1>
        <button className="button primary" onClick={onAdd}>
          <Plus aria-hidden="true" />
          Add application
        </button>
      </header>

      {!stats.data || !applications.data ? (
        error ? (
          <div className="empty" role="alert">
            <p>{error.message}</p>
            <button
              className="button"
              onClick={() => {
                void stats.refetch();
                void applications.refetch();
              }}
            >
              Try again
            </button>
          </div>
        ) : (
          <div className="skeletons" role="status" aria-label="Loading">
            <div className="skeleton tall" />
            <div className="skeleton" />
          </div>
        )
      ) : stats.data.total === 0 ? (
        <section className="welcome">
          <h2>Start with one role</h2>
          <p>
            Search for an internship and save it, or add one you already found. Your progress and
            deadlines will show up here.
          </p>
          <div className="actions">
            <a className="button primary" href="#jobs">
              Find jobs
            </a>
            <button className="button" onClick={onAdd}>
              Add one yourself
            </button>
          </div>
        </section>
      ) : (
        <>
          <Pipeline total={stats.data.total} counts={stats.data.by_status} onSelect={onShowStatus} />
          <div className="overview-grid">
            <ResponseRate rate={stats.data.response_rate} counts={stats.data.by_status} />
            <Panel
              title="Deadlines in the next 14 days"
              empty="No saved application is due soon."
              items={stats.data.upcoming_deadlines}
              onOpen={onOpen}
              detail={(a) => (
                <span className={daysUntil(a.deadline!) <= 3 ? "badge urgent" : "badge"}>
                  {describeDeadline(a.deadline!)}
                </span>
              )}
            />
            <Panel
              title="Time to follow up"
              hint={`Applied, and nothing changed for ${QUIET_DAYS} days or more.`}
              empty="Nothing is waiting on a follow-up."
              items={quiet}
              onOpen={onOpen}
              detail={(a) => <span className="badge">{daysSince(a.updated_at)} days</span>}
            />
          </div>
        </>
      )}
    </>
  );
}

interface PipelineProps {
  total: number;
  counts: Record<Status, number>;
  onSelect: (status: Status) => void;
}

function Pipeline({ total, counts, onSelect }: PipelineProps) {
  return (
    <section className="pipeline" aria-label="Applications by status">
      <p className="pipeline-total">
        <strong>{total}</strong> {total === 1 ? "application" : "applications"}
      </p>
      <div className="track" aria-hidden="true">
        {STATUSES.map(
          (s) => counts[s] > 0 && <span key={s} className={s} style={{ flexGrow: counts[s] }} />,
        )}
      </div>
      <ul>
        {STATUSES.map((s) => (
          <li key={s}>
            <button className={s} onClick={() => onSelect(s)}>
              <span className="dot">{STATUS_LABEL[s]}</span>
              <strong>{counts[s]}</strong>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ResponseRate({ rate, counts }: { rate: number | null; counts: Record<Status, number> }) {
  const replied = counts.interview + counts.offer + counts.rejected;
  const sent = replied + counts.applied;
  return (
    <section className="panel rate">
      <h2>Response rate</h2>
      {rate === null ? (
        <p className="muted">Shown once you have applied somewhere.</p>
      ) : (
        <>
          <p className="rate-value">{Math.round(rate * 100)}%</p>
          <div className="meter" aria-hidden="true">
            <span style={{ width: `${rate * 100}%` }} />
          </div>
          <p className="muted">
            {replied} of {sent} got a reply, rejections included.
          </p>
        </>
      )}
    </section>
  );
}

interface PanelProps {
  title: string;
  hint?: string;
  empty: string;
  items: Application[];
  onOpen: (id: number) => void;
  detail: (application: Application) => ReactNode;
}

function Panel({ title, hint, empty, items, onOpen, detail }: PanelProps) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {items.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <>
          {hint && <p className="muted">{hint}</p>}
          <ul className="rows">
            {items.map((a) => (
              <li key={a.id}>
                <button onClick={() => onOpen(a.id)}>
                  <Avatar name={a.company} />
                  <span className="row-text">
                    <strong dir="auto">{a.title}</strong>
                    <span dir="auto">{a.company}</span>
                  </span>
                  {detail(a)}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
