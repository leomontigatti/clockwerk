import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FileTextIcon } from "lucide-react";

import { RecordLink } from "#/components/ui/record-page.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import { DataTable } from "#/components/ui/data-table.tsx";
import type { Column } from "#/components/ui/data-table.tsx";
import { RecordCard } from "#/components/ui/record-card.tsx";
import { RecordRow, RecordRows } from "#/components/ui/record-row.tsx";
import { useList } from "#/components/ui/use-list.ts";
import { dayLabel } from "#/lib/dates.ts";
import { partsLabel, statusLabels, totalLabel, whomOf } from "#/lib/quote-copy.ts";
import { quotesQuery } from "#/lib/quote-queries.ts";
import type { QuoteSummary } from "#/lib/quote-queries.ts";
import type { QuoteStatus } from "#/lib/quotes.ts";

// The quotes in a table, whole or in a record's card, and as items where a table does not fit.

const variants = {
  draft: "secondary",
  sent: "info",
  accepted: "success",
  rejected: "destructive",
} as const;

export const StatusBadge = ({ status }: { status: QuoteStatus }) => (
  <Badge variant={variants[status]}>{statusLabels[status]}</Badge>
);

/** A quote, with its day in words: when it was sent or, a draft, when it was started. */
type QuoteRow = QuoteSummary & { day: string };

export const quoteRow = (quote: QuoteSummary, readAt: number): QuoteRow => ({
  ...quote,
  day: dayLabel(quote.sentAt ?? quote.createdAt, readAt),
});

const totalOf = ({ total, parts }: QuoteSummary) => totalLabel(total, parts);

export const quoteColumns: Column<QuoteRow>[] = [
  {
    id: "number",
    header: "Número",
    sortBy: ({ number }) => number,
    cell: ({ id, number }) => (
      <RecordLink to="/presupuestos/$id" params={{ id }}>
        N° {number}
      </RecordLink>
    ),
  },
  {
    id: "customer",
    header: "Cliente",
    sortBy: whomOf,
    cell: (quote) => <span className="block truncate max-sm:max-w-16">{whomOf(quote)}</span>,
  },
  {
    id: "parts",
    header: "Repuestos",
    hideOnPhone: true,
    cell: (quote) => (
      <span className="text-muted-foreground block max-w-80 truncate">{partsLabel(quote)}</span>
    ),
  },
  { id: "total", header: "Total", sortBy: ({ total }) => total ?? -1, cell: totalOf },
  {
    id: "day",
    header: "Fecha",
    hideOnPhone: true,
    sortBy: ({ sentAt, createdAt }) => sentAt ?? createdAt,
    cell: ({ day }) => day,
  },
  {
    id: "status",
    header: "Estado",
    sortBy: ({ status }) => statusLabels[status],
    cell: ({ status }) => <StatusBadge status={status} />,
  },
];

/** The columns for a card, less one: they do not sort, and the parts take the width the rest leave. */
const reduced = (without: string): Column<QuoteRow>[] =>
  quoteColumns.flatMap(({ id, header, cell, className, hideOnPhone }) => {
    if (id === without) {
      return [];
    }
    return id === "parts"
      ? {
          id,
          header,
          cell: (quote) => <span className="text-muted-foreground">{partsLabel(quote)}</span>,
          hideOnPhone,
          className: "w-full max-w-0 truncate",
        }
      : { id, header, cell, className, hideOnPhone };
  });
const customerColumns = reduced("customer");
const vehicleColumns = reduced("day");

const QuoteTable = (props: { rows: QuoteRow[]; columns: Column<QuoteRow>[] }) => (
  <DataTable inCard icon={FileTextIcon} columns={props.columns} {...useList(props)} />
);

/** The quotes of a customer or of a vehicle, on their page. */
export function QuotesCard(props: { customerId: string } | { vehicleId: string }) {
  const { data, isError } = useQuery(quotesQuery(props));
  const none = isError ? "No pudimos traer los presupuestos." : "No tiene presupuestos.";
  return (
    <RecordCard title="Presupuestos">
      {data && data.quotes.length > 0 ? (
        <QuoteTable
          rows={data.quotes.map((quote) => quoteRow(quote, data.readAt))}
          columns={"customerId" in props ? customerColumns : vehicleColumns}
        />
      ) : (
        <p className="text-muted-foreground text-sm">{data || isError ? none : "Buscando…"}</p>
      )}
    </RecordCard>
  );
}

/** A conversation's quotes, where a table does not fit. */
export const QuoteItems = ({ quotes, readAt }: { quotes: QuoteSummary[]; readAt: number }) => (
  <RecordRows>
    {quotes.map((quote) => (
      <RecordRow
        key={quote.id}
        link={<Link to="/presupuestos/$id" params={{ id: quote.id }} />}
        title={`N° ${quote.number} · ${totalOf(quote)}`}
        description={`${quoteRow(quote, readAt).day} · ${partsLabel(quote)}`}
        badge={<StatusBadge status={quote.status} />}
      />
    ))}
  </RecordRows>
);
