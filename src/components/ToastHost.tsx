"use client";

import { dismissToast, useToast } from "@/lib/toast";

/** Renders the current toast above the safe area; mounted once in the root layout. */
export function ToastHost() {
  const toast = useToast();
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[max(16px,env(safe-area-inset-bottom))] z-50 flex justify-center px-4">
      {toast && (
        <div key={toast.id} className="toast-in pointer-events-auto flex max-w-full items-center gap-3 rounded-full bg-foreground py-1.5 pr-1.5 pl-4 text-sm text-background shadow-lg">
          <span className="min-w-0 truncate">{toast.message}</span>
          {toast.action && (
            <button
              onClick={() => {
                toast.action?.onClick();
                dismissToast(toast.id);
              }}
              className="h-9 shrink-0 rounded-full px-3 font-semibold underline underline-offset-2 hover:bg-black/10"
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
