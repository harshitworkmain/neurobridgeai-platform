/** Plain-words version of a questionnaire result, shared by every page that shows one. */
const RESULTS = {
    High: { label: 'See a clinician', badge: 'bg-red-100 text-red-700', text: 'text-red-600' },
    Medium: { label: 'Talk to a clinician', badge: 'bg-amber-100 text-amber-700', text: 'text-amber-600' },
    Low: { label: 'No concerns in these answers', badge: 'bg-sky-100 text-sky-700', text: 'text-sky-700' }
};
const NO_RESULT = { label: 'No result', badge: 'bg-slate-100 text-slate-500', text: 'text-slate-500' };

export const describeResult = (riskLevel) => RESULTS[riskLevel] || NO_RESULT;

export const percentOrDash = (value) => (value == null ? '—' : `${Math.round(value)}%`);
