import { dismissToast, showToast } from "./toast";

export const UNDO_MS = 5000;

type Pending = { flush: () => void };
let pending: Pending | null = null;

/**
 * The delete has already happened on screen (`hide`); the real delete (`commit`) waits for
 * the undo window. Undo calls `restore`. If the page is closing or hidden before then, or
 * another delete starts, the commit runs right away so it isn't lost.
 */
export function deleteWithUndo(opts: {
  message: string;
  undoLabel: string;
  /** Called on undo, after the item is shown again; navigate back here if needed. */
  restore: () => void;
  commit: () => Promise<unknown>;
}) {
  pending?.flush();

  let done = false;
  let toastId = 0;
  const timer = setTimeout(flush, UNDO_MS);

  function cleanup() {
    done = true;
    clearTimeout(timer);
    removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", onVisibility);
    if (pending === self) pending = null;
  }
  function onVisibility() {
    if (document.visibilityState === "hidden") flush();
  }
  function flush() {
    if (done) return;
    cleanup();
    dismissToast(toastId);
    opts.commit().catch((e: Error) => showToast({ message: e.message }, 6000));
  }
  function undo() {
    if (done) return;
    cleanup();
    dismissToast(toastId);
    opts.restore();
  }

  const self: Pending = { flush };
  pending = self;
  addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", onVisibility);
  toastId = showToast({ message: opts.message, action: { label: opts.undoLabel, onClick: undo } }, UNDO_MS);
}
