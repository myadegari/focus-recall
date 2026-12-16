// Hairline Icons · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/icons

import { HairlineIcon } from './icon-base';

const o20 = '<path d="M6.2 2.8 L13.8 2.8 L12.9 8.6 L17 12.7 L3 12.7 L7.1 8.6 Z"/><path d="M10 12.7 L10 17.5"/>';
const s20 = '<path d="M6.2 2.8 L13.8 2.8 L12.9 8.6 L17 12.7 L3 12.7 L7.1 8.6 Z M10 12.7 L10 17.5" fill="currentColor" stroke="none"/>';
const o16 = '<path d="M5 2.2 L11 2.2 L10.3 7 L13.5 10.2 L2.5 10.2 L5.7 7 Z"/><path d="M8 10.2 L8 14"/>';
const s16 = '<path d="M5 2.2 L11 2.2 L10.3 7 L13.5 10.2 L2.5 10.2 L5.7 7 Z M8 10.2 L8 14" fill="currentColor" stroke="none"/>';
const data = { o20, s20: o20, o16, s16: o16 };

/** Pin (Objects). Outline and Solid, drawn at 20 px and fitted to 16. */
export function PinIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
