// Hairline Icons · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/icons

import { useId } from 'react';

/** Line weight in viewBox units: 1.5 at 16, 1.75 at 20, and above 20 it grows slower than the icon (about 3 px at 48). */
export const iconStroke = (size) => (size <= 17 ? 1.5 : size > 20 ? 1.75 * Math.pow(size / 20, -0.4) : 1.75);

/**
 * The fill between outline and solid, shared by every icon (React 19 puts it in the head once). Going solid, the fill
 * arrives first and the outline leaves under it; going back, the outline returns first and the fill leaves over it, so
 * the line never thins halfway.
 */
const ACTIVE_CSS = ".hl-sel>.hl-o{transition:opacity 70ms linear}.hl-sel>.hl-s{opacity:0;transition:opacity 120ms cubic-bezier(.22,1,.36,1) 30ms}.hl-sel[data-active]>.hl-s{opacity:1;transition-delay:0ms}.hl-sel[data-active]>.hl-o{opacity:0;transition-delay:80ms}@media (prefers-reduced-motion:reduce){.hl-sel>g{transition:none!important}}";

/** Draws one Hairline icon. Mask ids are made unique per instance, so cut-outs work wherever an icon appears twice. */
export function HairlineIcon({
  data,
  size = 20,
  variant = 'outline',
  active,
  label,
  className,
  ...rest
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const small = size <= 17;
  const grid = small ? 16 : 20;
  const outline = small ? data.o16 : data.o20;
  const solid = small ? data.s16 : data.s20;
  // line glyphs (arrows, x, plus) have no inside to fill, so they have nothing to fade
  const fades = active !== undefined && solid !== outline;
  const body = fades
    ? `<g class="hl-o">${outline.replaceAll('__ID__', `hl${uid}o-`)}</g><g class="hl-s">${solid.replaceAll('__ID__', `hl${uid}s-`)}</g>`
    : ((active ?? variant === 'solid') ? solid : outline).replaceAll('__ID__', `hl${uid}-`);
  const svg = (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${grid} ${grid}`}
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={+iconStroke(size).toFixed(3)}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      className={fades ? (className ? `hl-sel ${className}` : 'hl-sel') : className}
      data-active={fades && active ? '' : undefined}
      {...rest}
      dangerouslySetInnerHTML={{ __html: body }} />
  );
  if (!fades) return svg;
  return (
    <>
      <style href="hairline-icon-active" precedence="default">
        {ACTIVE_CSS}
      </style>
      {svg}
    </>
  );
}
