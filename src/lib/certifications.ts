// Règles appliquées aux formations créées dans /dashboard/formations.

export type CertificationLevel = "junior" | "implementor" | "lead" | null;

/** Niveau déduit du titre. `null` : le titre ne précise aucun niveau. */
export function certificationLevel(title: string): CertificationLevel {
    if (/\bjunior\b/i.test(title)) return "junior";
    if (/\blead\b/i.test(title)) return "lead";
    if (/\bimplement[eo]r\b/i.test(title)) return "implementor";
    return null;
}

/**
 * < 2 ans : Junior · 2 à 4 ans : Junior + Implementor · 5 ans et plus : tout.
 * Une formation sans niveau dans son titre est proposée à tous les candidats.
 */
export function getEligibleCertifications(yearsStr: string, all: string[]): string[] {
    const n = Number(yearsStr);
    if (yearsStr.trim() === "" || !Number.isFinite(n) || n < 0 || n >= 5) return all;
    return all.filter(title => {
        const level = certificationLevel(title);
        return level === null || level === "junior" || (level === "implementor" && n >= 2);
    });
}

/** Numéro de la norme ISO (ex: "9001", "27001"), sinon le titre lui-même. */
export function extractNorm(title: string): string {
    const m = title.match(/ISO(?:\s*\/\s*(?:IEC|CEI))?\s*[-:]?\s*(\d{4,5})/i) ?? title.match(/(17025|9001|14001|45001)/);
    return m ? m[1] : title;
}

/**
 * Justificatif d'expérience demandé, sauf pour les Junior et pour les formations
 * sans niveau choisies par un candidat de moins de 2 ans d'expérience.
 */
export function requiresExperienceProof(titles: string[], yearsStr: string): boolean {
    return titles.some(title => {
        const level = certificationLevel(title);
        if (level === "junior") return false;
        return level !== null || Number(yearsStr) >= 2;
    });
}
