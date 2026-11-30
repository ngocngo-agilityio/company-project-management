import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import { ToastContext, type ToastApi, type ToastInput } from "../../lib/toast-context";
import { Button } from "../Button/Button";

/** A toast closes itself after this long, unless the pointer or focus is on it. Errors never do. */
export const TOAST_DURATION_MS = 6000;
/** The newest toasts stay; older ones go when there are more than this. */
export const TOAST_MAX = 3;

type ToastEntry = ToastInput & { id: string };

// Whole class names, so Tailwind sees them. The bar and the icon say the tone, so colour is never alone.
const toneStyles = {
  success: { icon: CircleCheck, iconClass: "text-success", barClass: "border-l-success" },
  neutral: { icon: Info, iconClass: "text-ink-muted", barClass: "border-l-ink-muted" },
  error: { icon: CircleAlert, iconClass: "text-danger", barClass: "border-l-danger" },
} as const;

function ToastItem({ toast, onDismiss }: { toast: ToastEntry; onDismiss: (id: string) => void }) {
  const [paused, setPaused] = useState(false);
  const { id } = toast;
  const tone = toast.tone ?? "success";
  const isError = tone === "error";

  useEffect(() => {
    // An error waits for the person to close it: it may be the only sign that something went wrong.
    if (paused || isError) return;
    const timer = setTimeout(() => onDismiss(id), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [paused, isError, id, onDismiss]);

  const { icon: Icon, iconClass, barClass } = toneStyles[tone];
  const leave = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
  };

  return (
    // Hover and focus only pause the timer. Everything you can do is a real button inside.
    <div
      role={isError ? "alert" : "status"}
      className={cn(
        "pointer-events-auto flex animate-toast-rise items-center gap-3 rounded-12 border border-l-4 border-line bg-surface p-3.5 text-ink shadow-lg motion-reduce:animate-none min-[900px]:animate-toast-slide",
        barClass,
      )}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={leave}
    >
      <Icon aria-hidden="true" className={cn("size-5 shrink-0", iconClass)} />
      <p className="min-w-0 flex-1 text-body break-words">{toast.title}</p>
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
 * Holds the toasts and draws them: top right on desktop, in the top bar, whose right side is empty, so one
 * toast covers nothing and the buttons below stay clickable; bottom centre under 900px, where nothing sits
 * and the thumb reaches. On desktop a toast is as wide as its text (at least 18rem, at most 28rem).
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
        className="pointer-events-none fixed bottom-4 left-1/2 z-(--z-toast) flex w-[calc(100vw-32px)] max-w-md -translate-x-1/2 flex-col gap-2 min-[900px]:top-2 min-[900px]:right-4 min-[900px]:bottom-auto min-[900px]:left-auto min-[900px]:w-fit min-[900px]:min-w-72 min-[900px]:translate-x-0"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </section>
    </ToastContext.Provider>
  );
}
