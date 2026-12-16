// Hairline Icons · MIT License
// Copyright (c) 2026 Hairline UI · https://hairlineui.com/icons

import { HairlineIcon } from './icon-base';

const o20 = '<path d="M2.5 5.5 L2.5 16.5 L17.5 16.5 L17.5 7.5 L7.5 7.5 L5.5 5.5 Z"/>';
const s20 = '<path d="M2.5 5.5 L2.5 16.5 L17.5 16.5 L17.5 7.5 L7.5 7.5 L5.5 5.5 Z" fill="currentColor" stroke="none"/>';
const o16 = '<path d="M2 4.5 L2 13.5 L14 13.5 L14 6 L6 6 L4.5 4.5 Z"/>';
const s16 = '<path d="M2 4.5 L2 13.5 L14 13.5 L14 6 L6 6 L4.5 4.5 Z" fill="currentColor" stroke="none"/>';
const data = { o20, s20, o16, s16 };

/** Folder (Objects). */
export function FolderIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
