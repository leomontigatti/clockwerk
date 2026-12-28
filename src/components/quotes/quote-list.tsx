import { useSuspenseQuery } from "@tanstack/react-query";
import { FileTextIcon, UsersIcon } from "lucide-react";

import { quoteColumns, quoteRow } from "#/components/quotes/quote-table.tsx";
import { NewQuoteButton } from "#/components/quotes/quote-wizard.tsx";
import { ListPage } from "#/components/records/record-page.tsx";
import { DataTable } from "#/components/ui/data-table.tsx";
import { EmptyState } from "#/components/ui/empty-state.tsx";
import { optionsOf, useList } from "#/components/ui/use-list.ts";
import { statusLabels, whomOf } from "#/lib/quote-copy.ts";
import { quotesQuery } from "#/lib/quote-queries.ts";
import type { QuoteSummary } from "#/lib/quote-queries.ts";
import { quoteStatuses } from "#/lib/quotes.ts";
import { vehicleName } from "#/lib/vehicles.ts";

/** What tells apart whom two quotes are for. */
const whomId = ({ customer, conversation }: QuoteSummary) => customer?.id ?? conversation?.id ?? "";

export function QuoteList() {
  const { data } = useSuspenseQuery(quotesQuery());
  const list = useList({
    rows: data.quotes.map((quote) => quoteRow(quote, data.readAt)),
    columns: quoteColumns,
    search: {
      label: "Buscar presupuesto",
      placeholder: "Buscar por número, cliente o repuesto",
      of: (quote) => [
        String(quote.number),
        whomOf(quote),
        quote.vehicle && vehicleName(quote.vehicle),
        ...quote.parts.flatMap(({ description, partNumber }) => [description, partNumber]),
      ],
    },
    filters: [
      {
        id: "status",
        label: "Estado",
        icon: FileTextIcon,
        options: quoteStatuses.map((value) => ({ value, label: statusLabels[value] })),
        holds: ({ status }, value) => status === value,
      },
      {
        id: "customer",
        label: "Cliente",
        icon: UsersIcon,
        options: optionsOf(
          data.quotes.map((quote) => ({ value: whomId(quote), label: whomOf(quote) })),
        ),
        holds: (quote, value) => whomId(quote) === value,
      },
    ],
  });
  return (
    <ListPage title="Presupuestos" action={<NewQuoteButton />}>
      <DataTable
        icon={FileTextIcon}
        columns={quoteColumns}
        {...list}
        empty={
          <EmptyState
            icon={FileTextIcon}
            title="Sin presupuestos"
            description="Todavía no hay presupuestos. Empezá creando el primero."
          >
            <NewQuoteButton labelled />
          </EmptyState>
        }
      />
    </ListPage>
  );
}
