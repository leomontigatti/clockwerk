import { useSuspenseQuery } from "@tanstack/react-query";
import { FileTextIcon, UsersIcon } from "lucide-react";

import { quoteColumns, quoteRow } from "#/components/quotes/quote-table.tsx";
import { NewQuoteButton } from "#/components/quotes/quote-wizard.tsx";
import { DataTable, optionsOf } from "#/components/records/data-table.tsx";
import { ListPage } from "#/components/records/record-page.tsx";
import { statusLabels, whomOf } from "#/lib/quote-copy.ts";
import { quotesQuery } from "#/lib/quote-queries.ts";
import type { QuoteSummary } from "#/lib/quote-queries.ts";
import { quoteStatuses } from "#/lib/quotes.ts";
import { vehicleName } from "#/lib/vehicles.ts";

/** What tells apart whom two quotes are for. */
const whomId = ({ customer, conversation }: QuoteSummary) => customer?.id ?? conversation?.id ?? "";

export function QuoteList() {
  const { data } = useSuspenseQuery(quotesQuery());
  return (
    <ListPage title="Presupuestos" action={<NewQuoteButton />}>
      <DataTable
        icon={FileTextIcon}
        rows={data.quotes.map((quote) => quoteRow(quote, data.readAt))}
        columns={quoteColumns}
        search={{
          label: "Buscar presupuesto",
          placeholder: "Número, cliente o repuesto",
          of: (quote) => ({
            texts: [
              String(quote.number),
              whomOf(quote),
              quote.vehicle && vehicleName(quote.vehicle),
              ...quote.parts.flatMap(({ description, partNumber }) => [description, partNumber]),
            ],
            numbers: [],
          }),
        }}
        filters={[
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
        ]}
        empty={{
          title: "Todavía no hay presupuestos",
          description: "Creá el primero acá, o desde una conversación.",
        }}
      />
    </ListPage>
  );
}
