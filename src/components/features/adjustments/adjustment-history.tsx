"use client";

import { FilterIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useMemo, useState } from "react";

import { api } from "@convex/_generated/api";
import { DataTable, type DataTableColumn } from "@/components/features/data-table/data-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { Language } from "@/config/labels";
import { usePersistentState } from "@/hooks/use-persistent-state";
import { cn, formatDateTime, t } from "@/lib/utils";

type HistoryItem = FunctionReturnType<typeof api.adjustments.history>["page"][number];
type Reason = "all" | "adjustment" | "stocktake";
type Filters = { reason: Reason; fromDay: string; toDay: string };
const defaults: Filters = { reason: "all", fromDay: "", toDay: "" };
const firstPage: { index: number; cursors: string[] } = { index: 0, cursors: [] };

export function AdjustmentHistory({ enabled, timezone, lang }: {
  enabled: boolean;
  timezone: string;
  lang: Language;
}) {
  const [filters, setFilters] = usePersistentState("adjustments:historyFilters", defaults);
  const [pageSize, setPageSize] = usePersistentState("adjustments:historyPageSize", 20);
  const [page, setPage] = useState(firstPage);
  const [open, setOpen] = useState(false);
  const { reason, fromDay, toDay } = filters;
  const invalidRange = Boolean(fromDay && toDay && fromDay > toDay);
  const hasFilters = reason !== "all" || !!fromDay || !!toDay;
  const endCursor = page.cursors[page.index];
  const history = useQuery(api.adjustments.history, !enabled || invalidRange ? "skip" : {
    reason: reason === "all" ? undefined : reason,
    fromDay: fromDay || undefined,
    toDay: toDay || undefined,
    paginationOpts: {
      numItems: pageSize,
      cursor: page.cursors[page.index - 1] ?? null,
      endCursor,
    },
  });

  function update(patch: Partial<Filters>) {
    setFilters((previous) => ({ ...previous, ...patch }));
    setPage(firstPage);
  }

  const columns = useMemo<DataTableColumn<HistoryItem>[]>(() => [
    { accessorKey: "label", header: t().adjustments.pickItem, enableSorting: false },
    { id: "date", header: t().common.date, enableSorting: false,
      cell: ({ row }) => formatDateTime(row.original.row.ts, timezone, lang) },
    { id: "reason", header: t().stock.reasonCol, enableSorting: false,
      cell: ({ row }) => t().stock.reasons[row.original.row.reason] },
    { id: "change", header: t().reports.inOutCol, enableSorting: false,
      cell: ({ row }) => <Change delta={row.original.row.delta} /> },
    { id: "note", header: t().common.note, enableSorting: false,
      cell: ({ row }) => <span className="whitespace-normal">{row.original.row.note || "—"}</span> },
    { accessorKey: "userName", header: t().reports.byCol, enableSorting: false },
  ], [lang, timezone]);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center justify-between gap-3">
          <CardTitle>{t().adjustments.recentTitle}</CardTitle>
          <Button type="button" variant="outline" className="h-11 md:hidden" onClick={() => setOpen(true)}>
            <HugeiconsIcon icon={FilterIcon} strokeWidth={2} /> {t().common.filter}
          </Button>
        </div>
        <div className="hidden md:block">
          <HistoryFilters filters={filters} update={update} />
        </div>
        {hasFilters && (
          <Button type="button" variant="ghost" className="min-h-11 self-start lg:self-auto" onClick={() => update(defaults)}>
            {t().sales.clearFilters}
          </Button>
        )}
      </CardHeader>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[88dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)] md:hidden">
          <SheetHeader>
            <SheetTitle>{t().common.filter}</SheetTitle>
            <SheetDescription>{t().adjustments.recentTitle}</SheetDescription>
          </SheetHeader>
          <div className="px-4"><HistoryFilters filters={filters} update={update} /></div>
          <SheetFooter>
            <Button type="button" className="h-11" onClick={() => setOpen(false)}>{t().common.close}</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      <CardContent>
        {hasFilters && (
          <div className="mb-3 flex flex-wrap gap-2 md:hidden">
            {reason !== "all" && (
              <Button type="button" variant="outline" className="min-h-11" onClick={() => update({ reason: "all" })}>
                {t().stock.reasons[reason]} <span aria-hidden="true">×</span>
              </Button>
            )}
            {fromDay && (
              <Button type="button" variant="outline" className="min-h-11" onClick={() => update({ fromDay: "" })}>
                {t().reports.stockFrom} {fromDay} <span aria-hidden="true">×</span>
              </Button>
            )}
            {toDay && (
              <Button type="button" variant="outline" className="min-h-11" onClick={() => update({ toDay: "" })}>
                {t().reports.stockTo} {toDay} <span aria-hidden="true">×</span>
              </Button>
            )}
          </div>
        )}
        {invalidRange ? <p role="alert" className="text-sm text-destructive">{t().adjustments.historyDateError}</p> : (
          <DataTable
            columns={columns}
            data={history?.page ?? []}
            getRowId={(item) => item.row._id}
            persistKey="adjustment-history"
            loading={history === undefined}
            hasNextPage={Boolean(endCursor || (history && !history.isDone))}
            pageIndex={page.index}
            pageSize={pageSize}
            onPageSizeChange={(size) => { setPageSize(size); setPage(firstPage); }}
            onPageChange={(direction) => {
              if (direction === "prev") setPage({ ...page, index: Math.max(0, page.index - 1) });
              else if (endCursor) setPage({ ...page, index: page.index + 1 });
              else if (history && !history.isDone) {
                setPage({ index: page.index + 1, cursors: [...page.cursors, history.continueCursor] });
              }
            }}
            cardRender={({ row, label, userName }) => (
              <div className="rounded-lg border bg-card p-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0 break-words font-medium">{label}</span>
                  <Change delta={row.delta} />
                </div>
                <p className="mt-1 break-words text-muted-foreground">
                  {t().stock.reasons[row.reason]} · {formatDateTime(row.ts, timezone, lang)} · {userName}
                </p>
                {row.note && <p className="mt-1 break-words">{row.note}</p>}
              </div>
            )}
          />
        )}
      </CardContent>
    </Card>
  );
}

function HistoryFilters({ filters, update }: { filters: Filters; update: (patch: Partial<Filters>) => void }) {
  const reasons = { all: t().reports.allReasons, adjustment: t().stock.reasons.adjustment, stocktake: t().stock.reasons.stocktake };
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <label className="grid min-w-0 gap-1 text-sm">
        {t().stock.reasonCol}
        <Select value={filters.reason} items={reasons} onValueChange={(reason) => { if (reason) update({ reason }); }}>
          <SelectTrigger aria-label={t().stock.reasonCol} className="h-11 w-full md:h-9"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{reasons.all}</SelectItem>
            <SelectItem value="adjustment">{reasons.adjustment}</SelectItem>
            <SelectItem value="stocktake">{reasons.stocktake}</SelectItem>
          </SelectContent>
        </Select>
      </label>
      <label className="grid min-w-0 gap-1 text-sm">
        {t().reports.stockFrom}
        <Input type="date" className="h-11 min-w-0 md:h-9" value={filters.fromDay} onChange={(e) => update({ fromDay: e.target.value })} />
      </label>
      <label className="grid min-w-0 gap-1 text-sm">
        {t().reports.stockTo}
        <Input type="date" className="h-11 min-w-0 md:h-9" value={filters.toDay} onChange={(e) => update({ toDay: e.target.value })} />
      </label>
    </div>
  );
}

function Change({ delta }: { delta: number }) {
  return <span className={cn("shrink-0 font-medium tabular-nums", delta < 0 && "text-destructive")}>{delta > 0 ? `+${delta}` : delta}</span>;
}
