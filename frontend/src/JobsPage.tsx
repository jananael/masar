import { useInfiniteQuery } from "@tanstack/react-query";
import { Bookmark, ExternalLink, Search } from "lucide-react";
import { useState } from "react";

import { api, type JobSearch } from "./api";
import { Avatar } from "./Avatar";
import { CompaniesToContact } from "./CompaniesToContact";
import { COUNTRIES, countryName } from "./countries";
import { searchLinks } from "./searchLinks";
import { STATUS_LABEL, type Job } from "./types";
import type { ApplyFlow } from "./useApply";

const IDEAS = ["Software", "Data", "Chemical engineering", "Mechanical engineering", "Design", "Marketing"];

interface Props {
  flow: ApplyFlow;
  search: JobSearch | null;
  defaultCountry: string;
  onSearch: (search: JobSearch) => void;
}

export function JobsPage({ flow, search, defaultCountry, onSearch }: Props) {
  const [q, setQ] = useState(search?.q ?? "");
  const [country, setCountry] = useState(search?.country ?? defaultCountry);
  const [internshipsOnly, setInternshipsOnly] = useState(search?.internshipsOnly ?? true);

  const results = useInfiniteQuery({
    queryKey: ["jobs", search],
    queryFn: ({ pageParam }) => api.jobs(search!, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.has_more ? pages.length + 1 : undefined),
    enabled: search !== null,
    staleTime: 60 * 60_000,
  });
  const pages = results.data?.pages ?? [];
  // Listings can shift between pages, so the same job may arrive twice.
  const jobs = [...new Map(pages.flatMap((p) => p.jobs).map((job) => [job.url, job])).values()];
  const failed = [...new Set(pages.flatMap((p) => p.failed_sources))];

  return (
    <>
      <header className="page-head">
        <h1>Find jobs</h1>
      </header>

      <form
        className="job-search"
        onSubmit={(e) => {
          e.preventDefault();
          onSearch({ q: q.trim(), country, internshipsOnly });
        }}
      >
        <div className="search-box">
          <Search aria-hidden="true" />
          <input
            type="search"
            aria-label="Job title or skill"
            placeholder="Job title or skill"
            maxLength={200}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <select
          aria-label="Country"
          value={country}
          onChange={(e) => setCountry(e.target.value)}
        >
          <option value="">Worldwide</option>
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={internshipsOnly}
            onChange={(e) => setInternshipsOnly(e.target.checked)}
          />
          Internships only
        </label>
        <button className="button primary">Search</button>
        <div className="ideas" role="group" aria-label="Search ideas">
          {IDEAS.map((idea) => (
            <button
              key={idea}
              type="submit"
              // Runs before the form submits, but q only updates afterwards, so search directly.
              onClick={(e) => {
                setQ(idea);
                e.preventDefault();
                onSearch({ q: idea, country, internshipsOnly });
              }}
            >
              {idea}
            </button>
          ))}
        </div>
      </form>
      <p className="muted">
        Openings at international companies, mostly on-site, plus remote jobs from{" "}
        <a href="https://himalayas.app" target="_blank" rel="noreferrer">
          Himalayas
        </a>
        . Check each posting for who can apply.
      </p>

      {search !== null && (
        <nav className="search-links" aria-label="Search other job sites">
          <span>Same search on:</span>
          {searchLinks(search).map((link) => (
            <a key={link.name} href={link.url} target="_blank" rel="noreferrer">
              {link.name}
              <ExternalLink aria-hidden="true" />
            </a>
          ))}
        </nav>
      )}

      {failed.length > 0 && (
        <div className="error-box" role="alert">
          {failed.join(" and ")} could not be reached.
          <button className="link" onClick={() => results.refetch()}>
            Try again
          </button>
        </div>
      )}

      {search === null ? (
        <p className="empty">Search a field or skill to see open positions around the world.</p>
      ) : results.isPending ? (
        <div className="skeletons" role="status" aria-label="Searching">
          <div className="skeleton" />
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      ) : results.isError && jobs.length === 0 ? (
        <div className="empty" role="alert">
          <p>{results.error.message}</p>
          <button className="button" onClick={() => results.refetch()}>
            Try again
          </button>
        </div>
      ) : jobs.length === 0 ? (
        failed.length === 0 && (
          <div className="empty" role="status">
            <p>
              No {search.internshipsOnly ? "internships" : "jobs"} found{" "}
              {search.country ? `for ${countryName(search.country)}` : "worldwide"}. Try a broader title
              {search.internshipsOnly && " or include all job types"}.
            </p>
            {search.country && (
              <button
                className="button primary"
                onClick={() => {
                  setCountry("");
                  onSearch({ ...search, country: "" });
                }}
              >
                Search worldwide
              </button>
            )}
            {search.internshipsOnly && (
              <button
                className="button"
                onClick={() => {
                  setInternshipsOnly(false);
                  onSearch({ ...search, internshipsOnly: false });
                }}
              >
                Search all job types
              </button>
            )}
          </div>
        )
      ) : (
        <>
          <ul className="jobs" aria-label="Search results">
            {jobs.map((job) => (
              <JobCard key={job.url} job={job} flow={flow} />
            ))}
          </ul>
          {results.isFetchNextPageError && (
            <p className="error-box" role="alert">
              {results.error.message}
            </p>
          )}
          {results.hasNextPage && (
            <button
              className="button more"
              disabled={results.isFetchingNextPage}
              onClick={() => results.fetchNextPage()}
            >
              {results.isFetchingNextPage ? "Loading..." : "Show more"}
            </button>
          )}
        </>
      )}

      {search !== null && !results.isPending && (
        <CompaniesToContact key={`${search.q}|${search.country}`} search={search} flow={flow} />
      )}
    </>
  );
}

function JobCard({ job, flow }: { job: Job; flow: ApplyFlow }) {
  const existing = flow.onBoard(job);
  const saving = flow.save.isPending && flow.save.variables.url === job.url;
  const done = existing !== undefined && existing.status !== "saved";
  const name = `${job.title} at ${job.company}`;
  return (
    <li className="job">
      <div className="card-head">
        <Avatar name={job.company} large />
        <div>
          <h2 dir="auto">{job.title}</h2>
          <p dir="auto">
            {[job.company, job.location, job.employment_type].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      {job.summary && (
        <p className="job-summary" dir="auto">
          {job.summary}
        </p>
      )}
      <div className="job-actions">
        {done ? (
          <a href={job.url} target="_blank" rel="noreferrer">
            Open the posting
          </a>
        ) : (
          <a
            className="button primary"
            href={job.url}
            target="_blank"
            rel="noreferrer"
            aria-label={`Apply to ${name}, opens in a new tab`}
            onClick={() => flow.apply(job)}
            onAuxClick={(e) => e.button === 1 && flow.apply(job)}
          >
            Apply
            <ExternalLink aria-hidden="true" />
          </a>
        )}
        {existing ? (
          <span className={`pill ${existing.status}`}>
            On your board: {STATUS_LABEL[existing.status]}
          </span>
        ) : (
          <button
            className="button"
            aria-label={`Save ${name}`}
            disabled={saving || !flow.ready}
            onClick={() => flow.saveJob(job)}
          >
            <Bookmark aria-hidden="true" />
            {saving ? "Saving..." : "Save"}
          </button>
        )}
        <span className="job-source muted">via {job.source}</span>
      </div>
    </li>
  );
}
