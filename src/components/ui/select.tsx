import * as React from "react";
import { cn } from "@/lib/utils";

const Select = ({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <div className="relative">
    <select
      className={cn(
        "flex h-11 w-full appearance-none rounded-[10px] border border-input bg-background px-3 py-2 pr-8 text-sm text-foreground transition-[border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-transparent disabled:cursor-not-allowed disabled:opacity-50",
        props.className
      )}
      {...props}
    >
      {children}
    </select>
    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2 text-muted-foreground">
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
      </svg>
    </div>
  </div>
);

const SelectItem = ({ children, className, ...props }: React.OptionHTMLAttributes<HTMLOptionElement>) => (
  <option className={cn("bg-card text-foreground", className)} {...props}>
    {children}
  </option>
);

export { Select, SelectItem };
