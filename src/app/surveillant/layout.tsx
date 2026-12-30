"use client";

import { useState } from "react";
import Image from "next/image";
import { Eye, Loader2, LogOut } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { ConfirmModal } from "@/components/surveillance/ui";

export default function SurveillantLayout({ children }: { children: React.ReactNode }) {
    const { user, isLoading, logout } = useAuth();
    const [showLogout, setShowLogout] = useState(false);

    if (isLoading || user?.role !== "SURVEILLANT") {
        return <div className="min-h-screen flex items-center justify-center bg-[#f4f6f9]"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>;
    }

    const name = user.full_name || user.email;

    return (
        <div className="flex min-h-screen font-sans bg-[#f4f6f9]">
            <aside className="fixed top-0 left-0 h-screen w-64 hidden md:flex flex-col z-20 shadow-lg bg-white" style={{ borderRight: "2px solid #e8eaf6" }}>
                <div className="flex flex-col items-center gap-2 py-6 px-4" style={{ borderBottom: "3px solid #2e7d32" }}>
                    <Image src="/logo.png" alt="IRISQ" width={80} height={80} className="object-contain" priority />
                    <span className="text-[10px] font-extrabold tracking-[0.2em] uppercase" style={{ color: "#1a237e" }}>IRISQ-CERTIFICATION</span>
                </div>
                <nav className="flex-1 p-4">
                    <span aria-current="page" className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-white" style={{ backgroundColor: "#1a237e" }}>
                        <Eye className="h-5 w-5" /> Surveillance
                    </span>
                </nav>
                <button type="button" onClick={() => setShowLogout(true)} className="m-4 flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-[#f4f6f9]">
                    <span className="h-9 w-9 rounded-full flex items-center justify-center text-xs font-black text-white shrink-0" style={{ backgroundColor: "#2e7d32" }}>{name.slice(0, 2).toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-gray-800 truncate">{name}</span>
                        <span className="block text-xs text-gray-400">Surveillant</span>
                    </span>
                    <LogOut className="h-4 w-4 shrink-0" style={{ color: "#c62828" }} />
                </button>
            </aside>

            <main className="flex-1 min-w-0 md:pl-64">
                <header className="fixed top-0 inset-x-0 h-16 flex items-center justify-between px-4 md:hidden z-40 bg-white" style={{ borderBottom: "3px solid #2e7d32" }}>
                    <span className="flex items-center gap-2 text-xs font-extrabold tracking-widest" style={{ color: "#1a237e" }}>
                        <Image src="/logo.png" alt="" width={36} height={36} className="object-contain" /> IRISQ
                    </span>
                    <button type="button" onClick={() => setShowLogout(true)} aria-label="Se déconnecter" className="p-2" style={{ color: "#c62828" }}><LogOut className="h-5 w-5" /></button>
                </header>
                <div className="pt-20 md:pt-8 p-4 md:p-8 max-w-6xl mx-auto pb-16">{children}</div>
            </main>

            {showLogout && (
                <ConfirmModal
                    title="Déconnexion" text="Voulez-vous vraiment vous déconnecter ?" confirmLabel="Se déconnecter" danger
                    busy={false} error={null} onClose={() => setShowLogout(false)} onConfirm={logout}
                />
            )}
        </div>
    );
}
