// Hairline Icons · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/icons

import { HairlineIcon } from './icon-base';

const o20 = '<rect x="2.5" y="4" width="15" height="12" rx="2.5"/><path d="M8 4 L8 16"/>';
const o16 = '<rect x="2" y="3.25" width="12" height="9.5" rx="2"/><path d="M6.4 3.25 L6.4 12.75"/>';
const data = { o20, s20: o20, o16, s16: o16 };

/** Panel left (Layout). Outline and Solid, drawn at 20 px and fitted to 16. */
export function PanelLeftIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
