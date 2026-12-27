import { PencilIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "#/components/ui/button.tsx";
import {
  Steps,
  StepsIndicator,
  StepsItem,
  StepsList,
  StepsSeparator,
} from "#/components/ui/steps.tsx";

// PROTOTYPE: a dialog that asks one thing at a time, as mirana books an appointment.

export const WizardSteps = (props: { current: number; children: ReactNode }) => (
  <Steps
    orientation="vertical"
    count={2}
    value={props.current}
    className="min-h-0! [--steps-size:--spacing(6)]"
  >
    <StepsList className="w-full">{props.children}</StepsList>
  </Steps>
);

/** A numbered step: open with its field, which names it, folded into its answer, or still to come. */
export function Step(props: {
  index: number;
  title: string;
  current: number;
  answer: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  const { index, title, current } = props;
  return (
    <StepsItem index={index} className="w-full gap-3 pb-5 last:pb-0">
      <StepsIndicator>{index + 1}</StepsIndicator>
      <StepsSeparator />
      <div className="min-w-0 flex-1">
        {index === current ? (
          props.children
        ) : (
          <div className="flex min-h-6 items-center justify-between gap-2">
            <div className="flex min-w-0 flex-col text-sm">
              <p className={index > current ? "text-muted-foreground font-medium" : "font-medium"}>
                {title}
              </p>
              {props.answer && <p className="text-muted-foreground truncate">{props.answer}</p>}
            </div>
            {index < current && (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Editar ${title.toLocaleLowerCase("es")}`}
                onClick={props.onEdit}
              >
                <PencilIcon aria-hidden /> Editar
              </Button>
            )}
          </div>
        )}
      </div>
    </StepsItem>
  );
}
