import { useEffect, useState } from "react";

import { readStored, store } from "./storage";

type Theme = "light" | "dark";
const isTheme = (value: unknown): value is Theme => value === "light" || value === "dark";
const systemTheme = (): Theme =>
  window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

/** Follows the device until the user picks a theme. index.html applies a saved one early. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState(() => readStored("theme", systemTheme(), isTheme));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return [
    theme,
    () => {
      const next = theme === "dark" ? "light" : "dark";
      store("theme", next);
      setTheme(next);
    },
  ];
}
