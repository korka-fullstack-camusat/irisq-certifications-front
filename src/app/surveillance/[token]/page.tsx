"use client";

import Image from "next/image";
import { useParams } from "next/navigation";
import { LiveRoom } from "@/components/surveillance/LiveRoom";

/** Page du surveillant, ouverte par le lien personnel reçu par e-mail (sans connexion). */
export default function SurveillancePage() {
    const { token } = useParams<{ token: string }>();
    return (
        <div className="min-h-screen font-sans" style={{ backgroundColor: "#f4f6f9" }}>
            <header className="bg-white flex items-center gap-3 px-4 md:px-8 py-3" style={{ borderBottom: "3px solid #2e7d32" }}>
                <Image src="/logo.png" alt="IRISQ" width={44} height={44} className="object-contain" priority />
                <div>
                    <p className="text-[10px] font-extrabold tracking-[0.2em] uppercase text-gray-400">IRISQ-CERTIFICATION</p>
                    <h1 className="text-base font-black" style={{ color: "#1a237e" }}>Surveillance d&apos;examen</h1>
                </div>
            </header>
            <main className="p-4 md:p-8 max-w-7xl mx-auto"><LiveRoom base={`surveillance/${token}`} /></main>
        </div>
    );
}
