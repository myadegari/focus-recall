// Hairline Icons · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/icons

import { HairlineIcon } from './icon-base';

const o20 = '<path d="M13.6 3.4a1.9 1.9 0 0 1 2.7 0l.3.3a1.9 1.9 0 0 1 0 2.7L7 16H4v-3z"/><path d="M12.2 4.8 15.2 7.8"/>';
const s20 = o20;
const o16 = '<path d="M10.9 2.7a1.5 1.5 0 0 1 2.2 0l.2.2a1.5 1.5 0 0 1 0 2.2L5.6 12.8H3.2v-2.4z"/><path d="M9.8 3.8 12.2 6.2"/>';
const s16 = o16;
const data = { o20, s20: o20, o16, s16: o16 };

/** Pencil (Edit). */
export function PencilIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
