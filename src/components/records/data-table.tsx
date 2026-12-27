import {
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import type { ColumnDef, RowData } from "@tanstack/react-table";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, CirclePlusIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";

import { EmptyState } from "#/components/empty-state.tsx";
import { SearchBox } from "#/components/records/parts.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "#/components/ui/command.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "#/components/ui/popover.tsx";
import { Separator } from "#/components/ui/separator.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import { searcher } from "#/lib/search-text.ts";

// shadcn.io's data table (its Table on TanStack Table), laid out as mirana's lists: one toolbar
// with the search and a button per filter, 40 px rows, and a footer that counts.

const features = tableFeatures({
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
});
const pageSize = 25;

export interface Column<Row> {
  id: string;
  header: string;
  cell: (row: Row) => ReactNode;
  /** On its header and its cells: how wide it is, or when it hides. */
  className?: string;
  /** What its header sorts by; none for a column that does not sort. */
  sortBy?: (row: Row) => string | number;
}

export interface Filter<Row> {
  id: string;
  label: string;
  icon: LucideIcon;
  options: { value: string; label: string }[];
  holds: (row: Row, value: string) => boolean;
}

/** Each value once, in order, as a filter's options. */
export const optionsOf = (options: { value: string; label: string }[]) =>
  [...new Map(options.map((option) => [option.value, option])).values()].toSorted((one, other) =>
    one.label.localeCompare(other.label, "es"),
  );

/** `columns` is a module constant: a new array each render would mount every cell again. */
export function DataTable<Row extends RowData & { id: string }>(props: {
  rows: Row[];
  columns: Column<Row>[];
  /** None, with no filters either, for a record's own short list, in a card. */
  search?: {
    label: string;
    placeholder: string;
    of: (row: Row) => { texts: (string | null)[]; numbers: (string | null)[] };
  };
  filters?: Filter<Row>[];
  icon: LucideIcon;
  /** What it says while there is no record at all. */
  empty?: { title: string; description: string };
}) {
  const { columns, search, filters = [] } = props;
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Record<string, string | null>>({});
  const [page, setPage] = useState(0);
  const holds = searcher(query);
  /** What a filter is set to, while a record still has it. */
  const valueOf = ({ id, options }: Filter<Row>) =>
    options.find(({ value }) => value === picked[id])?.value ?? null;
  const classOf = (id: string) => columns.find((column) => column.id === id)?.className;
  const rows = props.rows.filter(
    (row) =>
      (!search || holds(search.of(row))) &&
      filters.every((filter) => {
        const value = valueOf(filter);
        return value === null || filter.holds(row, value);
      }),
  );
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const pageIndex = Math.min(page, lastPage);
  const table = useTable({
    features,
    data: rows,
    columns: useMemo(
      () =>
        columns.map((column): ColumnDef<typeof features, Row> => ({
          id: column.id,
          accessorFn: (row) => column.sortBy?.(row),
          header: column.header,
          cell: ({ row }) => column.cell(row.original),
          enableSorting: column.sortBy !== undefined,
          sortFn: "alphanumeric",
        })),
      [columns],
    ),
    getRowId: (row) => row.id,
    // The page is kept here: the table's own goes back to the first whenever the rows are read again.
    autoResetPageIndex: false,
    state: { pagination: { pageIndex, pageSize } },
  });
  const shown = table.getRowModel().rows;
  if (props.rows.length === 0 && props.empty) {
    return <EmptyState icon={props.icon} {...props.empty} />;
  }
  return (
    <div className="flex flex-col gap-3">
      {search && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-full sm:w-64">
            <SearchBox
              label={search.label}
              placeholder={search.placeholder}
              value={query}
              onChange={(value) => {
                setQuery(value);
                setPage(0);
              }}
            />
          </div>
          {filters.map((filter) => (
            <FilterButton
              key={filter.id}
              filter={filter}
              value={valueOf(filter)}
              onPick={(value) => {
                setPicked({ ...picked, [filter.id]: value });
                setPage(0);
              }}
            />
          ))}
        </div>
      )}
      {shown.length === 0 ? (
        <EmptyState
          icon={props.icon}
          title="Ningún resultado coincide con la búsqueda"
          description="Probá con otra búsqueda o sacá un filtro."
        />
      ) : (
        <div className={search && "ring-foreground/10 overflow-hidden rounded-xl ring-1"}>
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((group) => (
                <TableRow key={group.id}>
                  {group.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    return (
                      <TableHead
                        key={header.id}
                        aria-sort={ariaSort(sorted)}
                        className={classOf(header.column.id)}
                      >
                        {header.column.getCanSort() ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="-ms-2.5"
                            onClick={() => {
                              header.column.toggleSorting();
                              setPage(0);
                            }}
                          >
                            <table.FlexRender header={header} />
                            <SortIcon sorted={sorted} />
                          </Button>
                        ) : (
                          <table.FlexRender header={header} />
                        )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {shown.map((row) => (
                <TableRow key={row.id} className="h-10">
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id} className={classOf(cell.column.id)}>
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {(search ?? lastPage > 0) && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground text-sm">
            {rows.length} de {props.rows.length}{" "}
            {props.rows.length === 1 ? "registro" : "registros"}
          </span>
          {lastPage > 0 && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={pageIndex === 0}
                onClick={() => setPage(pageIndex - 1)}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                disabled={pageIndex === lastPage}
                onClick={() => setPage(pageIndex + 1)}
              >
                Siguiente
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ariaSort(sorted: false | "asc" | "desc") {
  if (sorted === false) {
    return undefined;
  }
  return sorted === "asc" ? "ascending" : "descending";
}

function SortIcon({ sorted }: { sorted: false | "asc" | "desc" }) {
  if (sorted === false) {
    return <ArrowUpDownIcon aria-hidden className="opacity-50" />;
  }
  return sorted === "asc" ? <ArrowUpIcon aria-hidden /> : <ArrowDownIcon aria-hidden />;
}

/** A plus and its name; once applied, its icon, its name and the value. */
function FilterButton<Row>(props: {
  filter: Filter<Row>;
  value: string | null;
  onPick: (value: string | null) => void;
}) {
  const { label, icon: Icon, options } = props.filter;
  const [open, setOpen] = useState(false);
  const selected = options.find(({ value }) => value === props.value);
  const pick = (value: string | null) => {
    props.onPick(value);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={`Filtrar por ${label}${selected ? `: ${selected.label}` : ""}`}
        render={<Button variant="outline" />}
      >
        {selected ? <Icon aria-hidden /> : <CirclePlusIcon aria-hidden />}
        {label}
        {selected && (
          <>
            <Separator orientation="vertical" className="my-1.5" />
            <Badge variant="secondary">{selected.label}</Badge>
          </>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-0" aria-label={label}>
        <Command
          label={`Buscar ${label.toLocaleLowerCase("es")}`}
          filter={(_value, search, texts = []) => searcher(search)({ texts, numbers: [] })}
        >
          <CommandInput placeholder={label} />
          <CommandList>
            <CommandEmpty>Sin resultados.</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.value}
                  keywords={[option.label]}
                  data-checked={option.value === props.value}
                  onSelect={() => pick(option.value)}
                >
                  {option.label}
                </CommandItem>
              ))}
            </CommandGroup>
            {selected && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem onSelect={() => pick(null)}>Limpiar filtro</CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
