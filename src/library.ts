export interface Song {
  id: string;
  code: string;
  name: string;
  title?: string;
  channel?: string;
  artist: string;
  genres: string[];
  category?: Category;
  aliases: string[];
  language: string;
  art?: number;
  thumbnail?: string;
  duration?: number;
  embeddable?: boolean;
}

export interface Catalog {
  demo: boolean;
  updatedAt: string;
  songs: Song[];
}

export const genres = ['Rock nacional', 'Pop', 'Cumbia', 'Cuarteto', 'Reggaetón', 'Baladas', 'Folklore', 'Rock internacional'];
export const categories = ['Anime', 'Juegos'] as const;
export type Category = typeof categories[number];
export const unknown = 'Sin clasificar';

export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function indexSong(song: Song) {
  const text = normalize([song.name, song.artist, song.title, ...song.aliases, song.category, ...song.genres].join(' '));
  const genres = song.genres.length ? song.genres : [unknown];
  return {
    ...song, text, joined: text.replaceAll(' ', ''),
    genres, classification: [song.category, ...genres].filter(Boolean).join(' · '),
    language: song.language || unknown,
    time: timeLabel(song.duration),
    position: song.art == null ? '' : (song.art % 4) * 100 / 3 + '% ' + Math.floor(song.art / 4) * 25 + '%'
  };
}

export type Track = ReturnType<typeof indexSong>;

export function search(songs: Track[], query: string) {
  const clean = normalize(query);
  if (!clean) return songs;
  const terms = clean.split(' ');
  const number = /^\d+$/.test(clean) ? clean.replace(/^0+(?=\d)/, '').padStart(3, '0') : '';
  const compact = terms.join('');
  const matches: Track[] = [];
  for (const song of songs) {
    if (number === song.code) matches.unshift(song);
    else if (terms.every(term => song.text.includes(term) || (/^\d+$/.test(term) && song.code === term.padStart(3, '0')))
      || song.joined.includes(compact)) matches.push(song);
  }
  return matches;
}

export function timeLabel(t?: number): string {
  if (!t) return '';
  const two = (n: number) => String(n).padStart(2, '0');
  const minutes = Math.floor(t / 60);
  return (minutes >= 60 ? Math.floor(minutes / 60) + ':' + two(minutes % 60) : minutes) + ':' + two(t % 60);
}

export function songText(s: Song): string {
  return ['#' + s.code, s.name, s.artist].filter(Boolean).join(' · ');
}
