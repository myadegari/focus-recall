// Hairline Icons · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/icons

import { HairlineIcon } from './icon-base';

const dots20 = '<circle cx="10" cy="4.5" r="1.35" fill="currentColor" stroke="none"/><circle cx="10" cy="10" r="1.35" fill="currentColor" stroke="none"/><circle cx="10" cy="15.5" r="1.35" fill="currentColor" stroke="none"/>';
const dots16 = '<circle cx="8" cy="3.6" r="1.2" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="1.2" fill="currentColor" stroke="none"/><circle cx="8" cy="12.4" r="1.2" fill="currentColor" stroke="none"/>';
const data = { o20: dots20, s20: dots20, o16: dots16, s16: dots16 };

/** More (Actions). */
export function MoreIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
