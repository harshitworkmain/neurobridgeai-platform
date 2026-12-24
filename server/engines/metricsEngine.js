/**
 * NeuroBridge AI: screening rules
 *
 * The result comes only from the caregiver's answers. The camera measurements
 * are experimental: they are described, stored and shown, but never scored.
 *
 * Not a diagnostic instrument, and not clinically validated.
 */

// ============================================
// TEMPORAL FEATURE EXTRACTION
// ============================================

/**
 * Compute statistical features from an attention time series.
 * @param {number[]} series - Array of attention scores (0-100)
 * @param {number} fps - Approximate frames per second (default 30)
 * @returns {Object} Temporal features
 */
export function extractTemporalFeatures(series, fps = 30) {
    if (!series || series.length < 10) {
        return {
            mean: null,
            variance: 0,
            std_dev: 0,
            trend_slope: 0,
            saccade_frequency: 0,
            attention_drops: 0,
            sustained_attention_ratio: 0,
            first_half_mean: null,
            second_half_mean: null,
            peak_attention: null,
            min_attention: null,
            range: 0
        };
    }

    // Mean
    const mean = series.reduce((a, b) => a + b, 0) / series.length;

    // Variance & Std Dev
    const variance = series.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / series.length;
    const std_dev = Math.sqrt(variance);

    // Trend: compare first half mean vs second half mean
    const mid = Math.floor(series.length / 2);
    const first_half_mean = series.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
    const second_half_mean = series.slice(mid).reduce((a, b) => a + b, 0) / (series.length - mid);
    const trend_slope = second_half_mean - first_half_mean; // positive = improving

    // Saccade frequency: large attention changes per second
    // A "saccade" = attention change > 25 points between consecutive frames
    const saccadeThreshold = 25;
    let saccadeCount = 0;
    for (let i = 1; i < series.length; i++) {
        if (Math.abs(series[i] - series[i - 1]) > saccadeThreshold) {
            saccadeCount++;
        }
    }
    const durationSec = series.length / fps;
    const saccade_frequency = durationSec > 0 ? saccadeCount / durationSec : 0;

    // Attention drops: frames where attention drops below 30
    const attention_drops = series.filter(v => v < 30).length;

    // Sustained attention: ratio of frames with attention > 60
    const sustained_attention_ratio = series.filter(v => v > 60).length / series.length;

    // Peak / Min / Range
    const peak_attention = Math.max(...series);
    const min_attention = Math.min(...series);
    const range = peak_attention - min_attention;

    return {
        mean: parseFloat(mean.toFixed(2)),
        variance: parseFloat(variance.toFixed(2)),
        std_dev: parseFloat(std_dev.toFixed(2)),
        trend_slope: parseFloat(trend_slope.toFixed(2)),
        saccade_frequency: parseFloat(saccade_frequency.toFixed(2)),
        attention_drops,
        sustained_attention_ratio: parseFloat(sustained_attention_ratio.toFixed(3)),
        first_half_mean: parseFloat(first_half_mean.toFixed(2)),
        second_half_mean: parseFloat(second_half_mean.toFixed(2)),
        peak_attention: parseFloat(peak_attention.toFixed(2)),
        min_attention: parseFloat(min_attention.toFixed(2)),
        range: parseFloat(range.toFixed(2))
    };
}

// ============================================
// SESSION QUALITY GATE
// ============================================

/**
 * Validate session quality and flag unreliable sessions.
 * @param {Object} metrics - Session metrics from frontend
 * @returns {Object} Quality assessment
 */
export function assessSessionQuality(metrics) {
    if (!(metrics.total_frames > 0)) {
        return {
            camera_used: false,
            quality_score: null,
            is_reliable: false,
            quality_label: null,
            flags: [],
            face_presence: null,
            session_duration: metrics.session_duration ?? null
        };
    }

    const flags = [];
    let qualityScore = 100;

    // 1. Face presence check (< 70% = unreliable)
    const facePresence = (metrics.face_presence != null) ? metrics.face_presence
        : (metrics.total_frames > 0 ? metrics.face_detected_frames / metrics.total_frames : 0);

    if (facePresence < 0.70) {
        flags.push({
            type: 'low_face_presence',
            severity: 'high',
            message: `Face detected in only ${Math.round(facePresence * 100)}% of frames. The camera measurements should be ignored.`,
            detail: 'Ensure child is facing camera with adequate lighting.'
        });
        qualityScore -= 30;
    } else if (facePresence < 0.85) {
        flags.push({
            type: 'moderate_face_presence',
            severity: 'medium',
            message: `Face detected in ${Math.round(facePresence * 100)}% of frames.`,
            detail: 'Session quality is acceptable but could be improved.'
        });
        qualityScore -= 10;
    }

    // 2. Session duration check (< 60 sec = too short)
    const durationSec = (metrics.session_duration != null) ? metrics.session_duration : 15;
    if (durationSec < 10) {
        flags.push({
            type: 'very_short_session',
            severity: 'high',
            message: `Session lasted only ${Math.round(durationSec)} seconds. Minimum 10 seconds recommended.`,
            detail: 'The recording was too short to measure anything.'
        });
        qualityScore -= 25;
    } else if (durationSec < 15) {
        flags.push({
            type: 'short_session',
            severity: 'medium',
            message: `Session was ${Math.round(durationSec)} seconds. 15+ seconds recommended.`,
            detail: 'Try a longer recording.'
        });
        qualityScore -= 10;
    }

    // 3. Multiple faces check (> 5% frames)
    const multiFaceRatio = metrics.total_frames > 0
        ? ((metrics.multi_face_frames != null ? metrics.multi_face_frames : 0)) / metrics.total_frames
        : 0;
    if (multiFaceRatio > 0.05) {
        flags.push({
            type: 'multi_face',
            severity: 'medium',
            message: `Multiple faces detected in ${Math.round(multiFaceRatio * 100)}% of frames.`,
            detail: 'Only the child should be visible to the camera during screening.'
        });
        qualityScore -= 15;
    }

    // 4. Insufficient data points
    const totalFrames = (metrics.total_frames != null) ? metrics.total_frames : 0;
    if (totalFrames < 100) {
        flags.push({
            type: 'insufficient_data',
            severity: 'medium',
            message: `Only ${totalFrames} frames captured.`,
            detail: 'Try to maintain a stable camera feed throughout the session.'
        });
        qualityScore -= 10;
    }

    qualityScore = Math.max(0, Math.min(100, qualityScore));
    const isReliable = qualityScore >= 60 && flags.filter(f => f.severity === 'high').length === 0;

    return {
        camera_used: true,
        quality_score: qualityScore,
        is_reliable: isReliable,
        quality_label: qualityScore >= 80 ? 'High' : qualityScore >= 60 ? 'Moderate' : 'Low',
        flags,
        face_presence: parseFloat((facePresence).toFixed(3)),
        session_duration: durationSec
    };
}

// ============================================
// CAMERA MEASUREMENTS (experimental)
// ============================================

/**
 * What the camera measured, as plain numbers. No judgement about the child.
 * @param {Object} metrics - Session metrics from frontend
 * @returns {Object|null} null when the camera was not used
 */
export function measureCamera(metrics) {
    if (!(metrics.total_frames > 0)) return null;
    const fps = metrics.session_duration > 0 ? metrics.total_frames / metrics.session_duration : undefined;
    return {
        facing_camera: extractTemporalFeatures(metrics.attention_series, fps).mean, // 0-100 index
        steady_seconds: metrics.fixation_avg ?? null // null = never measured, not "zero"
    };
}

// ============================================
// BEHAVIORAL QUESTIONNAIRE
// ============================================

/**
 * 10 yes/no questions written for this demo.
 * This is NOT a validated screening test. Phase 2 of the plan replaces it with one.
 */
export const BEHAVIORAL_QUESTIONNAIRE = [
    {
        id: 'q1',
        text: 'Does your child look at you when you call their name?',
        domain: 'social_attention',
        risk_if: 'no' // 'no' answer indicates risk
    },
    {
        id: 'q2',
        text: 'Does your child point to show you something interesting (not to ask for it)?',
        domain: 'joint_attention',
        risk_if: 'no'
    },
    {
        id: 'q3',
        text: 'Does your child engage in pretend play (e.g., feeding a doll)?',
        domain: 'imaginative_play',
        risk_if: 'no'
    },
    {
        id: 'q4',
        text: 'Does your child follow where you look when you point at something?',
        domain: 'joint_attention',
        risk_if: 'no'
    },
    {
        id: 'q5',
        text: 'Does your child make eye contact with you during interaction?',
        domain: 'social_attention',
        risk_if: 'no'
    },
    {
        id: 'q6',
        text: 'Does your child imitate your actions (e.g., clapping, waving)?',
        domain: 'social_imitation',
        risk_if: 'no'
    },
    {
        id: 'q7',
        text: 'Does your child respond to their name being called within a few seconds?',
        domain: 'social_attention',
        risk_if: 'no'
    },
    {
        id: 'q8',
        text: 'Does your child show interest in other children?',
        domain: 'social_engagement',
        risk_if: 'no'
    },
    {
        id: 'q9',
        text: 'Does your child bring objects to you to share interest (not just for help)?',
        domain: 'joint_attention',
        risk_if: 'no'
    },
    {
        id: 'q10',
        text: 'Does your child use gestures (e.g., waving bye, shaking head) to communicate?',
        domain: 'communication',
        risk_if: 'no'
    }
];

// Concerning answers needed before the advice moves from "talk to" to "see" a clinician.
// A cautious placeholder, not a validated cut-off: a clinician must set the real one.
const CONCERNS_FOR_HIGH = 3;

/**
 * Score behavioral questionnaire responses.
 * @param {Object} responses - Map of question_id → 'yes'|'no'
 * @returns {Object} Behavioral score and domain breakdown
 */
export function scoreBehavioralQuestionnaire(responses) {
    if (!responses || Object.keys(responses).length === 0) {
        return null; // No questionnaire data
    }

    let riskCount = 0;
    let totalAnswered = 0;
    const domainScores = {};

    for (const item of BEHAVIORAL_QUESTIONNAIRE) {
        const answer = responses[item.id];
        if (answer !== 'yes' && answer !== 'no') continue; // anything else counts as unanswered

        totalAnswered++;
        const isRisk = (item.risk_if === 'no' && answer === 'no') ||
            (item.risk_if === 'yes' && answer === 'yes');

        if (isRisk) riskCount++;

        // Track per-domain
        if (!domainScores[item.domain]) {
            domainScores[item.domain] = { total: 0, risk: 0 };
        }
        domainScores[item.domain].total++;
        if (isRisk) domainScores[item.domain].risk++;
    }

    if (totalAnswered === 0) return null;

    const behaviorScore = riskCount / totalAnswered; // 0 = no risk, 1 = all risk

    // Domain-level severity
    const domainSeverity = {};
    for (const [domain, counts] of Object.entries(domainScores)) {
        const ratio = counts.risk / counts.total;
        domainSeverity[domain] = {
            risk_ratio: parseFloat(ratio.toFixed(2)),
            severity: ratio > 0.6 ? 'High' : ratio > 0.3 ? 'Moderate' : 'Low'
        };
    }

    return {
        behavior_score: parseFloat(behaviorScore.toFixed(3)),
        risk_count: riskCount,
        total_answered: totalAnswered,
        domain_severity: domainSeverity
    };
}

/**
 * Decide the screening result.
 *
 * Only the caregiver's answers count. The camera measurements have never been
 * validated against a clinical assessment, so they are stored and shown but
 * cannot raise, lower or replace the result.
 *
 * @param {Object|null} behavioralResult - Result from scoreBehavioralQuestionnaire
 * @returns {Object} { overall_score, risk_level, fusion_mode }
 *   overall_score is the share of answered questions that raise a concern (0-100),
 *   or null when there are not enough answers to say anything.
 */
export function scoreScreening(behavioralResult) {
    if (!behavioralResult) {
        return { overall_score: null, risk_level: 'Not assessed', fusion_mode: 'camera_only' };
    }

    const { risk_count, total_answered } = behavioralResult;
    const complete = total_answered === BEHAVIORAL_QUESTIONNAIRE.length;

    // Unanswered questions must never look like reassurance.
    if (risk_count === 0 && !complete) {
        return { overall_score: null, risk_level: 'Not assessed', fusion_mode: 'questionnaire' };
    }

    return {
        overall_score: Math.round((risk_count / total_answered) * 100),
        risk_level: risk_count >= CONCERNS_FOR_HIGH ? 'High' : risk_count > 0 ? 'Medium' : 'Low',
        fusion_mode: 'questionnaire'
    };
}

// ============================================
// CLINICIAN EXPLANATION GENERATOR
// ============================================

/**
 * Describe what was recorded, in plain words.
 * Camera entries state what was measured and never interpret it.
 * @param {Object} qualityResult - Result from assessSessionQuality
 * @param {Object|null} behavioralResult - Result from scoreBehavioralQuestionnaire
 * @returns {Object[]} Array of { icon, type, severity, text }
 */
export function generateExplanations(qualityResult, behavioralResult) {
    const explanations = [];

    if (behavioralResult) {
        const { risk_count, total_answered, domain_severity } = behavioralResult;
        const areas = Object.entries(domain_severity)
            .filter(([, v]) => v.risk_ratio > 0)
            .map(([k]) => k.replace(/_/g, ' '));

        explanations.push(risk_count > 0
            ? {
                icon: '📝',
                type: 'behavioral',
                severity: risk_count >= CONCERNS_FOR_HIGH ? 'high' : 'moderate',
                text: `${risk_count} of ${total_answered} answers raise a concern. Areas: ${areas.join(', ')}.`
            }
            : {
                icon: '📝',
                type: 'behavioral',
                severity: 'info',
                text: `None of the ${total_answered} answers given raise a concern.`
            });
    }

    if (!qualityResult.camera_used) return explanations;

    explanations.push({
        icon: '📷',
        type: 'camera',
        severity: 'info',
        text: `Camera (experimental, not part of the result): a face was visible for ${Math.round(qualityResult.face_presence * 100)}% of the ${Math.round(qualityResult.session_duration)}-second recording.`
    });

    if (!qualityResult.is_reliable) {
        explanations.push({
            icon: '⚠️',
            type: 'quality_warning',
            severity: 'warning',
            text: 'The camera recording was poor quality, so its measurements should be ignored.'
        });
    }

    return explanations;
}

// ============================================
// TRIAGE CLASSIFICATION
// ============================================

/**
 * Turn a screening result into advice.
 * Every branch leaves the door open to a clinician: this is an unvalidated
 * questionnaire, so it can point towards an assessment but never away from one.
 * @param {string} riskLevel - 'High' | 'Medium' | 'Low' | 'Not assessed'
 * @returns {Object} Triage classification
 */
export function classifyTriage(riskLevel) {
    switch (riskLevel) {
        case 'High':
            return {
                level: 'urgent',
                color: 'red',
                label: 'See a clinician',
                recommendation: 'Several of your answers raise a concern. Please book a visit with a paediatrician or developmental specialist, and take these answers with you.'
            };
        case 'Medium':
            return {
                level: 'monitor',
                color: 'yellow',
                label: 'Talk to a clinician',
                recommendation: 'At least one of your answers raises a concern. Please talk it through with your child\'s doctor.'
            };
        case 'Low':
            return {
                level: 'routine',
                color: 'blue',
                label: 'No concerns in these answers',
                recommendation: 'Your answers did not raise a concern, but this short questionnaire cannot rule anything out. If something worries you, see your child\'s doctor.'
            };
        default:
            return {
                level: 'incomplete',
                color: 'gray',
                label: 'No result',
                recommendation: 'There is not enough information for a result. The camera alone cannot give one. Please complete the questionnaire, or see your child\'s doctor if something worries you.'
            };
    }
}

// ============================================
// REGRESSION DETECTION (Multi-Session)
// ============================================

/**
 * Detect regression across multiple screening sessions.
 * @param {Object[]} sessions - Array of past screening rows (newest first)
 * @returns {Object|null} Regression alert or null
 */
export function detectRegression(sessions) {
    sessions = (sessions || []).filter(s => s.overall_score != null);
    if (sessions.length < 3) return null;

    // Check last 3 sessions for declining trend
    const recent3 = sessions.slice(0, 3); // Newest first
    const scores = recent3.map(s => s.overall_score);

    // Check if each session is worse than the previous
    const isConsistentDecline = scores[0] > scores[1] && scores[1] > scores[2];
    // Alternative: check if latest is significantly worse than average of previous
    const avgPrevious = (scores[1] + scores[2]) / 2;
    const delta = scores[0] - avgPrevious;

    if (isConsistentDecline || delta > 15) {
        return {
            type: 'regression',
            severity: delta > 25 ? 'high' : 'moderate',
            message: `More answers raised a concern over the last ${recent3.length} questionnaires (${scores.reverse().join('% → ')}%).`,
            recommendation: 'Please talk to your child\'s doctor, especially if your child has lost skills they had before.',
            delta: Math.round(delta),
            sessions: recent3.map(s => ({
                id: s.id,
                date: s.timestamp,
                score: s.overall_score,
                risk: s.risk_level
            }))
        };
    }

    return null;
}

// ============================================
// FULL ANALYSIS PIPELINE
// ============================================

/**
 * Run the complete analysis pipeline on session data.
 * @param {Object} sessionData - Full session data from frontend
 * @returns {Object} Complete analysis result
 */
export function runFullAnalysis(sessionData) {
    // 1. Quality Assessment
    const quality = assessSessionQuality(sessionData);

    // 2. Camera measurements (never scored)
    const camera = measureCamera(sessionData);

    // 3. Caregiver's answers
    const behavioralResult = sessionData.questionnaire_responses
        ? scoreBehavioralQuestionnaire(sessionData.questionnaire_responses)
        : null;

    // 4. Result (questionnaire only)
    const result = scoreScreening(behavioralResult);

    // 5. Explanations
    const explanations = generateExplanations(quality, behavioralResult);

    // 6. Triage
    const triage = classifyTriage(result.risk_level);

    return {
        // Result
        overall_score: result.overall_score,
        risk_level: result.risk_level,
        fusion_mode: result.fusion_mode,

        // Camera measurements (experimental, not part of the result)
        camera,

        // Quality
        quality,

        // Behavioral
        behavioral: behavioralResult,

        // Clinical
        explanations,
        triage,

        // Metadata
        analysis_version: '3.0',
        analyzed_at: new Date().toISOString()
    };
}
