import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

interface Toast {
  id: number;
  text: string;
  undo?: () => void;
}
type ShowToast = (text: string, undo?: () => void) => void;

const ToastContext = createContext<ShowToast>(() => {});
export const useToast = () => useContext(ToastContext);

const VISIBLE_MS = 7000;

/** Short confirmations at the bottom of the page. Only the latest one is shown. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [paused, setPaused] = useState(false);
  const show = useCallback<ShowToast>((text, undo) => {
    setPaused(false);
    setToast({ id: Date.now(), text, undo });
  }, []);

  useEffect(() => {
    if (!toast || paused) return;
    const timer = setTimeout(() => setToast(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast, paused]);

  return (
    <ToastContext value={show}>
      {children}
      <div className="toast-area" role="status">
        {toast && (
          <div
            key={toast.id}
            className="toast"
            // Time to reach Undo with the mouse or the keyboard.
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
          >
            <span dir="auto">{toast.text}</span>
            {toast.undo && (
              <button
                onClick={() => {
                  toast.undo!();
                  setToast(null);
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext>
  );
}
