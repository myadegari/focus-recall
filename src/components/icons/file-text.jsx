// Hairline Icons · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/icons

import { HairlineIcon } from './icon-base';

const o20 = '<path d="M6 2.5 L13 2.5 L17 6.5 L17 17.5 L6 17.5 Z"/><path d="M13 2.5 L13 6.5 L17 6.5 M8.5 11 L14.5 11 M8.5 14 L14.5 14"/>';
const s20 = '<path d="M6 2.5 L13 2.5 L17 6.5 L17 17.5 L6 17.5 Z" fill="currentColor" stroke="none"/>';
const o16 = '<path d="M5 2 L10.5 2 L13.5 5 L13.5 14 L5 14 Z"/><path d="M10.5 2 L10.5 5 L13.5 5 M7 8.5 L11.5 8.5 M7 11.5 L11.5 11.5"/>';
const s16 = '<path d="M5 2 L10.5 2 L13.5 5 L13.5 14 L5 14 Z" fill="currentColor" stroke="none"/>';
const data = { o20, s20, o16, s16 };

/** File text (Objects). */
export function FileTextIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
