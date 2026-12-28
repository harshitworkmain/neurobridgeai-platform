/** The child's day as a row of pictures: the same steps every day, with the practice of the plan in between. */
import type { Activity, Log } from './pages/Plan.tsx';

export type Routine = 'wake' | 'breakfast' | 'school' | 'lunch' | 'rest' | 'outside' | 'dinner' | 'story' | 'sleep';
export type Step = { at: number; routine: Routine } | { at: number; activity: Activity; done: boolean };

const ROUTINE: [number, Routine][] = [[420, 'wake'], [480, 'breakfast'], [600, 'school'], [750, 'lunch'], [810, 'rest'], [1020, 'outside'], [1170, 'dinner'], [1230, 'story'], [1260, 'sleep']];
/** Between the steps above, so practice never takes the place of food, rest or play */
const PRACTICE = [540, 960, 1080, 690];

/** `later` moves the whole day by that many minutes. What was practised often enough this week is left out, unless it was done today. */
export function dayOf(activities: Activity[], logs: Log[], today: string, weekStart: string, later = 0): Step[] {
    const open = activities.filter(a => !a.endedAt).map(activity => {
        const own = logs.filter(l => l.activityId === activity.id);
        return { activity, done: own.some(l => l.doneOn === today), enough: own.filter(l => l.doneOn > weekStart).length >= activity.timesAWeek };
    }).filter(a => a.done || !a.enough).slice(0, PRACTICE.length);
    return [...ROUTINE.map(([at, routine]) => ({ at: at + later, routine })), ...open.map(({ activity, done }, i) => ({ at: PRACTICE[i] + later, activity, done }))].sort((a, b) => a.at - b.at);
}
/** The step that is going on, or -1 before the day begins */
export const stepNow = (steps: Step[], minutes: number) => steps.findLastIndex(s => s.at <= minutes);
