import { bubbles } from './bubbles.tsx';
import { copy } from './copy.tsx';
import { day } from './day.tsx';
import { garden } from './garden.tsx';
import { listen } from './listen.tsx';
import { look } from './look.tsx';
import { memory } from './memory.tsx';
import { mirror } from './mirror.tsx';
import { names } from './names.tsx';
import { rhyme } from './rhyme.tsx';
import { stars } from './stars.tsx';
import { story } from './story.tsx';
import { switchIt } from './switch.tsx';
import { trace } from './trace.tsx';

export const games = { memory, day, bubbles, stars, listen, story, look, copy, switch: switchIt, rhyme, names, trace, garden, mirror };
export type GameKey = keyof typeof games;
