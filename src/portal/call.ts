/** One video visit between two devices. The server only passes the first messages along; nobody records anything. */
import { ApiFailure, post } from './api.ts';

type Signal = { type: 'offer'; sdp: string } | { type: 'answer'; sdp: string } | { type: 'candidate'; candidate: string; sdpMid: string | null; sdpMLineIndex: number | null };
type Reply = { replaced: boolean; side: 'family' | 'professional'; other: string | null; inbox: { n: number; signal: Signal }[]; relays?: RTCIceServer[] };
export type CallState = 'waiting' | 'connecting' | 'connected' | 'failed' | 'replaced' | 'closed';

/** Returns a function that leaves the call. */
export function startCall(path: string, stream: MediaStream, onState: (state: CallState) => void, onRemote: (stream: MediaStream | null) => void) {
    const peer = crypto.randomUUID();
    let received = -1, other: string | null = null, relays: RTCIceServer[] = [], link: RTCPeerConnection | null = null, over = false, timer = 0, failures = 0;
    let outbox: Signal[] = [];
    let early: RTCIceCandidateInit[] = [];

    const drop = () => { link?.close(); link = null; early = []; onRemote(null); };
    function connect(offers: boolean) {
        drop();
        const pc = link = new RTCPeerConnection({ iceServers: relays });
        for (const track of stream.getTracks()) pc.addTrack(track, stream);
        if (offers && !stream.getVideoTracks().length) pc.addTransceiver('video', { direction: 'recvonly' }); // still shows the other side
        pc.onicecandidate = ({ candidate: c }) => { if (c?.candidate && pc === link) outbox.push({ type: 'candidate', candidate: c.candidate, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex }); };
        pc.ontrack = e => { if (pc === link) onRemote(e.streams[0] ?? new MediaStream([e.track])); };
        pc.onconnectionstatechange = () => {
            if (pc !== link) return;
            if (pc.connectionState === 'connected') { failures = 0; onState('connected'); }
            if (pc.connectionState === 'failed') {
                // A changed network needs a fresh start. After a few of them something is really in the way.
                if (++failures > 3) onState('failed');
                else { onState('connecting'); if (offers) void offer(); }
            }
        };
        onState('connecting');
        return pc;
    }
    async function offer() {
        const pc = connect(true);
        await pc.setLocalDescription();
        if (pc === link) outbox.unshift({ type: 'offer', sdp: pc.localDescription!.sdp });
    }
    async function take(signal: Signal) {
        if (signal.type === 'offer') {
            outbox = [];
            const pc = connect(false);
            await pc.setRemoteDescription(signal);
            await pc.setLocalDescription();
            outbox.unshift({ type: 'answer', sdp: pc.localDescription!.sdp });
        } else if (signal.type === 'answer') {
            if (link?.signalingState !== 'have-local-offer') return;
            await link.setRemoteDescription(signal);
        } else if (!link?.remoteDescription) {
            early.push(signal);
            return;
        } else {
            return void await link.addIceCandidate(signal);
        }
        for (const c of early.splice(0)) await link!.addIceCandidate(c);
    }
    async function turn() {
        const sending = outbox.splice(0, 50);
        try {
            const reply = await post<Reply>(path, { peer, received, to: other, signals: sending });
            if (over) return;
            if (reply.replaced) { stop(); return onState('replaced'); }
            relays = reply.relays ?? relays;
            received = Math.max(received, 0);
            if (reply.other !== other) {
                other = reply.other;
                outbox = [];
                failures = 0;
                // Someone who only lost the server for a moment is still in the picture
                if (other) { if (reply.side === 'professional') await offer(); else drop(); }
                else if (link?.connectionState !== 'connected') { drop(); onState('waiting'); }
            }
            for (const { n, signal } of reply.inbox) {
                received = n;
                await take(signal).catch(() => {}); // a late message from an earlier try
            }
            if (!other && link?.connectionState !== 'connected') onState('waiting');
        } catch (err) {
            if (over) return;
            outbox.unshift(...sending);
            // The visit is over, was cancelled, or is no longer this person's
            if (err instanceof ApiFailure && err.status < 500 && err.status !== 429) { stop(); return onState('closed'); }
        }
        if (!over) timer = window.setTimeout(turn, link?.connectionState === 'connected' ? 4000 : 1000);
    }
    function stop() {
        over = true;
        clearTimeout(timer);
        drop();
    }
    onState('waiting');
    void turn();
    return () => {
        if (over) return;
        stop();
        post(path, { peer, received, to: null, signals: [], leave: true }).catch(() => {});
    };
}
