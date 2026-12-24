import { useId, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ApiFailure } from './api.ts';
import { setCalm, useCalm } from './calm.ts';

const styles = {
    primary: 'bg-primary-700 text-white hover:bg-primary-800',
    secondary: 'bg-white text-slate-900 ring-1 ring-inset ring-slate-400 hover:bg-slate-100',
    danger: 'bg-white text-red-700 ring-1 ring-inset ring-red-400 hover:bg-red-50'
};
const shape = 'inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-base font-semibold disabled:opacity-60';

type Look = { look?: keyof typeof styles };
export const Button = ({ look = 'primary', className = '', type = 'button', ...rest }: Look & ButtonHTMLAttributes<HTMLButtonElement>) =>
    <button type={type} className={`${shape} ${styles[look]} ${className}`} {...rest} />;
export const ButtonLink = ({ look = 'primary', className = '', ...rest }: Look & ComponentProps<typeof Link>) =>
    <Link className={`${shape} ${styles[look]} ${className}`} {...rest} />;

export const control = 'block min-h-11 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-base text-slate-900';

export function Field({ label, hint, ...rest }: { label: string; hint?: string } & ComponentProps<'input'>) {
    const id = useId();
    return (
        <div>
            <label htmlFor={id} className="mb-1 block font-medium">{label}</label>
            {hint && <p id={`${id}-hint`} className="mb-1 text-sm text-slate-600">{hint}</p>}
            <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={control} {...rest} />
        </div>
    );
}

export function TextArea({ label, hint, ...rest }: { label: string; hint?: string } & ComponentProps<'textarea'>) {
    const id = useId();
    return (
        <div>
            <label htmlFor={id} className="mb-1 block font-medium">{label}</label>
            {hint && <p id={`${id}-hint`} className="mb-1 text-sm text-slate-600">{hint}</p>}
            <textarea id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={control} {...rest} />
        </div>
    );
}

export function Select({ label, options, ...rest }: { label: string; options: Record<string, string> } & ComponentProps<'select'>) {
    const id = useId();
    return (
        <div>
            <label htmlFor={id} className="mb-1 block font-medium">{label}</label>
            <select id={id} className={control} {...rest}>
                {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
        </div>
    );
}

export function CalmSwitch() {
    const { t } = useTranslation();
    return (
        <label className="flex min-h-11 items-start gap-3 py-2">
            <input type="checkbox" checked={useCalm()} onChange={e => setCalm(e.target.checked)} className="mt-0.5 size-6 shrink-0" />
            <span><strong className="block">{t('calm.title')}</strong>{t('calm.text')}</span>
        </label>
    );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
    const id = useId();
    return (
        <section aria-labelledby={id} className="space-y-4 rounded-xl border border-slate-300 bg-white p-5">
            <h2 id={id} className="text-xl font-semibold">{title}</h2>
            {children}
        </section>
    );
}

export const Title = ({ children }: { children: ReactNode }) => <h1 className="text-2xl font-bold sm:text-3xl">{children}</h1>;

export const Notice = ({ tone = 'info', children }: { tone?: 'info' | 'warning'; children: ReactNode }) =>
    <p className={`rounded-lg border p-3 ${tone === 'info' ? 'border-primary-300 bg-primary-50 text-primary-900' : 'border-amber-400 bg-amber-50 text-amber-950'}`}>{children}</p>;

export function useProblem() {
    const { t } = useTranslation();
    return (error: unknown) => {
        if (!(error instanceof ApiFailure)) return error instanceof TypeError ? t('error.offline') : t('error.general');
        switch (error.status) {
            case 400: return t('error.invalid');
            case 403: return t('error.denied');
            case 404: return t('error.missing');
            case 409: return t('error.exists');
            case 429: return t('error.busy');
            default: return t('error.general');
        }
    };
}

/** Read aloud by screen readers as soon as it appears. */
export const Problem = ({ children }: { children?: ReactNode }) =>
    <div role="alert">{children && <p className="rounded-lg border border-red-400 bg-red-50 p-3 text-red-900">{children}</p>}</div>;

export function Waiting({ error, retry }: { error?: unknown; retry?: () => void }) {
    const { t } = useTranslation();
    const problem = useProblem();
    if (!error) return <p role="status">{t('app.loading')}</p>;
    return <div className="space-y-3"><Problem>{problem(error)}</Problem>{retry && <Button look="secondary" onClick={retry}>{t('app.retry')}</Button>}</div>;
}
