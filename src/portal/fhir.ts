/** One child's record in the format hospitals exchange (HL7 FHIR R4). It repeats what is saved and adds no opinion. */
import type * as fhir from 'fhir/r4.js';
import type { CheckIn, Child, Consent } from './api.ts';
import type { Instrument } from './screening.ts';

type Measured = { id: string; key: string; at: string; numbers: [string, number | null][] };
type Marked = { id: string; item: string; createdAt: string; mark: string };
const OBSERVATION = 'http://terminology.hl7.org/CodeSystem/observation-category';

export function healthRecord({ child, results, instruments, measured, marks, consents, now = new Date() }: {
    child: Child; results: CheckIn[]; instruments: Record<string, Pick<Instrument, 'questions'>>; measured: Measured[]; marks: Marked[]; consents: Consent[]; now?: Date;
}): fhir.Bundle {
    const entry: fhir.BundleEntry[] = [];
    const add = (resource: fhir.FhirResource & { id?: string }) => { const fullUrl = `urn:uuid:${resource.id}`; entry.push({ fullUrl, resource }); return { reference: fullUrl }; };
    const subject = add({
        resourceType: 'Patient', id: child.id, name: [{ text: child.name }], birthDate: child.birthMonth.slice(0, 7),
        ...(child.homeLanguages.length && { communication: child.homeLanguages.map(code => ({ language: { coding: [{ system: 'urn:ietf:bcp:47', code }] } })) })
    });
    for (const d of child.diagnoses) {
        add({
            resourceType: 'Condition', id: d.id, subject, ...(d.diagnosedOn && { onsetDateTime: d.diagnosedOn }),
            clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] },
            code: { text: d.label, ...(d.codeSystem === 'icd-11' && { coding: [{ system: 'http://id.who.int/icd/release/11/mms', code: d.code, display: d.label }] }) }
        });
    }
    for (const r of results) {
        const basis = add({
            resourceType: 'QuestionnaireResponse', id: r.id, status: 'completed', subject, authored: r.createdAt,
            item: (instruments[r.instrument]?.questions ?? []).map(q => {
                const said = r.answers[q.id];
                return { linkId: q.id, text: q.text.en, ...(said && { answer: [said === 'yes' || said === 'no' ? { valueBoolean: said === 'yes' } : { valueString: said.replace('_', ' ') }] }) };
            })
        });
        const [review] = r.reviews;
        add({
            resourceType: 'RiskAssessment', id: r.resultId, subject, occurrenceDateTime: r.createdAt, basis: [basis],
            // Final only once a professional has agreed with it
            status: review?.verdict === 'agree' ? 'final' : 'preliminary', method: { text: `${r.scorer} ${r.scorerVersion}, for the questions ${r.instrument} ${r.instrumentVersion}` },
            prediction: [{ outcome: { text: 'Advice to see a professional about development' }, qualitativeRisk: { text: r.advice } }],
            note: [{ text: 'Untested questions with untested rules, from the answers alone. Not a diagnosis.' },
                ...r.reviews.map(v => ({ authorString: v.by ?? 'A professional', time: v.at, text: [`Reviewed: ${v.verdict.replace('_', ' ')}.`, v.note].filter(Boolean).join(' ') }))]
        });
    }
    for (const m of measured) {
        add({
            resourceType: 'Observation', id: m.id, status: 'final', subject, effectiveDateTime: m.at, category: [{ coding: [{ system: OBSERVATION, code: 'activity' }] }],
            code: { text: `Neurobridge game "${m.key}", one round in Measure mode` }, note: [{ text: 'Describes one round. Not a tested measure of any skill.' }],
            component: m.numbers.map(([name, value]) => ({ code: { text: name }, ...(value === null
                ? { dataAbsentReason: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/data-absent-reason', code: 'not-applicable' }] } } : { valueQuantity: { value: Math.round(value * 1000) / 1000 } }) }))
        });
    }
    for (const m of marks) {
        add({
            resourceType: 'Observation', id: m.id, status: 'final', subject, effectiveDateTime: m.createdAt, category: [{ coding: [{ system: OBSERVATION, code: 'therapy' }] }],
            code: { text: `Therapist's mark for saying "${m.item}"` }, valueCodeableConcept: { text: m.mark.replace('_', ' ') }
        });
    }
    for (const c of consents) {
        const latest = consents.every(x => x.purpose !== c.purpose || x.id <= c.id);
        add({
            resourceType: 'Consent', id: crypto.randomUUID(), status: latest ? 'active' : 'inactive', patient: subject, dateTime: c.givenAt,
            scope: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/consentscope', code: c.purpose === 'research' ? 'research' : 'patient-privacy' }] },
            category: [{ coding: [{ system: 'http://loinc.org', code: '59284-0' }] }], policyRule: { text: `Neurobridge permission: ${c.purpose}` },
            provision: { type: c.granted ? 'permit' : 'deny' }
        });
    }
    return { resourceType: 'Bundle', type: 'collection', timestamp: now.toISOString(), entry };
}
