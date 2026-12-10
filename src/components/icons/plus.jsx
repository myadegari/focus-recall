// Hairline Icons · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/icons

import { HairlineIcon } from './icon-base';

const o20 = '<path d="M10 3.76 L10 16.24 M3.76 10 L16.24 10"/>';
const o16 = '<path d="M8.25 3.25 L8.25 13.24 M3.25 8.25 L13.24 8.25"/>';
const data = { o20, s20: o20, o16, s16: o16 };

/** Plus (Interface). Outline and Solid, drawn at 20 px and fitted to 16. */
export function PlusIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
