import { Briefcase, Columns3, LayoutDashboard, LogOut, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import type { JobSearch } from "./api";
import type { AuthMode } from "./AuthPage";
import { ApplicationDrawer, type DrawerTarget } from "./ApplicationDrawer";
import { BoardPage } from "./BoardPage";
import { COUNTRIES } from "./countries";
import { JobsPage } from "./JobsPage";
import { Logo } from "./Logo";
import { OverviewPage } from "./OverviewPage";
import { ReturnDialog } from "./ReturnDialog";
import { readStored, store } from "./storage";
import type { Status, User } from "./types";
import { useApply } from "./useApply";
import { useTheme } from "./useTheme";

const PAGES = [
  { hash: "#overview", label: "Overview", Icon: LayoutDashboard },
  { hash: "#board", label: "Applications", Icon: Columns3 },
  { hash: "#jobs", label: "Find jobs", Icon: Briefcase },
];

const COUNTRY_KEY = "job-search-country";
const isCountry = (value: unknown): value is string => COUNTRIES.some((c) => c.code === value);

/** The page comes from the address (#jobs), so refresh and the Back button work. */
function useHash(): string {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => {
      setHash(window.location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return PAGES.some((p) => p.hash === hash) ? hash : "#overview";
}

interface Props {
  user: User;
  onLogOut: (nextMode: AuthMode) => Promise<void>;
}

export function Home({ user, onLogOut }: Props) {
  const page = useHash();
  const [theme, toggleTheme] = useTheme();
  const flow = useApply(user.id);
  const [drawer, setDrawer] = useState<DrawerTarget | null>(null);
  // Kept here so they are still there after a visit to another page.
  const [search, setSearch] = useState<JobSearch | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [logOutError, setLogOutError] = useState<string | null>(null);

  const add = (status: Status = "saved") => setDrawer({ status });
  const open = (id: number) => setDrawer({ id });

  return (
    <div className="shell">
      <aside className="sidebar">
        <Logo />
        <nav aria-label="Pages">
          {PAGES.map(({ hash, label, Icon }) => (
            <a key={hash} href={hash} aria-current={page === hash ? "page" : undefined}>
              <Icon aria-hidden="true" />
              {label}
            </a>
          ))}
        </nav>
        <div className="account">
          <p title={user.email}>{user.email}</p>
          <button
            className="icon-button"
            aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}
            title={theme === "dark" ? "Light theme" : "Dark theme"}
            onClick={toggleTheme}
          >
            {theme === "dark" ? <Sun /> : <Moon />}
          </button>
          <button
            className="icon-button"
            aria-label="Log out"
            title="Log out"
            onClick={() => onLogOut("login").catch((e: Error) => setLogOutError(e.message))}
          >
            <LogOut />
          </button>
        </div>
      </aside>

      <main className="page">
        {logOutError && (
          <p className="error-box" role="alert">
            You are still logged in. {logOutError}
          </p>
        )}
        {flow.save.error && (
          <div className="error-box" role="alert">
            {flow.save.variables?.title} was not added to your board. {flow.save.error.message}
            <button className="link" onClick={() => flow.save.reset()}>
              Dismiss
            </button>
          </div>
        )}
        {page === "#jobs" ? (
          <JobsPage
            flow={flow}
            search={search}
            defaultCountry={readStored(COUNTRY_KEY, "", isCountry)}
            onSearch={(next) => {
              store(COUNTRY_KEY, next.country);
              setSearch(next);
            }}
          />
        ) : page === "#board" ? (
          <BoardPage status={status} onStatusChange={setStatus} onOpen={open} onAdd={add} />
        ) : (
          <OverviewPage
            onOpen={open}
            onAdd={() => add()}
            onShowStatus={(s) => {
              setStatus(s);
              window.location.hash = "#board";
            }}
          />
        )}
      </main>

      {drawer && <ApplicationDrawer target={drawer} onClosed={() => setDrawer(null)} />}
      {flow.toConfirm.length > 0 && !drawer && <ReturnDialog flow={flow} />}
    </div>
  );
}
