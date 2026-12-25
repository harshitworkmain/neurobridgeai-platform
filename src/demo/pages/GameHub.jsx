import React, { useState, useEffect, lazy, Suspense } from 'react';
import {
    Gamepad2, Flame, Target, Clock, Loader, Play, Flower2, Smile, ListOrdered, Grid3X3,
    BarChart3, Sparkles, AlertTriangle, History
} from 'lucide-react';
import SessionReplayViewer from '../components/SessionReplayViewer';

// Lazy-load Phaser games (E5 - Phaser Lazy Loading)
const PhaserMemoryMatch = lazy(() => import('../components/PhaserMemoryMatch'));
const PhaserDayBuilder = lazy(() => import('../components/PhaserDayBuilder'));
const PhaserGazeGarden = lazy(() => import('../components/PhaserGazeGarden'));
const EmotionMirror = lazy(() => import('../components/EmotionMirror'));

import API from '../../config/api.js';
import { percentOrDash } from '../utils/result';

// Accuracy is stored as 0-1. It is null when a game cannot measure it.
const accuracyText = (value) => percentOrDash(value == null ? null : value * 100);

// Game metadata (icons, colors, illustrations)
const GAME_META = {
    gaze_garden: {
        icon: Flower2,
        gradient: 'from-emerald-500 to-teal-600',
        bgLight: 'bg-emerald-50',
        textColor: 'text-emerald-600',
        emoji: '🌻'
    },
    emotion_mirror: {
        icon: Smile,
        gradient: 'from-pink-500 to-rose-600',
        bgLight: 'bg-pink-50',
        textColor: 'text-pink-600',
        emoji: '🪞'
    },
    day_builder: {
        icon: ListOrdered,
        gradient: 'from-amber-500 to-orange-600',
        bgLight: 'bg-amber-50',
        textColor: 'text-amber-600',
        emoji: '🏗️'
    },
    memory_match: {
        icon: Grid3X3,
        gradient: 'from-violet-500 to-purple-600',
        bgLight: 'bg-violet-50',
        textColor: 'text-violet-600',
        emoji: '🃏'
    }
};

const getGameMeta = (gameId) => GAME_META[gameId] || {
    icon: Gamepad2, gradient: 'from-slate-500 to-slate-600',
    bgLight: 'bg-slate-50', textColor: 'text-slate-600', emoji: '🎮'
};

const GameHub = () => {
    const [games, setGames] = useState([]);
    const [progress, setProgress] = useState({ played: [], unplayed: [] });
    const [analytics, setAnalytics] = useState(null);
    const [recommendations, setRecommendations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saveError, setSaveError] = useState('');
    const [showPhaserGame, setShowPhaserGame] = useState(null); // { gameId, level }
    const [showReplay, setShowReplay] = useState(null); // game whose past sessions are open

    useEffect(() => {
        loadAll();
    }, []);

    const loadAll = async () => {
        setLoading(true);
        await refresh();
        setLoading(false);
    };

    // Refresh the numbers without the full-page spinner, which would close a game's end screen
    const refresh = async () => {
        try {
            const [gamesRes, progressRes, analyticsRes, recsRes] = await Promise.all([
                fetch(`${API}/games`),
                fetch(`${API}/games/progress/1`),
                fetch(`${API}/games/analytics/1`),
                fetch(`${API}/games/recommendations/1`)
            ]);

            if (gamesRes.ok) {
                const data = await gamesRes.json();
                setGames(data.games || []);
            }
            if (progressRes.ok) {
                const data = await progressRes.json();
                setProgress({ played: data.played || [], unplayed: data.unplayed || [] });
            }
            if (analyticsRes.ok) {
                const data = await analyticsRes.json();
                setAnalytics(data);
            }
            if (recsRes.ok) {
                const data = await recsRes.json();
                setRecommendations(data.recommendations || []);
            }
        } catch (e) {
            console.error('Load error:', e);
        }
    };

    const startGame = (game) => {
        const level = progress.played.find(p => p.game_id === game.id)?.current_level || 1;
        setSaveError('');
        setShowPhaserGame({ gameId: game.id, level });
    };

    const getProgressForGame = (gameId) => {
        return progress.played.find(p => p.game_id === gameId) || null;
    };

    const maxStreak = Math.max(0, ...progress.played.map(p => p.streak_days || 0));

    const handlePhaserComplete = async (result) => {
        try {
            const res = await fetch(`${API}/games/session`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    game_id: showPhaserGame?.gameId || 'memory_match',
                    accuracy_score: result.accuracy == null ? null : result.accuracy / 100,
                    completion_rate: result.matchedPairs / result.totalPairs,
                    duration_seconds: result.duration,
                    error_count: result.attempts - result.matchedPairs,
                    hint_usage: result.hintsUsed,
                    level: result.level,
                    avg_response_time_ms: result.avgResponseTime
                })
            });
            if (!res.ok) throw new Error(`Server responded with ${res.status}`);
            await refresh();
        } catch (e) {
            console.error('Save Phaser session error:', e);
            setSaveError('The last game could not be saved.');
        }
    };

    if (loading) return (
        <div className="flex h-[70vh] items-center justify-center">
            <div className="text-center">
                <Loader className="animate-spin text-primary-600 w-10 h-10 mx-auto mb-4" />
                <p className="text-slate-500">Loading games...</p>
            </div>
        </div>
    );

    return (
        <div className="space-y-8 animate-fade-in">
            {/* Header */}
            <div>
                <h1 className="text-3xl font-bold text-slate-900">🎮 Therapy Games</h1>
                <p className="text-slate-500 mt-1">Short activities to play together.</p>
                {saveError && <p className="text-sm text-red-600 mt-2">{saveError}</p>}
            </div>

            {/* Stats Row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-primary-50 rounded-xl flex items-center justify-center">
                            <Gamepad2 className="w-5 h-5 text-primary-600" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-slate-900">{analytics?.overall?.total_sessions || 0}</p>
                            <p className="text-xs text-slate-500">Sessions</p>
                        </div>
                    </div>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center">
                            <Flame className="w-5 h-5 text-amber-600" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-slate-900">{maxStreak}</p>
                            <p className="text-xs text-slate-500">Day Streak</p>
                        </div>
                    </div>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center">
                            <Target className="w-5 h-5 text-emerald-600" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-slate-900">{accuracyText(analytics?.overall?.avg_accuracy)}</p>
                            <p className="text-xs text-slate-500">Avg Accuracy</p>
                        </div>
                    </div>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-violet-50 rounded-xl flex items-center justify-center">
                            <Clock className="w-5 h-5 text-violet-600" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-slate-900">{analytics?.overall?.total_play_time_minutes || 0}</p>
                            <p className="text-xs text-slate-500">Minutes Played</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Recommendations */}
            {recommendations.length > 0 && (
                <div className="bg-gradient-to-r from-primary-500 to-blue-600 rounded-2xl p-5 text-white shadow-lg">
                    <div className="flex items-start gap-4">
                        <div className="bg-white/20 p-2.5 rounded-xl shrink-0">
                            <Sparkles className="w-6 h-6" />
                        </div>
                        <div className="flex-1">
                            <h3 className="font-semibold text-white/90 text-sm uppercase tracking-wider mb-1">Recommended For You</h3>
                            <p className="text-lg font-medium leading-relaxed">{recommendations[0].reason}</p>
                            <button
                                onClick={() => {
                                    const game = games.find(g => g.id === recommendations[0].game_id);
                                    if (game) startGame(game);
                                }}
                                className="mt-3 bg-white/20 hover:bg-white/30 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors inline-flex items-center gap-2"
                            >
                                <Play className="w-4 h-4" /> Play {recommendations[0].game_name}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Game Cards Grid */}
            <div>
                <h2 className="text-lg font-bold text-slate-900 mb-4">All Games</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {games.map(game => {
                        const meta = getGameMeta(game.id);
                        const prog = getProgressForGame(game.id);
                        const Icon = meta.icon;
                        const levelLabel = prog ? `Level ${prog.current_level}/${game.max_level}` : 'Not started';

                        return (
                            <div key={game.id} className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden hover:shadow-md transition-shadow group">
                                {/* Game Header */}
                                <div className={`bg-gradient-to-r ${meta.gradient} p-5 text-white relative overflow-hidden`}>
                                    <div className="absolute right-4 top-1/2 -translate-y-1/2 text-6xl opacity-20 select-none">{meta.emoji}</div>
                                    <div className="relative z-10">
                                        <div className="flex items-center gap-3 mb-2">
                                            <div className="bg-white/20 p-2 rounded-lg">
                                                <Icon className="w-5 h-5" />
                                            </div>
                                            <span className="text-xs uppercase tracking-wider font-semibold opacity-80">{game.category}</span>
                                        </div>
                                        <h3 className="text-xl font-bold">{game.name}</h3>
                                        <p className="text-sm text-white/80 mt-1">{game.description}</p>
                                    </div>
                                </div>

                                {/* Game Stats */}
                                <div className="p-5">
                                    {prog ? (
                                        <>
                                            <div className="grid grid-cols-4 gap-3 mb-4">
                                                <div className="text-center">
                                                    <p className="text-lg font-bold text-slate-900">{prog.current_level}</p>
                                                    <p className="text-[10px] text-slate-400 uppercase">Level</p>
                                                </div>
                                                <div className="text-center">
                                                    <p className="text-lg font-bold text-slate-900">{prog.total_sessions}</p>
                                                    <p className="text-[10px] text-slate-400 uppercase">Sessions</p>
                                                </div>
                                                <div className="text-center">
                                                    <p className="text-lg font-bold text-slate-900">{accuracyText(prog.avg_accuracy)}</p>
                                                    <p className="text-[10px] text-slate-400 uppercase">Accuracy</p>
                                                </div>
                                                <div className="text-center">
                                                    <p className="text-lg font-bold text-slate-900">{prog.streak_days || 0}🔥</p>
                                                    <p className="text-[10px] text-slate-400 uppercase">Streak</p>
                                                </div>
                                            </div>

                                            {/* Progress bar */}
                                            <div className="mb-4">
                                                <div className="flex justify-between text-xs text-slate-400 mb-1">
                                                    <span>{levelLabel}</span>
                                                    {prog.avg_accuracy != null && <span>Best: {accuracyText(prog.best_accuracy)}</span>}
                                                </div>
                                                <div className="w-full bg-slate-100 rounded-full h-2">
                                                    <div
                                                        className={`h-2 rounded-full bg-gradient-to-r ${meta.gradient} transition-all duration-500`}
                                                        style={{ width: `${(prog.current_level / game.max_level) * 100}%` }}
                                                    />
                                                </div>
                                            </div>

                                            {/* Badges */}
                                            {prog.badges_json && JSON.parse(prog.badges_json).length > 0 && (
                                                <div className="flex items-center gap-1 mb-4">
                                                    {JSON.parse(prog.badges_json).map((badge, i) => (
                                                        <span key={i} className="text-sm" title={badge.type}>
                                                            {badge.type === 'first_game' ? '🏅' : badge.type === 'streak_5' ? '🔥' : '⭐'}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <div className="text-center py-4">
                                            <p className="text-sm text-slate-500 mb-1">Ages {game.min_age}–{game.max_age}</p>
                                            <p className="text-xs text-slate-400">Target: {game.target_skill}</p>
                                        </div>
                                    )}

                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => startGame(game)}
                                            className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-opacity flex items-center justify-center gap-2 bg-gradient-to-r ${meta.gradient} text-white hover:opacity-90`}
                                        >
                                            <Play className="w-4 h-4" />
                                            Play
                                        </button>
                                        {prog && (
                                            <button
                                                onClick={() => setShowReplay(game)}
                                                className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors flex items-center justify-center gap-1.5"
                                            >
                                                <History className="w-3.5 h-3.5" />
                                                Past sessions
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Category Performance */}
            {analytics?.by_category && analytics.by_category.length > 0 && (
                <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                    <div className="p-5 border-b border-slate-100">
                        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                            <BarChart3 className="w-5 h-5 text-primary-600" />
                            Performance by Category
                        </h2>
                    </div>
                    <div className="divide-y divide-slate-50">
                        {analytics.by_category.map(cat => (
                            <div key={cat.category} className="px-5 py-4 flex items-center gap-4">
                                <div className={`w-10 h-10 ${getGameMeta(games.find(g => g.category === cat.category)?.id)?.bgLight || 'bg-slate-50'} rounded-xl flex items-center justify-center`}>
                                    {React.createElement(getGameMeta(games.find(g => g.category === cat.category)?.id)?.icon || Gamepad2, { className: `w-5 h-5 ${getGameMeta(games.find(g => g.category === cat.category)?.id)?.textColor || 'text-slate-600'}` })}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-semibold text-slate-800 capitalize">{cat.category.replace('_', ' ')}</p>
                                    <p className="text-xs text-slate-400">{cat.sessions} sessions • {Math.round(cat.total_time / 60)}min total</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-lg font-bold text-slate-900">{accuracyText(cat.avg_accuracy)}</p>
                                    <p className="text-xs text-slate-400">accuracy</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Phaser Game Overlay */}
            {showPhaserGame && (
                <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
                    <div className="w-full max-w-2xl">
                        <Suspense fallback={
                            <div className="bg-slate-900 rounded-2xl p-8 text-center">
                                <Loader className="w-8 h-8 text-primary-400 animate-spin mx-auto mb-3" />
                                <p className="text-slate-400 text-sm">Loading game engine...</p>
                            </div>
                        }>
                            {showPhaserGame.gameId === 'memory_match' && (
                                <PhaserMemoryMatch
                                    level={showPhaserGame.level}
                                    onComplete={handlePhaserComplete}
                                    onClose={() => setShowPhaserGame(null)}
                                />
                            )}
                            {showPhaserGame.gameId === 'day_builder' && (
                                <PhaserDayBuilder
                                    level={showPhaserGame.level}
                                    onComplete={handlePhaserComplete}
                                    onClose={() => setShowPhaserGame(null)}
                                />
                            )}
                            {showPhaserGame.gameId === 'gaze_garden' && (
                                <PhaserGazeGarden
                                    level={showPhaserGame.level}
                                    onComplete={handlePhaserComplete}
                                    onClose={() => setShowPhaserGame(null)}
                                />
                            )}
                            {showPhaserGame.gameId === 'emotion_mirror' && (
                                <EmotionMirror
                                    level={showPhaserGame.level}
                                    onComplete={handlePhaserComplete}
                                    onClose={() => setShowPhaserGame(null)}
                                />
                            )}
                        </Suspense>
                    </div>
                </div>
            )}

            {/* Past Sessions Overlay */}
            {showReplay && (
                <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
                    <div className="w-full max-w-3xl">
                        <SessionReplayViewer
                            gameId={showReplay.id}
                            gameName={showReplay.name}
                            onClose={() => setShowReplay(null)}
                        />
                    </div>
                </div>
            )}

            {/* Disclaimer */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <p className="text-[11px] text-slate-500">
                        <strong>Therapy Games.</strong> These games are for play and practice. They have not been tested as a treatment, and the scores say nothing about a child's development.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default GameHub;
