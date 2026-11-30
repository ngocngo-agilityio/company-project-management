import { createContext } from "react";

export type ToastInput = {
  /** One short sentence that says what happened. Name the thing: `Renamed to "Launch".` */
  title: string;
  /** `success` (default) for a finished action, `neutral` for plain information. */
  tone?: "success" | "neutral";
  /** Optional one-tap follow-up, for example Undo. Pressing it also closes the toast. */
  action?: { label: string; onClick: () => void };
};

export type ToastApi = {
  /** Shows a toast and returns its id. */
  show: (toast: ToastInput) => string;
  dismiss: (id: string) => void;
};

export const ToastContext = createContext<ToastApi | null>(null);
