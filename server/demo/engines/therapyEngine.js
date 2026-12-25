/**
 * NeuroBridge AI - Home activity suggestions
 *
 * Simple rules that order general play activities by the caregiver's answers.
 * Not a treatment plan, and not reviewed by a clinician.
 */

// ============================================
// THERAPY MODULE LIBRARY
// ============================================

const THERAPY_MODULES = {
    social_communication: {
        id: 'social_communication',
        name: 'Social Communication',
        framework: 'NDBI / ESDM / PRT',
        description: 'Naturalistic developmental behavioral interventions focusing on social reciprocity',
        color: 'blue',
        tasks: [
            { id: 'sc1', title: 'Face-to-Face Play', duration: '5 min', description: 'Sit at eye level, follow child\'s lead with animated expressions' },
            { id: 'sc2', title: 'Joint Attention with Toy', duration: '5 min', description: 'Share focus on interesting object, alternate gaze between toy and caregiver' },
            { id: 'sc3', title: 'Name-Response Game', duration: '3 min', description: 'Call child\'s name with enthusiasm, celebrate any response' },
            { id: 'sc4', title: 'Turn-Taking Imitation', duration: '5 min', description: 'Simple back-and-forth games (rolling ball, stacking blocks)' },
            { id: 'sc5', title: 'Emotion Mirroring', duration: '3 min', description: 'Copy child\'s expressions, label emotions gently' }
        ]
    },

    joint_attention: {
        id: 'joint_attention',
        name: 'Joint Attention Training',
        framework: 'JASPER / Pivotal Response',
        description: 'Structured activities to develop shared attention and referencing skills',
        color: 'purple',
        tasks: [
            { id: 'ja1', title: 'Track Moving Object', duration: '3 min', description: 'Slowly move interesting toy, encourage visual tracking' },
            { id: 'ja2', title: 'Follow Pointing', duration: '5 min', description: 'Point to objects of interest, wait for child to look' },
            { id: 'ja3', title: 'Shared Book Pointing', duration: '5 min', description: 'Point to pictures, wait for child\'s gaze shift' },
            { id: 'ja4', title: 'Look Where I Look', duration: '3 min', description: 'Exaggerate head turn toward object, celebrate following' },
            { id: 'ja5', title: 'Show and Share', duration: '5 min', description: 'Encourage child to show you toys they find interesting' }
        ]
    },

    sensory_regulation: {
        id: 'sensory_regulation',
        name: 'Sensory & Regulation',
        framework: 'Occupational Therapy / Sensory Integration',
        description: 'Activities to support self-regulation and sensory processing',
        color: 'teal',
        tasks: [
            { id: 'sr1', title: 'Deep Pressure Breaks', duration: '3 min', description: 'Gentle squeezes, weighted lap pad, or firm hugs if welcomed' },
            { id: 'sr2', title: 'Movement Breaks', duration: '5 min', description: 'Jumping, swinging, or spinning based on child\'s preferences' },
            { id: 'sr3', title: 'Fine Motor Activity', duration: '5 min', description: 'Bead stringing, playdough, or water play' },
            { id: 'sr4', title: 'Calm-Down Corner Time', duration: '5 min', description: 'Quiet space with preferred calming items' },
            { id: 'sr5', title: 'Sensory Exploration', duration: '5 min', description: 'Explore textures, sounds, or visual stimuli at child\'s pace' }
        ]
    },

    communication: {
        id: 'communication',
        name: 'Early Communication',
        framework: 'AAC / PECS Principles',
        description: 'Building functional communication through multiple modalities',
        color: 'amber',
        tasks: [
            { id: 'cm1', title: 'Choice-Based Requests', duration: '5 min', description: 'Offer two items, wait for any communication attempt' },
            { id: 'cm2', title: 'Gesture Prompting', duration: '3 min', description: 'Model pointing, reaching, giving gestures' },
            { id: 'cm3', title: 'Sound Imitation', duration: '5 min', description: 'Copy child\'s sounds, add variations playfully' },
            { id: 'cm4', title: 'Environmental Arrangement', duration: '5 min', description: 'Place desired items in view but out of reach to prompt requests' },
            { id: 'cm5', title: 'Pause and Wait', duration: '3 min', description: 'During routines, pause expectantly to encourage initiation' }
        ]
    },

    parent_mediated: {
        id: 'parent_mediated',
        name: 'Parent-Mediated Interaction',
        framework: 'WHO CST / Hanen / DIR-Floortime',
        description: 'Caregiver coaching strategies for everyday interactions',
        color: 'emerald',
        tasks: [
            { id: 'pm1', title: '15-min Daily Play Routine', duration: '15 min', description: 'Dedicated floor time following child\'s lead completely' },
            { id: 'pm2', title: 'Follow the Child\'s Lead', duration: '10 min', description: 'Join child\'s activity, comment without directing' },
            { id: 'pm3', title: 'Natural Reinforcement', duration: '5 min', description: 'Reinforce eye contact and communication naturally within play' },
            { id: 'pm4', title: 'Routine-Based Interaction', duration: '5 min', description: 'Embed communication opportunities in daily routines' },
            { id: 'pm5', title: 'Responsive Parenting Practice', duration: '5 min', description: 'Immediate, warm response to all communication attempts' }
        ]
    },

    play_skills: {
        id: 'play_skills',
        name: 'Play & Imagination',
        framework: 'Developmental Play Therapy',
        description: 'Expanding play repertoire and symbolic thinking',
        color: 'pink',
        tasks: [
            { id: 'ps1', title: 'Parallel Play', duration: '5 min', description: 'Play alongside child with similar toys' },
            { id: 'ps2', title: 'Symbolic Play Introduction', duration: '5 min', description: 'Model simple pretend actions (feeding doll, car sounds)' },
            { id: 'ps3', title: 'Play Expansion', duration: '5 min', description: 'Add one step to child\'s existing play sequence' },
            { id: 'ps4', title: 'Cause-Effect Toys', duration: '5 min', description: 'Explore toys with predictable outcomes' },
            { id: 'ps5', title: 'Constructive Play', duration: '5 min', description: 'Building, stacking, or creating together' }
        ]
    }
};

// ============================================
// ACTIVITY PLAN
// ============================================

// Which questionnaire areas point to which activity set
const AREAS_FOR_MODULE = {
    social_communication: ['social_attention', 'social_imitation', 'social_engagement'],
    joint_attention: ['joint_attention'],
    communication: ['communication'],
    play_skills: ['imaginative_play']
};

const minutesOf = (task) => parseInt(task.duration) || 5;

/**
 * Suggest home activities from the caregiver's answers.
 * Camera measurements are deliberately not used: they have not been validated.
 *
 * @param {Object} screeningRow - Row from the screenings table
 * @param {Object|null} areas - domain_severity from the questionnaire ({ area: { risk_ratio } })
 * @returns {Object} Plan with domains and tasks
 */
export function getTherapyPlanFromScreening(screeningRow, areas) {
    const answered = Boolean(areas && Object.keys(areas).length);
    const domains = Object.entries(AREAS_FOR_MODULE).map(([key, keys]) => {
        const concern = Math.max(0, ...keys.map(k => areas?.[k]?.risk_ratio ?? 0));
        const priority = concern > 0.6 ? 'High' : concern > 0 ? 'Medium' : 'Low';
        const raised = keys.filter(k => areas?.[k]?.risk_ratio > 0).map(k => k.replace(/_/g, ' '));
        return {
            ...THERAPY_MODULES[key],
            priority,
            reason: raised.length
                ? `Your answers raised a concern about ${raised.join(', ').replace(/, ([^,]*)$/, ' and $1')}.`
                : 'General play activity. Your answers did not single this area out.',
            tasks: THERAPY_MODULES[key].tasks.slice(0, priority === 'High' ? 3 : priority === 'Medium' ? 2 : 1)
        };
    });
    domains.push({
        ...THERAPY_MODULES.parent_mediated,
        priority: 'Low',
        reason: 'Everyday play with you helps every child.',
        tasks: THERAPY_MODULES.parent_mediated.tasks.slice(0, 1)
    });

    const order = { High: 0, Medium: 1, Low: 2 };
    domains.sort((a, b) => order[a.priority] - order[b.priority]);

    return {
        planType: 'Home Activity Ideas',
        total_daily_minutes: domains.flatMap(d => d.tasks).reduce((sum, t) => sum + minutesOf(t), 0),
        domains,
        explanation: answered
            ? 'These activities are ordered by the questionnaire answers: areas where an answer raised a concern come first. The camera is not used. They are general play ideas, not a treatment plan. A therapist should choose the activities for a child who needs therapy.'
            : 'The questionnaire has not been completed, so these are general play ideas in no particular order.',
        warnings: answered ? [] : [{ type: 'no_questionnaire', message: 'Complete the questionnaire to put these activities in a useful order.' }],
        generatedAt: new Date().toISOString(),
        inputMetrics: { overallRisk: screeningRow.risk_level }
    };
}

export { THERAPY_MODULES };
