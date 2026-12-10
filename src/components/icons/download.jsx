// Drawn to match the Hairline set: 20 px at 1.75 stroke, 16 px at 1.5.

import { HairlineIcon } from './icon-base';

const o20 = '<path d="M10 3.6 L10 12.10 M6.36 8.46 L10 12.10 L13.64 8.46 M4.40 16.40 L15.60 16.40"/>';
const o16 = '<path d="M8 2.9 L8 9.70 M5.09 6.79 L8 9.70 L10.91 6.79 M3.50 13.10 L12.50 13.10"/>';
const data = { o20, s20: o20, o16, s16: o16 };

/** Download (Actions). Outline and Solid, drawn at 20 px and fitted to 16. */
export function DownloadIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
