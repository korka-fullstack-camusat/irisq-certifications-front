"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, Eye, Loader2, Lock, Play, User, Users } from "lucide-react";
import { closeExamRoom, fetchExamRooms, fetchSurveillants, openExamRoom, type ExamRoom, type Surveillant } from "@/lib/api";
import { ConfirmModal, errorText, formatDateTime, inputClass, RoomBadge } from "./ui";
import { LiveRoom } from "./LiveRoom";

const ORDER = { open: 0, planned: 1, closed: 2 };

/**
 * Salles d'examen d'un superviseur et suivi en direct.
 * `myEmail` : surveillant connecté, qui ne peut lancer que ses salles.
 * Sans `myEmail` (évaluateur) : toutes les salles peuvent être gérées.
 */
export function SurveillanceBoard({ myEmail }: { myEmail?: string }) {
    const [rooms, setRooms] = useState<ExamRoom[] | null>(null);
    const [surveillants, setSurveillants] = useState<Surveillant[]>([]);
    const [supervisor, setSupervisor] = useState(myEmail ?? "");
    const [liveId, setLiveId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [action, setAction] = useState<{ room: ExamRoom; type: "open" | "close" } | null>(null);
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);

    const load = useCallback(() => fetchExamRooms()
        .then(r => { setRooms(r); setError(null); })
        .catch(e => setError(errorText(e))), []);

    useEffect(() => {
        load();
        fetchSurveillants().then(setSurveillants).catch(() => {});
        const id = setInterval(() => { if (document.visibilityState === "visible") load(); }, 15000);
        return () => clearInterval(id);
    }, [load]);

    const shown = useMemo(() => (rooms ?? [])
        .filter(r => !supervisor || r.surveillant_email === supervisor)
        .sort((a, b) => ORDER[a.status] - ORDER[b.status]
            || (a.status === "closed" ? -1 : 1) * a.scheduled_at.localeCompare(b.scheduled_at)), [rooms, supervisor]);

    async function runAction() {
        if (!action) return;
        setBusy(true);
        setActionError(null);
        try {
            const updated = await (action.type === "open" ? openExamRoom : closeExamRoom)(action.room.id);
            setRooms(prev => prev?.map(r => r.id === updated.id ? updated : r) ?? null);
            if (action.type === "open") setLiveId(updated.id);
            setAction(null);
        } catch (e) {
            setActionError(errorText(e));
        } finally {
            setBusy(false);
        }
    }

    const ask = (room: ExamRoom, type: "open" | "close") => { setActionError(null); setAction({ room, type }); };

    const manageButton = (room: ExamRoom) => {
        if (myEmail && room.surveillant_email !== myEmail) return null;
        return room.status === "open" ? (
            <button type="button" onClick={() => ask(room, "close")} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border" style={{ borderColor: "#c62828", color: "#c62828" }}>
                <Lock className="h-3.5 w-3.5" /> Fermer la salle
            </button>
        ) : (
            <button type="button" onClick={() => ask(room, "open")} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white" style={{ backgroundColor: "#2e7d32" }}>
                <Play className="h-3.5 w-3.5" /> {room.status === "planned" ? "Lancer la salle" : "Rouvrir la salle"}
            </button>
        );
    };

    const live = rooms?.find(r => r.id === liveId);

    return (
        <div className="space-y-5">
            {live ? (
                <>
                    <button type="button" onClick={() => setLiveId(null)} className="inline-flex items-center gap-1 text-sm font-semibold text-gray-500 hover:text-gray-800">
                        <ChevronLeft className="h-4 w-4" /> Toutes les salles
                    </button>
                    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="font-black" style={{ color: "#1a237e" }}>{live.exam_title}</h2>
                                <RoomBadge status={live.status} />
                            </div>
                            <p className="text-xs text-gray-500 mt-1">{live.certification} · Superviseur : {live.surveillant_name}</p>
                        </div>
                        {manageButton(live)}
                    </div>
                    <LiveRoom key={live.id} roomId={live.id} />
                </>
            ) : (
                <>
                    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-wrap items-center gap-3">
                        <label htmlFor="superviseur" className="text-sm font-bold" style={{ color: "#1a237e" }}>Superviseur</label>
                        <select id="superviseur" value={supervisor} onChange={e => setSupervisor(e.target.value)} className={`${inputClass} sm:w-72`}>
                            <option value="">Tous les superviseurs</option>
                            {surveillants.map(s => (
                                <option key={s.id} value={s.email}>{s.full_name || s.email}{s.email === myEmail ? " (moi)" : ""}</option>
                            ))}
                        </select>
                    </div>

                    {error && <p role="alert" className="text-sm font-medium text-[#c62828]">{error}</p>}
                    {!rooms ? (
                        !error && <div className="py-16 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
                    ) : shown.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center">
                            <Eye className="h-10 w-10 mx-auto mb-3 text-gray-300" />
                            <p className="font-bold text-gray-700">Aucune salle d&apos;examen</p>
                            <p className="text-sm text-gray-500 mt-1">
                                {myEmail && supervisor === myEmail
                                    ? "Vous recevrez un e-mail dès qu'un examen vous sera confié."
                                    : "Aucun examen n'est confié à ce superviseur."}
                            </p>
                        </div>
                    ) : (
                        <div className="grid gap-4 lg:grid-cols-2">
                            {shown.map(r => (
                                <div key={r.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="font-black text-gray-800">{r.exam_title}</p>
                                            <p className="text-xs text-gray-500 mt-0.5">{r.certification}</p>
                                        </div>
                                        <RoomBadge status={r.status} />
                                    </div>
                                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
                                        <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> {formatDateTime(r.scheduled_at)}</span>
                                        <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {r.candidate_count} candidat{r.candidate_count > 1 ? "s" : ""}</span>
                                        <span className="inline-flex items-center gap-1"><User className="h-3.5 w-3.5" /> {r.surveillant_name}</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2 pt-1">
                                        <button type="button" onClick={() => setLiveId(r.id)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white" style={{ backgroundColor: "#1a237e" }}>
                                            <Eye className="h-3.5 w-3.5" /> {r.status === "open" ? "Surveiller en direct" : "Voir la salle"}
                                        </button>
                                        {manageButton(r)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </>
            )}

            {action && (
                <ConfirmModal
                    title={action.type === "open" ? "Lancer la salle" : "Fermer la salle"}
                    danger={action.type === "close"}
                    confirmLabel={action.type === "open" ? "Oui, lancer" : "Oui, fermer"}
                    text={action.type === "open"
                        ? `Les ${action.room.candidate_count} candidat(s) de « ${action.room.exam_title} » pourront commencer tout de suite.${action.room.status === "planned" && new Date(action.room.scheduled_at) > new Date() ? ` L'examen est prévu le ${formatDateTime(action.room.scheduled_at)}.` : ""}`
                        : "Plus aucun candidat ne pourra commencer. Ceux qui composent déjà termineront normalement."}
                    busy={busy}
                    error={actionError}
                    onClose={() => setAction(null)}
                    onConfirm={runAction}
                />
            )}
        </div>
    );
}
