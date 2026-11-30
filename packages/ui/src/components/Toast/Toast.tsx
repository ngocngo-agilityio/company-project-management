import { CircleCheck, Info, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import { ToastContext, type ToastApi, type ToastInput } from "../../lib/toast-context";
import { Button } from "../Button/Button";

/** A toast closes itself after this long, unless the pointer or focus is on it. */
export const TOAST_DURATION_MS = 5000;
/** The newest toasts stay; older ones go when there are more than this. */
export const TOAST_MAX = 3;

type ToastEntry = ToastInput & { id: string };

const toneStyles = {
  success: { icon: CircleCheck, className: "text-success" },
  neutral: { icon: Info, className: "text-ink-muted" },
} as const;

function ToastItem({ toast, onDismiss }: { toast: ToastEntry; onDismiss: (id: string) => void }) {
  const [paused, setPaused] = useState(false);
  const { id } = toast;

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => onDismiss(id), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [paused, id, onDismiss]);

  const { icon: Icon, className: iconClass } = toneStyles[toast.tone ?? "success"];
  const leave = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
  };

  return (
    // Hover and focus only pause the timer. Everything you can do is a real button inside.
    <div
      role="status"
      className="pointer-events-auto flex items-center gap-2.5 rounded-12 border border-line bg-surface p-3 text-ink shadow-lg"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={leave}
    >
      <Icon aria-hidden="true" className={cn("size-4.5 shrink-0", iconClass)} />
      <p className="min-w-0 flex-1 text-body-small break-words">{toast.title}</p>
      {toast.action ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            toast.action?.onClick();
            onDismiss(id);
          }}
        >
          {toast.action.label}
        </Button>
      ) : null}
      <Button variant="ghost" size="sm" aria-label="Dismiss notification" onClick={() => onDismiss(id)}>
        <X size={16} strokeWidth={1.8} aria-hidden />
      </Button>
    </div>
  );
}

/**
 * Holds the toasts and draws them: bottom right on desktop, bottom centre under 900px.
 * Put it once near the root. Show a toast with `useToast().show(...)`.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: string) => setToasts((all) => all.filter((toast) => toast.id !== id)), []);
  const show = useCallback((input: ToastInput) => {
    counter.current += 1;
    const id = `toast-${counter.current}`;
    setToasts((all) => [...all, { ...input, id }].slice(-TOAST_MAX));
    return id;
  }, []);
  const api = useMemo<ToastApi>(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <section
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-4 left-1/2 z-(--z-toast) flex w-[calc(100vw-32px)] max-w-sm -translate-x-1/2 flex-col gap-2 min-[900px]:right-4 min-[900px]:left-auto min-[900px]:translate-x-0"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </section>
    </ToastContext.Provider>
  );
}
