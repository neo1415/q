import {
  QWorkReportDtoSchema,
  type QWorkReportDto,
} from "@capital-q/contracts";
import type { DatabaseExecutor } from "@capital-q/database";

/**
 * A first-stage report's next steps (mobile, 4 Dec 2026): the person's own
 * report on one lane of their own delegation, and stopping that one lane.
 * Every predicate is the resolved actor's own tenant and user, never a
 * caller-supplied id: another person's delegation reads as none. The same
 * rows and rules as q-api's Work store (its report read and its lane stop),
 * which Q's own work page goes through.
 */

export type WorkReportOwner = {
  readonly tenantId: string;
  readonly userId: string;
};

export type WorkReportStepStore = {
  readonly report: (
    owner: WorkReportOwner,
    delegationId: string,
    laneId: string,
  ) => Promise<QWorkReportDto | null>;
  readonly stopLane: (
    owner: WorkReportOwner,
    delegationId: string,
    laneId: string,
  ) => Promise<boolean>;
};

/** A lane in one of these stages is finished: nothing more runs on it. */
const TERMINAL_STAGES = ["DECLINED", "DONE", "STOPPED", "FAILED"];

type ReportRow = {
  readonly report: unknown;
  readonly report_at: Date | null;
  readonly relationship_id: string | null;
  readonly company_id: string | null;
  readonly stage: string;
};

export function createPostgresWorkReportSteps(
  sql: DatabaseExecutor,
): WorkReportStepStore {
  return {
    report: async (owner, delegationId, laneId) => {
      const rows = await sql<ReportRow[]>`
        select l.report, l.report_at, l.relationship_id, l.company_id, l.stage
          from q_runtime.delegation_lanes l
          join q_runtime.delegations d on d.id = l.delegation_id
         where l.id = ${laneId} and d.id = ${delegationId}
           and d.user_id = ${owner.userId} and d.tenant_id = ${owner.tenantId}
           and l.report is not null`;
      const row = rows[0];
      if (row === undefined || typeof row.report !== "object") return null;
      const parsed = QWorkReportDtoSchema.safeParse({
        ...(row.report as Record<string, unknown>),
        writtenAt: row.report_at?.toISOString() ?? null,
        relationshipId: row.relationship_id,
        companyId: row.company_id,
        laneOpen: !TERMINAL_STAGES.includes(row.stage),
      });
      return parsed.success ? parsed.data : null;
    },
    stopLane: async (owner, delegationId, laneId) => {
      const rows = await sql<{ id: string }[]>`
        update q_runtime.delegation_lanes l
           set stage = 'STOPPED', last_step = 'You stopped this one.', needs = null,
               updated_at = clock_timestamp()
          from q_runtime.delegations d
         where l.id = ${laneId} and l.delegation_id = ${delegationId}
           and d.id = l.delegation_id and d.status = 'ACTIVE'
           and d.user_id = ${owner.userId} and d.tenant_id = ${owner.tenantId}
           and l.stage not in ('DECLINED', 'DONE', 'STOPPED', 'FAILED')
        returning l.id`;
      return rows.length > 0;
    },
  };
}
