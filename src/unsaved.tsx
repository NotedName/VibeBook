import { useCallback, useRef, useState, type ReactNode } from "react";
import ConfirmDialog from "./ConfirmDialog";

/** True once `value` has changed from what it was on the first render: whether a form has unsaved edits. */
export function useChanged(value: unknown): boolean {
  const first = useRef<string | null>(null);
  const now = JSON.stringify(value);
  if (first.current === null) first.current = now;
  return now !== first.current;
}

/**
 * Closing a sheet that has unsaved edits asks first, in the app's own dialog (never the browser's). Use `close` for every way the person can
 * leave (the X, Cancel, Escape, a tap outside) and `onClose` directly after a successful save. Render `dialog` inside the sheet.
 */
export function useUnsavedGuard(dirty: boolean, onClose: () => void): { close: () => void; dialog: ReactNode } {
  const [asking, setAsking] = useState(false);
  const close = useCallback(() => { if (dirty) setAsking(true); else onClose(); }, [dirty, onClose]);
  const dialog = asking ? (
    <ConfirmDialog title="Leave without saving?" confirmLabel="Discard changes" cancelLabel="Keep editing" danger
      onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); onClose(); }}>
      <p>You have changes that are not saved. If you leave now, they will be lost.</p>
    </ConfirmDialog>
  ) : null;
  return { close, dialog };
}
