import { useQuery } from '@tanstack/react-query';
import { BookOpen, Bot, Brain, Ear, Eye, Hand, PersonStanding, SpellCheck, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { get } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { StoryBox } from '../StoryBox.tsx';
import { Chip, Notice, Section, Title, Waiting } from '../ui.tsx';
import { ChildTop, useChild } from './Child.tsx';

type Head = 'speech' | 'movement' | 'touch' | 'story' | 'attention' | 'looking' | 'dyslexia';
type Signal = 'clear' | 'some' | 'none' | 'unknown';
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- every head writes its own kind of note
type Output = Record<string, any>;
export type Note = { id: string; head: Head; sourceId: string; model: string; state: 'done' | 'waiting' | 'no_answer'; output: Output; happenedAt: string };
type HeadNotes = {
    head: Head; advisory: boolean; signal: Signal; facts: Output; remarks: Head[]; ready: boolean;
    models: { variant: string; trainedOn: string; scores: unknown }[]; notes: Note[];
};
export type Notes = { overall: { level: 'look' | 'watch' | 'nothing' | 'unknown'; first: Head[]; advisory: Head[] }; heads: HeadNotes[] };

const icons: Record<Head, LucideIcon> = { speech: Ear, movement: PersonStanding, touch: Hand, story: BookOpen, attention: Brain, looking: Eye, dyslexia: SpellCheck };
const percent = (share: number) => Math.round(share * 100);
const PARTS = ['Char', 'Sett', 'IE', 'Plan', 'Act', 'Con', 'ENP'];

export const useModelNotes = (id: string, wanted = true) => useQuery({ queryKey: ['child', id, 'model-notes'], queryFn: () => get<Notes>(`/children/${id}/model-notes`), enabled: wanted });

function useWords() {
    const { t } = useTranslation();
    return {
        names: (list: string[], of: (name: string) => string) => list.map(of).join(t('models.and')) || t('models.lines.nothing'),
        partName: (part: string) => t(`models.parts.${part as 'Char'}`)
    };
}
/** One note in words */
export function useNoteLine() {
    const { t } = useTranslation();
    const { names, partName } = useWords();
    return ({ head, state, output: o }: Note) => {
        if (state === 'waiting') return t('models.waiting');
        if (state === 'no_answer') return t(`models.reasons.${o.reason as 'too_few'}`);
        switch (head) {
            case 'touch': return t('models.lines.touch', { percent: percent(o.chance), cut: percent(o.cut) });
            case 'attention': return t('models.lines.attention', { percent: percent(o.score), cut: o.cut === null ? '—' : percent(o.cut), ...o.reference });
            case 'looking': return t('models.lines.looking', { game: t(`games.names.${o.game as 'stars'}`), seconds: o.seconds, on: percent(o.on / o.seconds), elsewhere: percent(o.elsewhere / o.seconds), unseen: percent(o.unseen / o.seconds) });
            case 'dyslexia': return t('models.lines.dyslexia', { percent: percent(o.chance), cut: percent(o.cut), right: o.right, wrong: o.wrong });
            case 'story': {
                // The database keeps no order, so the parts are named in the order a story has them
                const parts = PARTS.filter(p => p in o.parts);
                return t('models.lines.story', { words: o.words, found: names(parts.filter(p => o.parts[p].there), partName), missing: names(parts.filter(p => !o.parts[p].there), partName) });
            }
            case 'movement': return t('models.lines.movement', o);
            case 'speech': return t('models.lines.speech', { flagged: o.flagged.length, sounds: o.sounds, list: o.flagged.map((f: { word: string; sound: string }) => `${f.sound} (${f.word})`).join(t('models.and')) });
        }
    };
}

/** What the models noticed, for the child's professionals only. Words, never one combined number. */
export function ModelsPage() {
    const id = useParams().childId!;
    const { t } = useTranslation();
    const child = useChild(id);
    const notes = useModelNotes(id);
    const { names, partName } = useWords();
    const line = useNoteLine();
    if (!child.data || !notes.data) return <Waiting error={child.error ?? notes.error} retry={notes.refetch} />;
    const { overall, heads } = notes.data;
    const headName = (head: string) => t(`models.heads.${head as Head}`);

    const fact = (h: HeadNotes) => {
        const f = h.facts;
        switch (h.head) {
            case 'touch': return t('models.facts.touch', f);
            case 'speech': return f.sounds.length ? t('models.facts.speech', { sounds: names(f.sounds.map((x: { sound: string }) => x.sound), x => x) }) : t('models.facts.speechNone', f);
            case 'story': return f.missing.length ? t('models.facts.story', { parts: names(f.missing, partName) }) : t('models.facts.storyNone');
            case 'movement': return t('models.facts.movement', f);
            case 'attention': return t('models.facts.attention', f);
            case 'looking': return t('models.facts.looking', f);
            case 'dyslexia': return t(f.flagged ? 'models.facts.dyslexiaYes' : 'models.facts.dyslexiaNo');
        }
    };
    return (
        <div className="space-y-6">
            <ChildTop child={child.data} />
            <Title>{t('models.title')}</Title>
            <Notice tone="warning">{t('models.text')}</Notice>
            <Section title={t('models.overall')} icon={Bot}>
                <p className="text-lg font-semibold" data-level={overall.level}>{t(`models.levels.${overall.level}`, { heads: names(overall.first, headName) })}</p>
                {overall.advisory.length > 0 && <p className="text-slate-600">{t('models.also', { heads: names(overall.advisory, headName) })}</p>}
            </Section>
            {heads.map(h => (
                <Section key={h.head} title={headName(h.head)} icon={icons[h.head]}>
                    <div data-head={h.head} data-signal={h.signal} className="space-y-3">
                        <p className="flex flex-wrap gap-2">
                            <Chip tone={h.signal === 'clear' ? 'sun' : h.signal === 'none' ? 'good' : 'plain'}>{t(`models.signals.${h.signal}`)}</Chip>
                            {h.advisory && <Chip>{t('models.advisory')}</Chip>}
                        </p>
                        <p className="text-slate-600">{t(`models.from.${h.head}`)} {t(`models.limits.${h.head}`)} {h.advisory && t('models.advisoryText')}</p>
                        {!h.ready && <Notice>{t('models.notReady')}</Notice>}
                        {h.signal !== 'unknown' && <p className="font-semibold">{fact(h)}</p>}
                        {h.remarks.map(other => <p key={other}>{t('models.remark', { head: headName(other) })}</p>)}
                        {h.head === 'story' && <details><summary className="min-h-11 cursor-pointer py-2 font-semibold">{t('models.addStory')}</summary><StoryBox childId={id} /></details>}
                        <h3 className="pt-2 font-bold">{t('models.notes')}</h3>
                        {h.notes.length === 0 ? <p className="text-slate-600">{t('models.none')}</p> : (
                            <ul className="divide-y divide-slate-200">
                                {h.notes.map(n => (
                                    <li key={n.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2" data-state={n.state}>
                                        <span className="min-w-0 flex-1 basis-64 [overflow-wrap:anywhere]">{line(n)}{n.model && <span className="block text-sm text-slate-600">{t('models.trained', { model: n.model })}</span>}</span>
                                        <time dateTime={n.happenedAt} className="shrink-0 text-slate-600">{formatDate(n.happenedAt, { day: 'numeric', month: 'short', year: 'numeric' })}</time>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </Section>
            ))}
        </div>
    );
}
