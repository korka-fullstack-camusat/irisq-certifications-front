"use client";

import { useEffect } from "react";
import { Loader2, X } from "lucide-react";
import type { RoomStatus } from "@/lib/api";

export const inputClass = "w-full px-3 py-2 rounded-xl border border-[#e0e0e0] text-sm bg-white text-gray-800 outline-none focus:border-[#1a237e]";

export function errorText(e: unknown): string {
    return e instanceof Error ? e.message : "Une erreur est survenue.";
}

export function formatDateTime(iso: string): string {
    return new Date(iso).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}

export function Modal({ title, onClose, wide, danger, children }: {
    title: string; onClose: () => void; wide?: boolean; danger?: boolean; children: React.ReactNode;
}) {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [onClose]);
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm" onClick={onClose}>
            <div
                role="dialog" aria-modal="true" aria-label={title}
                className={`bg-white rounded-2xl shadow-2xl w-full overflow-hidden flex flex-col max-h-[88vh] ${wide ? "max-w-2xl" : "max-w-md"}`}
                onClick={e => e.stopPropagation()}
            >
                <div className="px-6 py-4 flex items-center justify-between gap-3 shrink-0" style={{ backgroundColor: danger ? "#c62828" : "#1a237e" }}>
                    <span className="text-sm font-bold uppercase tracking-widest text-white truncate">{title}</span>
                    <button type="button" onClick={onClose} aria-label="Fermer" className="text-white/70 hover:text-white"><X className="h-4 w-4" /></button>
                </div>
                <div className="p-6 overflow-y-auto">{children}</div>
            </div>
        </div>
    );
}

export function ConfirmModal({ title, text, confirmLabel, danger, busy, error, onClose, onConfirm }: {
    title: string; text: string; confirmLabel: string; danger?: boolean; busy: boolean; error: string | null;
    onClose: () => void; onConfirm: () => void;
}) {
    return (
        <Modal title={title} danger={danger} onClose={() => { if (!busy) onClose(); }}>
            <p className="text-sm text-gray-700 mb-5">{text}</p>
            {error && <p role="alert" className="text-sm font-medium text-[#c62828] mb-4">{error}</p>}
            <div className="flex gap-3">
                <button type="button" autoFocus onClick={onClose} disabled={busy} className="flex-1 py-2.5 rounded-xl text-sm font-bold border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-50">
                    Annuler
                </button>
                <button type="button" onClick={onConfirm} disabled={busy} className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50 inline-flex items-center justify-center gap-2" style={{ backgroundColor: danger ? "#c62828" : "#2e7d32" }}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}{confirmLabel}
                </button>
            </div>
        </Modal>
    );
}

const ROOM_BADGES: Record<RoomStatus, { label: string; bg: string; color: string }> = {
    planned: { label: "Prévue", bg: "#fff8e1", color: "#b26a00" },
    open: { label: "En cours", bg: "#e8f5e9", color: "#2e7d32" },
    closed: { label: "Terminée", bg: "#f3f4f6", color: "#6b7280" },
};

export function RoomBadge({ status }: { status: RoomStatus }) {
    const b = ROOM_BADGES[status];
    return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap" style={{ backgroundColor: b.bg, color: b.color }}>
            {status === "open" && <span className="h-1.5 w-1.5 rounded-full animate-pulse" style={{ backgroundColor: b.color }} />}
            {b.label}
        </span>
    );
}
