"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CameraOff, CheckCircle2, Clock, Hourglass, Loader2, Maximize, User, WifiOff } from "lucide-react";
import { fetchRoomLive, type LiveCandidate } from "@/lib/api";
import { errorText, Modal } from "./ui";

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

function Webcam({ c, large }: { c: LiveCandidate; large?: boolean }) {
    const state = stateOf(c);
    const live = c.live;
    const composing = state === "exam" || (state === "offline" && live?.phase === "exam");
    const Icon = composing && live && !live.camera ? CameraOff : STATES[state].icon;
    return (
        <div className="relative aspect-[4/3] bg-slate-900 flex items-center justify-center overflow-hidden">
            {composing && live?.frame && live.camera ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={live.frame} alt={`Webcam de ${c.name}`} className={`h-full w-full object-contain ${state === "offline" ? "opacity-40 grayscale" : ""}`} />
            ) : (
                <div className="flex flex-col items-center gap-2 text-slate-400 text-xs px-3 text-center">
                    <Icon className={large ? "h-12 w-12" : "h-8 w-8"} />
                    {composing ? (live?.camera ? "Image en cours de chargement…" : "Webcam coupée") : STATES[state].label}
                </div>
            )}
            {live?.frame && live.camera && live.frame_ago !== null && live.frame_ago > 15 && composing && (
                <span className="absolute bottom-1.5 left-1.5 bg-black/70 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                    Image d&apos;il y a {live.frame_ago < 60 ? `${live.frame_ago} s` : `${Math.floor(live.frame_ago / 60)} min`}
                </span>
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

export function LiveRoom({ roomId }: { roomId: string }) {
    const [candidates, setCandidates] = useState<LiveCandidate[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [zoomId, setZoomId] = useState<string | null>(null);

    useEffect(() => {
        let stopped = false;
        let timer: ReturnType<typeof setTimeout>;
        const load = async () => {
            // Onglet masqué : inutile de charger les images
            if (document.visibilityState === "visible") {
                try {
                    const data = await fetchRoomLive(roomId);
                    if (stopped) return;
                    setCandidates(data.candidates);
                    setError(null);
                } catch (e) {
                    if (stopped) return;
                    setError(errorText(e));
                }
            }
            timer = setTimeout(load, 3000);
        };
        load();
        return () => { stopped = true; clearTimeout(timer); };
    }, [roomId]);

    if (!candidates) {
        return error
            ? <p role="alert" className="p-6 text-sm text-[#c62828]">{error}</p>
            : <div className="py-12 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>;
    }

    const zoom = candidates.find(c => c.id === zoomId);

    return (
        <div className="space-y-4">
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
                            <Webcam c={c} />
                            <div className="p-3 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="font-bold text-sm text-gray-800 truncate">{c.name}</p>
                                    <StateBadge c={c} />
                                </div>
                                <p className="text-[11px] font-mono text-gray-400">{c.public_id}</p>
                                {!c.convoked && !c.submitted && (
                                    <p className="text-[11px] font-bold text-[#b26a00]">Non convoqué : l&apos;examen ne lui a pas été publié</p>
                                )}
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
            {candidates.length === 0 && <p className="text-sm text-gray-500 py-8 text-center">Aucun candidat dans cette salle.</p>}

            {zoom && (
                <Modal title={zoom.name} wide onClose={() => setZoomId(null)}>
                    <div className="space-y-4">
                        <div className="rounded-xl overflow-hidden"><Webcam c={zoom} large /></div>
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
