"use client";

import { useQueries } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useMemo } from "react";

import { api } from "@convex/_generated/api";

export type ProfitPeriod = { type: "day" | "month"; value: string };
type PlReport = FunctionReturnType<typeof api.reports.getPlReport>;

export function useProfitReport(periods: readonly ProfitPeriod[], enabled: boolean) {
  const requests = useMemo(
    () => enabled
      ? Object.fromEntries(periods.map((period) => [
          period.value, { query: api.reports.getPlReport, args: { period } },
        ]))
      : {},
    [enabled, periods],
  );
  const results = useQueries(requests);
  if (!enabled || periods.length === 0) return { report: undefined, failed: false };

  const reports = periods.map((period) => results[period.value] as PlReport | Error | undefined);
  const failed = reports.some((result) => result instanceof Error);
  if (!reports.every((result): result is PlReport => result !== undefined && !(result instanceof Error))) {
    return { report: undefined, failed };
  }

  const totals = {
    moneyIn: 0, refunds: 0, cogs: 0, deliveryIncome: 0, deliveryCost: 0, expenses: 0,
  };
  const categories = new Map<string, number>();
  for (const report of reports) {
    totals.moneyIn += report.moneyIn;
    totals.refunds += report.refunds;
    totals.cogs += report.cogs;
    totals.deliveryIncome += report.deliveryIncome;
    totals.deliveryCost += report.deliveryCost;
    totals.expenses += report.expenses;
    for (const { category, amount } of report.expensesByCategory) {
      categories.set(category, (categories.get(category) ?? 0) + amount);
    }
  }
  return {
    failed: false,
    report: {
      ...totals,
      profit: totals.moneyIn - totals.cogs - totals.deliveryCost - totals.expenses,
      expensesByCategory: Array.from(categories, ([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount),
    },
  };
}

export function nextProfitDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/** Use full months where possible and individual days at partial boundaries. */
export function profitPeriodsForRange(from: string, to: string): ProfitPeriod[] {
  const periods: ProfitPeriod[] = [];
  for (let day = from; day < to;) {
    const nextMonth = new Date(`${day.slice(0, 7)}-01T00:00:00Z`);
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    const monthEnd = nextMonth.toISOString().slice(0, 10);
    if (day.endsWith("-01") && monthEnd <= to) {
      periods.push({ type: "month", value: day.slice(0, 7) });
      day = monthEnd;
    } else {
      periods.push({ type: "day", value: day });
      day = nextProfitDay(day);
    }
  }
  return periods;
}
