import { useMutation, useQuery } from "@tanstack/react-query";
import { ExternalLink, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { api, ApiError } from "./api";
import { Avatar } from "./Avatar";
import { formatDateTime } from "./dates";
import { Field } from "./Field";
import { useRefreshApplications } from "./queries";
import { useToast } from "./Toasts";
import {
  STATUS_LABEL,
  STATUSES,
  type ApplicationDetail,
  type ApplicationInput,
  type Status,
  type StatusChange,
} from "./types";

const EMPTY: ApplicationInput = {
  company: "",
  title: "",
  url: null,
  location: null,
  deadline: null,
  notes: "",
  status: "saved",
};

/** An application to open, or the status a new one starts with. */
export type DrawerTarget = { id: number } | { status: Status };

interface Props {
  target: DrawerTarget;
  onClosed: () => void;
}

export function ApplicationDrawer({ target, onClosed }: Props) {
  const id = "id" in target ? target.id : null;
  const ref = useRef<HTMLDialogElement>(null);
  const dirty = useRef(false);
  const detail = useQuery({
    queryKey: ["application", id],
    queryFn: () => api.get(id!),
    enabled: id !== null,
    // Always start editing from the latest saved version.
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    // showModal() keeps focus inside the dialog.
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    if (id === null) dialog.querySelector<HTMLElement>("input:not([type=radio])")?.focus();
  }, [id]);

  function close() {
    ref.current?.close(); // Returns focus to the button that opened the dialog.
    onClosed();
  }
  const mayDiscard = () => !dirty.current || window.confirm("Discard your unsaved changes?");

  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-labelledby="dialog-title"
      onClose={onClosed}
      onCancel={(e) => {
        // The Escape key.
        e.preventDefault();
        if (mayDiscard()) close();
      }}
    >
      <div className="dialog-head">
        {detail.data && <Avatar name={detail.data.company} large />}
        <div>
          <h2 id="dialog-title" dir="auto">
            {id === null ? "Add application" : (detail.data?.title ?? "Application")}
          </h2>
          {detail.data && <p dir="auto">{detail.data.company}</p>}
        </div>
        <button
          className="icon-button"
          aria-label="Close"
          title="Close"
          onClick={() => mayDiscard() && close()}
        >
          <X />
        </button>
      </div>
      {id === null ? (
        <ApplicationForm
          status={"status" in target ? target.status : "saved"}
          onDirty={(d) => (dirty.current = d)}
          onDone={close}
        />
      ) : detail.data ? (
        <ApplicationForm saved={detail.data} onDirty={(d) => (dirty.current = d)} onDone={close} />
      ) : detail.isError ? (
        <p className="error-box" role="alert">
          {detail.error.message}
        </p>
      ) : (
        <div className="skeleton tall" role="status" aria-label="Loading" />
      )}
    </dialog>
  );
}

interface FormProps {
  saved?: ApplicationDetail;
  /** The starting status of a new application. */
  status?: Status;
  onDirty: (dirty: boolean) => void;
  onDone: () => void;
}

function ApplicationForm({ saved, status = "saved", onDirty, onDone }: FormProps) {
  const refresh = useRefreshApplications();
  const showToast = useToast();
  // The version editing started from. Only fields that differ from it are sent.
  const [original] = useState<ApplicationInput>(saved ?? { ...EMPTY, status });
  const [changes, setChanges] = useState<Partial<ApplicationInput>>({});
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const form = { ...original, ...changes };

  function set<K extends keyof ApplicationInput>(field: K, value: ApplicationInput[K]) {
    const next = { ...changes, [field]: value };
    if (value === original[field]) delete next[field];
    setChanges(next);
    onDirty(Object.keys(next).length > 0);
  }

  const save = useMutation({
    mutationFn: async () => {
      const sent = { ...changes };
      if (sent.url) sent.url = withScheme(sent.url);
      if (!saved) return api.create({ ...original, ...sent });
      return Object.keys(sent).length > 0 ? api.update(saved.id, sent) : saved;
    },
    onSuccess: () => {
      void refresh();
      if (!saved) showToast("Application added");
      else if (Object.keys(changes).length > 0) showToast("Changes saved");
      onDone();
    },
  });
  const remove = useMutation({
    mutationFn: () => api.remove(saved!.id),
    onSuccess: () => {
      void refresh();
      showToast("Application deleted");
      onDone();
    },
  });

  const busy = save.isPending || remove.isPending;
  const error = save.error ?? remove.error;
  const fields = error instanceof ApiError ? error.fields : {};

  return (
    <>
      <form
        className="application-form"
        onSubmit={(e) => {
          e.preventDefault();
          remove.reset();
          save.mutate();
        }}
      >
        <fieldset className="stages wide">
          <legend>Status</legend>
          {STATUSES.map((s) => (
            <label key={s} className={s}>
              <input
                type="radio"
                name="status"
                checked={form.status === s}
                onChange={() => set("status", s)}
              />
              <span>{STATUS_LABEL[s]}</span>
            </label>
          ))}
        </fieldset>
        <Field label="Company" error={fields.company}>
          <input
            dir="auto"
            required
            maxLength={200}
            value={form.company}
            onChange={(e) => set("company", e.target.value)}
          />
        </Field>
        <Field label="Job title" error={fields.title}>
          <input
            dir="auto"
            required
            maxLength={200}
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
          />
        </Field>
        <Field label="Deadline" error={fields.deadline}>
          <input
            type="date"
            value={form.deadline ?? ""}
            onChange={(e) => set("deadline", e.target.value || null)}
          />
        </Field>
        <Field label="Location" error={fields.location}>
          <input
            dir="auto"
            maxLength={200}
            value={form.location ?? ""}
            onChange={(e) => set("location", e.target.value || null)}
          />
        </Field>
        <div className="wide">
          <Field label="Link to the posting" error={fields.url}>
            <input
              inputMode="url"
              maxLength={2000}
              value={form.url ?? ""}
              onChange={(e) => set("url", e.target.value || null)}
            />
          </Field>
        </div>
        {original.url && (
          <p className="wide">
            <a className="external" href={original.url} target="_blank" rel="noreferrer">
              Open the posting
              <ExternalLink aria-hidden="true" />
            </a>
          </p>
        )}
        <div className="wide">
          <Field label="Notes" error={fields.notes}>
            <textarea
              dir="auto"
              rows={5}
              maxLength={10_000}
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
            />
          </Field>
        </div>
        {error && (
          <p className="error-box wide" role="alert">
            {error.message}
          </p>
        )}
        <div className="form-actions wide">
          <button className="button primary" disabled={busy}>
            {save.isPending ? "Saving..." : saved ? "Save changes" : "Add application"}
          </button>
          {saved && !confirmingDelete && (
            <button
              type="button"
              className="button quiet danger"
              disabled={busy}
              onClick={() => setConfirmingDelete(true)}
            >
              Delete
            </button>
          )}
        </div>
        {confirmingDelete && (
          <div className="confirm wide" role="group" aria-label="Confirm deletion">
            <p>Delete this application and its history? This cannot be undone.</p>
            <button
              type="button"
              className="button danger"
              autoFocus
              disabled={busy}
              onClick={() => {
                save.reset();
                remove.mutate();
              }}
            >
              Delete application
            </button>
            <button type="button" className="button" onClick={() => setConfirmingDelete(false)}>
              Keep it
            </button>
          </div>
        )}
      </form>
      {saved && <History changes={saved.history} />}
    </>
  );
}

function History({ changes }: { changes: StatusChange[] }) {
  return (
    <section className="history">
      <h3>Status history</h3>
      <ol>
        {changes.map((c, i) => (
          <li key={i} className={c.to_status}>
            <span>
              {c.from_status
                ? `${STATUS_LABEL[c.from_status]} to ${STATUS_LABEL[c.to_status]}`
                : `Added as ${STATUS_LABEL[c.to_status]}`}
            </span>
            <time dateTime={c.changed_at}>{formatDateTime(c.changed_at)}</time>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Lets people paste "example.com/job" without typing https:// first. */
function withScheme(url: string): string {
  const trimmed = url.trim();
  return !trimmed || /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
}
