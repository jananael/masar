import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { api, ApiError } from "./api";
import { AuthPage, type AuthMode } from "./AuthPage";
import { Home } from "./Home";
import type { User } from "./types";

export function App() {
  const client = useQueryClient();
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const me = useQuery<User | null>({
    queryKey: ["me"],
    queryFn: () =>
      api.me().catch((error) => {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }),
    staleTime: Infinity,
    // A free host puts an idle server to sleep, and the first requests fail while it starts.
    retry: 3,
    retryDelay: 3000,
  });

  /** Clear everything cached, so one user's data is never shown to the next. */
  function switchUser(user: User | null) {
    client.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
    client.setQueryData(["me"], user);
  }

  async function logOut(nextMode: AuthMode) {
    await api.logout();
    setAuthMode(nextMode);
    switchUser(null);
  }

  if (me.isPending)
    return (
      <p className="page-message" role="status">
        {me.failureCount > 0 ? "Starting the server. This can take a minute." : "Loading..."}
      </p>
    );
  if (me.isError) {
    return (
      <div className="page-message" role="alert">
        <p>{me.error.message}</p>
        <button className="button" onClick={() => me.refetch()}>
          Try again
        </button>
      </div>
    );
  }
  return me.data ? (
    <Home key={me.data.id} user={me.data} onLogOut={logOut} />
  ) : (
    <AuthPage mode={authMode} onModeChange={setAuthMode} onLoggedIn={switchUser} />
  );
}
