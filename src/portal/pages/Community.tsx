import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get, post, remove } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { useMe } from '../session.tsx';
import { ArrowRight, MessageCircle, MessagesSquare, PenLine, ShieldCheck } from 'lucide-react';
import { Back, Button, ButtonLink, Chip, Emergency, Empty, Field, Notice, Problem, Section, Select, TextArea, Title, useProblem, Waiting } from '../ui.tsx';

type Topic = 'daily_life' | 'speech' | 'school' | 'services' | 'parents';
type Post = { id: string; parentId: string | null; topic: Topic; title: string; body: string; byProfessional: boolean; createdAt: string; approved: boolean; mine: boolean };

function Byline({ post: p }: { post: Post }) {
    const { t } = useTranslation();
    return <span className="block text-sm text-slate-700">{[t(p.mine ? 'community.you' : p.byProfessional ? 'community.professional' : 'community.parent'), formatDate(p.createdAt), !p.approved && t('community.waiting')].filter(Boolean).join(', ')}</span>;
}
function Rules() {
    const { t } = useTranslation();
    return <><Notice>{t('community.rules')}</Notice><Emergency>{t('community.emergency')}</Emergency></>;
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
            {me.data?.moderator && <ButtonLink look="secondary" to="/app/moderation"><ShieldCheck aria-hidden className="size-5" />{t('community.moderate')}</ButtonLink>}
            <section aria-labelledby="questions" className="space-y-4">
                <h2 id="questions" className="text-3xl font-bold">{t('community.questions')}</h2>
                <div role="group" aria-label={t('community.topic')} className="flex flex-wrap gap-2">
                    {Object.entries({ all: t('community.all'), ...topics }).map(([key, label]) => <Button key={key} look={topic === key ? 'primary' : 'secondary'} aria-pressed={topic === key} className="min-h-11! rounded-full! px-4!" onClick={() => setTopic(key as Topic)}>{label}</Button>)}
                </div>
                {shown.length === 0 && <Empty icon={MessagesSquare}>{t('community.none')}</Empty>}
                <ul className="grid gap-4 md:grid-cols-2">
                    {shown.map(p => (
                        <li key={p.id}>
                            <Link to={`/app/community/${p.id}`} className="lift flex h-full flex-col gap-3 rounded-3xl bg-white p-5">
                                <span className="flex flex-wrap gap-2"><Chip tone="good">{topics[p.topic]}</Chip><Chip icon={MessageCircle}>{t('community.replies', { n: p.replies })}</Chip></span>
                                <span className="font-display text-2xl font-bold leading-tight [overflow-wrap:anywhere]">{p.title}</span>
                                <span className="mt-auto flex items-end justify-between gap-3"><Byline post={p} /><ArrowRight aria-hidden className="size-5 shrink-0 text-primary-700" /></span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </section>
            <Section title={t('community.ask')} icon={PenLine}>
                <p className="text-slate-600">{t('community.askText')}</p>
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
    const back = <Back to="/app/community">{t('community.back')}</Back>;
    if (!question.data) return <div className="space-y-4">{back}<Waiting error={question.error} retry={question.refetch} /></div>;
    const { replies, ...q } = question.data;
    return (
        <div className="space-y-6">
            {back}
            <Title>{q.title}</Title>
            <div className="lift space-y-3 rounded-3xl bg-white p-6"><Byline post={q} /><p className="whitespace-pre-line">{q.body}</p><PostActions post={q} onHidden={() => { void refresh(); navigate('/app/community'); }} /></div>
            <Section title={t('community.answers')} icon={MessageCircle}>
                {replies.length === 0 && <p>{t('community.noAnswers')}</p>}
                <ul className="divide-y divide-slate-200">{replies.map(r => <li key={r.id} className="space-y-3 py-4"><Byline post={r} /><p className="whitespace-pre-line">{r.body}</p><PostActions post={r} onHidden={refresh} /></li>)}</ul>
            </Section>
            {q.approved && (
                <Section title={t('community.answer')} icon={PenLine}>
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
    if (p.mine) return <><Problem>{hide.error && problem(hide.error)}</Problem><Button look="quiet" disabled={hide.isPending} onClick={() => hide.mutate()}>{t('community.takeBack')}</Button></>;
    if (flag.isSuccess) return <p role="status">{t('community.reported')}</p>;
    return (
        <details>
            <summary className="reveal">{t('community.report')}</summary>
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
            <Back to="/app/community">{t('community.back')}</Back>
            <Title>{t('community.moderate')}</Title>
            <Notice>{t('community.moderatorRules')}</Notice>
            <Problem>{failed && problem(failed)}</Problem>
            {queue.data.length === 0 && <Empty icon={ShieldCheck}>{t('community.queueEmpty')}</Empty>}
            <ul className="space-y-4">
                {queue.data.map(p => (
                    <li key={p.id} className="lift space-y-3 rounded-3xl bg-white p-6">
                        <h2 className="text-2xl font-bold">{p.title || t('community.isAnswer')}</h2>
                        <Byline post={p} />
                        <p className="whitespace-pre-line">{p.body}</p>
                        {p.reports.map((r, i) => <Notice key={i} tone="warning">{t('community.reportedFor')} {r}</Notice>)}
                        <div className="flex gap-3">
                            <Button disabled={approve.isPending} onClick={() => approve.mutate(p.id)}>{t('community.approve')}</Button>
                            <Button look="secondary" disabled={hide.isPending} onClick={() => hide.mutate(p.id)}>{t('community.hide')}</Button>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}
