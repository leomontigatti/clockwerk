import type { LucideIcon } from "lucide-react";

/** A page or a list with nothing to show; `description` says what will be here. */
export function EmptyState(props: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-6 text-center text-sm text-balance">
      <div className="bg-muted mb-2 flex size-8 items-center justify-center rounded-lg">
        <props.icon aria-hidden className="size-4" />
      </div>
      <p className="font-medium tracking-tight">{props.title}</p>
      <p className="text-muted-foreground max-w-sm leading-relaxed">{props.description}</p>
    </div>
  );
}
