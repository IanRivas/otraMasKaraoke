import { Component, input } from '@angular/core';

const paths = {
  catalog: 'M3 4h3v16H3z M10 4v16 M14 5l3-1 4 15-3 1z',
  tv: 'M4 4h16q2 0 2 2v11q0 2-2 2H4q-2 0-2-2V6q0-2 2-2 M8 22h8',
  link: 'M10 13a5 5 0 0 0 7.6.5l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7 M14 11a5 5 0 0 0-7.6-.5l-3 3a5 5 0 0 0 7.1 7.1l1.7-1.7',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0 M16 16l5 5',
  shuffle: 'M3 6h2c6.5 0 7.5 12 14 12h2m-3-3 3 3-3 3 M3 18h2c2.2 0 3.7-1.5 5-3.4 M14 9.4C15.3 7.5 16.8 6 19 6h2m-3-3 3 3-3 3',
  sound: 'M2 10v4M7 5v14M12 2v20M17 7v10M22 10v4',
  sparkles: 'M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4Z M19 2v6M16 5h6 M20 17v4M18 19h4',
  gamepad: 'M7 5h10q3 0 4 5l1 6q.5 5-3 3l-3-3H8l-3 3q-3.5 2-3-3l1-6q1-5 4-5Z M6 11h4M8 9v4M15 12h.25M18 10h.25',
  heart: 'M20.5 5.5a5.4 5.4 0 0 0-7.6 0l-.9.9-.9-.9a5.4 5.4 0 0 0-7.6 7.6L12 21l8.5-7.9a5.4 5.4 0 0 0 0-7.6Z',
  copy: 'M10 9h9q2 0 2 2v8q0 2-2 2h-9q-2 0-2-2v-8q0-2 2-2Z M16 5q0-2-2-2H5q-2 0-2 2v9q0 2 2 2',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  list: 'M8 5h13M8 12h13M8 19h13 M3 5h.6M3 12h.6M3 19h.6',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2q-8 10 0 20 8-10 0-20',
  close: 'M6 6l12 12 M6 18 18 6',
  down: 'M6 9l6 6 6-6',
  right: 'M9 5l7 7-7 7',
  back: 'M21 12H3m8-8-8 8 8 8',
  check: 'M4 12l5 5L20 6',
  external: 'M14 3h7v7 M21 3 10 14 M10 4H5q-2 0-2 2v13q0 2 2 2h13q2 0 2-2v-5',
  play: 'M6 4q0-2 2-1l13 8q1.6 1 0 2L8 21q-2 1-2-1Z',
  note: 'M9 17V5l12-2v12 M9 17.5a3.5 2.8 0 1 1-7 0 3.5 2.8 0 1 1 7 0 M21 15.5a3.5 2.8 0 1 1-7 0 3.5 2.8 0 1 1 7 0'
};

@Component({
  selector: 'om-icon',
  host: { 'aria-hidden': 'true' },
  template: `<svg viewBox="0 0 24 24" width="100%" height="100%" stroke="currentColor"
    stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path [attr.d]="paths[name()]" />
  </svg>`
})
export class Icon {
  readonly name = input.required<keyof typeof paths>();
  readonly paths = paths;
}
