"use client";

import { useId, useState, useTransition } from "react";

import type {
  GateqInterviewMode,
  GatewayInterviewOptionsDto,
} from "@capital-q/contracts";
import { Button } from "@capital-q/ui/button";

import { useT } from "@/features/i18n/language";

import { saveInterviewOptionsAction } from "./gateq-actions";

const MODE_WORDS: Record<
  GateqInterviewMode,
  { readonly label: string; readonly hint: string }
> = {
  TEXT: {
    label: "Typing",
    hint: "Always on, so everyone can apply.",
  },
  VOICE: {
    label: "Talk with Q",
    hint: "A spoken interview with Q, without video.",
  },
  VIDEO: {
    label: "Face to face with Q",
    hint: "A video interview of up to three minutes. Each one counts towards your plan.",
  },
};

const RESETS = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/**
 * B12 (directive 2026-11-13 §5): how applicants may do the interview at
 * this gateway. Typing is always on; voice and video are the investor's
 * choice, and video also counts against the organisation's plan, whose
 * use this month is shown here. A change is a new published version, by
 * the API's own checks (admins; members see this read-only). Applicants
 * choose among what is permitted and available; if video is unavailable
 * they are offered voice or typing, and nothing they said is lost.
 */
export function GatewayInterviewOptionsPanel({
  gatewayId,
  canChange,
  initial,
}: {
  readonly gatewayId: string;
  readonly canChange: boolean;
  /** Null: this API does not offer the setting yet; nothing is shown. */
  readonly initial: GatewayInterviewOptionsDto | null;
}) {
  const t = useT();
  const ids = useId();
  const [saved, setSaved] = useState(initial);
  const [voice, setVoice] = useState(
    initial?.options.permitted.includes("VOICE") ?? true,
  );
  const [video, setVideo] = useState(
    initial?.options.permitted.includes("VIDEO") ?? true,
  );
  const [first, setFirst] = useState<GateqInterviewMode>(
    initial?.options.defaultMode ?? "TEXT",
  );
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (saved === null) return null;

  const allowed: Record<GateqInterviewMode, boolean> = {
    TEXT: true,
    VOICE: voice,
    VIDEO: video,
  };
  const permitted = (["TEXT", "VOICE", "VIDEO"] as const).filter(
    (mode) => allowed[mode],
  );
  // The first option follows what is allowed: switching one off that was
  // first makes typing first again.
  const shownFirst = allowed[first] ? first : "TEXT";

  const plan = saved.videoPlan;
  const planLine =
    plan === null
      ? null
      : !plan.included || plan.limit === 0
        ? t(
            "Video interviews aren't included in your plan, so applicants are offered voice or typing.",
          )
        : plan.limit === null
          ? t(`Video interviews this month: ${String(plan.used ?? 0)}.`)
          : t(
              `Video interviews this month: ${String(plan.used ?? 0)} of ${String(plan.limit)}${
                plan.resetsAt === null
                  ? ""
                  : `. Resets on ${RESETS.format(new Date(plan.resetsAt))}`
              }. When they are used up, applicants are offered voice or typing.`,
            );

  const save = () => {
    startTransition(async () => {
      setMessage(null);
      const done = await saveInterviewOptionsAction(gatewayId, {
        permitted,
        defaultMode: shownFirst,
      });
      if (done.ok) setSaved(done.value);
      setMessage(
        done.ok ? "Saved. New applicants see these options now." : done.message,
      );
    });
  };

  return (
    <section
      className="gq2-card"
      aria-labelledby={`${ids}-title`}
      data-gateway-interview-options
    >
      <h3 id={`${ids}-title`}>{t("How applicants talk with Q")}</h3>
      <form
        data-q-editing
        className="flex flex-col gap-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <fieldset className="flex flex-col gap-1" disabled={!canChange}>
          <legend className="cq-label text-(--cq-text-primary)">
            {t("Ways to do the interview")}
          </legend>
          {(["TEXT", "VOICE", "VIDEO"] as const).map((mode) => (
            <label
              key={mode}
              className="flex min-h-11 items-start gap-2.5 py-1"
              data-interview-mode={mode}
            >
              <input
                type="checkbox"
                className="mt-1 size-4"
                checked={allowed[mode]}
                // Typing is the accessible fallback: never switched off.
                disabled={mode === "TEXT"}
                aria-describedby={`${ids}-${mode}-hint`}
                onChange={(event) => {
                  if (mode === "VOICE") setVoice(event.target.checked);
                  if (mode === "VIDEO") setVideo(event.target.checked);
                }}
              />
              <span className="flex flex-col">
                <span className="cq-body-sm text-(--cq-text-primary)">
                  {t(MODE_WORDS[mode].label)}
                </span>
                <span id={`${ids}-${mode}-hint`} className="cq-caption gq-t3">
                  {t(MODE_WORDS[mode].hint)}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset className="flex flex-col gap-1" disabled={!canChange}>
          <legend className="cq-label text-(--cq-text-primary)">
            {t("Offered first")}
          </legend>
          <div className="flex flex-wrap gap-x-4">
            {permitted.map((mode) => (
              <label
                key={mode}
                className="flex min-h-11 items-center gap-2"
                data-interview-first={mode}
              >
                <input
                  type="radio"
                  name={`${ids}-first`}
                  className="size-4"
                  checked={shownFirst === mode}
                  onChange={() => setFirst(mode)}
                />
                <span className="cq-body-sm text-(--cq-text-primary)">
                  {t(MODE_WORDS[mode].label)}
                </span>
              </label>
            ))}
          </div>
          <p className="cq-caption gq-t3">
            {t(
              "Applicants can always choose another way. If the first isn't available, Q offers the next one, and nothing they said is lost.",
            )}
          </p>
        </fieldset>
        {planLine === null ? null : (
          <p className="cq-body-sm text-(--cq-text-secondary)" data-video-plan>
            {planLine}
          </p>
        )}
        {canChange ? (
          <Button
            type="submit"
            variant="secondary"
            size="compact"
            disabled={pending}
            className="self-start"
          >
            {t("Save interview options")}
          </Button>
        ) : (
          <p className="cq-caption gq-t3">
            {t("Only an admin of your firm can change these.")}
          </p>
        )}
        {message === null ? null : (
          <p role="status" className="cq-body-sm text-(--cq-text-secondary)">
            {t(message)}
          </p>
        )}
      </form>
    </section>
  );
}
