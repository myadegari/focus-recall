// Hairline Icons · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/icons

import { HairlineIcon } from './icon-base';

const o20 = '<path d="M5 10h10"/>';
const s20 = o20;
const o16 = '<path d="M4 8h8"/>';
const s16 = o16;
const data = { o20, s20: o20, o16, s16: o16 };

/** Minus (No priority). */
export function MinusIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
