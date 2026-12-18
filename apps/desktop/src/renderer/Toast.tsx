import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { text } from './i18n';

interface Action {
  label: string;
  run: () => void;
}
interface Message {
  id: number;
  text: string;
  action?: Action | undefined;
}

type Show = (text: string, action?: Action) => void;
const ToastContext = createContext<Show>(() => {});

/** Shows a short message that goes away by itself, as dyk.si advises for a done action. */
export const useToast = () => useContext(ToastContext);

const SHOWN_FOR = 6000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null);
  // It waits while the pointer or the keyboard is on it, so it can be read and used.
  const [held, setHeld] = useState(false);
  const show = useCallback<Show>(
    (text, action) => setMessage({ id: Date.now(), text, action }),
    [],
  );
  useEffect(() => {
    if (!message || held) return;
    const timer = setTimeout(() => setMessage(null), SHOWN_FOR);
    return () => clearTimeout(timer);
  }, [message, held]);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {message && (
        <div
          key={message.id}
          className="toast"
          role="status"
          onMouseEnter={() => setHeld(true)}
          onMouseLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          <span>{message.text}</span>
          {message.action && (
            <button
              type="button"
              className="plain"
              onClick={() => {
                message.action?.run();
                setMessage(null);
              }}
            >
              {message.action.label}
            </button>
          )}
          <button
            type="button"
            className="plain"
            aria-label={text().desktop.toastClose}
            onClick={() => setMessage(null)}
          >
            ×
          </button>
        </div>
      )}
    </ToastContext.Provider>
  );
}
