"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CalendarDays, CheckCircle2, ChevronLeft, Eye, Loader2, Mail, Pencil, Plus, Trash2 } from "lucide-react";
import {
    createSurveillant, deleteExamRoom, deleteSurveillant, fetchExamRooms, fetchSurveillants,
    resendRoomEmails, toggleSurveillant, updateExamRoom, type ExamRoom, type Surveillant,
} from "@/lib/api";
import { LiveRoom } from "@/components/surveillance/LiveRoom";
import { ConfirmModal, errorText, formatDateTime, inputClass, Modal, RoomBadge } from "@/components/surveillance/ui";

type Tab = "comptes" | "sessions";
type Notice = { ok: boolean; text: string };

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
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const { email_sent, ...created } = await createSurveillant({ email: email.trim(), full_name: name.trim() });
            onCreated(created, email_sent);
        } catch (err) {
            setError(errorText(err));
            setBusy(false);
        }
    }

    return (
        <Modal title="Nouveau surveillant" onClose={onClose}>
            <form onSubmit={submit} className="space-y-4">
                <Field label="Nom complet"><input required value={name} onChange={e => setName(e.target.value)} className={inputClass} /></Field>
                <Field label="Email"><input required type="email" value={email} onChange={e => setEmail(e.target.value)} className={inputClass} /></Field>
                <p className="text-xs text-gray-500">La personne est prévenue par e-mail. Elle n&apos;a pas besoin de mot de passe : pour chaque examen, elle recevra un lien.</p>
                {error && <p role="alert" className="text-sm font-medium text-[#c62828]">{error}</p>}
                <SubmitRow busy={busy} label="Créer et prévenir" onClose={onClose} />
            </form>
        </Modal>
    );
}

function RoomModal({ surveillants, room, onClose, onSaved }: {
    surveillants: Surveillant[]; room: ExamRoom; onClose: () => void; onSaved: (r: ExamRoom) => void;
}) {
    const current = room.surveillants.map(s => s.id);
    const [selected, setSelected] = useState<string[]>(current);
    const [date, setDate] = useState(toLocalInput(room.scheduled_at));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            // Le champ s'arrête à la minute : garder la valeur exacte si elle n'a pas changé
            const scheduled_at = date === toLocalInput(room.scheduled_at) ? room.scheduled_at : new Date(date).toISOString();
            onSaved(await updateExamRoom(room.id, { surveillant_ids: selected, scheduled_at }));
        } catch (err) {
            setError(errorText(err));
            setBusy(false);
        }
    }

    return (
        <Modal title="Modifier la session" onClose={onClose}>
            <form onSubmit={submit} className="space-y-4">
                <p className="text-sm font-bold text-gray-800">{room.exam_title}</p>
                <fieldset>
                    <legend className="text-xs font-bold text-gray-600 mb-1">Surveillant(s)</legend>
                    <ul className="max-h-48 overflow-y-auto rounded-xl border border-gray-200 divide-y divide-gray-100">
                        {surveillants.filter(s => s.is_active || current.includes(s.id)).map(s => (
                            <li key={s.id}>
                                <label className="flex items-center gap-3 px-3 py-2 text-sm font-semibold text-gray-800 cursor-pointer hover:bg-gray-50">
                                    <input type="checkbox" checked={selected.includes(s.id)} onChange={() => setSelected(p => p.includes(s.id) ? p.filter(i => i !== s.id) : [...p, s.id])} />
                                    {s.full_name}
                                </label>
                            </li>
                        ))}
                    </ul>
                </fieldset>
                <Field label="Date et heure de l'examen"><input required type="datetime-local" value={date} onChange={e => setDate(e.target.value)} className={inputClass} /></Field>
                <p className="text-xs text-gray-500">Les surveillants ajoutés reçoivent leur lien. Si la date change, tout le monde reçoit un nouvel e-mail. Un surveillant retiré perd son accès.</p>
                {error && <p role="alert" className="text-sm font-medium text-[#c62828]">{error}</p>}
                <SubmitRow busy={busy} disabled={selected.length === 0} label="Enregistrer" onClose={onClose} />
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
    const [roomForm, setRoomForm] = useState<ExamRoom | null>(null);
    const [liveId, setLiveId] = useState<string | null>(null);
    const [confirm, setConfirm] = useState<{ title: string; text: string; label: string; danger: boolean; run: () => Promise<unknown> } | null>(null);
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
            if (!confirm.danger) setNotice({ ok: true, text: "Les e-mails sont en cours d'envoi." });
            setConfirm(null);
        } catch (e) { setConfirmError(errorText(e)); }
        finally { setBusy(false); }
    }
    const ask = (c: NonNullable<typeof confirm>) => { setConfirmError(null); setConfirm(c); };

    const emailNotice = (done: string, sent: boolean): Notice => sent
        ? { ok: true, text: `${done} L'e-mail est parti.` }
        : { ok: false, text: `${done} Mais l'e-mail n'a pas pu partir : prévenez la personne directement.` };

    const tabs: { key: Tab; label: string }[] = [
        { key: "comptes", label: "Surveillants" }, { key: "sessions", label: "Sessions d'examen" },
    ];

    if (liveId) {
        return (
            <div className="space-y-5">
                <button type="button" onClick={() => { setLiveId(null); load(); }} className="inline-flex items-center gap-1 text-sm font-semibold text-gray-500 hover:text-gray-800">
                    <ChevronLeft className="h-4 w-4" /> Toutes les sessions
                </button>
                <LiveRoom base={`exam-rooms/${liveId}`} />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-black" style={{ color: "#1a237e" }}>Gestion Surveillants</h1>
                    <p className="text-sm text-gray-500 mt-1">Créez les surveillants et suivez les sessions d&apos;examen en direct.</p>
                </div>
                {tab === "comptes" && (
                    <button type="button" onClick={() => setShowAccount(true)} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white" style={{ backgroundColor: "#1a237e" }}>
                        <Plus className="h-4 w-4" /> Nouveau surveillant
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

            {!surveillants ? (
                <div className="py-16 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
            ) : tab === "comptes" ? (
                surveillants.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center">
                        <Eye className="h-10 w-10 mx-auto mb-3 text-gray-300" />
                        <p className="font-bold text-gray-700">Aucun surveillant pour le moment</p>
                        <p className="text-sm text-gray-500 mt-1">Créez un premier surveillant, puis choisissez-le en lançant un examen dans « Gestion Examens ».</p>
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
                                    <button type="button" onClick={() => toggle(s)} className="px-3 py-1.5 rounded-xl text-xs font-bold border border-gray-300 text-gray-600">{s.is_active ? "Désactiver" : "Activer"}</button>
                                    {!s.is_active && (
                                        <button type="button" aria-label={`Supprimer ${s.full_name || s.email}`} onClick={() => ask({ title: "Supprimer le compte", text: `Le compte de ${s.full_name || s.email} sera supprimé définitivement.`, label: "Supprimer", danger: true, run: () => deleteSurveillant(s.id) })} className="px-2.5 py-1.5 rounded-xl border" style={{ borderColor: "#c62828", color: "#c62828" }}>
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
                    <CalendarDays className="h-10 w-10 mx-auto mb-3 text-gray-300" />
                    <p className="font-bold text-gray-700">Aucune session d&apos;examen</p>
                    <p className="text-sm text-gray-500 mt-1">Une session se crée quand vous lancez un examen avec un surveillant, dans « Gestion Examens ».</p>
                </div>
            ) : (
                <ul className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-100">
                    {rooms.map(r => (
                        <li key={r.id} className="p-4 flex flex-wrap items-center gap-3">
                            <div className="flex-1 min-w-[14rem]">
                                <p className="font-bold text-sm text-gray-800">{r.exam_title}</p>
                                <p className="text-xs text-gray-500">{formatDateTime(r.scheduled_at)} · {r.candidate_count} candidat{r.candidate_count > 1 ? "s" : ""} · {r.surveillants.map(s => s.name).join(", ")}</p>
                            </div>
                            <RoomBadge status={r.status} />
                            <div className="flex gap-2">
                                <button type="button" onClick={() => setLiveId(r.id)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white" style={{ backgroundColor: "#1a237e" }}><Eye className="h-3.5 w-3.5" /> Voir</button>
                                {r.status !== "closed" && (
                                    <>
                                        <button type="button" aria-label="Modifier la session" title="Changer les surveillants ou la date" onClick={() => setRoomForm(r)} className="px-2.5 py-1.5 rounded-xl border" style={{ borderColor: "#1a237e", color: "#1a237e" }}><Pencil className="h-3.5 w-3.5" /></button>
                                        <button type="button" aria-label="Renvoyer les e-mails" title="Renvoyer les e-mails" onClick={() => ask({ title: "Renvoyer les e-mails", text: "Les surveillants et les candidats de cette session vont recevoir de nouveau leur lien.", label: "Renvoyer", danger: false, run: () => resendRoomEmails(r.id) })} className="px-2.5 py-1.5 rounded-xl border" style={{ borderColor: "#1a237e", color: "#1a237e" }}><Mail className="h-3.5 w-3.5" /></button>
                                    </>
                                )}
                                {r.status !== "open" && (
                                    <button type="button" aria-label="Supprimer la session" title="Supprimer la session" onClick={() => ask({ title: "Supprimer la session", text: "Les liens ne marcheront plus et les candidats qui n'ont pas composé ne seront plus convoqués. Personne n'est prévenu automatiquement.", label: "Supprimer", danger: true, run: () => deleteExamRoom(r.id) })} className="px-2.5 py-1.5 rounded-xl border" style={{ borderColor: "#c62828", color: "#c62828" }}><Trash2 className="h-3.5 w-3.5" /></button>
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
                <RoomModal surveillants={surveillants ?? []} room={roomForm} onClose={() => setRoomForm(null)} onSaved={r => {
                    setRooms(prev => prev.map(x => x.id === r.id ? r : x));
                    setNotice({ ok: true, text: "Session modifiée." });
                    setRoomForm(null);
                }} />
            )}
            {confirm && (
                <ConfirmModal title={confirm.title} text={confirm.text} confirmLabel={confirm.label} danger={confirm.danger} busy={busy} error={confirmError} onClose={() => setConfirm(null)} onConfirm={runConfirm} />
            )}
        </div>
    );
}
