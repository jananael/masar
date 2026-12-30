import { Bookmark, ExternalLink } from "lucide-react";
import { useState } from "react";

import type { JobSearch } from "./api";
import { Avatar } from "./Avatar";
import { companiesFor, type Company } from "./companies";
import { countryName } from "./countries";
import { STATUS_LABEL, type Job } from "./types";
import type { ApplyFlow } from "./useApply";

const FIRST = 6;

/** Companies worth writing to even though the search found no posting from them. */
export function CompaniesToContact({ search, flow }: { search: JobSearch; flow: ApplyFlow }) {
  const [all, setAll] = useState(false);
  const companies = companiesFor(search);
  if (companies.length === 0) return null;
  return (
    <section className="contact" aria-labelledby="contact-title">
      <h2 id="contact-title">Companies to contact</h2>
      <p className="muted">
        These companies work in this field. We have not found an opening, but you can check their
        careers page or send your CV and ask.
      </p>
      <ul className="jobs">
        {(all ? companies : companies.slice(0, FIRST)).map((c) => (
          <CompanyCard key={c.url} company={c} internship={search.internshipsOnly} flow={flow} />
        ))}
      </ul>
      {!all && companies.length > FIRST && (
        <button className="button more" onClick={() => setAll(true)}>
          Show all {companies.length} companies
        </button>
      )}
    </section>
  );
}

function CompanyCard({ company, internship, flow }: { company: Company; internship: boolean; flow: ApplyFlow }) {
  const job: Job = {
    title: internship ? "Internship inquiry" : "Open application",
    company: company.name,
    location: countryName(company.country),
    url: company.url,
    employment_type: null,
    summary: "No opening was listed. Contact the company directly.",
    source: "the list of companies to contact",
  };
  const existing = flow.onBoard(job);
  const saving = flow.save.isPending && flow.save.variables.url === job.url;
  return (
    <li className="job">
      <div className="card-head">
        <Avatar name={company.name} large />
        <div>
          <h3>{company.name}</h3>
          <p>
            {job.location} · {company.about}
          </p>
        </div>
      </div>
      <div className="job-actions">
        <a
          className="button"
          href={company.url}
          target="_blank"
          rel="noreferrer"
          aria-label={`Visit ${company.name}, opens in a new tab`}
        >
          Visit website
          <ExternalLink aria-hidden="true" />
        </a>
        {existing ? (
          <span className={`pill ${existing.status}`}>
            On your board: {STATUS_LABEL[existing.status]}
          </span>
        ) : (
          <button
            className="button"
            aria-label={`Save ${company.name}`}
            disabled={saving || !flow.ready}
            onClick={() => flow.saveJob(job)}
          >
            <Bookmark aria-hidden="true" />
            {saving ? "Saving..." : "Save"}
          </button>
        )}
      </div>
    </li>
  );
}
