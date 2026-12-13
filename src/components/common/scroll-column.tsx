"use client";

import { type ReactNode, useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

/** Room around the content so card rings/shadows aren't clipped (px, = Tailwind 1). */
const GUTTER = 4;

type ScrollColumnProps = {
  /** Where the column's content starts, from the top of the window (px). */
  offsetTop: number;
  className?: string;
  children: ReactNode;
};

/**
 * Side column with its own scroll (lg and up), independent of the page.
 *
 * Pinned at `offsetTop` and as tall as the rest of the window. The wheel over
 * it scrolls only the column — never the page, even at either end or when
 * everything already fits. The scrollbar is hidden so it looks like a plain
 * column. Below lg it's an ordinary block in the page flow.
 *
 * The page's bottom padding must sit inside the column's container (see the
 * quote builder's `lg:-mb-6`), or the column gets nudged up at the very end
 * of the page scroll.
 */
export function ScrollColumn({ offsetTop, className, children }: ScrollColumnProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.style.setProperty("--column-top", `${offsetTop - GUTTER}px`);
  }, [offsetTop]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (getComputedStyle(el).position !== "sticky") return; // mobile: normal page
      // Anything between the pointer and the column (a long textarea, the
      // column itself) that can still move that way takes the scroll.
      for (let node = e.target as HTMLElement | null; node; node = node.parentElement) {
        if (canScroll(node, e.deltaY)) return;
        if (node === el) break;
      }
      // Otherwise swallow it so the page doesn't move.
      e.preventDefault();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <div
      ref={ref}
      className={cn(
        "lg:sticky lg:top-(--column-top) lg:-mx-1 lg:-mt-1 lg:max-h-[calc(100dvh-var(--column-top))] lg:overflow-y-auto lg:overscroll-contain lg:px-1 lg:pt-1 lg:pb-6",
        "lg:[scrollbar-width:none] lg:[&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      {children}
    </div>
  );
}

function canScroll(node: HTMLElement, deltaY: number): boolean {
  if (node.scrollHeight <= node.clientHeight) return false;
  const { overflowY } = getComputedStyle(node);
  if (overflowY !== "auto" && overflowY !== "scroll") return false;
  return deltaY < 0
    ? node.scrollTop > 0
    : node.scrollTop + node.clientHeight < node.scrollHeight - 1;
}
