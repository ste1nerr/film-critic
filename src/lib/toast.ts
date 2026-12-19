import { useSyncExternalStore } from "react";

export type Toast = {
  id: number;
  message: string;
  action?: { label: string; onClick: () => void };
};

// A tiny module-level store, so a toast outlives the page that raised it.
let current: Toast | null = null;
let nextId = 1;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

export function dismissToast(id?: number) {
  if (!current || (id !== undefined && current.id !== id)) return;
  clearTimeout(timer);
  current = null;
  emit();
}

/** Shows one toast at a time; a new one replaces the old. */
export function showToast(toast: Omit<Toast, "id">, ms = 5000) {
  clearTimeout(timer);
  const id = nextId++;
  current = { ...toast, id };
  timer = setTimeout(() => dismissToast(id), ms);
  emit();
  return id;
}

export function useToast() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    () => current,
    () => null,
  );
}
