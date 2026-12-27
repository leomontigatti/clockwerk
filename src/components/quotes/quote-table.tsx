import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button as ButtonPart } from "@ui-sdk/react/button";
import { FileTextIcon } from "lucide-react";

import { DataTable } from "#/components/records/data-table.tsx";
import type { Column } from "#/components/records/data-table.tsx";
import { RecordLink } from "#/components/records/parts.tsx";
import { RecordCard } from "#/components/records/record-page.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "#/components/ui/item.tsx";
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
    className: "max-sm:max-w-20 truncate",
    sortBy: whomOf,
    cell: whomOf,
  },
  {
    id: "parts",
    header: "Repuestos",
    className: "max-sm:hidden",
    cell: (quote) => (
      <span className="text-muted-foreground block max-w-80 truncate">{partsLabel(quote)}</span>
    ),
  },
  { id: "total", header: "Total", sortBy: ({ total }) => total ?? -1, cell: totalOf },
  {
    id: "day",
    header: "Fecha",
    className: "max-sm:hidden",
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
  quoteColumns.flatMap(({ id, header, cell, className }) => {
    if (id === without) {
      return [];
    }
    return id === "parts"
      ? {
          id,
          header,
          cell: (quote) => <span className="text-muted-foreground">{partsLabel(quote)}</span>,
          className: "w-full max-w-0 truncate max-sm:hidden",
        }
      : { id, header, cell, className };
  });
const customerColumns = reduced("customer");
const vehicleColumns = reduced("day");

/** The quotes of a customer or of a vehicle, on their page. */
export function QuotesCard(props: { customerId: string } | { vehicleId: string }) {
  const { data, isError } = useQuery(quotesQuery(props));
  const none = isError ? "No pudimos traer los presupuestos." : "No tiene presupuestos.";
  return (
    <RecordCard title="Presupuestos">
      {data && data.quotes.length > 0 ? (
        <DataTable
          icon={FileTextIcon}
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
  <ItemGroup>
    {quotes.map((quote) => (
      <Item
        key={quote.id}
        size="sm"
        variant="outline"
        render={<ButtonPart render={<Link to="/presupuestos/$id" params={{ id: quote.id }} />} />}
      >
        <ItemContent className="min-w-0">
          <ItemTitle>
            N° {quote.number} · {totalOf(quote)}
          </ItemTitle>
          <ItemDescription className="line-clamp-1">
            {quoteRow(quote, readAt).day} · {partsLabel(quote)}
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <StatusBadge status={quote.status} />
        </ItemActions>
      </Item>
    ))}
  </ItemGroup>
);
