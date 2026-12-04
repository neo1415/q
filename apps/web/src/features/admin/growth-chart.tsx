"use client";

import { useId, useState } from "react";

import { useT } from "@/features/i18n/language";

import { dayLabel, niceMax } from "./spend-words";

export type GrowthDay = {
  readonly day: string;
  readonly people: number;
  readonly organisations: number;
};

const SERIES = [
  { key: "people", label: "People", noun: "people" },
  { key: "organisations", label: "Organisations", noun: "organisations" },
] as const;
type SeriesKey = (typeof SERIES)[number]["key"];

/**
 * Who joined Capital Q per day, the last 14 UTC days (decision 109: charts
 * in the console). Two series are two views of one chart, switched by a
 * labelled control, so each view keeps one hue and needs no legend (the
 * spend chart's rules: thin bars on the baseline, a recessive grid, a
 * tooltip on hover and focus, the same figures as a table). Counts only.
 */
export function GrowthChart({ days }: { readonly days: readonly GrowthDay[] }) {
  const t = useT();
  const id = useId();
  const [series, setSeries] = useState<SeriesKey>("people");
  const [active, setActive] = useState<number | null>(null);
  const meta = SERIES.find((entry) => entry.key === series) ?? SERIES[0];
  const values = days.map((day) => day[series]);
  const top = Math.max(1, niceMax(Math.max(0, ...values)));
  const total = values.reduce((sum, value) => sum + value, 0);
  const width = 560;
  const height = 180;
  const left = 36;
  const bottom = 22;
  const plotW = width - left - 4;
  const plotH = height - bottom - 8;
  const slot = plotW / Math.max(1, days.length);
  const bar = Math.max(4, Math.min(slot - 2, slot * 0.62));
  const shown = active === null ? undefined : days[active];
  return (
    <figure className="m-0 flex flex-col gap-2" data-growth-chart>
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-col">
          <span className="cq-body-sm font-medium text-(--cq-text-primary)">
            {t(`New ${meta.noun} per day, last 14 days`)}
          </span>
          <span className="cq-caption text-(--cq-text-secondary) tabular-nums">
            {t(`${total.toLocaleString("en-GB")} in all`)}
          </span>
        </span>
        <span
          role="radiogroup"
          aria-label={t("Show")}
          className="inline-flex rounded-(--cq-radius-md) border border-(--cq-border-subtle) p-0.5"
        >
          {SERIES.map((entry) => {
            const on = entry.key === series;
            return (
              <button
                key={entry.key}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  setSeries(entry.key);
                  setActive(null);
                }}
                className={`min-h-11 rounded-(--cq-radius-sm) px-3 cq-label lg:min-h-8 ${
                  on
                    ? "bg-(--cq-surface-strong) font-medium text-(--cq-text-primary)"
                    : "text-(--cq-text-secondary) hover:text-(--cq-text-primary)"
                }`}
                data-growth-series={entry.key}
              >
                {t(entry.label)}
              </button>
            );
          })}
        </span>
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${String(width)} ${String(height)}`}
          className="block h-auto w-full"
          role="group"
          aria-labelledby={`${id}-summary`}
        >
          <title id={`${id}-summary`}>
            {t(
              `New ${meta.noun} per day for the last 14 days, ${String(total)} in all. The table below lists each day.`,
            )}
          </title>
          {[0, 0.5, 1].map((fraction) => {
            const y = 8 + plotH - fraction * plotH;
            const tick = top * fraction;
            return (
              <g key={fraction}>
                <line
                  x1={left}
                  x2={width - 4}
                  y1={y}
                  y2={y}
                  stroke="var(--cq-border-subtle)"
                  strokeWidth={1}
                />
                {Number.isInteger(tick) ? (
                  <text
                    x={left - 6}
                    y={y + 4}
                    textAnchor="end"
                    fontSize={11}
                    fill="var(--cq-text-tertiary)"
                  >
                    {tick.toLocaleString("en-GB")}
                  </text>
                ) : null}
              </g>
            );
          })}
          {days.map((day, index) => {
            const value = values[index] ?? 0;
            const h = value <= 0 ? 0 : Math.max(2, (value / top) * plotH);
            const x = left + index * slot + (slot - bar) / 2;
            const y = 8 + plotH - h;
            const r = Math.min(4, bar / 2, h);
            return (
              <g key={day.day}>
                {h === 0 ? null : (
                  <path
                    d={`M${String(x)},${String(y + h)} V${String(y + r)} Q${String(x)},${String(y)} ${String(x + r)},${String(y)} H${String(x + bar - r)} Q${String(x + bar)},${String(y)} ${String(x + bar)},${String(y + r)} V${String(y + h)} Z`}
                    fill="var(--cq-accent)"
                    opacity={active === null || active === index ? 1 : 0.55}
                  />
                )}
                <rect
                  x={left + index * slot}
                  y={8}
                  width={slot}
                  height={plotH}
                  fill="transparent"
                  tabIndex={0}
                  role="button"
                  aria-label={t(
                    `${dayLabel(day.day)}: ${String(value)} new ${meta.noun}`,
                  )}
                  onMouseEnter={() => {
                    setActive(index);
                  }}
                  onMouseLeave={() => {
                    setActive(null);
                  }}
                  onFocus={() => {
                    setActive(index);
                  }}
                  onBlur={() => {
                    setActive(null);
                  }}
                />
                {(days.length - 1 - index) % 2 === 0 ? (
                  <text
                    x={left + index * slot + slot / 2}
                    y={height - 6}
                    textAnchor="middle"
                    fontSize={11}
                    fill="var(--cq-text-tertiary)"
                  >
                    {dayLabel(day.day)}
                  </text>
                ) : null}
              </g>
            );
          })}
          <line
            x1={left}
            x2={width - 4}
            y1={8 + plotH}
            y2={8 + plotH}
            stroke="var(--cq-border)"
            strokeWidth={1}
          />
        </svg>
        {shown === undefined || active === null ? null : (
          <div
            role="status"
            className="pointer-events-none absolute top-0 rounded-(--cq-radius-md) border border-(--cq-border-subtle) bg-(--cq-surface-raised) px-2.5 py-1.5 cq-caption text-(--cq-text-primary) shadow-sm"
            style={{
              left: `${String(Math.min(78, Math.max(0, ((left + active * slot) / width) * 100)))}%`,
            }}
            data-growth-tooltip
          >
            <span className="block font-medium">{dayLabel(shown.day)}</span>
            <span className="block tabular-nums">
              {t(
                `${String(shown.people)} people · ${String(shown.organisations)} organisations`,
              )}
            </span>
          </div>
        )}
      </div>
      <details className="cq-caption text-(--cq-text-secondary)">
        <summary className="cursor-pointer">{t("Show as a table")}</summary>
        <table className="mt-2 w-full tabular-nums">
          <thead>
            <tr>
              <th scope="col" className="py-1 text-start font-medium">
                {t("Day")}
              </th>
              <th scope="col" className="py-1 text-end font-medium">
                {t("People")}
              </th>
              <th scope="col" className="py-1 text-end font-medium">
                {t("Organisations")}
              </th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.day}>
                <td className="py-0.5">{dayLabel(day.day)}</td>
                <td className="py-0.5 text-end">{day.people}</td>
                <td className="py-0.5 text-end">{day.organisations}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
