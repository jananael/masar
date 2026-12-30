import { useEffect, useRef } from "react";

import { Avatar } from "./Avatar";
import type { ApplyFlow } from "./useApply";

/** Asks about the jobs whose Apply link was opened, once the user is back on this page. */
export function ReturnDialog({ flow }: { flow: ApplyFlow }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { toConfirm, confirm, forget } = flow;

  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="return-dialog"
      aria-labelledby="return-title"
      onCancel={(e) => {
        // Escape means "not yet" for every job listed.
        e.preventDefault();
        forget(toConfirm.map((a) => a.id));
      }}
    >
      <h2 id="return-title">Did you apply?</h2>
      {confirm.error && (
        <p className="error-box" role="alert">
          {confirm.error.message}
        </p>
      )}
      <ul>
        {toConfirm.map((a) => (
          <li key={a.id}>
            <div className="card-head">
              <Avatar name={a.company} />
              <div>
                <p className="card-title" dir="auto">
                  {a.title}
                </p>
                <p dir="auto">{a.company}</p>
              </div>
            </div>
            <div className="actions">
              <button
                className="button primary"
                disabled={confirm.isPending}
                onClick={() => confirm.mutate(a.id)}
              >
                Yes, I applied
              </button>
              <button
                className="button"
                disabled={confirm.isPending}
                onClick={() => forget([a.id])}
              >
                Not yet
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="field-hint">"Not yet" keeps the job on your board under Saved.</p>
    </dialog>
  );
}
