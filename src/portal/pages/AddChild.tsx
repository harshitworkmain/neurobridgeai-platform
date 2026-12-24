import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { post } from '../api.ts';
import { useDraft } from '../draft.ts';
import { useMe } from '../session.tsx';
import { Back, Button, Field, Problem, Steps, useProblem, useStepHeading, Waiting } from '../ui.tsx';

const TOTAL = 4;
type Draft = { at: number; name: string; birthDate: string; relationship: string; homeLanguages: string[] };
export const option = 'flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl bg-white px-4 py-3 font-semibold ring-2 ring-inset ring-slate-300 hover:ring-slate-500 has-checked:bg-primary-50 has-checked:ring-primary-700 has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-primary-500';

/** One question on each screen. What is typed survives a refresh. */
export function AddChild() {
    const { t } = useTranslation();
    const problem = useProblem();
    const navigate = useNavigate();
    const cache = useQueryClient();
    const me = useMe();
    const [today] = useState(() => new Date().toLocaleDateString('en-CA'));
    const { value: d, set, ready, drop } = useDraft<Draft>(`child:${me.data!.account!.id}`, () => ({ at: 0, name: '', birthDate: '', relationship: 'mother', homeLanguages: [] }));
    const heading = useStepHeading(d.at);
    const save = useMutation({
        mutationFn: () => post<{ id: string }>('/children', { name: d.name, birthDate: d.birthDate, relationship: d.relationship, homeLanguages: d.homeLanguages }),
        onSuccess: async ({ id }) => {
            drop();
            await cache.invalidateQueries({ queryKey: ['children'] });
            navigate(`/app/children/${id}`, { replace: true });
        }
    });
    if (!ready) return <div className="p-6"><Waiting /></div>;
    const change = (part: Partial<Draft>) => set(old => ({ ...old, ...part }));
    function submit(event: FormEvent) {
        event.preventDefault();
        if (d.at < TOTAL - 1) change({ at: d.at + 1 });
        else save.mutate();
    }
    const head = (text: string) => <h1 {...heading} className="text-4xl font-bold outline-none!">{text}</h1>;
    return (
        <div className="mx-auto max-w-xl space-y-8 px-5 py-6 sm:py-12">
            <div className="space-y-4">
                <Back to="/app">{t('app.leave')}</Back>
                <Steps at={d.at} total={TOTAL} />
                <p className="text-slate-600">{t('addChild.title')}, {t('checkIn.step', { n: d.at + 1, total: TOTAL })}</p>
            </div>
            <form onSubmit={submit} className="space-y-7">
                <div key={d.at} className="slide space-y-6">
                    {d.at === 0 && <>{head(t('addChild.askName'))}<Field label={t('addChild.name')} name="name" maxLength={100} autoComplete="off" value={d.name} onChange={e => change({ name: e.target.value })} required /></>}
                    {d.at === 1 && <>{head(t('addChild.askBirth', { name: d.name }))}<Field label={t('addChild.birthDate')} hint={t('addChild.birthHint')} name="birthDate" type="date" min="2000-01-01" max={today} value={d.birthDate} onChange={e => change({ birthDate: e.target.value })} required /></>}
                    {d.at === 2 && (
                        <>{head(t('addChild.askRelationship', { name: d.name }))}
                            <fieldset><legend className="mb-3 font-semibold">{t('addChild.relationship')}</legend>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {Object.entries(t('addChild.relationships', { returnObjects: true })).map(([value, label]) => <label key={value} className={option}><input type="radio" name="relationship" value={value} checked={d.relationship === value} onChange={() => change({ relationship: value })} className="size-5" />{label}</label>)}
                                </div>
                            </fieldset></>
                    )}
                    {d.at === 3 && (
                        <>{head(t('addChild.askLanguages', { name: d.name }))}
                            <fieldset><legend className="mb-3 font-semibold">{t('addChild.languages')}</legend>
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                                    {Object.entries(t('addChild.languageNames', { returnObjects: true })).map(([value, label]) => <label key={value} className={option}><input type="checkbox" value={value} checked={d.homeLanguages.includes(value)} onChange={e => change({ homeLanguages: e.target.checked ? [...d.homeLanguages, value] : d.homeLanguages.filter(l => l !== value) })} className="size-5" />{label}</label>)}
                                </div>
                            </fieldset></>
                    )}
                </div>
                <Problem>{save.error && problem(save.error)}</Problem>
                <div className="flex flex-wrap gap-3">
                    {d.at > 0 && <Button look="secondary" onClick={() => change({ at: d.at - 1 })}>{t('app.back')}</Button>}
                    <Button type="submit" className="min-w-40 flex-1 sm:flex-none" disabled={save.isPending}>{t(d.at < TOTAL - 1 ? 'app.next' : 'addChild.submit')}{d.at < TOTAL - 1 && <ArrowRight aria-hidden className="size-5" />}</Button>
                </div>
            </form>
        </div>
    );
}
