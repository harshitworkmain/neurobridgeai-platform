import React, { useState, useEffect } from 'react';
import { Activity, AlertTriangle, Calendar, Info, BarChart3 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import API from '../config/api.js';
import { describeResult, percentOrDash } from '../utils/result';

const Progress = () => {
    const [sessions, setSessions] = useState([]);
    const [warning, setWarning] = useState(null);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        const fetchProgress = async () => {
            try {
                const res = await fetch(`${API}/api/progress`);
                if (!res.ok) throw new Error(`Server responded with ${res.status}`);
                const json = await res.json();
                setSessions(json.data || []);
                setWarning(json.trends?.regression || null);
            } catch (e) {
                console.error('Progress fetch error:', e);
                setFailed(true);
            }
            setLoading(false);
        };
        fetchProgress();
    }, []);

    // Only visits with an answered questionnaire have a result to compare
    const answered = sessions.filter(s => s.riskScore != null);
    const first = answered[0];
    const latest = answered[answered.length - 1];
    const latestResult = describeResult(latest?.riskLevel);

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-6">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Progress</h1>
                    <p className="text-slate-500">Your questionnaire answers over time</p>
                </div>
                <div className="flex items-center gap-2 text-sm text-slate-400">
                    <Calendar className="w-4 h-4" />
                    <span>{sessions.length} {sessions.length === 1 ? 'visit' : 'visits'} recorded</span>
                </div>
            </div>

            {warning && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div>
                        <h3 className="font-bold text-red-900 text-sm">More concerns than before</h3>
                        <p className="text-sm text-red-700 mt-1">{warning.message}</p>
                        <p className="text-sm text-red-700 mt-1">{warning.recommendation}</p>
                    </div>
                </div>
            )}

            {loading ? (
                <div className="flex items-center justify-center p-20 text-slate-500">
                    <Activity className="w-6 h-6 animate-spin mr-3" /> Loading...
                </div>
            ) : failed ? (
                <div className="bg-white p-12 rounded-2xl text-center border border-slate-200 shadow-sm text-slate-500">
                    We could not load your progress. Please try again in a minute.
                </div>
            ) : sessions.length === 0 ? (
                <div className="bg-white p-12 rounded-2xl text-center border border-slate-200 shadow-sm">
                    <BarChart3 className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                    <h3 className="text-lg font-bold text-slate-600 mb-2">Nothing recorded yet</h3>
                    <Link to="/screening" className="text-primary-600 font-medium hover:text-primary-700">Answer the questionnaire →</Link>
                </div>
            ) : (
                <>
                    {/* Summary Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                            <p className="text-sm text-slate-500">Latest result</p>
                            <p className={`text-xl font-bold mt-2 ${latestResult.text}`}>{latestResult.label}</p>
                        </div>
                        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                            <p className="text-sm text-slate-500">Answers raising a concern</p>
                            <p className="text-3xl font-bold text-slate-800 mt-1">{percentOrDash(latest?.riskScore)}</p>
                            {answered.length > 1 && <p className="text-xs text-slate-400 mt-1">First time: {percentOrDash(first.riskScore)}</p>}
                        </div>
                        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                            <p className="text-sm text-slate-500">Questionnaires completed</p>
                            <p className="text-3xl font-bold text-slate-800 mt-1">{answered.length}</p>
                        </div>
                    </div>

                    {answered.length > 1 && (
                        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
                            <h3 className="font-bold text-slate-900">Answers raising a concern</h3>
                            <p className="text-sm text-slate-500 mb-4">Share of the 10 questions, each time you answered them.</p>
                            <ResponsiveContainer width="100%" height={260}>
                                <LineChart data={answered} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                                    <CartesianGrid vertical={false} stroke="#e2e8f0" />
                                    <XAxis dataKey="timestamp" tickFormatter={(t) => answered.find(s => s.timestamp === t)?.date ?? ''} tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
                                    <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={false} />
                                    <Tooltip formatter={(v) => [`${v}%`, 'Answers raising a concern']} labelFormatter={(t) => new Date(t).toLocaleDateString()} />
                                    <Line type="linear" dataKey="riskScore" stroke="#0284c7" strokeWidth={2} dot={{ r: 4, fill: '#0284c7' }} isAnimationActive={false} />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    )}

                    {/* History */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
                        <h3 className="font-bold text-slate-900 p-5 border-b border-slate-100">History</h3>
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 text-slate-600">
                                <tr>
                                    <th className="p-3 font-semibold">Date</th>
                                    <th className="p-3 font-semibold">Result</th>
                                    <th className="p-3 font-semibold">Answers raising a concern</th>
                                    <th className="p-3 font-semibold">Camera recording</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {[...sessions].reverse().map((s) => (
                                    <tr key={s.id} className="hover:bg-slate-50">
                                        <td className="p-3 text-slate-700">{s.date}</td>
                                        <td className="p-3">
                                            <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${describeResult(s.riskLevel).badge}`}>
                                                {describeResult(s.riskLevel).label}
                                            </span>
                                        </td>
                                        <td className="p-3 text-slate-600">{percentOrDash(s.riskScore)}</td>
                                        <td className="p-3 text-slate-500">{s.qualityLabel ? `${s.qualityLabel} quality` : 'Not used'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-start gap-2">
                        <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <p className="text-xs text-slate-500">
                            These answers come from a questionnaire that has not been clinically validated. A change in the numbers does not prove that a child has improved or got worse. Please ask your child's doctor what it means.
                        </p>
                    </div>
                </>
            )}
        </div>
    );
};

export default Progress;
