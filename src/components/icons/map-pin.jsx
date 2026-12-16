// Hairline Icons · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/icons

import { HairlineIcon } from './icon-base';

const o20 = '<path d="M10 17.5 C10 17.5 4 12.2 4 8.5 A6 6 0 0 1 16 8.5 C16 12.2 10 17.5 10 17.5 Z"/><path d="M10 10.5 A2 2 0 1 0 10 6.5 A2 2 0 0 0 10 10.5 Z"/>';
const s20 = '<path d="M10 17.5 C10 17.5 4 12.2 4 8.5 A6 6 0 0 1 16 8.5 C16 12.2 10 17.5 10 17.5 Z" fill="currentColor" stroke="none"/><path d="M10 10.5 A2 2 0 1 0 10 6.5 A2 2 0 0 0 10 10.5 Z" fill="currentColor" stroke="none"/>';
const o16 = '<path d="M8 14 C8 14 3.25 9.8 3.25 7 A4.75 4.75 0 0 1 12.75 7 C12.75 9.8 8 14 8 14 Z"/><path d="M8 8.6 A1.6 1.6 0 1 0 8 5.4 A1.6 1.6 0 0 0 8 8.6 Z"/>';
const s16 = '<path d="M8 14 C8 14 3.25 9.8 3.25 7 A4.75 4.75 0 0 1 12.75 7 C12.75 9.8 8 14 8 14 Z" fill="currentColor" stroke="none"/><path d="M8 8.6 A1.6 1.6 0 1 0 8 5.4 A1.6 1.6 0 0 0 8 8.6 Z" fill="currentColor" stroke="none"/>';
const data = { o20, s20, o16, s16 };

/** Map pin (Objects). */
export function MapPinIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
