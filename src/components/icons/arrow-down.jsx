// Hairline Icons · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/icons

import { HairlineIcon } from './icon-base';

const o20 = '<path d="M10 4v12"/><path d="M5 11l5 5 5-5"/>';
const s20 = o20;
const o16 = '<path d="M8 3.2v9.6"/><path d="M4 8.8l4 4 4-4"/>';
const s16 = o16;
const data = { o20, s20: o20, o16, s16: o16 };

/** Arrow down (Low). */
export function ArrowDownIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
