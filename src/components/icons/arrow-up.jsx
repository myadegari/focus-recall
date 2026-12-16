// Hairline Icons · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/icons

import { HairlineIcon } from './icon-base';

const o20 = '<path d="M10 16V4"/><path d="M5 9 10 4l5 5"/>';
const s20 = o20;
const o16 = '<path d="M8 12.8V3.2"/><path d="M4 7.2 8 3.2l4 4"/>';
const s16 = o16;
const data = { o20, s20: o20, o16, s16: o16 };

/** Arrow up (Urgent). */
export function ArrowUpIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
