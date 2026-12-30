import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, type Filters } from "./api";
import { localDate } from "./dates";
import type { Application, Status } from "./types";

export function useApplications(filters: Filters) {
  return useQuery({
    queryKey: ["applications", filters],
    queryFn: () => api.list(filters),
    // Keep showing the old cards while a new search loads, instead of flashing empty.
    placeholderData: keepPreviousData,
  });
}

export function useStats() {
  const today = localDate();
  return useQuery({ queryKey: ["stats", today], queryFn: () => api.stats(today) });
}

export function useRefreshApplications() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["applications"] }),
      client.invalidateQueries({ queryKey: ["stats"] }),
    ]);
}

/** Moves a card on screen at once, and puts it back if the server refuses. */
export function useMoveApplication(onError: (error: Error) => void) {
  const client = useQueryClient();
  const refresh = useRefreshApplications();
  const setStatus = (id: number, status: Status) =>
    client.setQueriesData<Application[]>({ queryKey: ["applications"] }, (list) =>
      list?.map((a) => (a.id === id ? { ...a, status } : a)),
    );

  return useMutation({
    mutationKey: ["move"],
    mutationFn: ({ application, to }: { application: Application; to: Status }) =>
      api.update(application.id, { status: to }),
    onMutate: async ({ application, to }) => {
      // A list request already on its way would overwrite the move with old data.
      await client.cancelQueries({ queryKey: ["applications"] });
      setStatus(application.id, to);
    },
    onSuccess: (detail) => client.setQueryData(["application", detail.id], detail),
    onError: (error, { application }) => {
      setStatus(application.id, application.status);
      onError(error);
    },
    onSettled: () => {
      // With several quick moves, only the last one refreshes.
      if (client.isMutating({ mutationKey: ["move"] }) === 1) void refresh();
    },
  });
}
