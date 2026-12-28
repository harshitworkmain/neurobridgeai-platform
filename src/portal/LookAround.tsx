import { useMutation } from '@tanstack/react-query';
import { Eye, LogOut, Repeat } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ApiFailure, startGuest } from './api.ts';
import { setGuest, type Guest } from './guest.ts';
import { Button, Problem, useProblem } from './ui.tsx';

/** On the sign-in page */
export function LookAround() {
    const { t, i18n } = useTranslation();
    const problem = useProblem();
    const start = useMutation({ mutationFn: () => startGuest(i18n.language) });
    const failed = start.error && (start.error instanceof ApiFailure && start.error.status === 404 ? t('guest.off') : start.error instanceof ApiFailure && start.error.status === 503 ? t('guest.full') : problem(start.error));
    return (
        <section aria-labelledby="look-around" className="mt-8 space-y-4 rounded-3xl bg-primary-50 p-5">
            <h2 id="look-around" className="text-2xl font-bold">{t('guest.title')}</h2>
            <p>{t('guest.text')}</p>
            <Problem>{failed}</Problem>
            <Button look="sun" className="w-full" disabled={start.isPending} onClick={() => start.mutate()}><Eye aria-hidden className="size-5" />{t(start.isPending ? 'guest.starting' : 'guest.start')}</Button>
        </section>
    );
}

/** In place of the notice about the test version. Says who is shown, and changes to the other side. */
export function GuestBar({ guest }: { guest: Guest }) {
    const { t } = useTranslation();
    const small = 'min-h-11! px-4! py-1.5!';
    return (
        <aside aria-label={t('guest.title')} className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 bg-sun-100 px-4 py-2 text-sun-900 print:hidden">
            <p className="text-sm font-semibold">{t(`guest.as.${guest.as}`)}</p>
            <span className="flex gap-2">
                <Button look="secondary" className={small} onClick={() => setGuest({ ...guest, as: guest.as === 'parent' ? 'therapist' : 'parent' })}><Repeat aria-hidden className="size-4" />{t(`guest.to.${guest.as === 'parent' ? 'therapist' : 'parent'}`)}</Button>
                <Button look="secondary" className={small} onClick={() => setGuest(null)}><LogOut aria-hidden className="size-4" />{t('guest.leave')}</Button>
            </span>
        </aside>
    );
}
