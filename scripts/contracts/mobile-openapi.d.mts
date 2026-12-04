// Types for mobile-openapi.mjs (its snapshot test imports it).

export const REPO_ROOT: string;
export const SNAPSHOT_PATH: string;
export const DEFAULT_OUT_DIR: string;
export function openApiPath(expressPath: string): string;
export function buildMobileOpenApi(
  root?: string,
): Promise<Record<string, unknown>>;
export function renderMobileOpenApi(document: Record<string, unknown>): string;
