import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { api, NO_FILTERS } from "./api";
import { useApplications, useRefreshApplications } from "./queries";
import { readStored, store } from "./storage";
import type { Application, ApplicationDetail, Job } from "./types";

const isIdList = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((id) => typeof id === "number");

/**
 * Follows a job from "Apply" to the answer the user gives on coming back.
 *
 * Another site cannot tell us whether the form was sent, so we ask. Until then the job is
 * on the board as Saved. The ids are stored, so the question survives closing the page.
 */
export function useApply(userId: number) {
  const storageKey = `asked-to-apply-${userId}`;
  const refresh = useRefreshApplications();
  const applications = useApplications(NO_FILTERS).data;
  const [opened, setOpened] = useState(() => readStored<number[]>(storageKey, [], isIdList));
  // True at first: with stored ids, opening the page again counts as coming back.
  const [returned, setReturned] = useState(true);

  useEffect(() => store(storageKey, opened), [storageKey, opened]);
  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState === "visible") setReturned(true);
    };
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, []);

  const save = useMutation({
    mutationFn: (job: Job) =>
      api.create({
        company: job.company,
        title: job.title,
        url: job.url,
        location: job.location,
        deadline: null,
        notes: [
          `${job.employment_type ? `${job.employment_type}. ` : ""}Found on ${job.source}.`,
          job.summary,
        ]
          .filter(Boolean)
          .join("\n\n"),
        status: "saved",
      }),
    onSuccess: refresh,
  });
  // Requests still on their way, by link, so a double click does not add a job twice.
  const adding = useRef(new Map<string, Promise<ApplicationDetail>>());
  function add(job: Job): Promise<ApplicationDetail> {
    let request = adding.current.get(job.url);
    if (!request) {
      request = save.mutateAsync(job).finally(() => adding.current.delete(job.url));
      adding.current.set(job.url, request);
    }
    return request;
  }
  // A failure needs no handling in these two: the page shows save.error.
  const saveJob = (job: Job) => void add(job).catch(() => {});

  const confirm = useMutation({
    mutationFn: (id: number) => api.update(id, { status: "applied" }),
    onSuccess: async (_, id) => {
      forget([id]);
      await refresh();
    },
  });

  const forget = (ids: number[]) => setOpened((all) => all.filter((id) => !ids.includes(id)));
  const onBoard = (job: Job) => applications?.find((a) => a.url === job.url);

  /** Call when the user follows the Apply link. The browser opens the link itself. */
  function apply(job: Job) {
    setReturned(false);
    const remember = (id: number) => setOpened((all) => [...new Set([...all, id])]);
    const existing = onBoard(job);
    if (existing) remember(existing.id);
    else add(job).then((created) => remember(created.id), () => {});
  }

  // Only jobs that are still Saved need an answer. Moved or deleted ones do not.
  const toConfirm: Application[] = returned
    ? (applications ?? []).filter((a) => a.status === "saved" && opened.includes(a.id))
    : [];

  return { apply, saveJob, save, confirm, forget, onBoard, toConfirm, ready: applications !== undefined };
}

export type ApplyFlow = ReturnType<typeof useApply>;
