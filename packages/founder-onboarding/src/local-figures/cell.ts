/**
 * A8: the A1 address of a figure read from a spreadsheet window, so the
 * founder's confirmed claim can say exactly which cell it came from.
 *
 * The worker's sheet reader emits a dense grid over the window's used
 * columns, so a grid column maps straight to a sheet column. Rows with no
 * value at all are left out of the grid, so a grid row maps to a sheet row
 * only when the window has none missing (its range spans exactly as many
 * rows as the grid holds). Otherwise the cell is unknown, never guessed.
 */

export type SheetOrigin = {
  /** 1-based sheet column of the grid's first column. */
  readonly column: number;
  /** 1-based sheet row of the grid's first row. */
  readonly row: number;
};

const RANGE = /^([A-Z]{1,3})([1-9]\d{0,6}):([A-Z]{1,3})([1-9]\d{0,6})$/u;

function columnNumber(letters: string): number {
  let n = 0;
  for (const letter of letters) n = n * 26 + (letter.charCodeAt(0) - 64);
  return n;
}

function columnLetters(column: number): string {
  let n = column;
  let out = "";
  while (n > 0) {
    const rest = (n - 1) % 26;
    out = String.fromCharCode(65 + rest) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/** Where a window's grid starts on its sheet; null when rows were skipped. */
export function sheetOrigin(
  range: string | undefined,
  gridRows: number,
): SheetOrigin | null {
  if (range === undefined) return null;
  const parts = RANGE.exec(range);
  if (parts === null) return null;
  const [, firstColumn = "", firstRow = "", , lastRow = ""] = parts;
  const first = Number(firstRow);
  if (Number(lastRow) - first + 1 !== gridRows) return null;
  return { column: columnNumber(firstColumn), row: first };
}

/** "D7" for the 1-based grid row and column, from the window's origin. */
export function a1Cell(
  origin: SheetOrigin,
  row: number,
  column: number,
): string {
  return `${columnLetters(origin.column + column - 1)}${String(origin.row + row - 1)}`;
}
