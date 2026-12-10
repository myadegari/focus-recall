// Drawn to match the Hairline set: 20 px at 1.75 stroke, 16 px at 1.5.

import { HairlineIcon } from './icon-base';

const o20 = '<path d="M15.73 7.91 L17.78 8.63 L17.78 11.37 L15.73 12.09 L15.53 12.58 L16.47 14.53 L14.53 16.47 L12.58 15.53 L12.09 15.73 L11.37 17.78 L8.63 17.78 L7.91 15.73 L7.42 15.53 L5.47 16.47 L3.53 14.53 L4.47 12.58 L4.27 12.09 L2.22 11.37 L2.22 8.63 L4.27 7.91 L4.47 7.42 L3.53 5.47 L5.47 3.53 L7.42 4.47 L7.91 4.27 L8.63 2.22 L11.37 2.22 L12.09 4.27 L12.58 4.47 L14.53 3.53 L16.47 5.47 L15.53 7.42 Z" stroke-linejoin="round"/><circle cx="10" cy="10" r="2.6"/>';
const o16 = '<path d="M12.59 6.33 L14.22 6.90 L14.22 9.10 L12.59 9.67 L12.42 10.06 L13.18 11.63 L11.63 13.18 L10.06 12.42 L9.67 12.59 L9.10 14.22 L6.90 14.22 L6.33 12.59 L5.94 12.42 L4.37 13.18 L2.82 11.63 L3.58 10.06 L3.41 9.67 L1.78 9.10 L1.78 6.90 L3.41 6.33 L3.58 5.94 L2.82 4.37 L4.37 2.82 L5.94 3.58 L6.33 3.41 L6.90 1.78 L9.10 1.78 L9.67 3.41 L10.06 3.58 L11.63 2.82 L13.18 4.37 L12.42 5.94 Z" stroke-linejoin="round"/><circle cx="8" cy="8" r="2.08"/>';
const data = { o20, s20: o20, o16, s16: o16 };

/** Gear (Settings). Outline and Solid, drawn at 20 px and fitted to 16. */
export function SettingsIcon(props) {
  return <HairlineIcon {...props} data={data} />;
}
