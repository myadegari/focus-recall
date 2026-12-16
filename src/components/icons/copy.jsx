// Hairline Icons · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/icons

import { HairlineIcon } from './icon-base';

const o20 = '<rect x="8" y="8" width="10" height="10" rx="1.5"/><path d="M15 8 V5.5 A1.5 1.5 0 0 0 13.5 4 H5.5 A1.5 1.5 0 0 0 4 5.5 V13.5 A1.5 1.5 0 0 0 5.5 15 H8"/>';
const s20 = o20;
const o16 = '<rect x="6.5" y="6.5" width="8" height="8" rx="1.2"/><path d="M12 6.5 V4.5 A1.2 1.2 0 0 0 10.8 3.3 H4.5 A1.2 1.2 0 0 0 3.3 4.5 V10.8 A1.2 1.2 0 0 0 4.5 12 H6.5"/>';
const s16 = o16;
const data = { o20, s20: o20, o16, s16: o16 };

/** Copy (Actions). */
export function CopyIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
