import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from 'react';
import { ArrowLeft, CircleAlert, Info, Phone, TriangleAlert, WifiOff, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ApiFailure } from './api.ts';
import { setCalm, useCalm } from './calm.ts';

const styles = {
    primary: 'bg-primary-700 text-white hover:bg-primary-800',
    sun: 'bg-sun-400 text-slate-900 hover:bg-sun-200',
    secondary: 'bg-white text-slate-900 ring-1 ring-inset ring-slate-400 hover:bg-slate-100',
    quiet: 'bg-transparent text-slate-700 hover:bg-slate-200/70',
    /** Only for what cannot be undone */
    danger: 'bg-white text-red-800 ring-1 ring-inset ring-red-300 hover:bg-red-50'
};
const shape = 'press inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-center text-base font-semibold leading-tight disabled:opacity-60';

type Look = { look?: keyof typeof styles };
export const Button = ({ look = 'primary', className = '', type = 'button', ...rest }: Look & ButtonHTMLAttributes<HTMLButtonElement>) =>
    <button type={type} className={`${shape} ${styles[look]} ${className}`} {...rest} />;
export const ButtonLink = ({ look = 'primary', className = '', ...rest }: Look & ComponentProps<typeof Link>) =>
    <Link className={`${shape} ${styles[look]} ${className}`} {...rest} />;

export const Back = ({ to, children }: { to: string; children: ReactNode }) => (
    <Link to={to} className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 font-semibold text-primary-700 print:hidden">
        <ArrowLeft aria-hidden className="size-5" /><span className="sweep">{children}</span>
    </Link>
);

export const control = 'block min-h-12 w-full rounded-xl border-2 border-slate-400 bg-white px-4 py-2.5 text-base text-slate-900 transition-colors hover:border-slate-500 focus:border-primary-600 aria-invalid:border-red-700';

/** Says beside the field what is wrong, in the person's own language, instead of the browser's bubble. */
function useCheck(id: string, hint?: string) {
    const { t } = useTranslation();
    const [wrong, setWrong] = useState('');
    type Box = HTMLInputElement | HTMLTextAreaElement;
    const onInvalid = (event: { currentTarget: Box; preventDefault: () => void }) => {
        event.preventDefault();
        const box = event.currentTarget;
        const v = box.validity;
        setWrong(v.valueMissing ? t('check.missing') : v.typeMismatch ? t('check.email') : v.tooShort ? t('check.short', { n: box.minLength }) : v.patternMismatch ? t('check.code')
            : v.rangeOverflow || v.rangeUnderflow || v.stepMismatch ? t('check.range') : t('error.invalid'));
        if (box.form?.querySelector(':invalid:not(fieldset)') === box) box.focus();
    };
    const described = [hint && `${id}-hint`, wrong && `${id}-wrong`].filter(Boolean).join(' ');
    return {
        props: { onInvalid, onInput: () => setWrong(''), 'aria-invalid': wrong ? true : undefined, 'aria-describedby': described || undefined },
        message: wrong && <p id={`${id}-wrong`} role="alert" className="mt-1.5 flex items-center gap-1.5 font-medium text-red-800"><CircleAlert aria-hidden className="size-4 shrink-0" />{wrong}</p>
    };
}

export function Field({ label, hint, ...rest }: { label: string; hint?: string } & ComponentProps<'input'>) {
    const id = useId();
    const { props, message } = useCheck(id, hint);
    const { t } = useTranslation();
    const [shown, setShown] = useState(false);
    const secret = rest.type === 'password';
    return (
        <div>
            <label htmlFor={id} className="mb-1.5 block font-semibold">{label}</label>
            {hint && <p id={`${id}-hint`} className="mb-1.5 text-sm text-slate-600">{hint}</p>}
            <div className="relative">
                <input id={id} {...props} className={`${control} ${secret ? 'pr-20' : ''}`} {...rest} type={secret && shown ? 'text' : rest.type} />
                {secret && <button type="button" aria-label={t(shown ? 'check.hideTyped' : 'check.showTyped')} onClick={() => setShown(!shown)}
                    className="absolute inset-y-1 right-1 rounded-lg px-3 text-sm font-semibold text-primary-700">{t(shown ? 'check.hide' : 'check.show')}</button>}
            </div>
            {message}
        </div>
    );
}

export function TextArea({ label, hint, ...rest }: { label: string; hint?: string } & ComponentProps<'textarea'>) {
    const id = useId();
    const { props, message } = useCheck(id, hint);
    return (
        <div>
            <label htmlFor={id} className="mb-1.5 block font-semibold">{label}</label>
            {hint && <p id={`${id}-hint`} className="mb-1.5 text-sm text-slate-600">{hint}</p>}
            <textarea id={id} {...props} className={control} {...rest} />
            {message}
        </div>
    );
}

export function Select({ label, options, ...rest }: { label: string; options: Record<string, string> } & ComponentProps<'select'>) {
    const id = useId();
    return (
        <div>
            <label htmlFor={id} className="mb-1.5 block font-semibold">{label}</label>
            <select id={id} className={control} {...rest}>
                {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
        </div>
    );
}

export function Switch({ on, onChange, title, text }: { on: boolean; onChange: (on: boolean) => void; title: string; text: string }) {
    return (
        <label className="flex min-h-11 cursor-pointer items-center gap-4">
            <span className="relative inline-flex shrink-0">
                <input type="checkbox" role="switch" checked={on} onChange={e => onChange(e.target.checked)} className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0" />
                <span className="h-8 w-14 rounded-full bg-slate-500 transition-colors peer-checked:bg-primary-700 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-primary-500" />
                <span className="absolute left-1 top-1 size-6 rounded-full bg-white transition-transform peer-checked:translate-x-6" />
            </span>
            <span><strong className="block">{title}</strong><span className="text-slate-600">{text}</span></span>
        </label>
    );
}
export function CalmSwitch() {
    const { t } = useTranslation();
    return <Switch on={useCalm()} onChange={setCalm} title={t('calm.title')} text={t('calm.text')} />;
}

export function Section({ title, icon: Icon, children, className = '' }: { title: string; icon?: LucideIcon; children: ReactNode; className?: string }) {
    const id = useId();
    return (
        <section aria-labelledby={id} className={`lift space-y-4 rounded-3xl bg-white p-5 sm:p-7 ${className}`}>
            <h2 id={id} className="flex items-center gap-3 text-2xl font-bold">
                {Icon && <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700 print:hidden"><Icon aria-hidden className="size-5" /></span>}{title}
            </h2>
            {children}
        </section>
    );
}

export const Title = ({ children }: { children: ReactNode }) => <h1 className="text-4xl font-bold sm:text-5xl">{children}</h1>;

/** Words rise into place one after another. They are never see-through, so they can be read at any moment. */
export const Words = ({ text }: { text: string }) => text.split(' ').map((word, i) => (
    <span key={i}><span className="word"><span style={{ animationDelay: `${i * 70}ms` }}>{word}</span></span>{' '}</span>
));

const tints = ['bg-sun-200', 'bg-kite-100', 'bg-sky-soft', 'bg-leaf-soft', 'bg-lilac-soft'];
export const tintOf = (id: string) => tints[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % tints.length];
/** The first letter on a colour that stays the same for this child. The name is always written beside it. */
export const Avatar = ({ id, name, big = false }: { id: string; name: string; big?: boolean }) => (
    <span aria-hidden data-letter={[...name][0]?.toUpperCase()} className={`grid shrink-0 place-items-center font-display font-bold text-slate-900 before:content-[attr(data-letter)] ${tintOf(id)} ${big ? 'size-20 rounded-3xl text-4xl' : 'size-14 rounded-2xl text-2xl'}`} />
);

export const Chip = ({ tone = 'plain', icon: Icon, children }: { tone?: 'plain' | 'good' | 'sun'; icon?: LucideIcon; children: ReactNode }) => (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${{ plain: 'bg-slate-100 text-slate-800', good: 'bg-primary-100 text-primary-900', sun: 'bg-sun-100 text-sun-900' }[tone]}`}>
        {Icon && <Icon aria-hidden className="size-4 shrink-0" />}<span>{children}</span>
    </span>
);

export const Notice = ({ tone = 'info', children }: { tone?: 'info' | 'warning'; children: ReactNode }) => {
    const Icon = tone === 'info' ? Info : TriangleAlert;
    return (
        <div className={`flex gap-3 rounded-2xl p-4 ${tone === 'info' ? 'bg-primary-50 text-primary-900' : 'bg-sun-100 text-sun-900'}`}>
            <Icon aria-hidden className="mt-0.5 size-5 shrink-0" /><p className="min-w-0">{children}</p>
        </div>
    );
};

/** The only place that uses strong red: when somebody may need an ambulance. */
export function Emergency({ children }: { children?: ReactNode }) {
    const { t } = useTranslation();
    return (
        <aside aria-label={t('safety.label')} className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border-2 border-red-700 bg-white p-4">
            <p className="min-w-0 flex-1 basis-64">{children ?? t('safety.text')}</p>
            <a href="tel:112" className={`${shape} bg-red-700 text-white hover:bg-red-800`}><Phone aria-hidden className="size-5" />{t('safety.call')}</a>
        </aside>
    );
}

/** Nothing here yet: says so, and what comes next. */
export const Empty = ({ icon: Icon, children, action }: { icon: LucideIcon; children: ReactNode; action?: ReactNode }) => (
    <div className="flex flex-col items-center gap-3 rounded-2xl bg-slate-50 px-6 py-8 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-sun-100 text-sun-700"><Icon aria-hidden className="size-7" /></span>
        <p className="max-w-sm">{children}</p>{action}
    </div>
);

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
export const Problem = ({ children }: { children?: ReactNode }) => (
    <div role="alert" className={children ? undefined : 'hidden'}>
        {children && <p className="flex gap-3 rounded-2xl border-2 border-red-700 bg-white p-4 text-slate-900"><CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-red-700" /><span>{children}</span></p>}
    </div>
);

/** Grey shapes while something loads, so nobody takes an empty page for a result. */
export function Waiting({ error, retry }: { error?: unknown; retry?: () => void }) {
    const { t } = useTranslation();
    const problem = useProblem();
    const [slow, setSlow] = useState(false);
    useEffect(() => {
        const timer = setTimeout(() => setSlow(true), 6000);
        return () => clearTimeout(timer);
    }, []);
    if (error) return <div className="mx-auto max-w-xl space-y-4 py-8"><Problem>{problem(error)}</Problem>{retry && <Button look="secondary" onClick={retry}>{t('app.retry')}</Button>}</div>;
    return (
        <div role="status" className="space-y-6">
            <p className={slow ? 'font-medium' : 'sr-only'}>{t(slow ? 'app.slow' : 'app.loading')}</p>
            <div aria-hidden className="space-y-6">
                <div className="shade h-12 w-2/3 max-w-md rounded-2xl" />
                <div className="shade h-44 rounded-3xl" />
                <div className="grid gap-6 sm:grid-cols-2"><div className="shade h-32 rounded-3xl" /><div className="shade h-32 rounded-3xl" /></div>
            </div>
        </div>
    );
}

export function Offline() {
    const { t } = useTranslation();
    const [offline, setOffline] = useState(!navigator.onLine);
    useEffect(() => {
        const look = () => setOffline(!navigator.onLine);
        window.addEventListener('online', look);
        window.addEventListener('offline', look);
        return () => { window.removeEventListener('online', look); window.removeEventListener('offline', look); };
    }, []);
    return <div role="status">{offline && <p className="flex items-center justify-center gap-2 bg-slate-800 px-4 py-2 text-center font-medium text-white"><WifiOff aria-hidden className="size-5 shrink-0" />{t('app.offline')}</p>}</div>;
}

/** Bars that fill up, one for each step. The words beside them say the same. */
export const Steps = ({ at, total }: { at: number; total: number }) => (
    <div aria-hidden className="flex gap-1.5">
        {Array.from({ length: total }, (_, i) => (
            <span key={i} className="h-2 flex-1 overflow-hidden rounded-full bg-slate-300">
                <span className={`block h-full origin-left rounded-full bg-primary-600 transition-transform duration-500 ${i < at ? 'scale-x-100' : i === at ? 'scale-x-50' : 'scale-x-0'}`} />
            </span>
        ))}
    </div>
);

/** Moves the reading place to the new heading when a step changes, but not when the page first opens. */
export function useStepHeading(step: unknown) {
    const heading = useRef<HTMLHeadingElement>(null);
    const before = useRef(step);
    useEffect(() => {
        if (before.current === step) return;
        before.current = step;
        heading.current?.focus();
        window.scrollTo(0, 0);
    }, [step]);
    return { ref: heading, tabIndex: -1 } as const;
}
