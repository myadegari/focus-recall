"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { DismissableLayerBranch } from "@radix-ui/react-dismissable-layer";
import { useFocusScopeBranch } from "@radix-ui/react-focus-scope";

/** Copy `data-theme` from an in-tree trigger onto a portaled panel. */
export function themeOf(el: Element | null | undefined) {
  return el?.closest("[data-theme]")?.getAttribute("data-theme") ?? undefined;
}

export type FloatSide = "top" | "bottom";
export type FloatAlign = "start" | "center" | "end";

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

/** Viewport `position:fixed` coords for a panel anchored to `el`. */
export function floatStyle(
  el: HTMLElement,
  {
    side = "bottom",
    align = "start",
    gap = 8,
    panel,
    matchWidth,
    x,
    y,
  }: {
    side?: FloatSide;
    align?: FloatAlign;
    gap?: number;
    panel?: HTMLElement | null;
    matchWidth?: boolean;
    x?: number;
    y?: number;
  } = {},
): React.CSSProperties {
  if (x != null && y != null) return { top: y, left: x };
  const r = el.getBoundingClientRect();
  const rtl = getComputedStyle(el).direction === "rtl";
  const ph = panel?.offsetHeight ?? 0;
  const pw = panel?.offsetWidth ?? 0;
  // clientWidth excludes a native scrollbar; the desktop webview's overlay scrollbars report the full width anyway.
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = window.innerHeight;
  const margin = Math.max(8, gap);

  // Vertical: prefer the requested side, flip when it doesn't fit,
  // and when neither side fits use whichever has more room.
  let actual: FloatSide = side;
  if (ph) {
    const fitsBelow = r.bottom + gap + ph <= vh - margin;
    const fitsAbove = r.top - gap - ph >= margin;
    if (side === "bottom" && !fitsBelow) actual = fitsAbove || vh - r.bottom >= r.top ? "top" : "bottom";
    else if (side === "top" && !fitsAbove) actual = fitsBelow || r.top >= vh - r.bottom ? "bottom" : "top";
  }
  const s: React.CSSProperties = {};

  // Horizontal: `start` follows the writing direction (right edge in RTL).
  // Flip to the other edge when the preferred one would leave the viewport,
  // then clamp so the panel can never be cut off.
  if (matchWidth) {
    s.width = r.width;
    s.left = clamp(r.left, margin, vw - r.width - margin);
  } else {
    const startLeft = rtl ? r.right - pw : r.left;
    const endLeft = rtl ? r.left : r.right - pw;
    let left = align === "center" ? r.left + r.width / 2 - pw / 2 : align === "start" ? startLeft : endLeft;
    if (pw && align !== "center" && (left < margin || left + pw > vw - margin)) {
      const alt = left === startLeft ? endLeft : startLeft;
      if (alt >= margin && alt + pw <= vw - margin) left = alt;
    }
    s.left = clamp(left, margin, vw - pw - margin);
  }

  const top = actual === "bottom" ? r.bottom + gap : r.top - gap - ph;
  s.top = clamp(top, margin, vh - ph - margin);

  // Taller than the window: pin to the top and let the panel scroll.
  if (ph && ph > vh - margin * 2) {
    s.top = margin;
    s.maxHeight = vh - margin * 2;
    s.overflowY = "auto";
  }
  return s;
}

export function eventInside(e: Event, ...nodes: (Node | null | undefined)[]) {
  const t = e.target as Node;
  return nodes.some((n) => n?.contains(t));
}

/** Place a panel with `position:fixed` and keep it in sync with scroll/resize. */
export function useFloat(
  open: boolean,
  anchor: React.RefObject<HTMLElement | null>,
  opts: { side?: FloatSide; align?: FloatAlign; gap?: number; matchWidth?: boolean } = {},
) {
  const { side = "bottom", align = "start", gap = 8, matchWidth = false } = opts;
  const [mounted, setMounted] = React.useState(false);
  const [style, setStyle] = React.useState<React.CSSProperties>({});
  const [theme, setTheme] = React.useState<string | undefined>();
  const panel = React.useRef<HTMLDivElement>(null);

  const update = React.useCallback(() => {
    const el = anchor.current;
    if (!el) return;
    setStyle(floatStyle(el, { side, align, gap, matchWidth, panel: panel.current }));
    setTheme(themeOf(el));
  }, [anchor, side, align, gap, matchWidth]);

  React.useEffect(() => setMounted(true), []);

  React.useLayoutEffect(() => {
    if (!open) return;
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, update]);

  return { mounted, style, theme, panel, update };
}

/** Renders `children` into `document.body` so overflow:hidden ancestors cannot clip them. */
export function FloatPortal({
  open,
  mounted,
  style,
  theme,
  panelRef,
  className,
  children,
  ...rest
}: {
  open: boolean;
  mounted: boolean;
  style: React.CSSProperties;
  theme?: string;
  panelRef?: React.Ref<HTMLDivElement>;
  className?: string;
  children: React.ReactNode;
} & React.HTMLAttributes<HTMLDivElement>) {
  const [node, setNode] = React.useState<HTMLDivElement | null>(null)
  // A floating panel is teleported out of a modal dialog's DOM. Register it as
  // a branch so the dialog does not treat clicks/focus inside it as "outside"
  // (which would both swallow its pointer events and dismiss the dialog).
  useFocusScopeBranch(node)
  const setRef = React.useCallback(el => {
    setNode(el)
    if (typeof panelRef === "function") panelRef(el)
    else if (panelRef) (panelRef as React.MutableRefObject<HTMLDivElement | null>).current = el
  }, [panelRef])
  if (!mounted || !open) return null;
  return createPortal(
    <DismissableLayerBranch ref={setRef} data-theme={theme} style={{ ...style, pointerEvents: "auto" }} className={className} {...rest}>
      {children}
    </DismissableLayerBranch>,
    document.body,
  );
}
