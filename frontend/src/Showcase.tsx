import { Bookmark, CalendarClock, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";

import { Avatar } from "./Avatar";
import { STATUS_LABEL, type Status } from "./types";

/* Pictures of the app for the first page, built from the app's own styles with invented
   data. They are hidden from screen readers; the text beside them says the same thing. */

const BOARD: [Status, [title: string, company: string, due?: string][]][] = [
  ["saved", [["Frontend Intern", "Northwind Labs", "Due in 2 days"], ["Data Intern", "Cedar Analytics"]]],
  ["applied", [["Backend Intern", "Bluepeak Software"], ["Mobile Intern", "Lumen Apps"]]],
  ["interview", [["Full Stack Intern", "Quarry Tech"]]],
  ["offer", [["Python Developer", "Fernway"]]],
  ["rejected", [["QA Intern", "Orbit Commerce"]]],
];

export function BoardPicture() {
  return (
    <div className="board-picture" aria-hidden="true">
      {BOARD.map(([status, cards]) => (
        <div key={status} className={`column ${status}`}>
          <p className="column-title">
            {STATUS_LABEL[status]} <span className="count">{cards.length}</span>
          </p>
          <div className="cards">
            {cards.map(([title, company, due]) => (
              <div key={title} className="card">
                <Role title={title} company={company} />
                {due && (
                  <p className="badge urgent">
                    <CalendarClock />
                    {due}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Features() {
  return (
    <div className="features">
      <Feature
        title="Find a role and save it"
        text="Search internships and jobs by skill and country. Apply opens the company's page, and the role lands on your board."
      >
        <Role title="Python Intern" company="Harbor Systems" />
        <div className="actions">
          <span className="button primary">
            Apply <ExternalLink />
          </span>
          <span className="button">
            <Bookmark /> Save
          </span>
        </div>
      </Feature>
      <Feature
        title="See what needs you next"
        text="Close deadlines and applications that have gone quiet come first, so nothing slips past you."
      >
        <div className="picture-row">
          <Role title="Frontend Intern" company="Northwind Labs" />
          <span className="badge urgent">Due in 2 days</span>
        </div>
        <div className="picture-row">
          <Role title="Mobile Intern" company="Lumen Apps" />
          <span className="badge">18 days</span>
        </div>
      </Feature>
      <Feature
        title="Keep the whole story"
        text="Every status change is recorded with its date, next to your notes and the link to the posting."
      >
        <ol className="history">
          <li className="saved">
            <span>Added as Saved</span>
            <span className="when">Mar 2</span>
          </li>
          <li className="applied">
            <span>Saved to Applied</span>
            <span className="when">Mar 4</span>
          </li>
          <li className="interview">
            <span>Applied to Interview</span>
            <span className="when">Mar 19</span>
          </li>
        </ol>
      </Feature>
    </div>
  );
}

function Feature({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="feature">
      <div className="feature-picture" aria-hidden="true">
        {children}
      </div>
      <h2>{title}</h2>
      <p>{text}</p>
    </section>
  );
}

function Role({ title, company }: { title: string; company: string }) {
  return (
    <div className="card-head">
      <Avatar name={company} />
      <div>
        <p className="card-title">{title}</p>
        <p>{company}</p>
      </div>
    </div>
  );
}
