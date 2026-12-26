import { useTranslation } from 'react-i18next';
import type { Game } from './engine.ts';
import { bubblesLogic, heightAt, RATIO, type State } from './bubbles.logic.ts';

export const bubbles: Game<State> = {
    ...bubblesLogic,
    View({ state: s, now, act }) {
        const { t } = useTranslation();
        const colors = ['#0e7490', '#be185d', '#4d7c0f', '#7e22ce', '#b45309'];
        return (
            <div role="img" aria-label={t('games.bubbleBoard')} className="relative mx-auto touch-none overflow-hidden rounded-2xl border-4 border-slate-400 bg-sky-100"
                style={{ width: `min(100%, ${70 / RATIO}vh)`, aspectRatio: `1 / ${RATIO}` }}
                onPointerDown={e => {
                    const box = e.currentTarget.getBoundingClientRect();
                    act('tap', { x: Math.round((e.clientX - box.left) / box.width * 1e4) / 1e4, y: Math.round((e.clientY - box.top) / box.width * 1e4) / 1e4 }, e);
                }}>
                {s.bubbles.map((b, i) => {
                    const y = heightAt(s, b, now);
                    if (i in s.popped || now < b.at || y < -s.size / 2) return null;
                    return <span key={i} data-bubble className="pointer-events-none absolute rounded-full border-4 border-white opacity-90" style={{
                        width: `${s.size * 100}%`, aspectRatio: 1, left: `${(b.x - s.size / 2) * 100}%`, top: `${(y - s.size / 2) / RATIO * 100}%`, backgroundColor: colors[b.hue]
                    }} />;
                })}
            </div>
        );
    }
};
