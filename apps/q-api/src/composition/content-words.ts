/** Every string in a document's content, in order: the deck's words. */
export const contentWords = (value: unknown, out: string[] = []): string[] => {
  if (typeof value === "string") {
    if (value.length > 1 && !/^https?:\/\//.test(value)) out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) contentWords(item, out);
  } else if (value !== null && typeof value === "object") {
    for (const item of Object.values(value)) contentWords(item, out);
  }
  return out;
};
