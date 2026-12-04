import { describe, expect, it } from "vitest";

import {
  PersonProfileVersionConflictError,
  type PersonProfile,
  type PersonProfileStore,
} from "@capital-q/security";

import { PERSON_ACTIONS } from "../src/index.js";

/**
 * Page loaders item 5: the sign-up name is copied onto the profile once,
 * by the API, only when the profile has no name; never overwritten.
 */

const USER = "b0000000-0000-4000-8000-000000000001";

const action = PERSON_ACTIONS.find(
  (one) => one.name === "person.name.adopt_signup",
);

function store(initial: string | null, conflictOnce = false) {
  let profile = {
    userId: USER,
    displayName: initial,
    headline: null,
    version: 1,
    updatedAt: "2026-12-05T09:00:00.000Z",
  } as unknown as PersonProfile;
  let conflict = conflictOnce;
  const writes: string[] = [];
  const people: PersonProfileStore = {
    read: () => Promise.resolve(profile),
    update: (input) => {
      if (conflict) {
        conflict = false;
        // Someone else's write landed first: their name stands.
        profile = { ...profile, displayName: "Set Elsewhere", version: 2 };
        return Promise.reject(new PersonProfileVersionConflictError(2));
      }
      writes.push(input.changes.displayName ?? "");
      profile = {
        ...profile,
        displayName: input.changes.displayName ?? null,
        version: profile.version + 1,
      };
      return Promise.resolve(profile);
    },
  };
  return { people, writes };
}

const run = (people: PersonProfileStore, displayName: string) =>
  action?.run(
    { people },
    { person: { userId: USER }, correlationId: "c" } as never,
    { input: { displayName } },
  ) as Promise<{ profile: PersonProfile; adopted: boolean }>;

describe("person.name.adopt_signup", () => {
  it("is a person-scoped POST route with its own path", () => {
    expect(action?.http.method).toBe("POST");
    expect(action?.http.path).toBe("/v1/me/signup-name");
  });

  it("fills an empty profile name once; a repeat changes nothing", async () => {
    const { people, writes } = store(null);
    const first = await run(people, "Ada Lovelace");
    expect(first.adopted).toBe(true);
    expect(first.profile.displayName).toBe("Ada Lovelace");
    const again = await run(people, "Ada Lovelace");
    expect(again.adopted).toBe(false);
    expect(writes).toEqual(["Ada Lovelace"]);
  });

  it("NEGATIVE: never overwrites a name the person has", async () => {
    const { people, writes } = store("Ada King");
    const out = await run(people, "Ada Lovelace");
    expect(out).toMatchObject({
      adopted: false,
      profile: { displayName: "Ada King" },
    });
    expect(writes).toEqual([]);
  });

  it("loses a race quietly: the other write's name stands", async () => {
    const { people, writes } = store(null, true);
    const out = await run(people, "Ada Lovelace");
    expect(out).toMatchObject({
      adopted: false,
      profile: { displayName: "Set Elsewhere" },
    });
    expect(writes).toEqual([]);
  });
});
