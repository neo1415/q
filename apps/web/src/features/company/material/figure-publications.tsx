"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type {
  FigureAudienceDto,
  OwnFigureDto,
  PublishedFigureDto,
} from "@capital-q/contracts";
import { Button } from "@capital-q/ui/button";

import { useT } from "@/features/i18n/language";
import { useQControl } from "@/features/q/control/q-control";

import {
  ownFiguresAction,
  publishedFiguresAction,
  publishFigureAction,
  withdrawFigureAction,
  type FigureAudienceOption,
} from "./figure-publications-actions";

/**
 * A8 founder publish route (owner decision 116, ADR 0083). The founder's
 * own figures, each private until they choose to show it to investors on
 * Capital Q or to one investor they have a relationship with; shown
 * labelled as stated by the company, never scored, and withdrawable. The
 * confirm binds to the exact figure shown (the server refuses it if the
 * figure changed since). Q can prepare the same card
 * (propose_publish_company_figure) for their approval on its button.
 */

type Draft = {
  readonly figure: OwnFigureDto;
  readonly mode: "PUBLISH" | "WITHDRAW";
  /** "NETWORK" or a relationship id. */
  readonly audience: string;
  /** One key per confirm: the same on a retry, so it runs once. */
  readonly key: string;
};

const titleOf = (figure: { label: string; dateWords: string }) =>
  `${figure.label}${figure.dateWords === "undated" ? "" : ` ${figure.dateWords}`}`;

function audienceWords(
  audience: FigureAudienceDto | null,
  relationships: readonly FigureAudienceOption[],
): string {
  if (audience === null) return "Private to your company";
  if (audience.scope === "network_visible") {
    return "Shown to investors on Capital Q";
  }
  const name = relationships.find(
    (one) => one.relationshipId === audience.relationshipId,
  )?.name;
  return name === undefined ? "Shown to one investor" : `Shown to ${name}`;
}

export function FigurePublishing({
  companyId,
}: {
  readonly companyId: string;
}) {
  const t = useT();
  const sectionRef = useRef<HTMLElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const [figures, setFigures] = useState<readonly OwnFigureDto[]>([]);
  const [relationships, setRelationships] = useState<
    readonly FigureAudienceOption[]
  >([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await ownFiguresAction(companyId);
    if (!result.ok) return;
    setFigures(result.value.figures);
    setRelationships(result.value.relationships);
  }, [companyId]);

  useEffect(() => {
    let live = true;
    ownFiguresAction(companyId)
      .then((result) => {
        if (!live || !result.ok) return;
        setFigures(result.value.figures);
        setRelationships(result.value.relationships);
      })
      .catch(() => {
        // Nothing to share when they cannot be read; the page still renders.
      });
    return () => {
      live = false;
    };
  }, [companyId]);

  useQControl({
    id: "section.figure-publishing",
    kind: "SECTION",
    ref: sectionRef,
  });
  useQControl({
    id: "list.figure-publishing",
    kind: "LIST",
    ref: listRef,
    count: figures.length,
  });

  const confirm = useCallback(async () => {
    if (draft === null) return;
    setWorking(true);
    setNotice(null);
    const { figure } = draft;
    const result =
      draft.mode === "WITHDRAW"
        ? await withdrawFigureAction(
            companyId,
            { claimId: figure.claimId },
            draft.key,
          )
        : await publishFigureAction(
            companyId,
            {
              claimId: figure.claimId,
              revisionId: figure.revisionId,
              value: figure.value,
              asOf: figure.asOf,
              audience:
                draft.audience === "NETWORK"
                  ? { scope: "network_visible" }
                  : {
                      scope: "relationship_shared",
                      relationshipId: draft.audience,
                    },
            },
            draft.key,
          );
    setWorking(false);
    setNotice(
      result.ok
        ? draft.mode === "WITHDRAW"
          ? "Done. That figure is private to your company again."
          : "Done. Investors see that figure labelled as stated by your company."
        : result.message,
    );
    setDraft(null);
    await load();
  }, [companyId, draft, load]);

  if (figures.length === 0 && notice === null) return null;

  return (
    <section
      ref={sectionRef}
      className="flex flex-col gap-4 rounded-lg border border-(--cq-border) p-4"
      aria-label={t("Share figures with investors")}
      data-figure-publishing
    >
      <div className="flex flex-col gap-1">
        <h3 className="cq-title-sm text-(--cq-text-primary)">
          {t("Share figures with investors")}
        </h3>
        <p className="cq-body-sm text-(--cq-text-secondary)">
          {t(
            "Your figures are private until you share one. Investors see a shared figure labelled as stated by your company; it is never used to score or rank you. You can withdraw it at any time.",
          )}
        </p>
      </div>
      <ul ref={listRef} className="flex flex-col gap-3">
        {figures.map((figure) => {
          const open = draft?.figure.claimId === figure.claimId ? draft : null;
          return (
            <li
              key={figure.claimId}
              className="flex flex-col gap-2 rounded-md border border-(--cq-border-subtle) p-3"
              data-figure-publication={figure.claimId}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="cq-body text-(--cq-text-primary)">
                  <span className="font-medium">{figure.valueWords}</span>{" "}
                  <span className="text-(--cq-text-secondary)">
                    {t(titleOf(figure))}
                  </span>
                </p>
                <p className="cq-caption text-(--cq-text-secondary)">
                  {t(audienceWords(figure.publishedTo, relationships))}
                </p>
              </div>
              {figure.publishedTo === null && figure.refusal !== null ? (
                <p className="cq-caption text-(--cq-text-tertiary)">
                  {t(figure.refusal)}
                </p>
              ) : null}
              {open === null ? (
                <span className="flex gap-2">
                  {figure.publishedTo === null ? (
                    <Button
                      size="compact"
                      variant="secondary"
                      disabled={working || figure.refusal !== null}
                      onClick={() =>
                        setDraft({
                          figure,
                          mode: "PUBLISH",
                          audience: "NETWORK",
                          key: `publish-${crypto.randomUUID()}`,
                        })
                      }
                    >
                      {t("Share with investors")}
                    </Button>
                  ) : (
                    <Button
                      size="compact"
                      variant="quiet"
                      disabled={working}
                      onClick={() =>
                        setDraft({
                          figure,
                          mode: "WITHDRAW",
                          audience: "NETWORK",
                          key: `withdraw-${crypto.randomUUID()}`,
                        })
                      }
                    >
                      {t("Stop sharing")}
                    </Button>
                  )}
                </span>
              ) : (
                <div
                  className="flex flex-col gap-2 rounded-md border border-(--cq-border) p-3"
                  data-figure-publication-confirm
                >
                  {open.mode === "PUBLISH" ? (
                    <label className="cq-body-sm flex flex-col gap-1 text-(--cq-text-primary)">
                      {t("Who sees it")}
                      <select
                        className="min-h-11 rounded-md border border-(--cq-border) bg-(--cq-surface) px-2 text-(--cq-text-primary)"
                        value={open.audience}
                        disabled={working}
                        onChange={(event) =>
                          setDraft({
                            ...open,
                            audience: event.target.value,
                            key: `publish-${crypto.randomUUID()}`,
                          })
                        }
                      >
                        <option value="NETWORK">
                          {t("Investors on Capital Q who can see your company")}
                        </option>
                        {relationships.map((one) => (
                          <option
                            key={one.relationshipId}
                            value={one.relationshipId}
                          >
                            {t(`Only ${one.name}`)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  <p className="cq-body-sm text-(--cq-text-primary)">
                    {open.mode === "WITHDRAW"
                      ? t(
                          `Stop showing ${figure.valueWords} as your ${titleOf(figure)}? It becomes private to your company again; what investors already saw can't be recalled.`,
                        )
                      : t(
                          `Share ${figure.valueWords} as your ${titleOf(figure)}, labelled as stated by your company? It is never used to score or rank you.`,
                        )}
                  </p>
                  <span className="flex gap-2">
                    <Button
                      size="compact"
                      disabled={working}
                      onClick={() => void confirm()}
                    >
                      {t("Confirm")}
                    </Button>
                    <Button
                      size="compact"
                      variant="quiet"
                      disabled={working}
                      onClick={() => setDraft(null)}
                    >
                      {t("Cancel")}
                    </Button>
                  </span>
                </div>
              )}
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

/**
 * What an investor sees: the figures the company chose to show them, each
 * labelled company-stated (the company's own statement, not verified by
 * Capital Q) and never part of any score. Nothing renders when there are
 * none or they cannot be read.
 */
export function PublishedFigures({
  companyId,
}: {
  readonly companyId: string;
}) {
  const t = useT();
  const sectionRef = useRef<HTMLElement | null>(null);
  const [figures, setFigures] = useState<readonly PublishedFigureDto[]>([]);

  useEffect(() => {
    let live = true;
    publishedFiguresAction(companyId)
      .then((result) => {
        if (live && result.ok) setFigures(result.value);
      })
      .catch(() => {
        // Unknown stays unknown: no figures shown, never a zero.
      });
    return () => {
      live = false;
    };
  }, [companyId]);

  useQControl({
    id: "section.published-figures",
    kind: "SECTION",
    ref: sectionRef,
  });

  if (figures.length === 0) return null;

  return (
    <section
      ref={sectionRef}
      className="flex flex-col gap-3"
      aria-label={t("Figures the company shared")}
      data-published-figures
    >
      <div className="flex flex-col gap-1">
        <h3 className="cq-title-sm text-(--cq-text-primary)">
          {t("Figures the company shared")}
        </h3>
        <p className="cq-body-sm text-(--cq-text-secondary)">
          {t(
            "Company-stated: the company's own figures, not verified by Capital Q and never part of any score.",
          )}
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {figures.map((figure) => (
          <li
            key={figure.claimId}
            className="flex flex-col gap-1 rounded-md border border-(--cq-border-subtle) p-3"
            data-published-figure={figure.claimId}
          >
            <p className="cq-title-sm text-(--cq-text-primary)">
              {figure.valueWords}
            </p>
            <p className="cq-body-sm text-(--cq-text-secondary)">
              {t(titleOf(figure))}
            </p>
            <p className="cq-caption text-(--cq-text-tertiary)">
              {t("Company-stated")}
              {figure.audience === "RELATIONSHIP"
                ? ` · ${t("Shared with you only")}`
                : ""}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
