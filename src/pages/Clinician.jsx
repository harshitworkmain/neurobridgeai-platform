import React, { useState, useEffect } from 'react';
import {
    Lock, Users, ChevronRight, LogOut, Loader, AlertTriangle,
    TrendingDown, TrendingUp, Shield, Brain, Info, Activity,
    Bell, CheckCircle2, AlertCircle, Download, FileText, Eye,
    Clock, ArrowLeft, RefreshCw, XCircle, ChevronDown, Sparkles,
    BarChart3
} from 'lucide-react';

import API from '../config/api.js';
import { describeResult, percentOrDash } from '../utils/result';

const severityConfig = {
    high: { bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-700', badge: 'bg-red-100 text-red-700', dot: 'bg-red-500' },
    medium: { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', badge: 'bg-amber-100 text-amber-700', dot: 'bg-amber-500' },
    low: { bg: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700', badge: 'bg-blue-100 text-blue-700', dot: 'bg-blue-500' },
};

const Clinician = () => {
    const [token, setToken] = useState(null); // kept in memory only, so closing the tab signs out
    const [accessCode, setAccessCode] = useState('');
    const [authError, setAuthError] = useState('');

    // Dashboard
    const [view, setView] = useState('worklist'); // 'worklist' | 'detail'
    const [worklist, setWorklist] = useState([]);
    const [selectedPatient, setSelectedPatient] = useState(null);
    const [patientOutcome, setPatientOutcome] = useState(null);
    const [patientAlerts, setPatientAlerts] = useState([]);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [notes, setNotes] = useState('');
    const [expandedAlertIds, setExpandedAlertIds] = useState(new Set());

    const clinicianFetch = async (path, options = {}, withToken = token) => {
        const res = await fetch(`${API}${path}`, {
            ...options,
            headers: { ...options.headers, Authorization: `Bearer ${withToken}` }
        });
        if (res.status === 401) {
            handleLogout();
            setAuthError('You were signed out. Please enter the code again.');
        }
        return res;
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        setAuthError('');
        try {
            const res = await fetch(`${API}/api/auth/clinician`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: accessCode })
            });
            const data = await res.json();
            if (!res.ok) return setAuthError(data.error || 'Sign-in failed.');
            setAccessCode('');
            setToken(data.token);
            fetchWorklist(data.token);
        } catch {
            setAuthError('Could not reach the server. Please try again in a minute.');
        }
    };

    const fetchWorklist = async (withToken = token) => {
        setLoading(true);
        try {
            const res = await clinicianFetch('/clinician/worklist', {}, withToken);
            if (res.ok) {
                const data = await res.json();
                setWorklist(data.worklist || []);
            }
        } catch (err) {
            console.error('Worklist fetch error:', err);
        } finally {
            setLoading(false);
        }
    };

    const downloadReport = async (patientId, format) => {
        try {
            const res = await clinicianFetch(`/reports/patient/${patientId}${format === 'json' ? '?format=json' : ''}`);
            if (!res.ok) throw new Error(`Server responded with ${res.status}`);
            const url = URL.createObjectURL(await res.blob());
            const link = document.createElement('a');
            link.href = url;
            link.download = `neurobridge_report_${patientId}.${format}`;
            link.click();
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Report download error:', err);
            alert('The report could not be downloaded. Please try again.');
        }
    };

    const refreshWorklist = async () => {
        setRefreshing(true);
        await fetchWorklist();
        setRefreshing(false);
    };

    const selectPatient = async (patient) => {
        setSelectedPatient(patient);
        setView('detail');
        setLoading(true);

        try {
            // Fetch outcome
            const outcomeRes = await clinicianFetch(`/patient/outcome/${patient.user_id}`);
            if (outcomeRes.ok) {
                const data = await outcomeRes.json();
                if (data.success) setPatientOutcome(data.outcome);
            }

            // Fetch alerts
            const alertsRes = await clinicianFetch(`/alerts/${patient.user_id}`);
            if (alertsRes.ok) {
                const data = await alertsRes.json();
                setPatientAlerts(data.alerts || []);
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const resolveAlert = async (alertId) => {
        try {
            const res = await clinicianFetch(`/alerts/${alertId}/resolve`, { method: 'POST' });
            if (!res.ok) return;
            setPatientAlerts(prev => prev.filter(a => a.id !== alertId));
            // Refresh worklist counts
            fetchWorklist();
        } catch (e) {
            console.error(e);
        }
    };

    const resolveAllAlerts = async (userId) => {
        try {
            const res = await clinicianFetch(`/alerts/user/${userId}/resolve-all`, { method: 'POST' });
            if (!res.ok) return;
            setPatientAlerts([]);
            fetchWorklist();
        } catch (e) {
            console.error(e);
        }
    };

    const goBack = () => {
        setView('worklist');
        setSelectedPatient(null);
        setPatientOutcome(null);
        setPatientAlerts([]);
        setNotes('');
        fetchWorklist();
    };

    const handleLogout = () => {
        setToken(null);
        setAccessCode('');
        setView('worklist');
        setWorklist([]);
        setSelectedPatient(null);
        setPatientOutcome(null);
        setPatientAlerts([]);
        setNotes('');
    };

    // --- LOGIN VIEW ---
    if (!token) {
        return (
            <div className="min-h-[60vh] flex items-center justify-center animate-fade-in">
                <div className="bg-white p-8 rounded-2xl shadow-lg border border-slate-100 w-full max-w-md">
                    <div className="flex justify-center mb-6">
                        <div className="p-4 bg-primary-50 rounded-full text-primary-600">
                            <Lock className="w-8 h-8" />
                        </div>
                    </div>
                    <h2 className="text-2xl font-bold text-center text-slate-900 mb-2">Clinician Access</h2>
                    <p className="text-center text-slate-500 mb-6">Demo data only. Real patients must not be entered here.</p>

                    <form onSubmit={handleLogin} className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Access Code</label>
                            <input
                                type="password"
                                className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none transition-all"
                                placeholder="Enter your access code"
                                autoComplete="off"
                                value={accessCode}
                                onChange={(e) => setAccessCode(e.target.value)}
                            />
                        </div>
                        {authError && <p className="text-red-500 text-sm text-center font-medium">{authError}</p>}
                        <button type="submit" className="w-full bg-slate-900 text-white py-3 rounded-lg font-bold hover:bg-slate-800 transition-colors">
                            Sign in
                        </button>
                    </form>
                </div>
            </div>
        );
    }

    // --- WORKLIST VIEW ---
    if (view === 'worklist') {
        const highAlerts = worklist.filter(p => p.highest_severity === 'high');
        const mediumAlerts = worklist.filter(p => p.highest_severity === 'medium');
        const normalPatients = worklist.filter(p => p.highest_severity === 'none' || p.highest_severity === 'low');

        return (
            <div className="space-y-6 animate-fade-in">
                {/* Header */}
                <div className="flex justify-between items-center bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">Clinician Worklist</h1>
                        <p className="text-slate-500">Priority-sorted patient management • {worklist.length} patients</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={refreshWorklist}
                            disabled={refreshing}
                            className="flex items-center gap-2 px-4 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-sm font-medium text-slate-600 transition-colors"
                        >
                            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                            Refresh
                        </button>
                        <button onClick={handleLogout} className="flex items-center gap-2 text-slate-500 hover:text-red-600 transition-colors text-sm font-medium">
                            <LogOut className="w-4 h-4" /> Sign Out
                        </button>
                    </div>
                </div>

                {/* Alert Summary Banner */}
                {(highAlerts.length > 0 || mediumAlerts.length > 0) && (
                    <div className="bg-gradient-to-r from-red-50 to-amber-50 rounded-2xl p-5 border border-red-100">
                        <div className="flex items-center gap-3 mb-3">
                            <Bell className="w-5 h-5 text-red-500" />
                            <h3 className="font-bold text-slate-800">Active Alerts</h3>
                        </div>
                        <div className="flex flex-wrap gap-3">
                            {highAlerts.length > 0 && (
                                <span className="flex items-center gap-2 bg-red-100 text-red-700 px-3 py-1.5 rounded-full text-sm font-semibold">
                                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                                    {highAlerts.length} High Priority
                                </span>
                            )}
                            {mediumAlerts.length > 0 && (
                                <span className="flex items-center gap-2 bg-amber-100 text-amber-700 px-3 py-1.5 rounded-full text-sm font-semibold">
                                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                                    {mediumAlerts.length} Medium Priority
                                </span>
                            )}
                        </div>
                    </div>
                )}

                {loading ? (
                    <div className="flex justify-center p-12"><Loader className="animate-spin text-primary-600" /></div>
                ) : (
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                        <table className="w-full text-left">
                            <thead className="bg-slate-50 border-b border-slate-100">
                                <tr>
                                    <th className="p-4 font-semibold text-slate-600 text-sm">Priority</th>
                                    <th className="p-4 font-semibold text-slate-600 text-sm">Patient</th>
                                    <th className="p-4 font-semibold text-slate-600 text-sm">Latest result</th>
                                    <th className="p-4 font-semibold text-slate-600 text-sm">Trend</th>
                                    <th className="p-4 font-semibold text-slate-600 text-sm">Alerts</th>
                                                                        <th className="p-4 font-semibold text-slate-600 text-sm">Last Session</th>
                                    <th className="p-4 font-semibold text-slate-600 text-sm">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {worklist.map((p) => (
                                    <tr key={p.user_id} className="hover:bg-slate-50/70 transition-colors group">
                                        {/* Severity indicator */}
                                        <td className="p-4">
                                            {p.highest_severity !== 'none' ? (
                                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${severityConfig[p.highest_severity]?.badge || 'bg-slate-100 text-slate-500'}`}>
                                                    <span className={`w-1.5 h-1.5 rounded-full ${severityConfig[p.highest_severity]?.dot || 'bg-slate-400'} ${p.highest_severity === 'high' ? 'animate-pulse' : ''}`} />
                                                    {p.highest_severity}
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-slate-500">
                                                    No alerts
                                                </span>
                                            )}
                                        </td>

                                        {/* Patient name */}
                                        <td className="p-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-xs font-bold text-slate-600">
                                                    {p.name?.charAt(0)}
                                                </div>
                                                <div>
                                                    <span className="font-medium text-slate-900">{p.name}</span>
                                                    <p className="text-xs text-slate-400">{p.age || '—'}</p>
                                                </div>
                                            </div>
                                        </td>

                                        {/* Risk */}
                                        <td className="p-4">
                                            <span className={`px-2 py-1 rounded-full text-xs font-bold ${describeResult(p.risk_level).badge}`}>
                                                {describeResult(p.risk_level).label}
                                            </span>
                                            {p.current_risk != null && (
                                                <p className="text-xs text-slate-400 mt-1">{percentOrDash(p.current_risk)} of answers</p>
                                            )}
                                        </td>

                                        {/* Trend */}
                                        <td className="p-4">
                                            <span className={`flex items-center gap-1 text-sm font-medium ${p.trend_direction === 'improving' ? 'text-slate-600' :
                                                p.trend_direction === 'worsening' ? 'text-red-600' : 'text-slate-400'
                                                }`}>
                                                {p.trend_direction === 'improving' && <TrendingDown className="w-4 h-4" />}
                                                {p.trend_direction === 'worsening' && <TrendingUp className="w-4 h-4" />}
                                                {p.trend_direction === 'stable' && <Activity className="w-4 h-4" />}
                                                {{ improving: 'fewer concerns', worsening: 'more concerns' }[p.trend_direction] || p.trend_direction}
                                            </span>
                                        </td>

                                        {/* Alert count */}
                                        <td className="p-4">
                                            {p.alert_count > 0 ? (
                                                <span className="flex items-center gap-1.5 text-sm font-semibold text-red-600">
                                                    <Bell className="w-4 h-4" />
                                                    {p.alert_count}
                                                </span>
                                            ) : (
                                                <span className="text-xs text-slate-300">—</span>
                                            )}
                                        </td>

                                        {/* Last session */}
                                        <td className="p-4 text-sm text-slate-500">
                                            {p.last_session_date
                                                ? new Date(p.last_session_date).toLocaleDateString()
                                                : <span className="text-red-400 font-medium">Never</span>
                                            }
                                        </td>

                                        {/* Action */}
                                        <td className="p-4">
                                            <button
                                                onClick={() => selectPatient(p)}
                                                className="text-primary-600 font-medium text-sm flex items-center gap-1"
                                            >
                                                Review <ChevronRight className="w-4 h-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Disclaimer */}
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                    <div className="flex items-start gap-2">
                        <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <p className="text-[11px] text-slate-500">
                            <strong>Demo, not a clinical tool.</strong> Results come from an unvalidated 10-question list answered by a caregiver. Do not use them to make decisions about a child.
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    // --- PATIENT DETAIL VIEW ---
    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-md">
                <button onClick={goBack} className="text-slate-400 hover:text-white text-sm flex items-center gap-1 mb-3">
                    <ArrowLeft className="w-4 h-4" /> Back to Worklist
                </button>
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-full bg-slate-700 flex items-center justify-center text-lg font-bold">
                            {selectedPatient?.name?.charAt(0)}
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold">{selectedPatient?.name}</h1>
                            <p className="text-slate-400 text-sm">{selectedPatient?.age} • ID: #NB-{selectedPatient?.user_id}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => downloadReport(selectedPatient.user_id, 'pdf')}
                            className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium transition-colors"
                        >
                            <Download className="w-4 h-4" />
                            Download PDF
                        </button>
                        <button
                            onClick={() => downloadReport(selectedPatient.user_id, 'json')}
                            className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm font-medium transition-colors"
                        >
                            <FileText className="w-4 h-4" />
                            JSON
                        </button>
                    </div>
                </div>
            </div>

            {loading ? (
                <div className="flex justify-center p-12"><Loader className="animate-spin text-primary-600" /></div>
            ) : (
                <>
                    {/* Active Alerts */}
                    {patientAlerts.length > 0 && (
                        <div className="space-y-3">
                            <div className="flex items-center justify-between">
                                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                                    <Bell className="w-5 h-5 text-red-500" />
                                    Active Alerts ({patientAlerts.length})
                                </h2>
                                <button
                                    onClick={() => resolveAllAlerts(selectedPatient?.user_id)}
                                    className="text-sm text-slate-500 hover:text-slate-700 flex items-center gap-1"
                                >
                                    <CheckCircle2 className="w-4 h-4" /> Resolve All
                                </button>
                            </div>

                            {patientAlerts.map((alert, i) => {
                                const config = severityConfig[alert.severity] || severityConfig.low;
                                return (
                                    <div key={alert.id || i} className={`${config.bg} ${config.border} border rounded-xl p-4 flex items-start gap-4`}>
                                        <div className={`${config.badge} p-2 rounded-lg shrink-0`}>
                                            {alert.severity === 'high' ? <AlertTriangle className="w-5 h-5" /> :
                                                alert.severity === 'medium' ? <AlertCircle className="w-5 h-5" /> :
                                                    <Info className="w-5 h-5" />}
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex items-center gap-2 mb-1">
                                                <span className={`text-xs font-bold uppercase ${config.text}`}>{alert.severity}</span>
                                                <span className="text-xs text-slate-400">• {alert.type?.replaceAll('_', ' ')}</span>
                                            </div>
                                            <p className={`text-sm ${config.text}`}>{alert.message}</p>
                                            <p className="text-xs text-slate-400 mt-1">{new Date(`${alert.created_at.replace(' ', 'T')}Z`).toLocaleString()}</p>
                                        </div>
                                        <button
                                            onClick={() => resolveAlert(alert.id)}
                                            className="text-slate-400 hover:text-slate-600 shrink-0"
                                            title="Resolve alert"
                                        >
                                            <XCircle className="w-5 h-5" />
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Questionnaire results */}
                    {patientOutcome ? (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                                <p className="text-sm text-slate-500">Latest result (advice shown to family)</p>
                                <p className={`text-xl font-bold mt-2 ${describeResult(patientOutcome.risk_level).text}`}>
                                    {describeResult(patientOutcome.risk_level).label}
                                </p>
                            </div>
                            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                                <p className="text-sm text-slate-500">Answers raising a concern</p>
                                <p className="text-3xl font-bold mt-1 text-slate-800">{percentOrDash(patientOutcome.current_risk)}</p>
                                <p className="text-xs text-slate-400 mt-1">First time: {percentOrDash(patientOutcome.baseline_risk)}</p>
                            </div>
                            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                                <p className="text-sm text-slate-500">Questionnaires completed</p>
                                <p className="text-3xl font-bold mt-1 text-slate-800">{patientOutcome.total_sessions}</p>
                                <p className="text-xs text-slate-400 mt-1">Over {patientOutcome.weeks_tracked} {patientOutcome.weeks_tracked === 1 ? 'week' : 'weeks'}</p>
                            </div>
                        </div>
                    ) : (
                        <p className="bg-white p-5 rounded-2xl border border-slate-200 text-sm text-slate-500">This family has not completed the questionnaire, so there is no result.</p>
                    )}

                    {/* Clinical Notes */}
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                        <h3 className="flex items-center gap-2 font-bold text-slate-900 mb-4">
                            <FileText className="w-5 h-5 text-primary-600" /> Clinical Notes
                        </h3>
                        <textarea
                            className="w-full h-32 p-4 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none resize-none bg-slate-50"
                            placeholder="Scratch space only: these notes are not saved in this demo."
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                        ></textarea>
                    </div>

                    {/* Disclaimer */}
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                        <div className="flex items-start gap-2">
                            <Shield className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                            <p className="text-[11px] text-slate-500">
                                <strong>Demo, not a clinical tool.</strong> Results come from an unvalidated 10-question list answered by a caregiver. Do not use them to make decisions about a child.
                            </p>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default Clinician;
