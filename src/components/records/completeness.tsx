import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { Badge } from "#/components/ui/badge.tsx";

// What a record says about a fact it still lacks.

/** Beside the name of a record that lacks something; one that lacks nothing says nothing. */
export const IncompleteBadge = ({ lacks }: { lacks: string[] }) =>
  lacks.length > 0 && <Badge variant="warning">Incompleto</Badge>;

/** The lists' filter by whether something is missing. */
export const completeness = [
  { value: "incomplete", label: "Incompleto" },
  { value: "complete", label: "Completo" },
];

const listed = new Intl.ListFormat("es");

/** What an incomplete record still needs, above its page. */
export const IncompleteAlert = ({ what, lacks }: { what: string; lacks: string[] }) =>
  lacks.length > 0 && (
    <Alert variant="warning">
      <AlertTitle>{what} incompleto</AlertTitle>
      <AlertDescription>
        {lacks.length > 1 ? "Faltan" : "Falta"} {listed.format(lacks)}.
      </AlertDescription>
    </Alert>
  );
