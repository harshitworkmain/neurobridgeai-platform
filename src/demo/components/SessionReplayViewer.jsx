import React, { useState, useEffect } from 'react';
import { Loader } from 'lucide-react';

import API from '../../config/api.js';

const percent = (value) => (value == null ? 'Not measured' : `${Math.round(value * 100)}%`);

/**
 * Past sessions of one game, exactly as they were saved.
 * The games do not record individual moves yet, so there is nothing to play back.
 */
const SessionReplayViewer = ({ gameId, gameName, onClose }) => {
    const [sessions, setSessions] = useState(null); // null while loading
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        const load = async () => {
            try {
                const res = await fetch(`${API}/games/history/1/${gameId}`);
                if (!res.ok) throw new Error(`Server responded with ${res.status}`);
                const data = await res.json();
                setSessions(data.sessions || []);
            } catch (e) {
                console.error('Load history error:', e);
                setFailed(true);
            }
        };
        load();
    }, [gameId]);

    return (
        <div className="bg-white rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-slate-200">
                <div>
                    <h3 className="font-bold text-slate-900">Past sessions: {gameName}</h3>
                    <p className="text-sm text-slate-500">Move-by-move replay is not available yet.</p>
                </div>
                <button onClick={onClose} className="px-3 py-1 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100">✕ Close</button>
            </div>

            <div className="p-5 max-h-[60vh] overflow-auto">
                {failed ? (
                    <p className="text-sm text-slate-500">The sessions could not be loaded. Please try again in a minute.</p>
                ) : sessions === null ? (
                    <Loader className="w-6 h-6 animate-spin text-primary-600 mx-auto" />
                ) : sessions.length === 0 ? (
                    <p className="text-sm text-slate-500">No sessions saved yet.</p>
                ) : (
                    <table className="w-full text-left text-sm">
                        <thead className="text-slate-500">
                            <tr>
                                {['Played', 'Level', 'Time', 'Accuracy'].map(h => <th key={h} className="p-2 font-semibold">{h}</th>)}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700">
                            {sessions.map(s => (
                                <tr key={s.id}>
                                    <td className="p-2">{new Date(`${s.started_at.replace(' ', 'T')}Z`).toLocaleString()}</td>
                                    <td className="p-2">{s.level}</td>
                                    <td className="p-2">{Math.round(s.duration_seconds)} s</td>
                                    <td className="p-2">{percent(s.accuracy_score)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
};

export default SessionReplayViewer;
