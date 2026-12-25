import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Brain, Gamepad2, Users, ArrowRight, ArrowLeft, Check, Sparkles, Eye, Heart } from 'lucide-react';

const steps = [
    {
        icon: Brain,
        emoji: '🧠',
        title: 'Welcome to NeuroBridge AI',
        subtitle: 'A demo of support for families, in one place',
        description: 'Look around, but please use made-up details only. This is a demo: it is not a medical test and other visitors can see what you enter.',
        color: 'from-primary-500 to-blue-600',
        features: [
            { icon: Eye, text: 'A short questionnaire about development' },
            { icon: Gamepad2, text: 'Games to play together' },
            { icon: Heart, text: 'A place for families to talk' },
        ]
    },
    {
        icon: Brain,
        emoji: '📋',
        title: 'Start with a Screening',
        subtitle: '10 questions about what your child does',
        description: 'Your answers suggest whether to talk to a clinician. The questions have not been clinically validated, and nobody reviews your answers. There is also an optional camera experiment, which does not change the result.',
        color: 'from-emerald-500 to-teal-600',
        action: { label: 'Go to Screening', path: '/screening' },
        tips: [
            '🔒 Camera video is not uploaded',
            '⏱️ Takes a few minutes',
            '👩‍⚕️ If you are worried, see a doctor whatever the result says'
        ]
    },
    {
        icon: Gamepad2,
        emoji: '🎮',
        title: 'Explore Therapy Games',
        subtitle: 'Short activities to play together',
        description: 'The games practise patience, facial expressions, putting things in order, and memory. They have not been tested as a treatment.',
        color: 'from-violet-500 to-purple-600',
        action: { label: 'Browse Games', path: '/games' },
        tips: [
            '🌟 Levels change with how your child plays',
            '🔥 Streak tracking keeps motivation high',
            '🎈 Scores are for fun and say nothing about development'
        ]
    },
    {
        icon: Users,
        emoji: '💬',
        title: 'Join the Community',
        subtitle: 'You\'re not alone on this journey',
        description: 'Connect with other parents, therapists, and researchers in a safe, moderated space. Share wins, ask questions, and find support from people who understand.',
        color: 'from-pink-500 to-rose-600',
        action: { label: 'Visit Community', path: '/community' },
        tips: [
            '🛡️ All content is moderated for safety',
            '⚕️ "Ask a Clinician" category for medical questions',
            '🎉 Celebrate therapy wins with other families'
        ]
    }
];

const OnboardingFlow = ({ onComplete }) => {
    const [currentStep, setCurrentStep] = useState(0);
    const navigate = useNavigate();
    const step = steps[currentStep];
    const isLast = currentStep === steps.length - 1;
    const Icon = step.icon;

    const handleComplete = () => {
        onComplete();
    };

    const handleAction = (path) => {
        onComplete();
        navigate(path);
    };

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-800 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-fade-in">
                {/* Progress dots */}
                <div className="flex items-center justify-center gap-2 pt-5">
                    {steps.map((_, i) => (
                        <div
                            key={i}
                            className={`h-1.5 rounded-full transition-all duration-300 ${i === currentStep ? 'w-8 bg-primary-600' : i < currentStep ? 'w-4 bg-primary-300' : 'w-4 bg-slate-200'
                                }`}
                        />
                    ))}
                </div>

                {/* Header */}
                <div className={`bg-gradient-to-r ${step.color} mx-5 mt-4 rounded-2xl p-6 text-white text-center relative overflow-hidden`}>
                    <div className="absolute -right-4 -top-4 text-8xl opacity-10">{step.emoji}</div>
                    <div className="relative z-10">
                        <div className="text-5xl mb-3">{step.emoji}</div>
                        <h2 className="text-2xl font-bold">{step.title}</h2>
                        <p className="text-white/80 text-sm mt-1">{step.subtitle}</p>
                    </div>
                </div>

                {/* Content */}
                <div className="p-6">
                    <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed mb-4">{step.description}</p>

                    {/* Features list */}
                    {step.features && (
                        <div className="space-y-2 mb-4">
                            {step.features.map((f, i) => (
                                <div key={i} className="flex items-center gap-3 bg-slate-50 dark:bg-slate-700 p-3 rounded-xl">
                                    <f.icon className="w-5 h-5 text-primary-600 shrink-0" />
                                    <span className="text-sm text-slate-700 dark:text-slate-200 font-medium">{f.text}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Tips */}
                    {step.tips && (
                        <div className="space-y-1.5 mb-4">
                            {step.tips.map((tip, i) => (
                                <p key={i} className="text-xs text-slate-500 dark:text-slate-400">{tip}</p>
                            ))}
                        </div>
                    )}

                    {/* Action button if present */}
                    {step.action && (
                        <button
                            onClick={() => handleAction(step.action.path)}
                            className={`w-full bg-gradient-to-r ${step.color} text-white py-2.5 rounded-xl font-medium text-sm hover:opacity-90 transition-opacity flex items-center justify-center gap-2 mb-3`}
                        >
                            <Sparkles className="w-4 h-4" />
                            {step.action.label}
                        </button>
                    )}

                    {/* Navigation */}
                    <div className="flex items-center justify-between pt-2">
                        {currentStep > 0 ? (
                            <button
                                onClick={() => setCurrentStep(s => s - 1)}
                                className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 transition-colors"
                            >
                                <ArrowLeft className="w-4 h-4" /> Back
                            </button>
                        ) : (
                            <button
                                onClick={handleComplete}
                                className="text-sm text-slate-400 hover:text-slate-600 transition-colors"
                            >
                                Skip tour
                            </button>
                        )}

                        {isLast ? (
                            <button
                                onClick={handleComplete}
                                className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2 rounded-xl font-medium text-sm transition-colors flex items-center gap-2"
                            >
                                <Check className="w-4 h-4" />
                                Get Started
                            </button>
                        ) : (
                            <button
                                onClick={() => setCurrentStep(s => s + 1)}
                                className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2 rounded-xl font-medium text-sm transition-colors flex items-center gap-2"
                            >
                                Next <ArrowRight className="w-4 h-4" />
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default OnboardingFlow;
