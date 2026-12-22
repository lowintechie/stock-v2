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
  useShop: () => ({ currency: "USD" }),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("keeps the dashboard usable when the sales due subscription fails", () => {
  const client = new ConvexReactClient("https://example.convex.cloud");
  const overview: NonNullable<FunctionReturnType<typeof api.dashboard.getOverview>> = {
    range: "today",
    fromDay: "2026-12-22",
    toDay: "2026-12-23",
    kpis: { sales: 7200, purchases: 1300, invoices: 6, profit: 4100 },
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
  vi.spyOn(client, "watchQuery").mockImplementation((...[query]) => ({
    onUpdate: () => () => {},
    localQueryResult: () => {
      if (getFunctionName(query) === getFunctionName(api.dashboard.getSalesDue)) {
        throw new Error("Sales due timed out");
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
  const week = screen.getByRole("button", { name: "7 days" });
  fireEvent.click(week);
  expect(week.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText("Invoices")).toBeTruthy();
});
