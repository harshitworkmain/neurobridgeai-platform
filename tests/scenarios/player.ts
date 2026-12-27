/**
 * Made-up children who really play: each game is played touch by touch from a few numbers about the child, under the game's own rules.
 * The player counts its own rights and wrongs, so what the platform reports can be checked against what was really done.
 */
import type { EventData, Game, GameEvent } from '../../src/portal/games/engine.ts';
import { randomFrom } from '../../src/portal/games/engine.ts';
import { heightAt } from '../../src/portal/games/bubbles.logic.ts';
import { CLIP, poseData, type Move } from '../../src/portal/games/moves.logic.ts';

export type Skill = {
    /** Share of answers that are right */
    right: number;
    /** Usual time to answer in milliseconds, and how much it varies as a share of itself */
    pace: number; uneven: number;
    /** Share of stars and bubbles left alone, and of clouds touched */
    missed: number; hasty: number;
    /** How far the finger lands from the middle, as a share of the radius (a bubble forgives up to 1.15), and from the line, as a share of the board */
    off: number; wobble: number;
    /** Share of holds let go too early */
    letsGo: number;
    /** Whether the camera follows the body */
    followed: boolean;
};
export type Played = { events: GameEvent[]; finished: boolean; counted: { right: number; wrong: number } };
type Step = { t: number; type: string; data?: EventData; counts?: 'right' | 'wrong' } | null;

/** Bodies for Move Along: hands, hips and knees go up and down the way each move asks. Rough on purpose. */
function bodyDoing(move: Move, t: number) {
    const w = Math.sin(t / 300), up = Math.abs(w);
    const drop = move === 'squat' || move === 'frog' ? 0.35 * up : 0;
    const hands = move === 'armSwing' ? 0.45 * w : move === 'chest' || move === 'clap' ? 0.3 : move === 'tree' ? 0.8 : 0.1;
    const apart = move === 'clap' ? 0.05 + 0.3 * up : move === 'chest' ? 0.2 + 0.5 * up : 0.3;
    const lean = move === 'bodySwing' ? 0.2 * w : 0, turn = move === 'twist' ? 0.18 * w : 0;
    const knee = move === 'tree' ? 0.25 : 0;
    return [
        [lean, -0.62, 0], [0.18 + lean, -0.45, turn], [-0.18 + lean, -0.45, -turn], [0.26 + lean, -0.22 - hands / 3, turn], [-0.26 + lean, -0.22 - hands / 3, -turn],
        [apart + lean, -hands, turn], [-apart + lean, -hands, -turn], [0.1, 0, 0], [-0.1, 0, 0], [0.1 + drop / 2, 0.42 - drop, -drop], [-0.1 - drop / 2 - knee, 0.42 - drop - knee, -drop],
        [0.1, 0.84 - drop, 0], [-0.1, 0.84 - drop - knee, 0]
    ];
}

export function play(game: Game<any>, seed: number, level: number, skill: Skill, screen: { width: number }): Played {
    // Its own chance, so that the same child does not make the same slip in every game
    const chance = randomFrom(seed * 7 + level * 31 + game.key.length * 101 + game.key.charCodeAt(0));
    const wait = () => Math.max(160, skill.pace * (1 + skill.uneven * (chance() + chance() + chance() - 1.5) * 2));
    const share = screen.width < 600 ? 0.9 : 0.6; // the board's part of the screen
    const at = (x: number, y: number): EventData => ({ x, y, px: x * share, py: y / 2 });
    const pick = <T>(list: T[]) => list[Math.floor(chance() * list.length)];
    const answer = (t: number, good: boolean, data: (good: boolean) => EventData): Step => ({ t: t + wait(), type: 'tap', data: data(good), counts: good ? 'right' : 'wrong' });

    let s = game.start(seed, level), t = 0;
    const events: GameEvent[] = [], counted = { right: 0, wrong: 0 };
    // Fixed when the round starts: what this child does with each star or bubble
    const trials = (s.trials ?? s.bubbles ?? []).map((x: any) => {
        const miss = chance() < (x.star === false ? 1 - skill.hasty : skill.missed);
        return miss ? null : Math.round(x.at + (game.key === 'stars' ? Math.min(wait(), x.until - x.at - 20) : s.cross * (300 + 300 * chance())));
    });
    const seen = new Map<number, number>();
    let stroke = 0;

    const next: Record<string, () => Step> = {
        memory() {
            if (!s.hidden || s.open.length === 2) return null;
            s.seen.forEach((c: number) => seen.set(c, s.cards[c]));
            const free = s.cards.map((_: number, i: number) => i).filter((i: number) => !s.found.includes(i) && !s.open.includes(i));
            const partner = s.open.length ? [...seen.keys()].find(i => i !== s.open[0] && free.includes(i) && s.cards[i] === s.cards[s.open[0]]) : undefined;
            const fresh = free.filter((i: number) => !seen.has(i));
            const card = partner !== undefined && chance() < skill.right ? partner : pick(fresh.length && chance() < 0.8 ? fresh : free);
            return { t: t + wait(), type: 'tap', data: { card: card as number } };
        },
        day() {
            // Someone helps a child who finds none, or the game would never end
            const rest = s.order.slice(s.placed), good = rest.length === 1 || chance() < Math.max(skill.right, 0.2);
            return answer(t, good, ok => ({ step: ok ? rest[0] : pick(rest.slice(1)) as string }));
        },
        stars() {
            const when = trials.find((x: number | null) => x !== null && x > t);
            return when ? { t: when, type: 'tap' } : null;
        },
        bubbles() {
            const due = trials.map((x: number | null, i: number) => [x, i]).filter(([x]: [number | null]) => x !== null && x > t).sort((a: number[], b: number[]) => a[0] - b[0])[0];
            if (!due) return null;
            const [when, i] = due, b = s.bubbles[i], turn = chance() * 2 * Math.PI, far = skill.off * s.size / 2;
            return { t: when, type: 'tap', data: at(b.x + far * Math.cos(turn), heightAt(s, b, when) + far * Math.sin(turn)), counts: skill.off < 1.15 ? 'right' : 'wrong' };
        },
        listen() {
            if (s.since === null) return { t: t + 1200, type: 'heard', data: { by: 'device' } };
            const { items, targets } = s.rounds[s.at], target = targets[s.taps.length], last = s.taps.length === targets.length - 1;
            const good = chance() < (last ? skill.right : 1);
            const step = answer(t, good, ok => ({ item: ok ? target : (target + 1) % items.length }));
            return last ? step : { ...step!, counts: undefined };
        },
        story() {
            if (s.language === null) return { t: t + 10, type: 'language', data: { is: 'en' } };
            if (s.at < s.parts) return { t: t + 3000, type: 'next' };
            if (stroke < s.parts) {
                const part = stroke++;
                return chance() < skill.right ? { t: t + wait(), type: 'told', data: { part }, counts: 'right' } : next.story();
            }
            return { t: t + 15_000, type: 'end' };
        },
        look: () => answer(t, chance() < skill.right, ok => ({ item: ok ? s.rounds[s.at].target : (s.rounds[s.at].target + 1) % s.rounds[s.at].items.length })),
        copy() {
            if (s.shown === null) return null;
            if (s.went === null && chance() < 0.9) return { t: t + wait(), type: 'went' };
            const good = chance() < skill.right;
            return { t: t + 1500, type: 'mark', data: { result: good ? 'copied' : pick(['partly', 'not']) }, counts: good ? 'right' : 'wrong' };
        },
        switch() {
            const { item, rule } = s.cards[s.at], box = s.bins.findIndex((b: any) => b[rule] === item[rule]);
            return answer(t, chance() < skill.right, ok => ({ box: ok ? box : 1 - box }));
        },
        rhyme() {
            if (s.language === null) return { t: t + 10, type: 'language', data: { is: 'en' } };
            if (s.since === null) return { t: t + 1200, type: 'heard', data: { by: 'device' } };
            const { asked, options } = s.rounds[s.at];
            return answer(t, chance() < skill.right, ok => ({ word: ok ? asked : options.find((o: number) => o !== asked) }));
        },
        names() {
            if (s.began === null) return { t: t + 500, type: 'go' };
            while (stroke < s.list.length) {
                const item = stroke++;
                if (chance() >= skill.right) return { t: t + wait(), type: 'tap', data: { item }, counts: 'wrong' };
            }
            return { t: t + s.list.length * skill.pace, type: 'end' };
        },
        trace() {
            const path = s.paths[s.at], i = s.marks.length;
            if (!s.drawing) return { t: t + 600, type: 'down', data: at(...path[0] as [number, number]) };
            if (i >= path.length * 1.5) return { t: t + 400, type: 'skip' };
            const [x, y] = path[Math.min(i, path.length - 1)], swing = i < path.length ? skill.wobble * Math.sin(i * 0.7) : 0;
            return { t: t + skill.pace / 25 * (1 + skill.uneven * chance()), type: 'move', data: at(x + swing, y + swing) };
        },
        garden() {
            if (s.downAt === null) return { t: t + wait(), type: 'down' };
            if (stroke === s.downAt) return null; // holds on until the flower opens
            stroke = s.downAt;
            return chance() < skill.letsGo ? { t: s.downAt + s.hold / 2, type: 'up', counts: 'wrong' } : null;
        },
        mirror: () => ({ t: t + 3000, type: 'next' }),
        letters() {
            if (s.started === null) return { t: t + 500, type: 'go' };
            const { item } = s;
            if (item.memory && !s.hidden) return null;
            const free = item.tiles.map((_: string, i: number) => i).filter((i: number) => !s.used.includes(i));
            const fits = (i: number) => item.target !== null ? item.tiles[i] === item.target : item.wrong !== null ? i === item.wrong : item.tiles[i] === item.need[s.progress];
            const [good, bad] = [free.filter(fits), free.filter((i: number) => !fits(i))];
            // Reading a letter takes longer than touching a picture: the children of the study behind the reading model touched 5 to 8 in one question
            return answer(t + 2.75 * skill.pace, !bad.length || chance() < skill.right, ok => ({ tile: pick(ok ? good : bad) as number }));
        },
        moves() {
            if (skill.followed && !s.camera) return { t: 0, type: 'camera' };
            if (s.shown === null) return null;
            const since = t - s.shown;
            if (skill.followed && since + 100 < CLIP) return { t: t + 100, type: 'pose', data: poseData(bodyDoing(s.turns[s.at], since), 0.5, 0.4, 0.2) };
            const good = chance() < skill.right;
            return { t: s.shown + CLIP + 500, type: 'mark', data: { result: good ? 'copied' : pick(['partly', 'not']) }, counts: good ? 'right' : 'wrong' };
        }
    };

    while (!game.done(s) && events.length < 2990) {
        const auto = game.next(s);
        let step = next[game.key]();
        if (auto && (!step || Math.round(step.t) >= auto.at)) step = { t: auto.at, type: auto.type };
        if (!step) break;
        t = Math.max(t, Math.round(step.t));
        const event = { t, type: step.type, data: ('data' in step && step.data) || {} };
        events.push(event);
        if ('counts' in step && step.counts) counted[step.counts]++;
        s = game.apply(s, event);
    }
    return { events, finished: game.done(s), counted };
}
