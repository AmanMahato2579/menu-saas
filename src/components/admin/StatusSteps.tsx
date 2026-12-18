import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Step {
  label: string;
  state: "done" | "current" | "todo";
}

/** Tiny step pills — useful progress at a glance, no heavy chart or animation. */
export default function StatusSteps({ steps, className }: { steps: Step[]; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)} aria-label="Progress">
      {steps.map((step, index) => (
        <span key={`${step.label}-${index}`} className="flex items-center gap-1">
          <span className="step-pill" data-state={step.state}>
            {step.state === "done" ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
            {step.label}
          </span>
          {index < steps.length - 1 && (
            <span className="h-px w-2 bg-border" aria-hidden="true" />
          )}
        </span>
      ))}
    </div>
  );
}
