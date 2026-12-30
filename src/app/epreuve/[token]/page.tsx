"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { openExamLink, setCandidateToken } from "@/lib/api";
import { EXAM_LINK_KEY } from "@/lib/candidate-context";

/** Lien personnel de la convocation : connecte le candidat et ouvre sa session d'examen. */
export default function EpreuvePage() {
    const { token } = useParams<{ token: string }>();
    const [error, setError] = useState<string | null>(null);
    const started = useRef(false);

    useEffect(() => {
        if (started.current) return;
        started.current = true;
        openExamLink(token)
            .then(({ access_token, response_id }) => {
                setCandidateToken(access_token);
                sessionStorage.clear();
                sessionStorage.setItem(EXAM_LINK_KEY, response_id);
                window.location.replace("/candidat/examen");
            })
            .catch(e => setError(e instanceof Error ? e.message : "Ce lien ne fonctionne pas."));
    }, [token]);

    return (
        <div className="min-h-screen flex items-center justify-center p-4 font-sans" style={{ backgroundColor: "#f4f6f9" }}>
            {error ? (
                <div role="alert" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 max-w-md text-center">
                    <p className="font-bold text-gray-800 mb-4">{error}</p>
                    <a href="/candidat/login" className="inline-block px-5 py-2.5 rounded-xl text-sm font-bold text-white" style={{ backgroundColor: "#1a237e" }}>Aller à mon espace candidat</a>
                </div>
            ) : (
                <p className="flex items-center gap-3 text-sm font-semibold text-gray-600"><Loader2 className="h-5 w-5 animate-spin" /> Ouverture de votre session d&apos;examen…</p>
            )}
        </div>
    );
}
