import "@fontsource-variable/schibsted-grotesk";
import "./styles.css";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { ApiError } from "./api";
import { App } from "./App";
import { ToastProvider } from "./Toasts";

// When any request finds the session has ended, forget the user. App then shows the login page.
function handleError(error: Error) {
  if (error instanceof ApiError && error.status === 401) client.setQueryData(["me"], null);
}

const client = new QueryClient({
  queryCache: new QueryCache({ onError: handleError }),
  mutationCache: new MutationCache({ onError: handleError }),
  defaultOptions: {
    // Without "always", saves made offline would wait silently instead of showing an error.
    mutations: { networkMode: "always" },
    queries: {
      networkMode: "always",
      staleTime: 30_000,
      // Retry network and server failures once, but never a refusal such as 401 or 404.
      retry: (count, error) =>
        count < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <ToastProvider>
        <App />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
