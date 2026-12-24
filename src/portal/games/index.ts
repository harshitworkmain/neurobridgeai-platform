import { bubbles } from './bubbles.tsx';
import { day } from './day.tsx';
import { listen } from './listen.tsx';
import { memory } from './memory.tsx';
import { stars } from './stars.tsx';

export const games = { memory, day, bubbles, stars, listen };
export type GameKey = keyof typeof games;
