"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

const PendingContext = createContext<((pending: boolean) => void) | null>(null);

// Mount inside a form that uses a redirecting server action.
export function HouseholdDialogPending() {
  const { pending } = useFormStatus();
  const report = useContext(PendingContext);
  useEffect(() => { report?.(pending); }, [pending, report]);
  return null;
}

type Props = {
  title: string;
  triggerLabel?: string;
  description?: string;
  children: ReactNode;
  size?: "normal" | "wide";
  disabled?: boolean;
  danger?: boolean;
  defaultOpen?: boolean;
  busy?: boolean;
  closeOnSettled?: boolean;
  onDismiss?: () => void;
};

function DialogWindow({ title, description, size, busy, children, dismiss }: {
  title: string; description?: string; size: "normal" | "wide";
  busy: boolean; children: ReactNode; dismiss: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      dir="rtl"
      aria-labelledby={headingId}
      aria-describedby={description ? descriptionId : undefined}
      aria-busy={busy}
      onCancel={event => { event.preventDefault(); if (!busy) dismiss(); }}
      className={"fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-h-[calc(100dvh_-_2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-right text-slate-900 shadow-2xl backdrop:bg-slate-950/60 " + (size === "wide" ? "max-w-5xl" : "max-w-xl")}
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
        <h2 id={headingId} className="min-w-0 break-words text-lg font-bold text-slate-900 sm:text-xl">{title}</h2>
        <button type="button" onClick={dismiss} disabled={busy} className="shrink-0 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50" data-management-button-tone="neutral">إغلاق</button>
      </header>
      <div className="space-y-4 p-5 sm:p-6">
        {description && <p id={descriptionId} className="rounded-lg border border-blue-100 bg-blue-50 p-3 font-semibold text-slate-800">{description}</p>}
        <fieldset disabled={busy} className="min-w-0 border-0 p-0">
          {children}
        </fieldset>
        {busy && <p role="status" className="text-sm font-medium text-blue-800">جارٍ تنفيذ الإجراء...</p>}
      </div>
    </dialog>
  );
}

export default function HouseholdActionDialog({
  title, triggerLabel, description, children, size = "normal", disabled = false,
  danger = false, defaultOpen = false, busy: actionBusy = false,
  closeOnSettled = true, onDismiss
}: Props) {
  const [open, setOpen] = useState(defaultOpen && !disabled);
  const [formPending, setFormPending] = useState(false);
  const sawPending = useRef(false);
  const reportPending = useCallback((pending: boolean) => setFormPending(pending), []);
  const busy = actionBusy || formPending;
  const dismiss = () => {
    if (busy) return;
    sawPending.current = false;
    setOpen(false);
    onDismiss?.();
  };
  useEffect(() => {
    if (!open) return;
    if (busy) sawPending.current = true;
    else if (sawPending.current) {
      sawPending.current = false;
      if (closeOnSettled) {
        setOpen(false);
        onDismiss?.();
      }
    }
  }, [open, busy, closeOnSettled, onDismiss]);

  return (
    <>
      <button type="button" aria-haspopup="dialog" disabled={disabled || busy}
        onClick={() => setOpen(true)}
        className={"rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 " + (danger ? "bg-red-700 hover:bg-red-800" : "bg-slate-900 hover:bg-slate-700")}>
        {triggerLabel ?? title}{disabled ? " — غير متاح" : ""}
      </button>
      {open && (
        <PendingContext.Provider value={reportPending}>
          <DialogWindow title={title} description={description} size={size} busy={busy} dismiss={dismiss}>
            {children}
          </DialogWindow>
        </PendingContext.Provider>
      )}
    </>
  );
}
