import { useTranslation } from 'react-i18next';
import type { GameKey } from '../games/index.ts';
import { ButtonLink, Notice, Section, Title } from '../ui.tsx';

/** Drafts for a specialist to correct. Families cannot follow these areas until the database marks them active. */
const drafts: Record<'attention' | 'learning' | 'movement', GameKey[]> = {
    attention: ['stars', 'switch', 'memory', 'day'],
    learning: ['rhyme', 'names', 'trace', 'listen'],
    movement: ['trace', 'bubbles', 'copy']
};

export function DraftAreasPage() {
    const { t } = useTranslation();
    return (
        <div className="space-y-6">
            <ButtonLink look="secondary" to="/app">{t('app.home')}</ButtonLink>
            <Title>{t('drafts.title')}</Title>
            <Notice tone="warning">{t('drafts.notice')}</Notice>
            {(Object.keys(drafts) as (keyof typeof drafts)[]).map(key => {
                const list = (part: 'home' | 'safety' | 'missing') => <ul className="list-disc space-y-1 pl-5">{(t(`drafts.areas.${key}.${part}`, { returnObjects: true }) as string[]).map(x => <li key={x}>{x}</li>)}</ul>;
                return (
                    <Section key={key} title={t(`child.areaNames.${key}`)}>
                        <p><strong>{t('drafts.approver')}</strong> {t(`drafts.areas.${key}.approver`)}</p>
                        <h3 className="font-semibold">{t('drafts.games')}</h3>
                        <ul className="list-disc space-y-1 pl-5">{drafts[key].map(g => <li key={g}><strong>{t(`games.names.${g}`)}:</strong> {t(`games.how.${g}`)}</li>)}</ul>
                        <h3 className="font-semibold">{t('drafts.home')}</h3>{list('home')}
                        <h3 className="font-semibold">{t('drafts.safety')}</h3>{list('safety')}
                        <h3 className="font-semibold">{t('drafts.missing')}</h3>{list('missing')}
                    </Section>
                );
            })}
        </div>
    );
}
