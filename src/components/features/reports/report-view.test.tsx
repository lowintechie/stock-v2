// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { afterEach, expect, test, vi } from "vitest";

import { downloadCsv } from "@/lib/utils";
import { ReportView } from "./report-view";

vi.mock("@/hooks/use-current-user", () => ({
  useCurrentUser: () => ({ name: "Demo" }),
}));

vi.mock("@/hooks/use-shop", () => ({
  useShop: () => ({ currency: "USD" }),
}));

vi.mock("@/lib/utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/utils")>()),
  downloadCsv: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

test("shows delivery profit and exports a valid CSV with an older backend", async () => {
  const client = new ConvexReactClient("https://example.convex.cloud");
  const totals = { moneyIn: 1000, refunds: 0, cogs: 400, expenses: 150, profit: 450 };
  vi.spyOn(client, "watchQuery").mockReturnValue({
    onUpdate: () => () => {},
    localQueryResult: () => ({
      ...totals,
      deliveryIncome: 200,
      deliveryCost: 150,
      expensesByCategory: [],
    }),
    journal: () => undefined,
  });
  vi.spyOn(client, "query").mockResolvedValue({
    rows: [{ day: "2026-04-01", ...totals }],
  });

  render(
    <ConvexProvider client={client}>
      <ReportView reportType="pl" />
    </ConvexProvider>,
  );

  expect(screen.getByText("Delivery profit")).toBeTruthy();
  expect(screen.getByText("$0.50")).toBeTruthy();
  expect(screen.getByText("$3.00")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /export csv/i }));
  await waitFor(() => {
    expect(downloadCsv).toHaveBeenCalledWith(expect.any(String), [
      ["Day", "Money in after refunds", "Refunds", "Items cost", "Other spends", "Profit"],
      ["2026-04-01", "10.00", "0.00", "4.00", "1.50", "4.50"],
    ]);
  });
});

test("loads and exports a year as twelve monthly reports", async () => {
  const client = new ConvexReactClient("https://example.convex.cloud");
  const watch = vi.spyOn(client, "watchQuery").mockImplementation((...[, args]) => ({
    onUpdate: () => () => {},
    localQueryResult: () => {
      const { period } = args as { period: { type: string; value: string } };
      if (period.type === "year") throw new Error("Too many reads");
      return {
        moneyIn: 1000,
        refunds: 0,
        cogs: 400,
        deliveryIncome: 200,
        deliveryCost: 150,
        expenses: 100,
        expensesByCategory: [{ category: "Ads", amount: 100 }],
      };
    },
    journal: () => undefined,
  }));
  const exportQuery = vi.spyOn(client, "query").mockImplementation(async (...[, args]) => {
    const { period } = args as { period: { value: string } };
    return {
      rows: [{
        day: `${period.value}-01`,
        moneyIn: 1000,
        refunds: 0,
        cogs: 400,
        deliveryIncome: 200,
        deliveryCost: 150,
        deliveryProfit: 50,
        expenses: 100,
        profit: 350,
      }],
    };
  });

  render(
    <ConvexProvider client={client}>
      <ReportView reportType="pl" />
    </ConvexProvider>,
  );

  fireEvent.click(screen.getByRole("tab", { name: "Yearly" }));
  await screen.findByText("$42.00");
  const months = watch.mock.calls
    .map(([, args]) => (args as { period: { type: string; value: string } }).period)
    .filter((period) => period.type !== "day");
  expect(new Set(months.map((period) => period.value)).size).toBe(12);
  expect(months.every((period) => period.type === "month")).toBe(true);
  expect(screen.getByText("Ads").parentElement?.textContent).toBe("Ads$12.00");

  fireEvent.click(screen.getByRole("button", { name: /export csv/i }));
  await waitFor(() => expect(downloadCsv).toHaveBeenCalledOnce());
  expect(exportQuery).toHaveBeenCalledTimes(12);
  const [filename, rows] = vi.mocked(downloadCsv).mock.calls[0];
  const year = months[0].value.slice(0, 4);
  expect(filename).toBe(`report-year-${year}.csv`);
  expect(rows).toHaveLength(13);
  expect(rows[1][0]).toBe(`${year}-01-01`);
  expect(rows[12][0]).toBe(`${year}-12-01`);
});
