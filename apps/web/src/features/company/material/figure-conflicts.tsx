"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type {
  FigureContradictionDto,
  FigureReadingDto,
} from "@capital-q/contracts";
import { Button } from "@capital-q/ui/button";

import { useT } from "@/features/i18n/language";
import { useQControl } from "@/features/q/control/q-control";

import {
  figureConflictsAction,
  settleFigureConflictAction,
} from "./figure-conflicts-actions";

/**
 * A8: the founder's own figures that disagree -- the same metric and
 * date, different values, from what they told Q, their deck or a public
 * page -- side by side, for them to settle. Contradictions coexist until
 * they choose: keeping one value leaves the other in the history as
 * superseded; "both stand" marks both as conflicting. Nothing is deleted
 * and no value is changed. Every state is said in words, never by colour
 * alone. Q can prepare the same settlement (propose_settle_company_figures)
 * for their approval.
 */

type Choice = {
  readonly contradiction: FigureContradictionDto;
  /** The reading kept; null lets both stand. */
  readonly keep: FigureReadingDto | null;
  /** One key per confirm: the same on a retry, so it settles once. */
  readonly key: string;
};

const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function sourceWords(reading: FigureReadingDto): string {
  const { kind, title, page } = reading.source;
  const where = page === null ? "" : `, page ${String(page)}`;
  if (kind === "CONVERSATION") return "You told Q";
  if (kind === "DOCUMENT") {
    return title === null
      ? `Your document${where}`
      : `Your document "${title}"${where}`;
  }
  if (kind === "PUBLIC_WEB") {
    return title === null ? "A public page" : `A public page, "${title}"`;
  }
  return "Source not known";
}

function supportWords(reading: FigureReadingDto): string {
  switch (reading.evidenceStatus) {
    case "SELF_REPORTED":
      return "Your own statement (self-reported)";
    case "DOCUMENT_SUPPORTED":
      return "Supported by your document";
    case "MULTI_SOURCE_SUPPORTED":
      return "Supported by more than one source";
    case "EXTERNALLY_VERIFIED":
    case "PLATFORM_VERIFIED":
      return "Verified";
    case "NO_EVIDENCE":
      return "No evidence yet";
  }
}

const titleOf = (c: FigureContradictionDto) =>
  `${c.label}${c.dateWords === "undated" ? " (no date)" : ` ${c.dateWords}`}`;

export function FigureConflicts({ companyId }: { readonly companyId: string }) {
  const t = useT();
  const sectionRef = useRef<HTMLElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const [items, setItems] = useState<readonly FigureContradictionDto[]>([]);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await figureConflictsAction(companyId);
    if (result.ok) setItems(result.value);
  }, [companyId]);

  useEffect(() => {
    let live = true;
    figureConflictsAction(companyId)
      .then((result) => {
        if (live && result.ok) setItems(result.value);
      })
      .catch(() => {
        // Nothing to settle when they cannot be read; the page still renders.
      });
    return () => {
      live = false;
    };
  }, [companyId]);

  useQControl({
    id: "section.figure-conflicts",
    kind: "SECTION",
    ref: sectionRef,
  });
  useQControl({
    id: "list.figure-conflicts",
    kind: "LIST",
    ref: listRef,
    count: items.length,
  });

  const settle = useCallback(async () => {
    if (choice === null) return;
    setWorking(true);
    setNotice(null);
    const result = await settleFigureConflictAction(
      companyId,
      {
        claimIds: choice.contradiction.readings.map((r) => r.claimId),
        keep: choice.keep?.claimId ?? null,
      },
      choice.key,
    );
    setWorking(false);
    if (!result.ok) {
      setNotice(result.message);
      await load();
      return;
    }
    setNotice(
      choice.keep === null
        ? "Both figures stand, marked as conflicting. Nothing was deleted."
        : `Settled: ${choice.keep.valueWords} is your ${titleOf(choice.contradiction)}. The other value stays in your history as superseded.`,
    );
    setChoice(null);
    await load();
  }, [choice, companyId, load]);

  if (items.length === 0 && notice === null) return null;

  return (
    <section
      ref={sectionRef}
      className="flex flex-col gap-4 rounded-lg border border-(--cq-border) p-4"
      aria-label={t("Figures that disagree")}
      data-figure-conflicts
    >
      <div className="flex flex-col gap-1">
        <h3 className="cq-title-sm text-(--cq-text-primary)">
          {t("Figures that disagree")}
        </h3>
        <p className="cq-body-sm text-(--cq-text-secondary)">
          {t(
            "Your record has different values for the same figure and date. Both are kept until you choose. Keeping one leaves the other in your history; nothing is deleted. Private to your company.",
          )}
        </p>
      </div>
      <ul ref={listRef} className="flex flex-col gap-4">
        {items.map((contradiction) => {
          const title = titleOf(contradiction);
          const key = `${contradiction.claimKey}|${contradiction.asOf ?? ""}`;
          const chosen =
            choice !== null &&
            choice.contradiction.claimKey === contradiction.claimKey &&
            choice.contradiction.asOf === contradiction.asOf;
          return (
            <li
              key={key}
              className="flex flex-col gap-3"
              data-figure-conflict={contradiction.claimKey}
            >
              <h4 className="cq-body font-medium text-(--cq-text-primary)">
                {t(
                  `Your ${title}: ${String(contradiction.readings.length)} different values`,
                )}
              </h4>
              {contradiction.status === "BOTH_STAND" ? (
                <p className="cq-body-sm text-(--cq-text-secondary)">
                  {t(
                    "You let both stand. Keep one when you know which is right.",
                  )}
                </p>
              ) : null}
              <div className="grid gap-3 sm:grid-cols-2">
                {contradiction.readings.map((reading) => (
                  <div
                    key={reading.claimId}
                    className="flex flex-col gap-1 rounded-md border border-(--cq-border-subtle) p-3"
                    data-figure-reading={reading.claimId}
                  >
                    <p className="cq-title-sm text-(--cq-text-primary)">
                      {reading.valueWords}
                    </p>
                    <p className="cq-body-sm text-(--cq-text-secondary)">
                      {t(sourceWords(reading))}
                    </p>
                    <p className="cq-caption text-(--cq-text-tertiary)">
                      {t(supportWords(reading))} ·{" "}
                      {t(
                        `Recorded ${DAY.format(new Date(reading.recordedAt))}`,
                      )}
                    </p>
                    <Button
                      size="compact"
                      variant="secondary"
                      disabled={working}
                      onClick={() =>
                        setChoice({
                          contradiction,
                          keep: reading,
                          key: `settle-${crypto.randomUUID()}`,
                        })
                      }
                    >
                      {t("Keep this value")}
                    </Button>
                  </div>
                ))}
              </div>
              <span>
                <Button
                  size="compact"
                  variant="quiet"
                  disabled={working || contradiction.status === "BOTH_STAND"}
                  onClick={() =>
                    setChoice({
                      contradiction,
                      keep: null,
                      key: `settle-${crypto.randomUUID()}`,
                    })
                  }
                >
                  {t("Let both stand")}
                </Button>
              </span>
              {chosen ? (
                <div
                  className="flex flex-col gap-2 rounded-md border border-(--cq-border) p-3"
                  data-figure-conflict-confirm
                >
                  <p className="cq-body-sm text-(--cq-text-primary)">
                    {choice.keep === null
                      ? t(
                          `Let every value for your ${title} stand, marked as conflicting?`,
                        )
                      : t(
                          `Keep ${choice.keep.valueWords} as your ${title}? The other value stays in your history as superseded.`,
                        )}
                  </p>
                  <span className="flex gap-2">
                    <Button
                      size="compact"
                      disabled={working}
                      onClick={() => void settle()}
                    >
                      {t("Confirm")}
                    </Button>
                    <Button
                      size="compact"
                      variant="quiet"
                      disabled={working}
                      onClick={() => setChoice(null)}
                    >
                      {t("Cancel")}
                    </Button>
                  </span>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {notice === null ? null : (
        <p role="status" className="cq-body-sm text-(--cq-text-secondary)">
          {t(notice)}
        </p>
      )}
    </section>
  );
}
