// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { QPageManifestSchema } from "@capital-q/contracts";

import { feedSection } from "../src/features/discover/feed-section";
import { FeedUnavailable } from "../src/features/discover/feed-unavailable";
import {
  currentManifest,
  registerQSection,
  resetManifest,
} from "../src/features/q/manifest";
import { loadWire } from "../src/features/q/wire";

/**
 * Live 2026-12-05: Discover passed `total={slate?.items.length ?? 0}`, so a
 * failed or missing slate reached Q as "0 companies". A slate that was not
 * read is unknown end to end: the section, the manifest Q reads, and the
 * page (an error with a retry, never an empty feed). A slate read with no
 * items stays an empty feed.
 */

const COMPANY = "00000000-0000-4000-8000-000000000001";

beforeAll(async () => {
  await loadWire();
});

afterEach(() => {
  cleanup();
  resetManifest();
  document.body.innerHTML = "";
});

describe("the Discover feed section", () => {
  it("a slate that was not read is unknown, never zero", () => {
    const section = feedSection(null);
    expect(section.total).toBeNull();
    expect(section.refs).toEqual([]);
    expect(section.label).not.toMatch(/\b0\b/u);
  });

  it("a slate read with no items is an empty feed, as before", () => {
    expect(feedSection({ items: [] })).toEqual({
      refs: [],
      total: 0,
      label: "0 companies",
    });
  });

  it("a slate read with items counts them", () => {
    const section = feedSection({ items: [{ companyId: COMPANY }] });
    expect(section.total).toBe(1);
    expect(section.refs).toEqual([{ kind: "COMPANY", id: COMPANY }]);
  });
});

describe("what Q's manifest says of the feed", () => {
  it("an unread slate is sent without a total (unknown), and parses", () => {
    const section = feedSection(null);
    registerQSection({
      id: "feed",
      kind: "COMPANY_FEED",
      refs: section.refs,
      total: section.total,
    });
    const manifest = currentManifest();
    expect(QPageManifestSchema.safeParse(manifest).success).toBe(true);
    const feed = manifest?.sections.find((entry) => entry.id === "feed");
    expect(feed).toBeDefined();
    expect(feed && "total" in feed).toBe(false);
  });

  it("an empty slate is still sent as total 0", () => {
    const section = feedSection({ items: [] });
    registerQSection({
      id: "feed",
      kind: "COMPANY_FEED",
      refs: section.refs,
      total: section.total,
    });
    const feed = currentManifest()?.sections.find(
      (entry) => entry.id === "feed",
    );
    expect(feed?.total).toBe(0);
  });
});

describe("the page when the feed could not be loaded", () => {
  it("says so as an error with a retry, which Q reads as an ERROR notice", () => {
    render(<FeedUnavailable translate={(english) => english} />);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText("Your feed couldn't be loaded.")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Try again" }).getAttribute("href"),
    ).toBe("/discover");
    expect(screen.queryByText(/no companies/iu)).toBeNull();
    registerQSection({
      id: "feed",
      kind: "COMPANY_FEED",
      refs: [],
      total: null,
    });
    expect(currentManifest()?.notices).toEqual([{ kind: "ERROR" }]);
  });
});
