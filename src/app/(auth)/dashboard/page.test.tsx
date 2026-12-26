// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { getFunctionName, type FunctionReturnType } from "convex/server";
import { afterEach, expect, test, vi } from "vitest";

import { api } from "@convex/_generated/api";
import DashboardPage from "./page";

vi.mock("@/hooks/use-current-user", () => ({
  useCurrentUser: () => ({ name: "Demo" }),
}));

vi.mock("@/hooks/use-shop", () => ({
  useShop: () => ({ currency: "USD", timezone: "Asia/Phnom_Penh" }),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test("keeps the dashboard usable when the sales due subscription fails", () => {
  const client = new ConvexReactClient("https://example.convex.cloud");
  const overview: NonNullable<FunctionReturnType<typeof api.dashboard.getOverview>> = {
    range: "today",
    fromDay: "2026-12-25",
    toDay: "2026-12-26",
    kpis: { sales: 64550, purchases: 1300, invoices: 6, profit: 30559 },
    chart: { type: "day", buckets: [] },
    topProducts: [],
    otherQty: 0,
    topCustomers: [],
    stockValue: { totalValue: 1500, totalUnits: 10 },
    lowStock: [],
    recentSales: [],
  };
  vi.spyOn(console, "error").mockImplementation(() => {});
  // Mock only the transport. Convex's React subscription hook runs for real.
  const watch = vi.spyOn(client, "watchQuery").mockImplementation((...[query]) => ({
    onUpdate: () => () => {},
    localQueryResult: () => {
      if (getFunctionName(query) === getFunctionName(api.dashboard.getSalesDue)) {
        throw new Error("Sales due timed out");
      }
      if (getFunctionName(query) === getFunctionName(api.reports.getPlReport)) {
        return {
          moneyIn: 64550, refunds: 0, cogs: 21942, deliveryIncome: 5590,
          deliveryCost: 4932, expenses: 12049, expensesByCategory: [],
          profit: 30559, // older server totals omitted the delivery company cost
        };
      }
      return overview;
    },
    localQueryLogs: () => undefined,
    journal: () => undefined,
  }));

  render(
    <ConvexProvider client={client}>
      <DashboardPage />
    </ConvexProvider>,
  );

  expect(screen.getByRole("link", { name: "Sales due Unavailable" })).toBeTruthy();
  expect(screen.getByText("Invoices")).toBeTruthy();
  expect(screen.getByText("$645.50")).toBeTruthy();
  expect(screen.getByText("$256.27")).toBeTruthy();
  expect(watch.mock.calls
    .filter(([query]) => getFunctionName(query) === "reports:getPlReport")
    .map(([, args]) => args),
  ).toContainEqual({ period: { type: "day", value: "2026-12-25" } });
  const week = screen.getByRole("button", { name: "7 days" });
  fireEvent.click(week);
  expect(week.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText("Invoices")).toBeTruthy();
});

test("shows year-to-date profit even when the dashboard overview exceeds its read budget", () => {
  vi.setSystemTime(new Date("2026-03-01T18:00:00Z")); // March 2 in the shop.
  vi.spyOn(console, "error").mockImplementation(() => {});
  const client = new ConvexReactClient("https://example.convex.cloud");
  const watch = vi.spyOn(client, "watchQuery").mockImplementation((...[query]) => ({
    onUpdate: () => () => {},
    localQueryResult: () => {
      if (getFunctionName(query) === "dashboard:getOverview") throw new Error("Too many reads");
      if (getFunctionName(query) === "dashboard:getSalesDue") return 0;
      return {
        moneyIn: 1000, refunds: 0, cogs: 400, deliveryIncome: 200,
        deliveryCost: 150, expenses: 100, expensesByCategory: [],
      };
    },
    journal: () => undefined,
  }));
  render(
    <ConvexProvider client={client}>
      <DashboardPage />
    </ConvexProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "This year" }));
  expect(screen.getByText("$14.00")).toBeTruthy();
  const periods = watch.mock.calls
    .filter(([query]) => getFunctionName(query) === "reports:getPlReport")
    .map(([, args]) => (args as { period: { value: string } }).period.value);
  expect([...new Set(periods)]).toEqual(["2026-01", "2026-02", "2026-03-01", "2026-03-02"]);
});
