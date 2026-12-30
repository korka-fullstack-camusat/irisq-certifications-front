"use client";

/**
 * Vidéo en direct des sessions d'examen.
 *
 * La vidéo passe directement du candidat à chaque surveillant (WebRTC) ; le serveur ne
 * transmet que la mise en relation, par les signaux réguliers des deux côtés. Quand la
 * liaison directe est impossible, le candidat envoie des images fixes au serveur.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { pollRoomLive, sendExamLive, type ExamLiveReply, type RoomLive, type RoomStatus, type VideoOffer } from "./api";

const RTC_CONFIG: RTCConfiguration = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
const MAX_BITRATE = 300_000;   // par surveillant : léger pour la connexion du candidat
const CONNECT_TIMEOUT = 20_000;

/** Attend les adresses réseau (2,5 s au plus) pour tout envoyer en un seul message. */
function iceReady(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === "complete") return Promise.resolve();
    return new Promise(resolve => {
        const timer = setTimeout(resolve, 2500);
        pc.addEventListener("icegatheringstatechange", () => {
            if (pc.iceGatheringState === "complete") { clearTimeout(timer); resolve(); }
        });
    });
}

const isLive = (stream: MediaStream | null) => stream?.getVideoTracks()[0]?.readyState === "live";

// ── Côté candidat ───────────────────────────────────────────────────────────

type Progress = { answered: number; total: number; time_left: number; fullscreen: boolean; alerts: string[] };

export function useCandidateLive({ enabled, responseId, examId, composing, stream, progress, onRoom }: {
    enabled: boolean;
    responseId?: string;
    examId?: string;
    composing: boolean;
    stream: MediaStream | null;
    progress: RefObject<Progress>;
    onRoom: (status: RoomStatus | undefined) => void;
}) {
    const latest = useRef({ composing, stream, onRoom });
    latest.current = { composing, stream, onRoom };
    const peers = useRef(new Map<string, RTCPeerConnection>());
    const video = useRef<HTMLVideoElement | null>(null);

    // Nouvelle webcam (ou reconnexion) : la brancher sur les liaisons existantes
    useEffect(() => {
        const el = document.createElement("video");
        el.muted = true;
        el.playsInline = true;
        el.srcObject = stream;
        if (stream) el.play().catch(() => {});
        video.current = el;
        const track = stream?.getVideoTracks()[0] ?? null;
        peers.current.forEach(pc => pc.getSenders()[0]?.replaceTrack(track).catch(() => {}));
        return () => { el.srcObject = null; };
    }, [stream]);

    useEffect(() => {
        if (!enabled || !responseId || !examId) return;
        const connections = peers.current;
        let stopped = false;
        let busy = false;
        let timer: ReturnType<typeof setTimeout>;
        let wantFrame = false;
        let answers: { viewer_id: string; conn_id: string; sdp: string }[] = [];

        const grabFrame = (): string | undefined => {
            const el = video.current;
            if (!el?.videoWidth) return undefined;
            const canvas = document.createElement("canvas");
            canvas.width = 320;
            canvas.height = Math.round(320 * el.videoHeight / el.videoWidth);
            canvas.getContext("2d")?.drawImage(el, 0, 0, canvas.width, canvas.height);
            return canvas.toDataURL("image/jpeg", 0.5);
        };

        const answer = async (offer: ExamLiveReply["offers"][number]) => {
            const current = latest.current.stream;
            const track = current?.getVideoTracks()[0];
            if (!current || !track) return;
            connections.get(offer.viewer_id)?.close();
            const pc = new RTCPeerConnection(RTC_CONFIG);
            connections.set(offer.viewer_id, pc);
            pc.addEventListener("connectionstatechange", () => {
                if (pc.connectionState === "failed") {
                    pc.close();
                    if (connections.get(offer.viewer_id) === pc) connections.delete(offer.viewer_id);
                }
            });
            try {
                await pc.setRemoteDescription({ type: "offer", sdp: offer.sdp });
                const sender = pc.addTrack(track, current);
                await pc.setLocalDescription(await pc.createAnswer());
                const params = sender.getParameters();
                if (params.encodings?.[0]) {
                    params.encodings[0].maxBitrate = MAX_BITRATE;
                    await sender.setParameters(params).catch(() => {});
                }
                await iceReady(pc);
                if (stopped || !pc.localDescription) return;
                answers.push({ viewer_id: offer.viewer_id, conn_id: offer.conn_id, sdp: pc.localDescription.sdp });
                clearTimeout(timer);
                beat();
            } catch { pc.close(); }
        };

        const beat = async () => {
            if (busy || stopped) return;
            busy = true;
            const { composing, stream } = latest.current;
            const camera = isLive(stream);
            const { alerts, ...rest } = progress.current;
            const sending = answers;
            answers = [];
            const res = await sendExamLive({
                response_id: responseId,
                exam_id: examId,
                phase: composing ? "exam" : "waiting",
                camera,
                ...(composing ? { ...rest, alert_count: alerts.length, alerts: alerts.slice(-10) } : {}),
                frame: camera && wantFrame ? grabFrame() : undefined,
                answers: sending,
            });
            busy = false;
            if (stopped) return;
            if (res) {
                wantFrame = res.frame;
                res.offers.forEach(answer);
                latest.current.onRoom(res.room?.status);
            }
            clearTimeout(timer);
            timer = setTimeout(beat, answers.length ? 50 : res?.active ? 1500 : 5000);
        };
        beat();
        return () => {
            stopped = true;
            clearTimeout(timer);
            connections.forEach(pc => pc.close());
            connections.clear();
        };
    }, [enabled, responseId, examId, progress]);
}

// ── Côté surveillant ────────────────────────────────────────────────────────

interface Peer { pc: RTCPeerConnection; connId: string; startedAt: number; stream: MediaStream | null; failed: boolean }

export function useRoomLive(base: string) {
    const [data, setData] = useState<RoomLive | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [streams, setStreams] = useState<Record<string, MediaStream>>({});
    const refreshRef = useRef<() => void>(() => {});

    useEffect(() => {
        const viewerId = crypto.randomUUID();
        const peers = new Map<string, Peer>();
        const tries = new Map<string, number>();
        let outbox: VideoOffer[] = [];
        let stopped = false;
        let busy = false;
        let timer: ReturnType<typeof setTimeout>;

        const connected = (p: Peer) => p.pc.connectionState === "connected" && !!p.stream;
        const publish = () => {
            if (stopped) return;
            setStreams(Object.fromEntries([...peers].filter(([, p]) => connected(p)).map(([id, p]) => [id, p.stream!])));
        };
        const drop = (id: string) => { peers.get(id)?.pc.close(); if (peers.delete(id)) publish(); };

        const connect = async (id: string) => {
            peers.get(id)?.pc.close();
            const pc = new RTCPeerConnection(RTC_CONFIG);
            const peer: Peer = { pc, connId: crypto.randomUUID(), startedAt: Date.now(), stream: null, failed: false };
            peers.set(id, peer);
            tries.set(id, (tries.get(id) ?? 0) + 1);
            pc.addTransceiver("video", { direction: "recvonly" });
            pc.addEventListener("track", e => { peer.stream = e.streams[0] ?? new MediaStream([e.track]); publish(); });
            pc.addEventListener("connectionstatechange", () => {
                if (pc.connectionState === "connected") tries.set(id, 0);
                if (pc.connectionState === "failed") peer.failed = true;
                publish();
            });
            try {
                await pc.setLocalDescription(await pc.createOffer());
                await iceReady(pc);
                if (stopped || peers.get(id) !== peer || !pc.localDescription) return;
                outbox.push({ response_id: id, conn_id: peer.connId, sdp: pc.localDescription.sdp });
            } catch { peer.failed = true; }
        };

        const poll = async () => {
            if (busy || stopped) return;
            busy = true;
            const offers = outbox;
            outbox = [];
            try {
                const res = await pollRoomLive(base, {
                    viewer_id: viewerId,
                    connected: [...peers].filter(([, p]) => connected(p)).map(([id]) => id),
                    offers,
                });
                if (stopped) return;
                setData(res);
                setError(null);
                for (const a of res.answers) {
                    const p = peers.get(a.response_id);
                    if (p?.connId === a.conn_id && p.pc.signalingState === "have-local-offer") {
                        p.pc.setRemoteDescription({ type: "answer", sdp: a.sdp }).catch(() => { p.failed = true; });
                    }
                }
                for (const c of res.candidates) {
                    if (c.submitted || !c.live?.online || !c.live.camera) { drop(c.id); continue; }
                    const p = peers.get(c.id);
                    if (!p) { connect(c.id); continue; }
                    if (connected(p)) continue;
                    // Échec ou délai dépassé : nouvel essai, de plus en plus espacé (images fixes entre-temps)
                    const wait = CONNECT_TIMEOUT * Math.min(tries.get(c.id) || 1, 6);
                    if (Date.now() - p.startedAt > (p.failed ? wait / 2 : wait)) connect(c.id);
                }
            } catch (e) {
                if (!stopped) setError(e instanceof Error ? e.message : "Connexion perdue.");
            } finally {
                busy = false;
                clearTimeout(timer);
                if (!stopped) timer = setTimeout(poll, 1500);
            }
        };
        refreshRef.current = poll;
        poll();
        return () => {
            stopped = true;
            clearTimeout(timer);
            peers.forEach(p => p.pc.close());
        };
    }, [base]);

    const refresh = useCallback(() => refreshRef.current(), []);
    return { data, error, streams, refresh };
}
