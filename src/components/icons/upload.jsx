// Drawn to match the Hairline set: 20 px at 1.75 stroke, 16 px at 1.5.

import { HairlineIcon } from './icon-base';

const o20 = '<path d="M10 12.4 L10 3.90 M6.36 7.54 L10 3.90 L13.64 7.54 M4.40 16.40 L15.60 16.40"/>';
const o16 = '<path d="M8 9.9 L8 3.30 M5.09 6.21 L8 3.30 L10.91 6.21 M3.50 13.10 L12.50 13.10"/>';
const data = { o20, s20: o20, o16, s16: o16 };

/** Upload (Actions). Outline and Solid, drawn at 20 px and fitted to 16. */
export function UploadIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
