import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { get, post } from './api.ts';
import { Button, Problem, Select, TextArea, useProblem } from './ui.tsx';

type Story = { id: string; sessionId: string | null; recordingId: string | null; language: string; body: string; createdAt: string };

/** Where an adult types what the child said, word for word. The story model can only read typed English. */
export function StoryBox({ childId, sessionId = null }: { childId: string; sessionId?: string | null }) {
    const { t, i18n } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const key = ['child', childId, 'stories'];
    const stories = useQuery({ queryKey: key, queryFn: () => get<Story[]>(`/children/${childId}/stories`) });
    // One id for each story, so a story sent twice after a lost connection is saved once
    const [id, setId] = useState(() => crypto.randomUUID());
    const save = useMutation({
        mutationFn: (body: { language: string; body: string }) => post(`/children/${childId}/stories`, { id, sessionId, recordingId: null, ...body }),
        onSuccess: () => {
            setId(crypto.randomUUID());
            // The story model reads a new story a moment after it is saved, so its note is asked for a little later
            setTimeout(() => void cache.invalidateQueries({ queryKey: ['child', childId, 'model-notes'] }), 1500);
            return cache.invalidateQueries({ queryKey: ['child', childId] });
        }
    });
    const typed = stories.data?.filter(s => s.sessionId === sessionId).length ?? 0;
    return (
        <form className="space-y-4" onSubmit={e => {
            e.preventDefault();
            const form = e.currentTarget, data = new FormData(form);
            save.mutate({ language: String(data.get('language')), body: String(data.get('body')) }, { onSuccess: () => form.reset() });
        }}>
            <p className="text-slate-600">{t('games.storyTypeText')}</p>
            <Problem>{save.error && problem(save.error)}</Problem>
            <Select label={t('games.storyLanguage')} name="language" defaultValue={i18n.language === 'hi' ? 'hi' : 'en'} options={{ en: t('addChild.languageNames.en'), hi: t('addChild.languageNames.hi') }} />
            <TextArea label={t('games.storyWords')} name="body" rows={6} maxLength={6000} required />
            <div className="flex flex-wrap items-center gap-4">
                <Button type="submit" disabled={save.isPending}>{t('games.storySave')}</Button>
                <p role="status">{save.isSuccess && !save.isPending ? t('games.storySaved') : ''}</p>
                {typed > 0 && <p className="text-slate-600">{t('games.storyTyped', { n: typed })}</p>}
            </div>
        </form>
    );
}
