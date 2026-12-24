import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get, post, remove } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { useMe } from '../session.tsx';
import { Button, ButtonLink, Field, Notice, Problem, Section, Select, TextArea, Title, useProblem, Waiting } from '../ui.tsx';

type Topic = 'daily_life' | 'speech' | 'school' | 'services' | 'parents';
type Post = { id: string; parentId: string | null; topic: Topic; title: string; body: string; byProfessional: boolean; createdAt: string; approved: boolean; mine: boolean };

function Byline({ post: p }: { post: Post }) {
    const { t } = useTranslation();
    return <p className="text-sm text-slate-700">{[t(p.mine ? 'community.you' : p.byProfessional ? 'community.professional' : 'community.parent'), formatDate(p.createdAt), !p.approved && t('community.waiting')].filter(Boolean).join(', ')}</p>;
}
function Rules() {
    const { t } = useTranslation();
    return <><Notice>{t('community.rules')}</Notice><Notice tone="warning">{t('community.emergency')}</Notice></>;
}

export function CommunityPage() {
    const { t } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const me = useMe();
    const posts = useQuery({ queryKey: ['community'], queryFn: () => get<(Post & { replies: number })[]>('/community') });
    const [topic, setTopic] = useState<Topic | 'all'>('all');
    const add = useMutation({ mutationFn: (body: unknown) => post('/community', body), onSuccess: () => cache.invalidateQueries({ queryKey: ['community'] }) });
    const topics = t('community.topics', { returnObjects: true });
    if (!posts.data) return <Waiting error={posts.error} retry={posts.refetch} />;
    const shown = posts.data.filter(p => topic === 'all' || p.topic === topic);
    return (
        <div className="space-y-6">
            <Title>{t('community.title')}</Title>
            <Rules />
            {me.data?.moderator && <ButtonLink look="secondary" to="/app/moderation">{t('community.moderate')}</ButtonLink>}
            <Section title={t('community.questions')}>
                <Select label={t('community.topic')} value={topic} options={{ all: t('community.all'), ...topics }} onChange={e => setTopic(e.target.value as Topic)} />
                {shown.length === 0 && <p>{t('community.none')}</p>}
                <ul className="divide-y divide-slate-300">
                    {shown.map(p => (
                        <li key={p.id} className="py-3">
                            <Link to={`/app/community/${p.id}`} className="inline-block py-1 text-lg font-semibold text-primary-800 underline">{p.title}</Link>
                            <p>{topics[p.topic]}, {t('community.replies', { n: p.replies })}</p>
                            <Byline post={p} />
                        </li>
                    ))}
                </ul>
            </Section>
            <Section title={t('community.ask')}>
                <form className="space-y-4" onSubmit={e => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    add.mutate(Object.fromEntries(new FormData(form)), { onSuccess: () => form.reset() });
                }}>
                    <Problem>{add.error && problem(add.error)}</Problem>
                    <Select label={t('community.topic')} name="topic" options={topics} />
                    <Field label={t('community.question')} name="title" minLength={3} maxLength={200} required />
                    <TextArea label={t('community.more')} name="body" rows={5} minLength={3} maxLength={4000} required />
                    <Button type="submit" disabled={add.isPending}>{t('community.send')}</Button>
                    <p role="status">{add.isSuccess && t('community.sent')}</p>
                </form>
            </Section>
        </div>
    );
}

export function QuestionPage() {
    const id = useParams().postId!;
    const { t } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const navigate = useNavigate();
    const question = useQuery({ queryKey: ['community', id], queryFn: () => get<Post & { replies: Post[] }>(`/community/${id}`) });
    const refresh = () => cache.invalidateQueries({ queryKey: ['community'] });
    const reply = useMutation({ mutationFn: (body: unknown) => post(`/community/${id}/replies`, body), onSuccess: refresh });
    const back = <ButtonLink look="secondary" to="/app/community">{t('community.back')}</ButtonLink>;
    if (!question.data) return <div className="space-y-4">{back}<Waiting error={question.error} retry={question.refetch} /></div>;
    const { replies, ...q } = question.data;
    return (
        <div className="space-y-6">
            {back}
            <Title>{q.title}</Title>
            <div className="space-y-3 rounded-xl border border-slate-300 bg-white p-5"><Byline post={q} /><p className="whitespace-pre-line">{q.body}</p><PostActions post={q} onHidden={() => { void refresh(); navigate('/app/community'); }} /></div>
            <Section title={t('community.answers')}>
                {replies.length === 0 && <p>{t('community.noAnswers')}</p>}
                <ul className="divide-y divide-slate-300">{replies.map(r => <li key={r.id} className="space-y-3 py-4"><Byline post={r} /><p className="whitespace-pre-line">{r.body}</p><PostActions post={r} onHidden={refresh} /></li>)}</ul>
            </Section>
            {q.approved && (
                <Section title={t('community.answer')}>
                    <Rules />
                    <form className="space-y-4" onSubmit={e => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        reply.mutate(Object.fromEntries(new FormData(form)), { onSuccess: () => form.reset() });
                    }}>
                        <Problem>{reply.error && problem(reply.error)}</Problem>
                        <TextArea label={t('community.yourAnswer')} name="body" rows={4} maxLength={4000} required />
                        <Button type="submit" disabled={reply.isPending}>{t('community.send')}</Button>
                        <p role="status">{reply.isSuccess && t('community.sent')}</p>
                    </form>
                </Section>
            )}
        </div>
    );
}

function PostActions({ post: p, onHidden }: { post: Post; onHidden: () => void }) {
    const { t } = useTranslation();
    const problem = useProblem();
    const hide = useMutation({ mutationFn: () => remove(`/community/${p.id}`), onSuccess: onHidden });
    const flag = useMutation({ mutationFn: (reason: string) => post(`/community/${p.id}/flags`, { reason }) });
    if (p.mine) return <><Problem>{hide.error && problem(hide.error)}</Problem><Button look="danger" disabled={hide.isPending} onClick={() => hide.mutate()}>{t('community.takeBack')}</Button></>;
    if (flag.isSuccess) return <p role="status">{t('community.reported')}</p>;
    return (
        <details>
            <summary className="min-h-11 cursor-pointer py-2 font-medium text-primary-800">{t('community.report')}</summary>
            <form className="space-y-3" onSubmit={e => { e.preventDefault(); flag.mutate(String(new FormData(e.currentTarget).get('reason'))); }}>
                <Problem>{flag.error && problem(flag.error)}</Problem>
                <Field label={t('community.reason')} name="reason" maxLength={500} required />
                <Button type="submit" look="secondary" disabled={flag.isPending}>{t('community.send')}</Button>
            </form>
        </details>
    );
}

export function ModerationPage() {
    const { t } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const queue = useQuery({ queryKey: ['community', 'moderation'], queryFn: () => get<(Post & { reports: string[] })[]>('/moderation') });
    const refresh = () => cache.invalidateQueries({ queryKey: ['community'] });
    const approve = useMutation({ mutationFn: (id: string) => post(`/moderation/${id}/approve`, {}), onSuccess: refresh });
    const hide = useMutation({ mutationFn: (id: string) => remove(`/community/${id}`), onSuccess: refresh });
    if (!queue.data) return <Waiting error={queue.error} retry={queue.refetch} />;
    const failed = approve.error ?? hide.error;
    return (
        <div className="space-y-6">
            <ButtonLink look="secondary" to="/app/community">{t('community.back')}</ButtonLink>
            <Title>{t('community.moderate')}</Title>
            <Notice>{t('community.moderatorRules')}</Notice>
            <Problem>{failed && problem(failed)}</Problem>
            {queue.data.length === 0 && <p>{t('community.queueEmpty')}</p>}
            <ul className="space-y-4">
                {queue.data.map(p => (
                    <li key={p.id} className="space-y-3 rounded-xl border border-slate-300 bg-white p-5">
                        <h2 className="text-lg font-semibold">{p.title || t('community.isAnswer')}</h2>
                        <Byline post={p} />
                        <p className="whitespace-pre-line">{p.body}</p>
                        {p.reports.map((r, i) => <Notice key={i} tone="warning">{t('community.reportedFor')} {r}</Notice>)}
                        <div className="flex gap-3">
                            <Button disabled={approve.isPending} onClick={() => approve.mutate(p.id)}>{t('community.approve')}</Button>
                            <Button look="danger" disabled={hide.isPending} onClick={() => hide.mutate(p.id)}>{t('community.hide')}</Button>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}
