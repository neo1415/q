"use client";

import { useRef } from "react";

import type { QApprovalView } from "@capital-q/contracts";

import { useQControl } from "@/features/q/control/q-control";

// Split out of work-inbox.tsx, a baselined long file that may only shrink.

/** "12 min", "3 h", "2 d", "4 Oct": short, as the queue reads. */
export function ageWords(iso: string, now: number): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return "";
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${String(minutes)} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${String(hours)} h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${String(days)} d`;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
  }).format(new Date(at));
}

export function whenWords(iso: string, now: number): string {
  const at = new Date(iso);
  const today = new Date(now);
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(at);
  if (at.toDateString() === today.toDateString()) return `Today, ${time}`;
  const yesterday = new Date(now - 86_400_000);
  if (at.toDateString() === yesterday.toDateString()) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(at);
}

/**
 * A11: Drop is the page's own control, so Q can do it too: the same
 * approval-board reject, after one tap of the person's (nothing is sent; it
 * only declines Q's own draft).
 */
export function useWorkDraftDropControl(view: QApprovalView | null) {
  const dropRef = useRef<HTMLButtonElement>(null);
  useQControl({
    id: "button.work-draft-drop",
    kind: "BUTTON",
    ref: dropRef,
    approval: "CONFIRM",
    confirmSummary: () =>
      view === null
        ? "Drop this draft. Nothing is sent."
        : `Drop "${view.action.summary}". Nothing is sent.`,
  });
  return dropRef;
}
