/**
 * Live D5 (2026-11-13): a founder who had already applied opened the
 * gateway again and got a fresh form, learning of the 180-day rule only at
 * Submit. Their own sent application here, within the server's window, is
 * found on entry instead: the API answers it with the form's prefill
 * (`GET /v1/gateq/public/:publicId/me`, mobile page loaders item 15).
 */
export type AppliedHere = {
  readonly fund: string;
  readonly sentAt: string;
};

/** "13 November 2026", the same calendar as the founder's list. */
export function appliedOnWords(sentAt: string): string {
  return new Date(sentAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
