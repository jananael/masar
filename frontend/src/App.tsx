import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { api, ApiError } from "./api";
import { AuthPage, type AuthMode } from "./AuthPage";
import { Home } from "./Home";
import type { User } from "./types";

/** The token of a password reset link, which looks like /#reset=TOKEN. */
function tokenInAddress(): string | null {
  return location.hash.startsWith("#reset=") ? location.hash.slice("#reset=".length) : null;
}

export function App() {
  const client = useQueryClient();
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [resetToken, setResetToken] = useState(tokenInAddress);

  useEffect(() => {
    function takeToken() {
      const token = tokenInAddress();
      if (token === null) return;
      setResetToken(token);
      // Keep the token out of the browser history.
      history.replaceState(null, "", location.pathname);
    }
    takeToken();
    // Pasting the link into an open tab only changes the hash, without a reload.
    window.addEventListener("hashchange", takeToken);
    return () => window.removeEventListener("hashchange", takeToken);
  }, []);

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
  return me.data && resetToken === null ? (
    <Home key={me.data.id} user={me.data} onLogOut={logOut} />
  ) : (
    <AuthPage
      mode={authMode}
      resetToken={resetToken}
      onModeChange={(mode) => {
        setResetToken(null);
        setAuthMode(mode);
      }}
      onLoggedIn={(user) => {
        setResetToken(null);
        switchUser(user);
      }}
    />
  );
}
