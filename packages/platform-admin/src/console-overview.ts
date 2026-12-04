import type { DatabaseExecutor } from "@capital-q/database";

import type { AdminGrant } from "./access.js";

/**
 * The console overview's own figures (admin design 2026-11-19 §4 T1), from
 * the platform's existing tables only, read-only. Model spend counts
 * priced calls only (cost_basis PRICE_SNAPSHOT or ESTIMATED); calls with
 * no price are counted apart, never as zero cost. Days are UTC.
 */

export type ConsoleOverview = {
  /** Organisations with at least one active member. */
  readonly activeOrganisations: number;
  readonly spend: {
    /** This calendar month, UTC, as YYYY-MM. */
    readonly month: string;
    readonly pricedUsd: string;
    readonly pricedCalls: number;
    readonly unpricedCalls: number;
  };
  /** The last 14 UTC days, oldest first, every day present. */
  readonly daily: readonly {
    readonly day: string;
    readonly pricedUsd: string;
    readonly calls: number;
    readonly unpricedCalls: number;
  }[];
  /** Events not yet handed to the queue, and how long the oldest has waited. */
  readonly outbox: {
    readonly pending: number;
    readonly oldestPendingSeconds: number | null;
  };
  /** The workers' last heartbeat; null when none was ever recorded. */
  readonly workers: WorkersHeartbeat | null;
  /**
   * Decision 109 (charts): people and organisations that joined each of the
   * same 14 UTC days, oldest first, every day present. Counts only.
   */
  readonly growth: readonly {
    readonly day: string;
    readonly people: number;
    readonly organisations: number;
  }[];
};

export type HeartbeatPool = {
  readonly slots: number;
  readonly held: number;
  readonly waiting: number;
  readonly oldestHeldMs: number | null;
  readonly recycles: number;
  readonly lastRecycledAt: string | null;
};

export type WorkersHeartbeat = {
  readonly beatAt: string;
  readonly pool: HeartbeatPool | null;
  /**
   * Set when the workers' pool is not gated (direct or session mode): the
   * driver's pool size, the one thing it exposes. Its use is not measured.
   */
  readonly ungatedMaxConnections: number | null;
  readonly checkedAt: string | null;
  readonly findings: readonly string[];
  /** W1-B: the last operator alert the workers sent; null: none. */
  readonly lastAlert: { readonly subject: string; readonly at: string } | null;
};

const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : null;
const instant = (value: unknown): string | null =>
  typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? new Date(value).toISOString()
    : null;

/**
 * The stored heartbeat, re-read field by field: the row is the workers'
 * own write, but only counts, instants and finding codes leave here, and
 * a malformed pool reads as not reported rather than failing the page.
 */
export function heartbeatOf(row: {
  readonly beat_at: Date | string;
  readonly pool: unknown;
  readonly ops_check: unknown;
}): WorkersHeartbeat {
  const pool =
    typeof row.pool === "object" && row.pool !== null
      ? (row.pool as Record<string, unknown>)
      : {};
  const slots = count(pool["slots"]);
  const held = count(pool["held"]);
  const waiting = count(pool["waiting"]);
  const recycles = count(pool["recycles"]);
  const check =
    typeof row.ops_check === "object" && row.ops_check !== null
      ? (row.ops_check as Record<string, unknown>)
      : {};
  const findings = Array.isArray(check["findings"])
    ? check["findings"].filter(
        (code): code is string =>
          typeof code === "string" && /^[A-Z_]{1,40}$/u.test(code),
      )
    : [];
  return {
    beatAt: new Date(row.beat_at).toISOString(),
    ungatedMaxConnections:
      pool["gated"] === false ? count(pool["maxConnections"]) : null,
    pool:
      slots === null || held === null || waiting === null || recycles === null
        ? null
        : {
            slots,
            held,
            waiting,
            oldestHeldMs: count(pool["oldestHeldMs"]),
            recycles,
            lastRecycledAt: instant(pool["lastRecycledAt"]),
          },
    checkedAt: instant(check["checkedAt"]),
    findings: findings.slice(0, 20),
    lastAlert: lastAlertOf(check["lastAlert"]),
  };
}

/** W1-B: the last alert as the heartbeat stored it, read like any input. */
function lastAlertOf(
  value: unknown,
): { readonly subject: string; readonly at: string } | null {
  if (typeof value !== "object" || value === null) return null;
  const subject = "subject" in value ? value.subject : null;
  const at = "at" in value ? instant(value.at) : null;
  return typeof subject === "string" &&
    subject.trim().length > 0 &&
    subject.length <= 200 &&
    at !== null
    ? { subject: subject.trim(), at }
    : null;
}

export const CONSOLE_SPEND_DAYS = 14;

/** Every UTC day from `days - 1` days before `now` to `now`, as YYYY-MM-DD. */
export function lastDays(now: Date, days: number): readonly string[] {
  const out: string[] = [];
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  for (let back = days - 1; back >= 0; back -= 1) {
    out.push(new Date(today - back * 86_400_000).toISOString().slice(0, 10));
  }
  return out;
}

export async function consoleOverview(
  sql: DatabaseExecutor,
  _grant: AdminGrant,
  now: Date = new Date(),
): Promise<ConsoleOverview> {
  const days = lastDays(now, CONSOLE_SPEND_DAYS);
  const first = days[0] ?? now.toISOString().slice(0, 10);
  const month = now.toISOString().slice(0, 7);
  const [counts, spend, daily, outbox, beats, joined] = await Promise.all([
    sql<{ active: number }[]>`
      select count(*)::int as active from identity.organisations o
       where exists (select 1 from identity.organisation_memberships m
                      where m.organisation_id = o.id and m.membership_status = 'active')`,
    sql<{ priced: string; priced_calls: number; unpriced_calls: number }[]>`
      select coalesce(sum(cost_usd) filter (where cost_basis <> 'UNPRICED'), 0)::text as priced,
             (count(*) filter (where cost_basis <> 'UNPRICED'))::int as priced_calls,
             (count(*) filter (where cost_basis = 'UNPRICED'))::int as unpriced_calls
        from ai_ops.model_usage
       where occurred_at >= ${`${month}-01T00:00:00.000Z`}::timestamptz`,
    sql<
      { day: string; priced: string; calls: number; unpriced_calls: number }[]
    >`
      select to_char(occurred_at at time zone 'UTC', 'YYYY-MM-DD') as day,
             coalesce(sum(cost_usd) filter (where cost_basis <> 'UNPRICED'), 0)::text as priced,
             count(*)::int as calls,
             (count(*) filter (where cost_basis = 'UNPRICED'))::int as unpriced_calls
        from ai_ops.model_usage
       where occurred_at >= ${`${first}T00:00:00.000Z`}::timestamptz
       group by 1`,
    sql<{ pending: number; oldest: number | null }[]>`
      select count(*)::int as pending,
             extract(epoch from (${now.toISOString()}::timestamptz - min(available_at)))::int as oldest
        from events.outbox
       where published_at is null`,
    sql<{ beat_at: Date; pool: unknown; ops_check: unknown }[]>`
      select beat_at, pool, ops_check from platform_ops.service_heartbeats
       where service = 'workers'`,
    sql<{ day: string; people: number; organisations: number }[]>`
      select day, sum(people)::int as people, sum(organisations)::int as organisations
        from (
          select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as day,
                 1 as people, 0 as organisations
            from identity.user_profiles
           where created_at >= ${`${first}T00:00:00.000Z`}::timestamptz
          union all
          select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as day,
                 0 as people, 1 as organisations
            from identity.organisations
           where created_at >= ${`${first}T00:00:00.000Z`}::timestamptz
        ) joined
       group by day`,
  ]);
  const joinedByDay = new Map(joined.map((row) => [row.day, row]));
  const byDay = new Map(daily.map((row) => [row.day, row]));
  return {
    activeOrganisations: counts[0]?.active ?? 0,
    spend: {
      month,
      pricedUsd: spend[0]?.priced ?? "0",
      pricedCalls: spend[0]?.priced_calls ?? 0,
      unpricedCalls: spend[0]?.unpriced_calls ?? 0,
    },
    daily: days.map((day) => {
      const row = byDay.get(day);
      return {
        day,
        pricedUsd: row?.priced ?? "0",
        calls: row?.calls ?? 0,
        unpricedCalls: row?.unpriced_calls ?? 0,
      };
    }),
    outbox: {
      pending: outbox[0]?.pending ?? 0,
      oldestPendingSeconds:
        (outbox[0]?.pending ?? 0) === 0
          ? null
          : Math.max(0, outbox[0]?.oldest ?? 0),
    },
    workers: beats[0] === undefined ? null : heartbeatOf(beats[0]),
    growth: days.map((day) => ({
      day,
      people: joinedByDay.get(day)?.people ?? 0,
      organisations: joinedByDay.get(day)?.organisations ?? 0,
    })),
  };
}
