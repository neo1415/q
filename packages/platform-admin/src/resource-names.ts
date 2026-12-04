import type { DatabaseExecutor } from "@capital-q/database";

import type { AdminGrant } from "./access.js";

/**
 * Names only, for labelling audit rows and activity (decision 109, least
 * privilege): a console page that shows "Ada Okafor" beside an action needs
 * the name, not the person's record. Opening a record is audited; this
 * read, which gives no more than a list's name line, is not. Read-only,
 * for operators holding accounts.read (the API checks the grant).
 */

/** The most ids one call names, per kind. */
export const RESOURCE_NAME_LIMIT = 50;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export type ResourceNames = {
  readonly people: readonly { readonly id: string; readonly name: string }[];
  readonly organisations: readonly {
    readonly id: string;
    readonly name: string;
  }[];
};

const ids = (values: readonly string[]) =>
  [...new Set(values.filter((value) => UUID.test(value)))].slice(
    0,
    RESOURCE_NAME_LIMIT,
  );

export async function resourceNames(
  sql: DatabaseExecutor,
  _grant: AdminGrant,
  request: {
    readonly people: readonly string[];
    readonly organisations: readonly string[];
  },
): Promise<ResourceNames> {
  const people = ids(request.people);
  const organisations = ids(request.organisations);
  const [personRows, organisationRows] = await Promise.all([
    people.length === 0
      ? []
      : sql<{ id: string; name: string | null }[]>`
          select id, display_name as name from identity.user_profiles
           where id = any(${people}::uuid[])`,
    organisations.length === 0
      ? []
      : sql<{ id: string; name: string | null }[]>`
          select id, display_name as name from identity.organisations
           where id = any(${organisations}::uuid[])`,
  ]);
  const named = (rows: readonly { id: string; name: string | null }[]) =>
    rows.flatMap((row) =>
      row.name === null || row.name.trim().length === 0
        ? []
        : [{ id: row.id, name: row.name.trim() }],
    );
  return { people: named(personRows), organisations: named(organisationRows) };
}
