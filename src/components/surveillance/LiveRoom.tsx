"use client";

import { useCallback, useState } from "react";
import { AlertTriangle, CameraOff, CheckCircle2, Clock, Hourglass, Loader2, Lock, Maximize, Play, User, Users, WifiOff } from "lucide-react";
import { setRoomOpen, type LiveCandidate } from "@/lib/api";
import { useRoomLive } from "@/lib/live-video";
import { ConfirmModal, errorText, formatDateTime, Modal, RoomBadge } from "./ui";

type State = "submitted" | "absent" | "offline" | "waiting" | "exam";

function stateOf(c: LiveCandidate): State {
    if (c.submitted) return "submitted";
    if (!c.live) return "absent";
    if (!c.live.online) return "offline";
    return c.live.phase;
}

const STATES: Record<State, { label: string; plural: string; bg: string; color: string; icon: React.ElementType }> = {
    exam: { label: "Compose", plural: "composent", bg: "#e8f5e9", color: "#2e7d32", icon: Clock },
    waiting: { label: "Prêt", plural: "prêts", bg: "#e8eaf6", color: "#1a237e", icon: Hourglass },
    offline: { label: "Déconnecté", plural: "déconnectés", bg: "#ffebee", color: "#c62828", icon: WifiOff },
    absent: { label: "Absent", plural: "absents", bg: "#f3f4f6", color: "#6b7280", icon: User },
    submitted: { label: "Copie remise", plural: "copies remises", bg: "#f3e8ff", color: "#6a1b9a", icon: CheckCircle2 },
};

function timeLeft(s: number): string {
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
}

function LiveVideo({ stream, label }: { stream: MediaStream; label: string }) {
    const attach = useCallback((el: HTMLVideoElement | null) => { if (el) el.srcObject = stream; }, [stream]);
    return <video ref={attach} autoPlay playsInline muted aria-label={label} className="h-full w-full object-contain" />;
}

function Webcam({ c, stream, large }: { c: LiveCandidate; stream?: MediaStream; large?: boolean }) {
    const state = stateOf(c);
    const live = c.live;
    const here = state === "exam" || state === "waiting";
    const Icon = here && live && !live.camera ? CameraOff : STATES[state].icon;
    return (
        <div className="relative w-full aspect-[4/3] bg-slate-900 flex items-center justify-center overflow-hidden">
            {here && live?.camera && stream ? (
                <LiveVideo stream={stream} label={`Webcam de ${c.name}`} />
            ) : here && live?.camera && live.frame ? (
                <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={live.frame} alt={`Webcam de ${c.name}`} className="h-full w-full object-contain" />
                    <span className="absolute bottom-1.5 left-1.5 bg-black/70 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                        {(live.frame_ago ?? 0) > 10 ? `Image d'il y a ${live.frame_ago} s` : "Images fixes (connexion limitée)"}
                    </span>
                </>
            ) : (
                <div className="flex flex-col items-center gap-2 text-slate-400 text-xs px-3 text-center">
                    <Icon className={large ? "h-12 w-12" : "h-8 w-8"} />
                    {here ? (live?.camera ? "Connexion à la webcam…" : "Webcam éteinte") : STATES[state].label}
                </div>
            )}
        </div>
    );
}

function StateBadge({ c }: { c: LiveCandidate }) {
    const s = STATES[stateOf(c)];
    return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap" style={{ backgroundColor: s.bg, color: s.color }}>
            <s.icon className="h-3 w-3" /> {s.label}
        </span>
    );
}

/** Session d'examen en direct. `base` : voir `pollRoomLive`. */
export function LiveRoom({ base }: { base: string }) {
    const { data, error, streams, refresh } = useRoomLive(base);
    const [zoomId, setZoomId] = useState<string | null>(null);
    const [confirm, setConfirm] = useState<"open" | "close" | null>(null);
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);

    if (!data) {
        return error
            ? <p role="alert" className="bg-white rounded-2xl border border-gray-100 p-10 text-center text-sm font-semibold text-gray-700">{error}</p>
            : <div className="py-12 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>;
    }

    const { room, candidates } = data;
    const ready = candidates.filter(c => ["waiting", "exam"].includes(stateOf(c))).length;

    async function runAction() {
        setBusy(true);
        setActionError(null);
        try {
            await setRoomOpen(base, confirm === "open");
            refresh();
            setConfirm(null);
        } catch (e) { setActionError(errorText(e)); }
        finally { setBusy(false); }
    }
    const ask = (type: "open" | "close") => { setActionError(null); setConfirm(type); };

    const zoom = candidates.find(c => c.id === zoomId);

    return (
        <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-black" style={{ color: "#1a237e" }}>{room.exam_title}</h2>
                        <RoomBadge status={room.status} />
                    </div>
                    <p className="text-xs text-gray-500 mt-1">{room.certification} · {formatDateTime(room.scheduled_at)}</p>
                    <p className="text-xs text-gray-500 mt-1 inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {room.surveillants.map(s => s.name).join(", ")}</p>
                </div>
                {room.status === "open" ? (
                    <button type="button" onClick={() => ask("close")} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold border" style={{ borderColor: "#c62828", color: "#c62828" }}>
                        <Lock className="h-4 w-4" /> Fermer la session
                    </button>
                ) : (
                    <button type="button" onClick={() => ask("open")} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold text-white" style={{ backgroundColor: "#2e7d32" }}>
                        <Play className="h-4 w-4" /> {room.status === "planned" ? "Ouvrir la session" : "Rouvrir la session"}
                    </button>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
                {(Object.keys(STATES) as State[]).map(k => {
                    const n = candidates.filter(c => stateOf(c) === k).length;
                    return n > 0 && (
                        <span key={k} className="text-xs font-bold px-2.5 py-1 rounded-full" style={{ backgroundColor: STATES[k].bg, color: STATES[k].color }}>
                            {n} {n > 1 ? STATES[k].plural : STATES[k].label.toLowerCase()}
                        </span>
                    );
                })}
                {error && <span role="alert" className="text-xs font-bold text-[#c62828]">Connexion perdue, nouvel essai en cours…</span>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {candidates.map(c => {
                    const composing = stateOf(c) === "exam";
                    return (
                        <button
                            key={c.id} type="button" onClick={() => setZoomId(c.id)}
                            className="flex flex-col justify-start items-stretch text-left bg-white rounded-2xl overflow-hidden border shadow-sm hover:shadow-md transition-shadow"
                            style={{ borderColor: c.live?.alert_count && composing ? "#ef9a9a" : "#e8eaf6" }}
                        >
                            <Webcam c={c} stream={streams[c.id]} />
                            <div className="p-3 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="font-bold text-sm text-gray-800 truncate">{c.name}</p>
                                    <StateBadge c={c} />
                                </div>
                                <p className="text-[11px] font-mono text-gray-400">{c.public_id}</p>
                                {composing && c.live && (
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
                                        <span>{c.live.answered}/{c.live.total} réponses</span>
                                        <span>Reste {timeLeft(c.live.time_left)}</span>
                                        {c.live.alert_count > 0 && (
                                            <span className="inline-flex items-center gap-1 font-bold text-[#c62828]">
                                                <AlertTriangle className="h-3 w-3" /> {c.live.alert_count} alerte{c.live.alert_count > 1 ? "s" : ""}
                                            </span>
                                        )}
                                        {!c.live.fullscreen && (
                                            <span className="inline-flex items-center gap-1 font-bold text-[#c62828]"><Maximize className="h-3 w-3" /> Hors plein écran</span>
                                        )}
                                    </div>
                                )}
                            </div>
                        </button>
                    );
                })}
            </div>
            {candidates.length === 0 && <p className="text-sm text-gray-500 py-8 text-center">Aucun candidat dans cette session.</p>}

            {confirm && (
                <ConfirmModal
                    title={confirm === "open" ? "Ouvrir la session" : "Fermer la session"}
                    danger={confirm === "close"}
                    confirmLabel={confirm === "open" ? "Oui, ouvrir" : "Oui, fermer"}
                    text={confirm === "open"
                        ? `${ready} candidat(s) prêt(s) sur ${candidates.length}. Ils pourront commencer l'examen tout de suite.`
                        : "Plus aucun candidat ne pourra commencer. Ceux qui composent déjà termineront normalement."}
                    busy={busy} error={actionError}
                    onClose={() => setConfirm(null)} onConfirm={runAction}
                />
            )}

            {zoom && (
                <Modal title={zoom.name} wide onClose={() => setZoomId(null)}>
                    <div className="space-y-4">
                        <div className="rounded-xl overflow-hidden"><Webcam c={zoom} stream={streams[zoom.id]} large /></div>
                        <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600">
                            <StateBadge c={zoom} />
                            {zoom.live?.phase === "exam" && !zoom.submitted && (
                                <><span>{zoom.live.answered}/{zoom.live.total} réponses</span><span>Reste {timeLeft(zoom.live.time_left)}</span></>
                            )}
                        </div>
                        <div>
                            <p className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Dernières alertes</p>
                            {zoom.live?.alerts.length ? (
                                <ul className="space-y-1.5 text-sm text-[#9f1239]">
                                    {[...zoom.live.alerts].reverse().map((a, i) => <li key={`${a}-${i}`}>{a}</li>)}
                                </ul>
                            ) : <p className="text-sm text-gray-500">Aucune alerte.</p>}
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}
