import React, { useState, useEffect } from 'react';
import {
    FileText, Download, Loader, AlertTriangle, Info,
    Activity, Brain, Users, BarChart3, RefreshCw, Bell
} from 'lucide-react';

import API from '../../config/api.js';
import { describeResult, percentOrDash } from '../utils/result';

const Reports = () => {
    const [reportData, setReportData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [downloading, setDownloading] = useState(false);
    const userId = 1;

    useEffect(() => {
        fetchReport();
    }, []);

    const fetchReport = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch(`${API}/reports/patient/${userId}?format=json`);
            if (res.ok) {
                const data = await res.json();
                // API returns { success: true, report: { ... } }
                setReportData(data.report || data);
            } else {
                // A family without a result is told what to do first
                const { error } = await res.json().catch(() => ({}));
                setError(res.status === 404 && error || 'Could not load report data');
            }
        } catch (e) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    };

    const downloadPDF = async () => {
        setDownloading(true);
        try {
            const res = await fetch(`${API}/reports/patient/${userId}`);
            if (res.ok) {
                const blob = await res.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `neurobridge_report_patient_${userId}.pdf`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                window.URL.revokeObjectURL(url);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setDownloading(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-[60vh] flex items-center justify-center">
                <div className="text-center">
                    <Loader className="w-8 h-8 text-primary-500 animate-spin mx-auto mb-4" />
                    <p className="text-slate-600">Preparing the report...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="min-h-[60vh] flex items-center justify-center">
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-8 max-w-md text-center">
                    <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
                    <h2 className="text-xl font-bold text-slate-900 mb-2">Report Unavailable</h2>
                    <p className="text-slate-600 mb-6">{error}</p>
                    <button onClick={fetchReport} className="text-primary-600 font-medium hover:text-primary-700">Try Again →</button>
                </div>
            </div>
        );
    }

    // Map the actual API response structure
    const patient = reportData?.patient;
    const outcome = reportData?.outcome_summary;
    const riskTrend = reportData?.risk_trend_data || [];
    const therapy = reportData?.latest_therapy_plan;
    const alerts = reportData?.active_alerts || [];
    const explanations = reportData?.ai_explanations;

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 border-b border-slate-200 pb-6">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-red-500 to-pink-600 rounded-xl flex items-center justify-center">
                        <FileText className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">Progress Summary</h1>
                        <p className="text-slate-500 text-sm">
                            Child: {patient?.name || 'Unknown'} • Generated: {new Date(reportData?.report_generated_at || Date.now()).toLocaleDateString()}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <button onClick={fetchReport} className="flex items-center gap-2 text-slate-500 hover:text-slate-700 transition-colors">
                        <RefreshCw className="w-4 h-4" />
                    </button>
                    <button
                        onClick={downloadPDF}
                        disabled={downloading}
                        className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-5 py-2.5 rounded-lg shadow-sm font-medium transition-colors disabled:opacity-50"
                    >
                        {downloading ? <Loader className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                        {downloading ? 'Generating...' : 'Download PDF'}
                    </button>
                </div>
            </div>

            {/* Patient & Outcome Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                    <h3 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
                        <Users className="w-5 h-5 text-primary-500" />
                        Child
                    </h3>
                    <div className="space-y-3">
                        <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Name</span>
                            <span className="font-semibold text-slate-900">{patient?.name || '—'}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Age</span>
                            <span className="font-semibold text-slate-900">{patient?.age || '—'}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                            <span className="text-slate-500">ID</span>
                            <span className="font-mono text-slate-600">#NB-{patient?.id || userId}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Email</span>
                            <span className="text-slate-600">{patient?.email || '—'}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Report Date</span>
                            <span className="font-semibold text-slate-900">{new Date(reportData?.report_generated_at || Date.now()).toLocaleDateString()}</span>
                        </div>
                    </div>
                </div>

                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                    <h3 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
                        <Brain className="w-5 h-5 text-violet-500" />
                        Questionnaire
                    </h3>
                    {outcome ? (
                        <div className="space-y-3">
                            <div className="flex justify-between text-sm">
                                <span className="text-slate-500">Latest result</span>
                                <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${describeResult(outcome.risk_level).badge}`}>
                                    {describeResult(outcome.risk_level).label}
                                </span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-slate-500">Answers raising a concern</span>
                                <span className="font-semibold text-slate-900">{percentOrDash(outcome.current_risk)}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-slate-500">First time</span>
                                <span className="text-slate-700">{percentOrDash(outcome.baseline_risk)}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-slate-500">Questionnaires completed</span>
                                <span className="text-slate-700">{outcome.total_sessions}</span>
                            </div>
                            <p className="text-sm text-slate-700 bg-slate-50 rounded-lg p-3">{reportData.advice}</p>
                        </div>
                    ) : (
                        <p className="text-sm text-slate-500">Not answered yet, so there is no result.</p>
                    )}
                </div>
            </div>

            {/* Active Alerts */}
            {alerts.length > 0 && (
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                    <h3 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
                        <Bell className="w-5 h-5 text-red-500" />
                        Active Alerts ({alerts.length})
                    </h3>
                    <div className="space-y-2">
                        {alerts.map((alert, i) => (
                            <div key={i} className={`p-3 rounded-lg text-sm border flex items-start gap-3 ${alert.severity === 'high' ? 'bg-red-50 border-red-200' :
                                alert.severity === 'medium' ? 'bg-amber-50 border-amber-200' : 'bg-blue-50 border-blue-200'}`}>
                                <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${alert.severity === 'high' ? 'text-red-500' : alert.severity === 'medium' ? 'text-amber-500' : 'text-blue-500'}`} />
                                <div>
                                    <span className={`text-xs font-bold uppercase ${alert.severity === 'high' ? 'text-red-700' : alert.severity === 'medium' ? 'text-amber-700' : 'text-blue-700'}`}>
                                        {alert.type?.replaceAll('_', ' ')}
                                    </span>
                                    <p className="text-slate-600 mt-0.5">{alert.message}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* AI Explanations */}
            {explanations && explanations.length > 0 && (
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                    <h3 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
                        <Brain className="w-5 h-5 text-purple-500" /> What was recorded
                    </h3>
                    <div className="space-y-2">
                        {explanations.map((exp, i) => (
                            <div key={i} className={`p-3 rounded-lg text-sm border ${exp.severity === 'high' ? 'bg-red-50 border-red-200 text-red-800' :
                                exp.severity === 'moderate' ? 'bg-amber-50 border-amber-200 text-amber-800' :
                                    exp.severity === 'warning' ? 'bg-orange-50 border-orange-200 text-orange-800' :
                                        'bg-slate-50 border-slate-200 text-slate-700'
                                }`}>
                                <span className="mr-2">{exp.icon}</span>
                                {exp.text}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Risk Trend */}
            {riskTrend.length > 0 && (
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                    <h3 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
                        <BarChart3 className="w-5 h-5 text-blue-500" />
                        Questionnaire history
                    </h3>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 text-slate-600">
                                <tr>
                                    <th className="p-3 font-semibold">Date</th>
                                    <th className="p-3 font-semibold">Answers raising a concern</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {riskTrend.map((entry) => (
                                    <tr key={entry.date} className="hover:bg-slate-50">
                                        <td className="p-3 text-slate-700">{new Date(entry.date).toLocaleDateString()}</td>
                                        <td className="p-3 font-semibold text-slate-800">{percentOrDash(entry.risk_score)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Therapy Plan Summary */}
            {therapy && (
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                    <h3 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
                        <Activity className="w-5 h-5 text-teal-500" />
                        Home activity ideas
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                        <div className="bg-slate-50 rounded-xl p-4">
                            <p className="text-xs text-slate-500 uppercase font-bold">Daily Time</p>
                            <p className="text-lg font-semibold text-slate-900 mt-1">{therapy.total_daily_time}</p>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-4">
                            <p className="text-xs text-slate-500 uppercase font-bold">Domains</p>
                            <p className="text-lg font-semibold text-slate-900 mt-1">{therapy.domains?.length || 0} active</p>
                        </div>
                    </div>

                    {therapy.domains && therapy.domains.length > 0 && (
                        <div className="space-y-2">
                            {therapy.domains.map((d, i) => (
                                <div key={i} className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg">
                                    <div className={`w-2 h-2 rounded-full ${d.priority === 'High' ? 'bg-red-500' : d.priority === 'Medium' ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                                    <span className="font-medium text-slate-800 text-sm">{d.name}</span>
                                    <span className="text-xs text-slate-400">{d.task_count} tasks</span>
                                    <span className={`text-xs px-2 py-0.5 rounded-full ml-auto ${d.priority === 'High' ? 'bg-red-100 text-red-700' :
                                        d.priority === 'Medium' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                        {d.priority}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Disclaimer */}
            <div>
                <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200">
                    <div className="flex items-start gap-3">
                        <Info className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                        <div className="text-sm text-slate-600">
                            <p className="font-medium text-slate-700 mb-1">Not a medical record</p>
                            <p className="text-xs">{reportData?.disclaimer}</p>
                            {reportData?.quality_notice && (
                                <p className="text-xs text-slate-400 mt-2 italic">{reportData.quality_notice}</p>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Reports;
