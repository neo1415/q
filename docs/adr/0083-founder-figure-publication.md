# ADR 0083: A founder publishes a company figure to investors (company-stated, never scored)

- Status: Accepted (owner decision 116, 7 Dec 2026). Code on branch `a8-publish-figures`; the migration is not applied to the hosted database by this change.
- Amends: ADR 0081 (a founder's own figure without a card) for figures leaving the company; the A8 figure claims (`company.figure.record`, `company.figure.settle`). Uses ADR 0043 (consequences never delegated to Q) and ADR 0082 (`cq_app`).
- Migration: `supabase/migrations/20261231600700_evidence_company_figure_publication.sql`.

## Context

A founder's figures (told to Q, kept from a deck or spreadsheet, or taken from a public page) are their company's claims, `founder_private`. Investors could not see any of them unless a seed had written them `network_visible` directly. Owner decision 116 approves a route by which the founder chooses to show a figure to investors, and asks that:

- the approval binds to the exact figure and audience;
- a figure in contradiction is not shown;
- cash, burn and runway are never shown together;
- an investor sees it labelled company-stated, and it is never scored.

## Decision

1. **One app action each: `company.figure.publish` and `company.figure.withdraw`.**
   - Both are `CONSEQUENTIAL`. Publish carries the new consequence `DISCLOSURE`, which is already in the q-api card-only set: it is confirmed by the card's button, never by a spoken yes, and never taken by Q alone under a standing instruction.
   - Each carries an Idempotency-Key.
   - The approval binds to `{claimId, revisionId, value, asOf, audience}`. If the figure moved since, nothing is written (409 `VERSION_CONFLICT`).
   - The audience is `network_visible`, or `relationship_shared` bound to one relationship of the company (`evidence.claims.shared_relationship_id`).
   - Q's tools (`propose_publish_company_figure`, `propose_withdraw_company_figure_publication`) only prepare the card.
2. **Only the audience changes, through a revision.**
   - Publishing or withdrawing writes a new `evidence.claim_revisions` row. The row copies the content unchanged and records `visibility_scope`, `shared_relationship_id` and `company_published`, so the history keeps every publication.
   - Withdrawal is a new revision back to `founder_private`.
   - The trigger `claims_publication_through_revision` enforces all of this in the database:
     - A claim is never created published.
     - A published audience changes only with a new revision that records it.
     - Only a CURRENT `USER_CLAIM` private figure is published.
     - A relationship must be the company's own.
   - Any content revision of a published claim (value, date, truth, evidence) withdraws it in the same revision. The founder publishes the new value afresh. A lifecycle-only settle does not withdraw, but investors read CURRENT only.
3. **Refusals, in plain words.**
   - A figure that is CONTRADICTORY, or that has another value open for the same series and date: "settle first". Publishing one side would choose a number for the investor.
   - A figure that would let one audience see two of cash, burn and runway. Any two give the third: the Context Firewall's combination rule. A network figure counts against every relationship as well.
4. **Company-stated, never scored.**
   - `evidence.claims.company_published` marks such rows.
   - The investability reader excludes them in SQL (`and not company_published`). Unicorn potential and fit read through the same reader.
   - Investors read them through `GET /v1/companies/:companyId/published-figures`. That route authorizes first: they are an investor, Disclosure lets them view the company, and the relationship is resolved from their own membership. Each figure is labelled `COMPANY_STATED`.
   - Published figures do also reach existing display reads of `network_visible` claims (Q's company sections). That is display, not scoring.
5. **RLS for `cq_app`** (server-only table; no browser grant):
   - The owner organisation reads its company's claims.
   - An investor reads a CURRENT published figure: network-wide for a company they can see, and `relationship_shared` only as the investor side of that very relationship.
   - Both checks also require an active membership, so a revoked member reads nothing.
   - Three SECURITY DEFINER helpers were reviewed and listed in the schema guard: `cq_active_member`, `cq_owns_company` and `cq_reads_published_figure`.
6. **One revenue series (decision 116, item 2).**
   - A spreadsheet's monthly revenue is now recorded under `financial.revenue`, the deck's "Revenue" key, so different values for one month link as CONTRADICTS.
   - Rows recorded earlier under `financial.monthly_revenue` are read as the same series (`figureSeriesKey`) for clashes, contradictions and publication. They are never rewritten.
   - Charts keep reading both keys as before.
7. **A figure the founder changed before keeping it (decision 116, item 3)** is their own `USER_CLAIM` / `SELF_REPORTED` claim, with a statement as its evidence. The original cell is named on the source only as context, never as a locator.

## Consequences

- Seeded `network_visible` figures stay as they are, not company-published. The founder's list does not offer them to withdraw.
- Withdrawal cannot recall what an investor already saw; the card says so.
- The migration must be applied before the API that selects the new columns is deployed.
