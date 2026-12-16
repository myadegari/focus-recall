// Hairline Icons · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/icons

import { HairlineIcon } from './icon-base';

const o20 = '<circle cx="9" cy="9" r="5.25"/><path d="M13 13l3.5 3.5"/>';
const o16 = '<circle cx="7.5" cy="7.5" r="4.25"/><path d="M11 11l2.5 2.5"/>';
const data = { o20, s20: o20, o16, s16: o16 };

/** Search (Interface). Outline and Solid, drawn at 20 px and fitted to 16. */
export function SearchIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
