import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  buildMobileOpenApi,
  openApiPath,
  renderMobileOpenApi,
  SNAPSHOT_PATH,
} from "../../../scripts/contracts/mobile-openapi.mjs";

/**
 * Mobile groundwork (2026-12-04; Flutter feasibility audit gap 4): the
 * committed OpenAPI snapshot is exactly what the contracts generate now. A
 * contract change that alters the mobile surface fails here until the
 * snapshot is regenerated on purpose:
 *
 *   node scripts/contracts/mobile-openapi.mjs --snapshot
 */

type Operation = {
  readonly security?: unknown;
  readonly responses: Record<
    string,
    { readonly content?: Record<string, Record<string, unknown>> }
  >;
};
type Document = {
  readonly openapi: string;
  readonly paths: Record<string, Record<string, unknown>>;
  readonly components: { readonly schemas: Record<string, unknown> };
};

const METHODS = new Set(["get", "post", "put", "patch", "delete"]);

function operations(document: Document): [string, string, Operation][] {
  return Object.entries(document.paths).flatMap(([path, item]) =>
    Object.entries(item)
      .filter(([method]) => METHODS.has(method))
      .map(([method, op]): [string, string, Operation] => [
        path,
        method,
        op as Operation,
      ]),
  );
}

describe("the mobile OpenAPI document", () => {
  it("matches the committed snapshot (regenerate with --snapshot)", async () => {
    const generated = renderMobileOpenApi(await buildMobileOpenApi());
    expect(generated).toBe(readFileSync(SNAPSHOT_PATH, "utf8"));
  });

  it("resolves every reference, secures every operation and answers problems", async () => {
    const document = (await buildMobileOpenApi()) as unknown as Document;
    expect(document.openapi).toBe("3.1.0");
    const text = JSON.stringify(document);
    const refs = new Set(
      [...text.matchAll(/"\$ref":"([^"]+)"/gu)].map((match) => match[1]),
    );
    expect(refs.size).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(ref, ref).toMatch(/^#\/components\/schemas\/[A-Za-z0-9]+$/u);
      const id = (ref ?? "").replace("#/components/schemas/", "");
      expect(document.components.schemas[id], ref).toBeDefined();
    }
    for (const [path, method, op] of operations(document)) {
      expect(op.security, `${method} ${path}`).toEqual([{ bearerAuth: [] }]);
      expect(
        op.responses["default"]?.content?.["application/problem+json"],
        `${method} ${path}`,
      ).toBeDefined();
    }
  });

  it("covers the mobile surface, with the event stream described as SSE", async () => {
    const document = (await buildMobileOpenApi()) as unknown as Document;
    const keys = operations(document).map(
      ([path, method]) => `${method} ${path}`,
    );
    for (const key of [
      "post /v1/q/runs",
      "get /v1/q/runs/{runId}/events",
      "post /v1/q/navigation/choose",
      "post /v1/q/ui-act-receipts",
      "post /v1/q/voice/speech",
      "get /v1/discovery/companies",
      "get /v1/companies/{companyId}/profile",
      "get /v1/network/relationships",
      "post /v1/network/companies/{companyId}/express-interest",
      "post /v1/push/devices",
      "delete /v1/push/devices/{deviceId}",
    ]) {
      expect(keys).toContain(key);
    }
    const events = document.paths["/v1/q/runs/{runId}/events"]?.["get"] as
      Operation | undefined;
    expect(
      events?.responses["200"]?.content?.["text/event-stream"]?.[
        "x-sse-event-data"
      ],
    ).toEqual({ $ref: "#/components/schemas/QStreamEvent" });
  });

  it("templates express paths", () => {
    expect(openApiPath("/v1/q-cards/:subjectType/:subjectId")).toBe(
      "/v1/q-cards/{subjectType}/{subjectId}",
    );
  });
});
