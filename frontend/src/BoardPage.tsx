import { Columns3, List, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { ApplicationList } from "./ApplicationList";
import { Board } from "./Board";
import { localDate } from "./dates";
import { useApplications, useMoveApplication } from "./queries";
import { readStored, store } from "./storage";
import { useToast } from "./Toasts";
import { STATUS_LABEL, STATUSES, type Application, type Status } from "./types";

type DeadlineFilter = "any" | "week" | "month" | "passed";
type View = "board" | "list";
const isView = (value: unknown): value is View => value === "board" || value === "list";

function deadlineRange(filter: DeadlineFilter): [from: string | null, to: string | null] {
  if (filter === "week") return [localDate(), localDate(7)];
  if (filter === "month") return [localDate(), localDate(30)];
  if (filter === "passed") return [null, localDate(-1)];
  return [null, null];
}

function useDebounced(value: string, ms: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

interface Props {
  status: Status | null;
  onStatusChange: (status: Status | null) => void;
  onOpen: (id: number) => void;
  onAdd: (status?: Status) => void;
}

export function BoardPage({ status, onStatusChange, onOpen, onAdd }: Props) {
  const [search, setSearch] = useState("");
  const [deadline, setDeadline] = useState<DeadlineFilter>("any");
  const [view, setView] = useState(() => readStored<View>("board-view", "board", isView));
  const [error, setError] = useState<string | null>(null);
  const showToast = useToast();

  const q = useDebounced(search.trim(), 250);
  const [deadlineFrom, deadlineTo] = deadlineRange(deadline);
  const applications = useApplications({ q, status, deadlineFrom, deadlineTo });
  const move = useMoveApplication((e) => setError(`The move was not saved. ${e.message}`));
  const filtered = q !== "" || status !== null || deadline !== "any";

  function moveTo(application: Application, to: Status) {
    const from = application.status;
    if (from === to) return;
    setError(null);
    move.mutate(
      { application, to },
      {
        onSuccess: (moved) =>
          showToast(`${application.title} moved to ${STATUS_LABEL[to]}`, () =>
            move.mutate({ application: moved, to: from }),
          ),
      },
    );
  }

  function changeView(next: View) {
    store("board-view", next);
    setView(next);
  }

  return (
    <>
      <header className="page-head">
        <h1>Applications</h1>
        <button className="button primary" onClick={() => onAdd()}>
          <Plus aria-hidden="true" />
          Add application
        </button>
      </header>

      <search className="filters">
        <div className="search-box">
          <Search aria-hidden="true" />
          <input
            type="search"
            aria-label="Search company, title or location"
            placeholder="Search company, title or location"
            maxLength={200}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          aria-label="Status"
          value={status ?? ""}
          onChange={(e) => onStatusChange((e.target.value || null) as Status | null)}
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <select
          aria-label="Deadline"
          value={deadline}
          onChange={(e) => setDeadline(e.target.value as DeadlineFilter)}
        >
          <option value="any">Any deadline</option>
          <option value="week">Next 7 days</option>
          <option value="month">Next 30 days</option>
          <option value="passed">Passed</option>
        </select>
        <div className="view-switch" role="group" aria-label="View">
          <button aria-pressed={view === "board"} onClick={() => changeView("board")}>
            <Columns3 aria-hidden="true" />
            Board
          </button>
          <button aria-pressed={view === "list"} onClick={() => changeView("list")}>
            <List aria-hidden="true" />
            List
          </button>
        </div>
      </search>

      {error && (
        <div className="error-box" role="alert">
          {error}
          <button className="link" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {applications.data ? (
        applications.data.length === 0 ? (
          <div className="empty">
            {filtered ? (
              <>
                <p>No applications match these filters.</p>
                <button
                  className="button"
                  onClick={() => {
                    setSearch("");
                    onStatusChange(null);
                    setDeadline("any");
                  }}
                >
                  Clear filters
                </button>
              </>
            ) : (
              <>
                <p>No applications yet. Save one from Find jobs, or add your own.</p>
                <a className="button" href="#jobs">
                  Find jobs
                </a>
              </>
            )}
          </div>
        ) : view === "board" ? (
          <Board
            applications={applications.data}
            onlyStatus={status}
            onMove={moveTo}
            onOpen={onOpen}
            onAdd={onAdd}
          />
        ) : (
          <ApplicationList applications={applications.data} onOpen={onOpen} />
        )
      ) : applications.isError ? (
        <div className="empty" role="alert">
          <p>{applications.error.message}</p>
          <button className="button" onClick={() => applications.refetch()}>
            Try again
          </button>
        </div>
      ) : (
        <div className="skeletons" role="status" aria-label="Loading applications">
          <div className="skeleton tall" />
        </div>
      )}
    </>
  );
}
