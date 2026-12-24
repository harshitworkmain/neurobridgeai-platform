import React, { useState, useEffect, useRef } from 'react';
import { Camera, Activity, CheckCircle2, ClipboardList, Loader2, AlertOctagon, Video, Sparkles, Info, RefreshCw } from 'lucide-react';
import { LineChart, Line, ResponsiveContainer, YAxis } from 'recharts';
import { Link } from 'react-router-dom';
import { FaceLandmarker, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision';
import BehavioralQuestionnaire from '../components/BehavioralQuestionnaire';
import HeatmapViewer from '../components/HeatmapViewer';
import SessionQualityBanner from '../components/SessionQualityBanner';
import { API_BASE } from '../config/api.js';
import { pingBackendNow, fetchWithRetry } from '../utils/keepAlive';
import { createSteadyTracker } from '../utils/steadyGaze';


const newSessionMetrics = () => ({
    attention_series: [],
    face_detected_frames: 0,
    total_frames: 0,
    multi_face_frames: 0,
    start_time: performance.now(),
    steady: createSteadyTracker()
});

const TRIAGE_STYLES = {
    red: 'bg-red-50 border-red-300 text-red-900',
    yellow: 'bg-amber-50 border-amber-300 text-amber-900',
    blue: 'bg-sky-50 border-sky-300 text-sky-900',
    gray: 'bg-slate-50 border-slate-300 text-slate-800'
};

const Screening = () => {
    // 0: Idle, 1: Requesting Cam, 2: Recording, 3: Saving, 4: Results, 5: Questionnaire, 6: Could not save
    const [step, setStep] = useState(0);
    const [loadingAI, setLoadingAI] = useState(true);
    const [aiStatus, setAiStatus] = useState('Loading face tracking...');
    const [errorMsg, setErrorMsg] = useState('');

    // Real AI State
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const heatmapCanvasRef = useRef(null);
    const [faceLandmarker, setFaceLandmarker] = useState(null);
    const faceLandmarkerRef = useRef(null); // the recording loop must see a model that finishes loading late
    const requestRef = useRef(null);
    const streamRef = useRef(null);

    // Metrics
    const isCapturingRef = useRef(false);
    const [liveData, setLiveData] = useState([]);
    const [analysisResult, setAnalysisResult] = useState(null);
    const [heatmapImage, setHeatmapImage] = useState(null);
    const [sessionId, setSessionId] = useState(null);
    const pendingScreeningRef = useRef(null); // what we are trying to save, kept for "Try again"

    // Backend connection status for diagnostics
    const [backendStatus, setBackendStatus] = useState('WARMING UP');

    // Pre-warm backend when entering screening page
    useEffect(() => {
        let cancelled = false;
        const warmUp = async () => {
            const ok = await pingBackendNow();
            if (!cancelled) setBackendStatus(ok ? 'ONLINE' : 'WARMING UP');
        };
        warmUp();
        return () => { cancelled = true; };
    }, []);


    const sessionMetricsRef = useRef(null);
    const cameraDataRef = useRef(null); // null = the camera was not used

    const stopCamera = () => {
        isCapturingRef.current = false;
        if (requestRef.current) cancelAnimationFrame(requestRef.current);
        streamRef.current?.getTracks().forEach(track => track.stop());
        streamRef.current = null;
    };

    // Never leave the camera running after the page is closed
    useEffect(() => stopCamera, []);

    // Initialize MediaPipe with retry logic
    useEffect(() => {
        const initAI = async () => {
            let retries = 2;
            
            while (retries >= 0) {
                try {
                    setAiStatus('Loading face tracking...');
                    const vision = await FilesetResolver.forVisionTasks(
                        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
                    );

                    setAiStatus('Loading face model...');
                    const landmarker = await FaceLandmarker.createFromOptions(vision, {
                        baseOptions: {
                            modelAssetPath: `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
                            delegate: "CPU"
                        },
                        outputFaceBlendshapes: true,
                        runningMode: "VIDEO",
                        numFaces: 2
                    });
                    faceLandmarkerRef.current = landmarker;
                    setFaceLandmarker(landmarker);
                    setAiStatus('Ready');
                    setLoadingAI(false);
                    return;
                } catch (err) {
                    console.error(`AI Init Error (retries left: ${retries}):`, err);
                    if (retries > 0) {
                        setAiStatus(`Retrying... (${retries} left)`);
                        await new Promise(r => setTimeout(r, 2000));
                    }
                    retries--;
                }
            }
            
            // All retries exhausted - fallback mode
            setAiStatus('Face tracking unavailable');
            setErrorMsg('Face tracking could not load. You can still answer the questions: the result does not use the camera.');
            setLoadingAI(false);
        };
        initAI();
    }, []);

    // WebCam Stream
    const startCamera = async () => {
        setErrorMsg('');
        setStep(1);
        try {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                throw new Error("Browser API 'navigator.mediaDevices' is missing. Check connection context (localhost/HTTPS).");
            }

            const stream = await navigator.mediaDevices.getUserMedia({
                video: { width: 640, height: 480 }
            });

            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                videoRef.current.onloadedmetadata = () => {
                    videoRef.current.play();
                    setStep(2);
                    isCapturingRef.current = true;

                    // Reset session metrics
                    sessionMetricsRef.current = newSessionMetrics();

                    // Initialize Heatmap Canvas
                    if (heatmapCanvasRef.current) {
                        heatmapCanvasRef.current.width = videoRef.current.videoWidth;
                        heatmapCanvasRef.current.height = videoRef.current.videoHeight;
                        const hCtx = heatmapCanvasRef.current.getContext('2d');
                        hCtx.clearRect(0, 0, heatmapCanvasRef.current.width, heatmapCanvasRef.current.height);
                    }

                    requestRef.current = requestAnimationFrame(predictWebcam);
                };
            }
        } catch (err) {
            console.error("Camera Start Error:", err);
            setErrorMsg(`Camera Error: ${err.message || 'Permission Denied'}. Please check browser settings.`);
            setStep(0);
        }
    };

    // Live Metric Ref for graph
    const liveMetricRef = useRef(null); // null while no face is visible

    /**
     * Calculate iris-based attention from iris landmarks.
     * Left iris: 468–472, Right iris: 473–477
     * Eye corners: left eye [33, 133], right eye [362, 263]
     */
    const calculateIrisAttention = (landmarks) => {
        try {
            // Left iris center (average of landmarks 468-472)
            const leftIris = [468, 469, 470, 471, 472].map(i => landmarks[i]);
            const leftIrisCenter = {
                x: leftIris.reduce((s, p) => s + p.x, 0) / 5,
                y: leftIris.reduce((s, p) => s + p.y, 0) / 5
            };

            // Right iris center (average of landmarks 473-477)
            const rightIris = [473, 474, 475, 476, 477].map(i => landmarks[i]);
            const rightIrisCenter = {
                x: rightIris.reduce((s, p) => s + p.x, 0) / 5,
                y: rightIris.reduce((s, p) => s + p.y, 0) / 5
            };

            // Left eye corners
            const leftEyeInner = landmarks[133];
            const leftEyeOuter = landmarks[33];
            const leftEyeWidth = Math.abs(leftEyeOuter.x - leftEyeInner.x);

            // Right eye corners
            const rightEyeInner = landmarks[362];
            const rightEyeOuter = landmarks[263];
            const rightEyeWidth = Math.abs(rightEyeOuter.x - rightEyeInner.x);

            // Gaze ratio: how far iris is from center of eye
            // 0.5 = center (looking straight), 0 or 1 = looking sideways
            let leftGazeRatio = leftEyeWidth > 0
                ? (leftIrisCenter.x - Math.min(leftEyeOuter.x, leftEyeInner.x)) / leftEyeWidth
                : 0.5;
            let rightGazeRatio = rightEyeWidth > 0
                ? (rightIrisCenter.x - Math.min(rightEyeOuter.x, rightEyeInner.x)) / rightEyeWidth
                : 0.5;

            // Average gaze ratio
            const avgGazeRatio = (leftGazeRatio + rightGazeRatio) / 2;

            // Convert to attention score:
            // 0.5 gaze ratio = looking straight = 100 attention
            // Deviation from 0.5 reduces attention
            const gazeDeviation = Math.abs(avgGazeRatio - 0.5) * 2; // normalize to 0-1
            const irisAttention = Math.max(0, Math.min(100, 100 - (gazeDeviation * 150)));

            return irisAttention;
        } catch (e) {
            return null; // Iris landmarks not available
        }
    };

    const predictWebcam = () => {
        if (!isCapturingRef.current) return;

        const metrics = sessionMetricsRef.current;
        const landmarker = faceLandmarkerRef.current;

        if (landmarker && videoRef.current && canvasRef.current) {
            if (videoRef.current.readyState >= 2) {
                let startTimeMs = performance.now();
                const results = landmarker.detectForVideo(videoRef.current, startTimeMs);
                metrics.total_frames++; // only frames that were really examined

                const ctx = canvasRef.current.getContext("2d");
                const drawingUtils = new DrawingUtils(ctx);

                // Match canvas dims
                if (canvasRef.current.width !== videoRef.current.videoWidth || canvasRef.current.height !== videoRef.current.videoHeight) {
                    canvasRef.current.width = videoRef.current.videoWidth;
                    canvasRef.current.height = videoRef.current.videoHeight;
                }

                ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);

                // Multi-face tracking
                if (results.faceLandmarks && results.faceLandmarks.length > 1) {
                    metrics.multi_face_frames++;
                }

                if (results.faceLandmarks && results.faceLandmarks.length > 0) {
                    metrics.face_detected_frames++;

                    // Use primary face
                    const landmarks = results.faceLandmarks[0];

                    // Draw face mesh
                    drawingUtils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_TESSELATION, { color: "#C0C0C070", lineWidth: 1 });
                    drawingUtils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, { color: "#38bdf8", lineWidth: 2 });
                    drawingUtils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, { color: "#38bdf8", lineWidth: 2 });

                    // Draw iris landmarks (green circles)
                    const irisIndices = [468, 469, 470, 471, 472, 473, 474, 475, 476, 477];
                    for (const idx of irisIndices) {
                        if (landmarks[idx]) {
                            const ix = landmarks[idx].x * canvasRef.current.width;
                            const iy = landmarks[idx].y * canvasRef.current.height;
                            ctx.beginPath();
                            ctx.arc(ix, iy, 2, 0, 2 * Math.PI);
                            ctx.fillStyle = "#00FF88";
                            ctx.fill();
                        }
                    }

                    const noseTip = landmarks[1];

                    // Debug: Green dot at nose
                    const noseX = noseTip.x * canvasRef.current.width;
                    const noseY = noseTip.y * canvasRef.current.height;
                    ctx.beginPath();
                    ctx.arc(noseX, noseY, 5, 0, 2 * Math.PI);
                    ctx.fillStyle = "#00FF00";
                    ctx.fill();

                    // --- NOSE ATTENTION (existing logic) ---
                    const dist = Math.sqrt(Math.pow(noseTip.x - 0.5, 2) + Math.pow(noseTip.y - 0.5, 2));
                    let noseAttention = Math.max(0, Math.min(100, 100 - (dist * 250)));

                    // --- IRIS ATTENTION (new) ---
                    let irisAttention = calculateIrisAttention(landmarks);

                    // --- HYBRID FUSION ---
                    let finalAttention;
                    if (irisAttention !== null) {
                        finalAttention = 0.4 * noseAttention + 0.6 * irisAttention;
                    } else {
                        finalAttention = noseAttention; // Fallback to nose-only
                    }

                    metrics.attention_series.push(parseFloat(finalAttention.toFixed(1)));
                    metrics.steady.add(finalAttention, startTimeMs);
                    liveMetricRef.current = finalAttention;

                    // --- HEATMAP DRAWING ---
                    if (heatmapCanvasRef.current) {
                        const hCtx = heatmapCanvasRef.current.getContext('2d');
                        if (heatmapCanvasRef.current.width !== videoRef.current.videoWidth) {
                            heatmapCanvasRef.current.width = videoRef.current.videoWidth;
                            heatmapCanvasRef.current.height = videoRef.current.videoHeight;
                        }
                        const x = noseTip.x * heatmapCanvasRef.current.width;
                        const y = noseTip.y * heatmapCanvasRef.current.height;
                        hCtx.beginPath();
                        hCtx.arc(x, y, 20, 0, 2 * Math.PI);
                        hCtx.fillStyle = "rgba(255, 50, 0, 0.15)";
                        hCtx.fill();
                    }
                } else {
                    // No face: a gap in the data, not a low reading
                    metrics.steady.lost();
                    liveMetricRef.current = null;
                }
            }
        }

        if (isCapturingRef.current) {
            requestRef.current = requestAnimationFrame(predictWebcam);
        }
    };

    // Graph Update Loop
    useEffect(() => {
        let interval;
        if (step === 2) {
            interval = setInterval(() => {
                setLiveData(prev => [...prev, { value: liveMetricRef.current }].slice(-50));
            }, 100);

            const timer = setTimeout(() => stopScreening(), 15000);
            return () => { clearInterval(interval); clearTimeout(timer); };
        }
    }, [step]);

    // ============================================
    // FINISH RECORDING, ASK, SAVE
    // ============================================

    const stopScreening = () => {
        const metrics = sessionMetricsRef.current;
        if (!isCapturingRef.current || !metrics) return;

        // The model never ran: treat it as "camera not used" instead of "no face seen"
        cameraDataRef.current = metrics.total_frames > 0 ? {
            attention_series: metrics.attention_series,
            face_presence: metrics.face_detected_frames / metrics.total_frames,
            fixation_avg: metrics.steady.finish(),
            session_duration: (performance.now() - metrics.start_time) / 1000,
            face_detected_frames: metrics.face_detected_frames,
            total_frames: metrics.total_frames,
            multi_face_frames: metrics.multi_face_frames,
            heatmap_image: metrics.face_detected_frames > 0 ? heatmapCanvasRef.current?.toDataURL('image/png') : null
        } : null;
        setHeatmapImage(cameraDataRef.current?.heatmap_image || null);

        stopCamera();
        setStep(5);
    };

    const skipCamera = () => {
        cameraDataRef.current = null;
        setErrorMsg('');
        setStep(5);
    };

    /** Save the visit. The result always comes from the server, never from a guess made here. */
    const saveScreening = async () => {
        setStep(3);
        try {
            const response = await fetchWithRetry(`${API_BASE}/api/screenings`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(pendingScreeningRef.current)
            }, { maxRetries: 4, baseDelay: 2000, maxDelay: 15000 });
            if (!response.ok) throw new Error(`Server responded with ${response.status}`);

            const result = await response.json();
            setAnalysisResult(result);
            setSessionId(result.id);
            setBackendStatus('ONLINE');
            setStep(4);
        } catch (e) {
            console.error('Screening could not be saved:', e);
            setBackendStatus('OFFLINE');
            setStep(6);
        }
    };

    const finishQuestionnaire = (responses) => {
        if (!responses && !cameraDataRef.current) return resetSession(); // nothing to save

        pendingScreeningRef.current = {
            attention_series: [],
            session_duration: 0,
            ...cameraDataRef.current,
            questionnaire_responses: responses
        };
        saveScreening();
    };

    // Manual Reset
    const resetSession = () => {
        stopCamera();
        setStep(0);
        setErrorMsg('');
        setLiveData([]);
        setAnalysisResult(null);
        setHeatmapImage(null);
        setSessionId(null);
        cameraDataRef.current = null;
        pendingScreeningRef.current = null;
    };

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 border-b border-slate-200 pb-6">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Screening Session</h1>
                    <p className="text-slate-500">
                        Camera: <span className={`font-semibold ${loadingAI ? 'text-amber-600' : 'text-emerald-600'}`}>{aiStatus}</span>
                        <span className={`ml-3 text-xs font-medium px-2 py-0.5 rounded-full ${backendStatus === 'ONLINE' ? 'bg-emerald-100 text-emerald-700' : backendStatus === 'OFFLINE' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                            Server: {backendStatus}
                        </span>

                    </p>
                </div>

                <div className="flex gap-3">
                    {step === 0 && (
                        <>
                            <button
                                onClick={skipCamera}
                                className="bg-primary-600 hover:bg-primary-700 text-white px-6 py-3 rounded-lg shadow-md font-medium flex items-center gap-2 transition-all active:scale-95"
                            >
                                <ClipboardList className="w-5 h-5" /> Answer the questions
                            </button>
                            <button
                                onClick={startCamera}
                                className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 px-6 py-3 rounded-lg font-medium flex items-center gap-2 transition-all active:scale-95"
                            >
                                <Video className="w-5 h-5" /> Try the camera first
                            </button>
                        </>
                    )}

                    {step === 2 && (
                        <button onClick={stopScreening} className="bg-red-600 hover:bg-red-700 text-white px-6 py-3 rounded-lg shadow-md font-medium animate-pulse flex items-center gap-2">
                            <Activity className="w-5 h-5" /> Stop Recording
                        </button>
                    )}
                </div>
            </div>

            {errorMsg && (
                <div className="bg-red-50 border border-red-200 p-4 rounded-xl flex items-start gap-3 text-red-700">
                    <AlertOctagon className="w-5 h-5 mt-0.5 shrink-0" />
                    <div>
                        <p className="font-bold">Something did not work</p>
                        <p className="text-sm">{errorMsg}</p>
                        <button onClick={resetSession} className="text-xs underline mt-2">Dismiss & Reset</button>
                    </div>
                </div>
            )}

            {/* ============================================ */}
            {/* CAMERA VIEW (Steps 0-2) */}
            {/* ============================================ */}
            {step < 3 && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Viewport */}
                    <div className="lg:col-span-2 bg-black rounded-2xl overflow-hidden aspect-video relative shadow-lg group border border-slate-800">
                        <video
                            ref={videoRef}
                            autoPlay
                            playsInline
                            muted
                            className={`absolute inset-0 w-full h-full object-cover transform scale-x-[-1] transition-opacity duration-700 ${step >= 2 ? 'opacity-100' : 'opacity-30'}`}
                        />

                        {/* LIVE HEATMAP OVERLAY */}
                        <canvas
                            ref={heatmapCanvasRef}
                            className="absolute inset-0 w-full h-full object-cover transform scale-x-[-1] opacity-40 mix-blend-screen pointer-events-none"
                        />

                        <canvas
                            ref={canvasRef}
                            className="absolute inset-0 w-full h-full transform scale-x-[-1]"
                        />

                        {/* Overlays */}
                        {step === 0 && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-white p-6">
                                <div className="bg-white/10 p-6 rounded-full mb-4 backdrop-blur-sm">
                                    <Camera className="w-12 h-12 opacity-80" />
                                </div>
                                <p className="text-lg font-medium">Camera is off</p>
                                <p className="text-sm text-slate-300 text-center max-w-md mt-1">The camera part is an experiment and does not change the result. The result comes from your answers to 10 questions.</p>
                            </div>
                        )}

                        {step === 1 && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 text-white z-20 p-8 text-center">
                                <Loader2 className="w-12 h-12 animate-spin text-primary-500 mb-6" />
                                <h3 className="text-xl font-bold mb-2">Requesting Camera Access...</h3>
                                <p className="text-slate-300">Please look at the permission prompt in your browser's address bar.</p>
                            </div>
                        )}

                        {/* Live badge */}
                        {step === 2 && (
                            <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-sm px-3 py-1.5 rounded-full flex items-center gap-2 z-10">
                                <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                                <span className="text-white text-xs font-medium">Recording (15 seconds)</span>
                            </div>
                        )}
                    </div>

                    {/* Metrics Sidebar */}
                    <div className="space-y-6">
                        <div className="bg-slate-900 rounded-2xl p-4 shadow-lg border border-slate-800">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-white font-medium flex items-center gap-2">
                                    <Activity className="w-4 h-4 text-primary-400" /> Facing the camera (live)
                                </h3>
                                {step === 2 && <span className="text-xs font-bold text-red-500 animate-pulse">● REC</span>}
                            </div>
                            <div className="h-32 bg-slate-950/50 rounded-lg overflow-hidden border border-slate-800/10">
                                <ResponsiveContainer width="100%" height="100%">
                                    <LineChart data={liveData}>
                                        <Line type="monotone" dataKey="value" stroke="#38bdf8" strokeWidth={2} dot={false} isAnimationActive={false} />
                                        <YAxis domain={[0, 100]} hide />
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>
                            <div className="flex justify-between text-[10px] text-slate-500 mt-2 px-1">
                                <span>0 (turned away)</span>
                                <span>Experimental</span>
                                <span>100 (facing)</span>
                            </div>
                        </div>

                        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
                            <h3 className="font-bold text-slate-900 mb-4">Status</h3>
                            <div className="space-y-3">
                                <div className="flex justify-between items-center text-sm border-b border-slate-100 pb-2">
                                    <span className="text-slate-600">Face tracking</span>
                                    <span className={`font-mono font-bold ${faceLandmarker ? 'text-emerald-600' : 'text-amber-600'}`}>
                                        {faceLandmarker ? 'READY' : loadingAI ? 'LOADING' : 'UNAVAILABLE'}
                                    </span>
                                </div>
                                <div className="flex justify-between items-center text-sm">
                                    <span className="text-slate-600">Camera</span>
                                    <span className={`font-mono font-bold ${step === 2 ? 'text-emerald-600' : 'text-slate-400'}`}>
                                        {step === 2 ? 'ON' : 'OFF'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ============================================ */}
            {/* QUESTIONNAIRE STEP (Step 5) */}
            {/* ============================================ */}
            {step === 5 && (
                <div className="animate-fade-in max-w-2xl mx-auto">
                    <BehavioralQuestionnaire
                        compact={true}
                        onComplete={(data) => finishQuestionnaire(data.responses)}
                        onSkip={() => finishQuestionnaire(null)}
                    />
                </div>
            )}

            {/* SAVING (Step 3) */}
            {step === 3 && (
                <div className="flex flex-col items-center justify-center py-24 text-center">
                    <Loader2 className="w-12 h-12 animate-spin text-primary-600 mb-4" />
                    <h2 className="text-xl font-bold text-slate-900">Saving your answers...</h2>
                    <p className="text-sm text-slate-500 mt-2">If the server was asleep, this can take up to a minute.</p>
                </div>
            )}

            {/* COULD NOT SAVE (Step 6) */}
            {step === 6 && (
                <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
                    <AlertOctagon className="w-12 h-12 text-amber-500 mx-auto mb-4" />
                    <h2 className="text-xl font-bold text-slate-900">Your answers were not saved</h2>
                    <p className="text-slate-600 mt-2">
                        We could not reach the server, so there is no result. Your answers are still here until you leave this page.
                        If something about your child worries you, please see their doctor. You do not need a result from this site to do that.
                    </p>
                    <button onClick={saveScreening} className="mt-6 bg-primary-600 hover:bg-primary-700 text-white px-6 py-3 rounded-xl font-medium inline-flex items-center gap-2">
                        <RefreshCw className="w-4 h-4" /> Try again
                    </button>
                </div>
            )}

            {/* RESULTS (Step 4) */}
            {step === 4 && analysisResult && (
                <div className="animate-fade-in-up pb-10 max-w-3xl mx-auto space-y-6">
                    {/* Advice */}
                    <div className={`rounded-2xl border-2 p-8 ${TRIAGE_STYLES[analysisResult.triage.color]}`}>
                        <p className="text-sm font-semibold uppercase tracking-wider opacity-70">What to do next</p>
                        <h2 className="text-3xl font-bold mt-1">{analysisResult.triage.label}</h2>
                        <p className="mt-3 text-lg leading-relaxed">{analysisResult.triage.recommendation}</p>
                    </div>

                    {/* What was recorded */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
                        <h3 className="font-bold text-slate-900 mb-3">What was recorded</h3>
                        <ul className="space-y-2">
                            {analysisResult.explanations.map((exp, i) => (
                                <li key={i} className="text-sm text-slate-700 bg-slate-50 rounded-lg p-3">
                                    <span className="mr-2">{exp.icon}</span>{exp.text}
                                </li>
                            ))}
                            {analysisResult.explanations.length === 0 && (
                                <li className="text-sm text-slate-500">Nothing was recorded.</li>
                            )}
                        </ul>
                    </div>

                    {/* Camera measurements */}
                    {analysisResult.camera && (
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
                            <h3 className="font-bold text-slate-900">Camera measurements</h3>
                            <p className="text-sm text-slate-500 mt-1 mb-4">Experimental. Nobody has checked what these numbers say about a child, so they are not used in the advice above.</p>
                            <SessionQualityBanner quality={analysisResult.quality} />
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 my-4 text-center">
                                {[
                                    ['Face visible', `${Math.round(analysisResult.quality.face_presence * 100)}%`],
                                    ['Facing the camera', analysisResult.camera.facing_camera == null ? 'Not measured' : `${Math.round(analysisResult.camera.facing_camera)} / 100`],
                                    ['Average steady stretch', analysisResult.camera.steady_seconds == null ? 'Not measured' : `${analysisResult.camera.steady_seconds.toFixed(1)} s`]
                                ].map(([label, value]) => (
                                    <div key={label} className="bg-slate-50 rounded-xl p-4">
                                        <p className="text-xs text-slate-500">{label}</p>
                                        <p className="text-xl font-bold text-slate-800 mt-1">{value}</p>
                                    </div>
                                ))}
                            </div>
                            {heatmapImage && <HeatmapViewer localImage={heatmapImage} screeningId={sessionId} />}
                        </div>
                    )}

                    {/* Limits */}
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-start gap-3">
                        <Info className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                        <p className="text-sm text-slate-600 leading-relaxed">
                            <strong className="text-slate-700">This is a demo, not a medical test.</strong> The 10 questions have not been clinically validated.
                            They cannot diagnose a child or rule anything out. Only a qualified clinician can do that.
                        </p>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-col md:flex-row gap-4">
                        <Link to="/therapy" className="flex-1 bg-slate-900 text-white py-4 rounded-xl font-bold hover:bg-slate-800 transition-colors text-center flex items-center justify-center gap-2">
                            <Sparkles className="w-5 h-5 text-purple-400" /> See play ideas
                        </Link>
                        <button onClick={resetSession} className="px-8 bg-white border border-slate-300 text-slate-700 py-4 rounded-xl font-bold hover:bg-slate-50 transition-colors flex items-center justify-center gap-2">
                            <CheckCircle2 className="w-5 h-5" /> Start over
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Screening;
