"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/helpers/utils";
import type { FaqEntry } from "@/lib/landing-faq";

/**
 * Accordion where every item opens independently (several can be open at once).
 * WAI-ARIA accordion pattern: each question is a heading wrapping a button with
 * `aria-expanded`/`aria-controls`; each answer is a labelled `region`. Collapsed
 * answers are `inert`, so their content is neither focusable nor read.
 */
export function FaqAccordion({ items, headingLevel = 3 }: { items: FaqEntry[]; headingLevel?: 2 | 3 | 4 }) {
  const baseId = useId();
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set());
  const Heading = `h${headingLevel}` as const;

  function toggle(index: number) {
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  return (
    <div className="divide-y divide-white/10 rounded-[28px] border border-white/10 bg-white/2.5">
      {items.map(({ question, answer }, index) => {
        const expanded = open.has(index);
        const buttonId = `${baseId}-q${index}`;
        const panelId = `${baseId}-a${index}`;
        return (
          <div key={question}>
            <Heading className="m-0">
              <button
                id={buttonId}
                type="button"
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => toggle(index)}
                className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-[28px] px-6 py-5 text-left text-lg font-semibold tracking-tight transition-colors hover:text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:px-8"
              >
                <span>{question}</span>
                <ChevronDown
                  aria-hidden="true"
                  className={cn("size-5 shrink-0 text-foreground/60 transition-transform motion-reduce:transition-none", expanded && "rotate-180")}
                />
              </button>
            </Heading>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              inert={!expanded}
              className={cn(
                "grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none",
                expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
              )}
            >
              <div className="overflow-hidden">
                <p className="px-6 pb-6 text-base leading-relaxed text-foreground/65 sm:px-8">{answer}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
