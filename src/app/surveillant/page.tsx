"use client";

import { useAuth } from "@/lib/auth";
import { SurveillanceBoard } from "@/components/surveillance/SurveillanceBoard";

export default function SurveillantPage() {
    const { user } = useAuth();
    if (!user) return null;
    return (
        <div className="space-y-6">
            <header>
                <h1 className="text-2xl font-black" style={{ color: "#1a237e" }}>Surveillance des examens</h1>
                <p className="text-sm text-gray-500 mt-1">Lancez vos salles et suivez les candidats en direct. Choisissez un autre superviseur pour voir ses salles.</p>
            </header>
            <SurveillanceBoard myEmail={user.email} />
        </div>
    );
}
