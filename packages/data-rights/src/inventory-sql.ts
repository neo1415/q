import type { DatabaseExecutor } from "@capital-q/database";

/**
 * The SQL building blocks of the personal-data inventory (inventory.ts):
 * every predicate binds the person's id and email as parameters, never as
 * text, and carries the same condition as readable text for documents and
 * tests.
 */

/** Whose rows: the person's profile id and sign-in email (lower case). */
export type ErasurePerson = {
  readonly userId: string;
  readonly email: string;
};

const _fragmentShape = (sql: DatabaseExecutor) => sql`select 1`;
/** A composable piece of a statement (postgres.js fragment). */
export type SqlFragment = ReturnType<typeof _fragmentShape>;

export type SqlPiece = {
  /** The condition or expression in words of SQL, for documents and tests. */
  readonly text: string;
  readonly build: (sql: DatabaseExecutor, person: ErasurePerson) => SqlFragment;
};

export const q = (text: string, build: SqlPiece["build"]): SqlPiece => ({
  text,
  build,
});

/** A syntactically valid, undeliverable address (RFC 2606 .invalid). */
export function formerEmail(sql: DatabaseExecutor): SqlFragment {
  return sql`'former-user-' || left(md5(gen_random_uuid()::text), 12) || '@deleted.invalid'`;
}

export const COLUMN = /^[a-z_][a-z0-9_]*$/u;

export function by(...columns: readonly string[]): SqlPiece {
  for (const column of columns) {
    if (!COLUMN.test(column)) throw new Error(`bad column name: ${column}`);
  }
  return q(
    columns.length === 1
      ? `${columns[0]} = $1`
      : `(${columns.map((c) => `${c} = $1`).join(" or ")})`,
    (sql, p) => {
      const [first, ...rest] = columns.map(
        (column) => sql`${sql(column)} = ${p.userId}`,
      );
      if (first === undefined) return sql`false`;
      return sql`(${rest.reduce((all, one) => sql`${all} or ${one}`, first)})`;
    },
  );
}
