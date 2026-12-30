import { Avatar } from "./Avatar";
import { formatAgo, formatDate } from "./dates";
import { STATUS_LABEL, type Application } from "./types";

interface Props {
  applications: Application[];
  onOpen: (id: number) => void;
}

export function ApplicationList({ applications, onOpen }: Props) {
  return (
    <div className="table">
      <table>
        <thead>
          <tr>
            <th>Role</th>
            <th>Status</th>
            <th>Location</th>
            <th>Deadline</th>
            <th>Updated</th>
          </tr>
        </thead>
        <tbody>
          {applications.map((a) => (
            // The whole row is a mouse shortcut; the button inside serves the keyboard.
            <tr key={a.id} onClick={() => onOpen(a.id)}>
              <td>
                <div className="card-head">
                  <Avatar name={a.company} />
                  <div>
                    <button
                      className="card-title"
                      dir="auto"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpen(a.id);
                      }}
                    >
                      {a.title}
                    </button>
                    <p dir="auto">{a.company}</p>
                  </div>
                </div>
              </td>
              <td>
                <span className={`pill ${a.status}`}>{STATUS_LABEL[a.status]}</span>
              </td>
              <td dir="auto">{a.location}</td>
              <td>{a.deadline && formatDate(a.deadline)}</td>
              <td>{formatAgo(a.updated_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
