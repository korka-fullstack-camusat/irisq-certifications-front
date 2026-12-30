"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CalendarPlus, CheckCircle2, Eye, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import {
    createExamRoom, createSurveillant, deleteExamRoom, deleteSurveillant, fetchExamRooms, fetchExams,
    fetchRoomCandidates, fetchSurveillants, toggleSurveillant, updateExamRoom,
    type ExamRoom, type RoomCandidate, type Surveillant,
} from "@/lib/api";
import { SurveillanceBoard } from "@/components/surveillance/SurveillanceBoard";
import { ConfirmModal, errorText, formatDateTime, inputClass, Modal, RoomBadge } from "@/components/surveillance/ui";

type Tab = "comptes" | "salles" | "direct";
type Notice = { ok: boolean; text: string };
type Exam = { _id: string; title?: string; certification?: string };

/** Valeur locale pour <input type="datetime-local">. */
function toLocalInput(iso: string): string {
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <label className="block">
            <span className="block text-xs font-bold text-gray-600 mb-1">{label}</span>
            {children}
        </label>
    );
}

function SubmitRow({ busy, disabled, label, onClose }: { busy: boolean; disabled?: boolean; label: string; onClose: () => void }) {
    return (
        <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl text-sm font-bold border border-gray-200 text-gray-600 hover:bg-gray-50">Annuler</button>
            <button type="submit" disabled={busy || disabled} className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50 inline-flex items-center justify-center gap-2" style={{ backgroundColor: "#1a237e" }}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}{label}
            </button>
        </div>
    );
}

function AccountModal({ onClose, onCreated }: { onClose: () => void; onCreated: (s: Surveillant, sent: boolean) => void }) {
    const [form, setForm] = useState({ full_name: "", email: "", password: "" });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const { email_sent, ...created } = await createSurveillant({
                email: form.email.trim(), password: form.password, full_name: form.full_name.trim() || undefined,
            });
            onCreated(created, email_sent);
        } catch (err) {
            setError(errorText(err));
            setBusy(false);
        }
    }

    return (
        <Modal title="Nouveau surveillant" onClose={onClose}>
            <form onSubmit={submit} className="space-y-4">
                <Field label="Nom complet"><input required value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} className={inputClass} /></Field>
                <Field label="Email"><input required type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} className={inputClass} /></Field>
                <Field label="Mot de passe (6 caractères minimum)">
                    <input required minLength={6} maxLength={72} autoComplete="off" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} className={inputClass} />
                </Field>
                <p className="text-xs text-gray-500">La personne recevra tout de suite un e-mail avec ses accès.</p>
                {error && <p role="alert" className="text-sm font-medium text-[#c62828]">{error}</p>}
                <SubmitRow busy={busy} label="Créer et prévenir" onClose={onClose} />
            </form>
        </Modal>
    );
}

function RoomModal({ surveillants, room, defaultEmail, onClose, onSaved }: {
    surveillants: Surveillant[]; room?: ExamRoom; defaultEmail?: string;
    onClose: () => void; onSaved: (r: ExamRoom, sent: boolean | null) => void;
}) {
    const [exams, setExams] = useState<Exam[]>([]);
    const [examId, setExamId] = useState("");
    const [email, setEmail] = useState(room?.surveillant_email ?? defaultEmail ?? "");
    const [date, setDate] = useState(room ? toLocalInput(room.scheduled_at) : "");
    const [candidates, setCandidates] = useState<RoomCandidate[] | null>(null);
    const [selected, setSelected] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (room) return;
        // Les candidats passent le dernier examen créé pour leur certification
        fetchExams().then((list: Exam[]) => {
            const seen = new Set<string>();
            setExams(list.filter(e => {
                const cert = e.certification ?? "";
                if (seen.has(cert)) return false;
                seen.add(cert);
                return true;
            }));
        }).catch(e => setError(errorText(e)));
    }, [room]);

    useEffect(() => {
        if (!examId) return;
        let stale = false;
        setCandidates(null);
        setSelected([]);
        fetchRoomCandidates(examId)
            .then(c => { if (!stale) { setCandidates(c); setSelected(c.map(x => x.id)); } })
            .catch(e => { if (!stale) setError(errorText(e)); });
        return () => { stale = true; };
    }, [examId]);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const scheduled_at = new Date(date).toISOString();
        try {
            const { email_sent, ...saved } = room
                ? await updateExamRoom(room.id, { surveillant_email: email, scheduled_at })
                : await createExamRoom({ exam_id: examId, surveillant_email: email, scheduled_at, response_ids: selected });
            onSaved(saved, email_sent);
        } catch (err) {
            setError(errorText(err));
            setBusy(false);
        }
    }

    const all = !!candidates?.length && selected.length === candidates.length;
    const notConvoked = candidates?.filter(c => selected.includes(c.id) && !c.convoked).length ?? 0;
    const choices = surveillants.filter(s => s.is_active || s.email === room?.surveillant_email);

    return (
        <Modal title={room ? "Modifier la salle" : "Assigner un surveillant"} onClose={onClose}>
            <form onSubmit={submit} className="space-y-4">
                {room ? <p className="text-sm font-bold text-gray-800">{room.exam_title}</p> : (
                    <Field label="Examen">
                        <select required value={examId} onChange={e => setExamId(e.target.value)} className={inputClass}>
                            <option value="">Choisir un examen</option>
                            {exams.map(x => <option key={x._id} value={x._id}>{x.title} ({x.certification})</option>)}
                        </select>
                    </Field>
                )}
                <Field label="Surveillant">
                    <select required value={email} onChange={e => setEmail(e.target.value)} className={inputClass}>
                        <option value="">Choisir un surveillant</option>
                        {choices.map(s => <option key={s.id} value={s.email}>{s.full_name || s.email}</option>)}
                    </select>
                </Field>
                <Field label="Date et heure de l'examen"><input required type="datetime-local" value={date} onChange={e => setDate(e.target.value)} className={inputClass} /></Field>

                {!room && examId && (
                    <div>
                        <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-bold text-gray-600">Candidats ({selected.length})</span>
                            {!!candidates?.length && (
                                <button type="button" onClick={() => setSelected(all ? [] : candidates.map(c => c.id))} className="text-xs font-bold" style={{ color: "#1a237e" }}>
                                    {all ? "Tout décocher" : "Tout cocher"}
                                </button>
                            )}
                        </div>
                        {!candidates ? <Loader2 className="h-5 w-5 animate-spin text-gray-400 mx-auto my-4" /> : candidates.length === 0 ? (
                            <p className="text-sm text-gray-500 py-3">Aucun candidat disponible : il faut une candidature validée, sans copie remise et sans autre salle.</p>
                        ) : (
                            <ul className="max-h-48 overflow-y-auto rounded-xl border border-gray-200 divide-y divide-gray-100">
                                {candidates.map(c => (
                                    <li key={c.id}>
                                        <label className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-gray-50">
                                            <input type="checkbox" checked={selected.includes(c.id)} onChange={() => setSelected(p => p.includes(c.id) ? p.filter(i => i !== c.id) : [...p, c.id])} />
                                            <span className="flex-1 min-w-0 truncate font-semibold text-gray-800">{c.name}</span>
                                            <span className="text-xs font-mono text-gray-400">{c.public_id}</span>
                                        </label>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {notConvoked > 0 && (
                            <p className="text-xs text-[#b26a00] mt-2">{notConvoked} candidat(s) pas encore convoqué(s) : pensez à publier l&apos;examen dans « Gestion Examens ».</p>
                        )}
                    </div>
                )}
                <p className="text-xs text-gray-500">Le surveillant recevra un e-mail avec l&apos;examen, la date et l&apos;heure.</p>
                {error && <p role="alert" className="text-sm font-medium text-[#c62828]">{error}</p>}
                <SubmitRow busy={busy} disabled={!room && selected.length === 0} label={room ? "Enregistrer" : "Assigner et prévenir"} onClose={onClose} />
            </form>
        </Modal>
    );
}

export default function SurveillantsPage() {
    const [tab, setTab] = useState<Tab>("comptes");
    const [surveillants, setSurveillants] = useState<Surveillant[] | null>(null);
    const [rooms, setRooms] = useState<ExamRoom[]>([]);
    const [notice, setNotice] = useState<Notice | null>(null);
    const [showAccount, setShowAccount] = useState(false);
    const [roomForm, setRoomForm] = useState<{ room?: ExamRoom; email?: string } | null>(null);
    const [confirm, setConfirm] = useState<{ title: string; text: string; run: () => Promise<unknown> } | null>(null);
    const [busy, setBusy] = useState(false);
    const [confirmError, setConfirmError] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            const [s, r] = await Promise.all([fetchSurveillants(), fetchExamRooms()]);
            setSurveillants(s);
            setRooms(r);
        } catch (e) {
            setNotice({ ok: false, text: errorText(e) });
        }
    }, []);
    useEffect(() => { load(); }, [load, tab]);

    async function toggle(s: Surveillant) {
        try {
            const { is_active } = await toggleSurveillant(s.id);
            setSurveillants(prev => prev?.map(x => x.id === s.id ? { ...x, is_active } : x) ?? null);
        } catch (e) { setNotice({ ok: false, text: errorText(e) }); }
    }

    async function runConfirm() {
        if (!confirm) return;
        setBusy(true);
        setConfirmError(null);
        try {
            await confirm.run();
            await load();
            setConfirm(null);
        } catch (e) { setConfirmError(errorText(e)); }
        finally { setBusy(false); }
    }
    const ask = (c: NonNullable<typeof confirm>) => { setConfirmError(null); setConfirm(c); };

    const emailNotice = (done: string, sent: boolean): Notice => sent
        ? { ok: true, text: `${done} L'e-mail est parti.` }
        : { ok: false, text: `${done} Mais l'e-mail n'a pas pu partir : prévenez la personne directement.` };

    const tabs: { key: Tab; label: string }[] = [
        { key: "comptes", label: "Comptes" }, { key: "salles", label: "Salles d'examen" }, { key: "direct", label: "Suivi en direct" },
    ];
    const active = surveillants?.filter(s => s.is_active) ?? [];

    return (
        <div className="space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-black" style={{ color: "#1a237e" }}>Gestion Surveillants</h1>
                    <p className="text-sm text-gray-500 mt-1">Créez les comptes, confiez les examens et suivez les salles en direct.</p>
                </div>
                {tab === "comptes" && (
                    <button type="button" onClick={() => setShowAccount(true)} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white" style={{ backgroundColor: "#1a237e" }}>
                        <Plus className="h-4 w-4" /> Nouveau surveillant
                    </button>
                )}
                {tab === "salles" && (
                    <button type="button" disabled={active.length === 0} onClick={() => setRoomForm({})} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50" style={{ backgroundColor: "#1a237e" }}>
                        <CalendarPlus className="h-4 w-4" /> Assigner un surveillant
                    </button>
                )}
            </header>

            <div role="tablist" className="flex gap-1 p-1 bg-white rounded-xl border border-gray-100 w-fit max-w-full overflow-x-auto">
                {tabs.map(t => (
                    <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
                        className="px-4 py-2 rounded-lg text-sm font-bold whitespace-nowrap"
                        style={tab === t.key ? { backgroundColor: "#1a237e", color: "#fff" } : { color: "#555" }}>
                        {t.label}
                    </button>
                ))}
            </div>

            {notice && (
                <div role="status" className="flex items-start gap-2 p-3 rounded-xl text-sm font-medium"
                    style={notice.ok ? { backgroundColor: "#e8f5e9", color: "#2e7d32" } : { backgroundColor: "#fff8e1", color: "#b26a00" }}>
                    {notice.ok ? <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" /> : <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />}
                    {notice.text}
                </div>
            )}

            {tab === "direct" ? <SurveillanceBoard /> : !surveillants ? (
                <div className="py-16 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
            ) : tab === "comptes" ? (
                surveillants.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center">
                        <Eye className="h-10 w-10 mx-auto mb-3 text-gray-300" />
                        <p className="font-bold text-gray-700">Aucun surveillant pour le moment</p>
                        <p className="text-sm text-gray-500 mt-1">Créez un premier compte pour pouvoir lui confier un examen.</p>
                    </div>
                ) : (
                    <ul className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-100">
                        {surveillants.map(s => (
                            <li key={s.id} className="p-4 flex flex-wrap items-center gap-3">
                                <span className="h-9 w-9 rounded-full flex items-center justify-center text-xs font-black text-white shrink-0" style={{ backgroundColor: s.is_active ? "#1a237e" : "#9e9e9e" }}>
                                    {(s.full_name || s.email).slice(0, 2).toUpperCase()}
                                </span>
                                <div className="flex-1 min-w-[10rem]">
                                    <p className="font-bold text-sm text-gray-800">{s.full_name || s.email}</p>
                                    <p className="text-xs text-gray-500">{s.email}</p>
                                </div>
                                <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={s.is_active ? { backgroundColor: "#e8f5e9", color: "#2e7d32" } : { backgroundColor: "#fce4ec", color: "#c62828" }}>
                                    {s.is_active ? "Actif" : "Désactivé"}
                                </span>
                                <div className="flex gap-2">
                                    {s.is_active && (
                                        <button type="button" onClick={() => setRoomForm({ email: s.email })} className="px-3 py-1.5 rounded-xl text-xs font-bold border" style={{ borderColor: "#2e7d32", color: "#2e7d32" }}>Assigner</button>
                                    )}
                                    <button type="button" onClick={() => toggle(s)} className="px-3 py-1.5 rounded-xl text-xs font-bold border border-gray-300 text-gray-600">{s.is_active ? "Désactiver" : "Activer"}</button>
                                    {!s.is_active && (
                                        <button type="button" aria-label={`Supprimer ${s.full_name || s.email}`} onClick={() => ask({ title: "Supprimer le compte", text: `Le compte de ${s.full_name || s.email} sera supprimé définitivement.`, run: () => deleteSurveillant(s.id) })} className="px-2.5 py-1.5 rounded-xl border" style={{ borderColor: "#c62828", color: "#c62828" }}>
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )
            ) : rooms.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center">
                    <CalendarPlus className="h-10 w-10 mx-auto mb-3 text-gray-300" />
                    <p className="font-bold text-gray-700">Aucune salle d&apos;examen</p>
                    <p className="text-sm text-gray-500 mt-1">
                        {active.length === 0 ? "Créez d'abord un compte surveillant." : "Assignez un surveillant à un examen pour créer une salle."}
                    </p>
                </div>
            ) : (
                <ul className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-100">
                    {rooms.map(r => (
                        <li key={r.id} className="p-4 flex flex-wrap items-center gap-3">
                            <div className="flex-1 min-w-[14rem]">
                                <p className="font-bold text-sm text-gray-800">{r.exam_title}</p>
                                <p className="text-xs text-gray-500">{r.surveillant_name} · {formatDateTime(r.scheduled_at)} · {r.candidate_count} candidat{r.candidate_count > 1 ? "s" : ""}</p>
                            </div>
                            <RoomBadge status={r.status} />
                            <div className="flex gap-2">
                                {r.status !== "closed" && (
                                    <button type="button" aria-label="Modifier la salle" title="Changer le surveillant ou la date" onClick={() => setRoomForm({ room: r })} className="px-2.5 py-1.5 rounded-xl border" style={{ borderColor: "#1a237e", color: "#1a237e" }}><Pencil className="h-3.5 w-3.5" /></button>
                                )}
                                {r.status !== "open" && (
                                    <button type="button" aria-label="Supprimer la salle" title="Supprimer la salle" onClick={() => ask({ title: "Supprimer la salle", text: r.status === "planned" ? "Sans salle, les candidats convoqués pourront passer l'examen librement, sans surveillant. Le surveillant ne sera pas prévenu." : "Sans salle, les candidats convoqués qui n'ont pas composé pourront de nouveau passer l'examen, sans surveillant.", run: () => deleteExamRoom(r.id) })} className="px-2.5 py-1.5 rounded-xl border" style={{ borderColor: "#c62828", color: "#c62828" }}><Trash2 className="h-3.5 w-3.5" /></button>
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {showAccount && (
                <AccountModal onClose={() => setShowAccount(false)} onCreated={(s, sent) => {
                    setSurveillants(prev => [s, ...(prev ?? [])]);
                    setNotice(emailNotice("Compte créé.", sent));
                    setShowAccount(false);
                }} />
            )}
            {roomForm && (
                <RoomModal surveillants={surveillants ?? []} room={roomForm.room} defaultEmail={roomForm.email} onClose={() => setRoomForm(null)} onSaved={(r, sent) => {
                    setRooms(prev => prev.some(x => x.id === r.id) ? prev.map(x => x.id === r.id ? r : x) : [r, ...prev]);
                    setNotice(sent === null ? { ok: true, text: "Aucun changement." } : emailNotice(roomForm.room ? "Salle modifiée." : "Surveillant assigné.", sent));
                    setRoomForm(null);
                    setTab("salles");
                }} />
            )}
            {confirm && (
                <ConfirmModal title={confirm.title} text={confirm.text} confirmLabel="Supprimer" danger busy={busy} error={confirmError} onClose={() => setConfirm(null)} onConfirm={runConfirm} />
            )}
        </div>
    );
}
