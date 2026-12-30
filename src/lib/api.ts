export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "https://irisq-certifications-api.onrender.com/api")

// ── QCM à choix multiple ────────────────────────────────────────────────────
// Les propositions cochées sont stockées dans la même chaîne de réponse, séparées
// par un retour à la ligne (une proposition n'en contient jamais) : une ancienne
// réponse à choix unique reste lisible telle quelle.
export const QCM_SEPARATOR = "\n";

export function qcmSelected(value: string | undefined | null): string[] {
    return value ? value.split(QCM_SEPARATOR).filter(Boolean) : [];
}

/** Coche/décoche `option`, en gardant l'ordre des propositions du sujet. */
export function qcmToggle(value: string | undefined | null, option: string, options: string[]): string {
    const current = qcmSelected(value);
    const next = current.includes(option) ? current.filter(o => o !== option) : [...current, option];
    return options.filter(o => next.includes(o)).join(QCM_SEPARATOR);
}

export type Formation = {
    id: string;
    title: string;
    description?: string;
    is_active: boolean;
    created_at?: string;
};

// ─── Shared cache helpers ────────────────────────────────────────────────────
const CERT_FORM_ID_KEY = "irisq_form_id";
const AUDIT_ACTION_TYPES_KEY = "irisq_audit_action_types";

export function getCertFormId(): string | null {
    return typeof window !== "undefined" ? localStorage.getItem(CERT_FORM_ID_KEY) : null;
}
export function setCertFormId(id: string): void {
    if (typeof window !== "undefined") localStorage.setItem(CERT_FORM_ID_KEY, id);
}
export function getCachedActionTypes(): { value: string; label: string }[] | null {
    try {
        const raw = typeof window !== "undefined" ? localStorage.getItem(AUDIT_ACTION_TYPES_KEY) : null;
        return raw ? JSON.parse(raw) : null;
    } catch { return null; }
}
export function setCachedActionTypes(types: { value: string; label: string }[]): void {
    if (typeof window !== "undefined") localStorage.setItem(AUDIT_ACTION_TYPES_KEY, JSON.stringify(types));
}
// ────────────────────────────────────────────────────────────────────────────

async function apiFetch(input: RequestInfo | URL, init?: RequestInit) {
    const headers = new Headers(init?.headers || {});
    if (typeof window !== "undefined") {
        const token = localStorage.getItem("auth_token");
        if (token) {
            headers.set("Authorization", `Bearer ${token}`);
        }
    }
    return fetch(input, { ...init, headers });
}

function url(path: string) {
    return `${API_URL}/${path.replace(/^\//, "")}`;
}

// ──────────────────────────────────────────────────────────────
// Comité de Validation (COMITE role)
// ──────────────────────────────────────────────────────────────

export async function fetchComiteResponses(): Promise<any[]> {
    const res = await apiFetch(url("comite/responses"), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch comite responses");
    return res.json();
}

export async function submitJuryGrade(responseId: string, data: {
    jury_grade: string;
    jury_appreciation?: string;
    jury_comments?: string;
    jury_answer_grades?: any[];
}): Promise<any> {
    const res = await apiFetch(url(`comite/grade/${responseId}`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Erreur lors de la soumission de la note jury");
    }
    return res.json();
}

export async function setFinalDecision(responseId: string, data: {
    final_decision: "certified" | "rejected";
    final_grade?: string;
    final_appreciation?: string;
    rejection_reason?: string;
}): Promise<any> {
    const res = await apiFetch(url(`comite/decide/${responseId}`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Erreur lors de la décision finale");
    }
    return res.json();
}

export async function generateCertified(): Promise<{ generated: number; total_certified: number }> {
    const res = await apiFetch(url("comite/generate-certified"), {
        method: "POST",
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Erreur lors de la génération");
    }
    return res.json();
}

// ──────────────────────────────────────────────────────────────

export async function fetchForms() {
    const res = await apiFetch(url("forms"), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch forms");
    return res.json();
}

export async function createForm(data: any) {
    const res = await apiFetch(url("forms"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "follow",
    });
    if (!res.ok) throw new Error("Failed to create form");
    return res.json();
}

export async function fetchFormById(id: string) {
    const res = await apiFetch(url(`forms/${id}`), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch form");
    return res.json();
}

export async function fetchResponses(formId: string) {
    const res = await apiFetch(url(`forms/${formId}/responses`), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch responses");
    return res.json();
}

export async function fetchResponse(id: string) {
    const res = await apiFetch(url(`responses/${id}`), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch response");
    return res.json();
}

export async function submitResponse(formId: string, data: any) {
    const res = await apiFetch(url(`forms/${formId}/responses`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const detail = err.detail;
        if (detail && typeof detail === "object" && detail.code) {
            const e: any = new Error(detail.message || "Failed to submit response");
            e.code = detail.code;
            throw e;
        }
        throw new Error(typeof detail === "string" ? detail : "Failed to submit response");
    }
    return res.json();
}

export interface EligibilityResult {
    eligible: boolean;
    code?: "ALREADY_APPLIED" | "APPLICATION_REJECTED" | "HAS_OTHER_APPLICATION" | "HAS_EXISTING_APPLICATION";
    message?: string;
    existing_certifications?: string[];
}

export async function checkSessionEligibility(
    sessionId: string,
    email: string,
    certification?: string | null,
): Promise<EligibilityResult> {
    const params = new URLSearchParams({ email });
    if (certification) params.set("certification", certification);
    const res = await apiFetch(url(`sessions/${sessionId}/eligibility?${params.toString()}`), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to check eligibility");
    return res.json();
}

/**
 * Check if an email already has an active or rejected candidature across ALL
 * currently-open sessions. Called as soon as the candidate finishes typing
 * their email (on blur), before they even pick a session.
 *
 * Pass certification to get a cert-specific check:
 * - Same cert already applied → ALREADY_APPLIED (blocking)
 * - Different cert → HAS_OTHER_APPLICATION (informational, eligible: true)
 * Without certification → HAS_EXISTING_APPLICATION (informational, eligible: true)
 */
export async function checkEmailEligibility(email: string, certification?: string | null): Promise<EligibilityResult> {
    const params = new URLSearchParams({ email: email.trim() });
    if (certification) params.set("certification", certification);
    const res = await fetch(url(`responses/check-email?${params.toString()}`), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to check email eligibility");
    return res.json();
}

export interface MultiCandidatureDossier {
    _id: string;
    public_id?: string;
    form_id?: string;
    status?: string;
    exam_mode?: string;
    exam_type?: string;
    exam_status?: string;
    exam_grade?: string;
    final_grade?: string;
    final_appreciation?: string;
    submitted_at?: string;
    certification?: string;
    /** null = dossier soumis via l'espace candidat (pas de session associée) */
    session_id?: string | null;
    session_name?: string | null;
    answers?: Record<string, any>;
    documents_validation?: Record<string, DocumentValidationEntry>;
}

export interface MultiCandidatureEntry {
    email: string;
    name?: string;
    session_id: string;
    session_name: string;
    candidate_account_id?: string;
    candidatures_count: number;
    dossiers: MultiCandidatureDossier[];
}

export async function fetchMultiCandidatures(sessionId?: string, minCount: number = 1): Promise<MultiCandidatureEntry[]> {
    const params = new URLSearchParams();
    if (sessionId) params.set("session_id", sessionId);
    if (minCount !== 1) params.set("min_count", String(minCount));
    const qs = params.toString() ? `?${params}` : "";
    const res = await apiFetch(url(`responses/multi-candidatures${qs}`), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch multi-candidatures");
    return res.json();
}

export async function updateResponseStatus(responseId: string, status: string, reason?: string) {
    const payload: Record<string, unknown> = { status };
    if (reason) payload.reason = reason;
    const res = await apiFetch(url(`responses/${responseId}/status`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        redirect: "follow",
    });
    if (!res.ok) throw new Error("Failed to update status");
    return res.json();
}

export async function deleteResponse(responseId: string): Promise<{ status: string; id: string }> {
    const res = await apiFetch(url(`responses/${responseId}`), {
        method: "DELETE",
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "La suppression a échoué. Réessayez.");
    }
    return res.json();
}

export async function uploadFiles(formData: FormData): Promise<{ file_urls: string[] }> {
    const MAX_ATTEMPTS = 3;
    const RETRY_DELAY_MS = 1500;

    let lastError: Error = new Error("Upload échoué");

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        try {
            const res = await apiFetch(url("upload"), {
                method: "POST",
                body: formData,
                redirect: "follow",
            });

            if (!res.ok) {
                // Erreur 4xx → ne pas retenter (problème côté client)
                if (res.status >= 400 && res.status < 500) {
                    const err = await res.json().catch(() => ({ detail: `Erreur ${res.status}` }));
                    throw new Error(err.detail || `Erreur ${res.status} lors de l'upload.`);
                }
                // Erreur 5xx → retenter
                const errText = await res.text().catch(() => "");
                lastError = new Error(`Erreur serveur (${res.status}) — veuillez réessayer.`);
                console.warn(`Upload attempt ${attempt}/${MAX_ATTEMPTS} failed (HTTP ${res.status}):`, errText);
                if (attempt < MAX_ATTEMPTS) {
                    await new Promise(r => setTimeout(r, RETRY_DELAY_MS * attempt));
                    continue;
                }
                throw lastError;
            }

            const data = await res.json();

            // Normalise la réponse quelle que soit la forme retournée par le backend
            const fileUrls: string[] =
                data?.file_urls ??
                data?.urls ??
                (data?.files ? data.files.map((f: any) => f.file_url || f.url || f) : null) ??
                (data?.url ? [data.url] : null) ??
                (Array.isArray(data) ? data.map((f: any) => (typeof f === "string" ? f : f.file_url)) : null) ??
                [];

            if (fileUrls.length === 0) {
                throw new Error("Aucune URL retournée par le serveur après l'upload.");
            }

            return { file_urls: fileUrls };

        } catch (err: any) {
            // Erreurs 4xx ou logiques → ne pas retenter
            if (err.message && !err.message.startsWith("Erreur serveur")) throw err;
            lastError = err;
            if (attempt < MAX_ATTEMPTS) {
                console.warn(`Upload attempt ${attempt}/${MAX_ATTEMPTS} failed, retrying…`);
                await new Promise(r => setTimeout(r, RETRY_DELAY_MS * attempt));
            }
        }
    }

    throw lastError;
}

export async function updateEvaluatorDocument(responseId: string, documentUrl: string) {
    const res = await apiFetch(url(`responses/${responseId}/evaluate`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ evaluator_document: documentUrl }),
        redirect: "follow",
    });
    if (!res.ok) throw new Error("Failed to update evaluator document");
    return res.json();
}

export interface AnswerGrade {
    question_id: string;
    points_earned: number;
    max_points: number;
    comment?: string;
}

export async function updateExamGrade(
    responseId: string,
    data: {
        exam_grade?: string;
        exam_status: string;
        exam_comments?: string;
        exam_appreciation?: string;
        answer_grades?: AnswerGrade[];
    }
) {
    const res = await apiFetch(url(`responses/${responseId}/grade`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to update exam grade");
    }
    return res.json();
}

export async function lockCorrection(responseId: string) {
    const res = await apiFetch(url(`responses/${responseId}/lock-correction`), {
        method: "POST",
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to lock correction");
    }
    return res.json();
}

export async function unblockExam(responseId: string) {
    const res = await apiFetch(url(`responses/${responseId}/unblock-exam`), {
        method: "POST",
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to unblock exam");
    }
    return res.json();
}

/** Retourne tous les candidats dont l'accès à l'examen est actuellement bloqué. */
export async function fetchExamBlockedResponses(): Promise<any[]> {
    const res = await apiFetch(url("responses/exam-blocked"), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch blocked responses");
    return res.json();
}

export async function reportExamBlocked(reason = "Rechargement de page pendant l'examen") {
    const token = typeof window !== "undefined" ? localStorage.getItem("candidate_token") : null;
    if (!token) return;
    await fetch(url("candidate/report-blocked"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason }),
    }).catch(() => {});
}

export async function fetchExamByCertification(certification: string) {
    const res = await apiFetch(url(`exams?certification=${encodeURIComponent(certification)}`), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch exam");
    const exams = await res.json();
    return exams.length > 0 ? exams[0] : null;
}

export async function fetchExams(opts?: { certification?: string; session_id?: string }) {
    const p = new URLSearchParams();
    if (opts?.certification) p.set("certification", opts.certification);
    if (opts?.session_id)    p.set("session_id", opts.session_id);
    const qs = p.toString();
    const res = await apiFetch(url(qs ? `exams?${qs}` : "exams"), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch exams");
    return res.json();
}

export async function fetchCertifications(): Promise<string[]> {
    const res = await apiFetch(url("certifications"), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch certifications");
    const data = await res.json();
    return data.certifications as string[];
}

// ─── Formations ──────────────────────────────────────────────────────────────

export async function fetchFormations(activeOnly = false): Promise<Formation[]> {
    const endpoint = activeOnly ? url("formations?active_only=true") : url("formations");
    const res = await fetch(endpoint, { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch formations");
    return res.json();
}

export async function createFormation(data: { title: string; description?: string; is_active?: boolean }): Promise<Formation> {
    const res = await apiFetch(url("formations"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to create formation");
    }
    return res.json();
}

export async function updateFormation(id: string, data: Partial<Formation>): Promise<Formation> {
    const res = await apiFetch(url(`formations/${id}`), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to update formation");
    }
    return res.json();
}

export async function deleteFormation(id: string): Promise<void> {
    const res = await apiFetch(url(`formations/${id}`), { method: "DELETE" });
    if (!res.ok) throw new Error("Failed to delete formation");
}

export async function createExam(data: {
    certification: string;
    title: string;
    document_url: string;
    duration_minutes?: number | null;
    session_id?: string | null;
    deadline?: string | null;
}) {
    const res = await apiFetch(url("exams"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "follow",
    });
    if (!res.ok) throw new Error("Failed to create exam");
    return res.json();
}

export async function deleteExam(id: string) {
    const res = await apiFetch(url(`exams/${id}`), { method: "DELETE", redirect: "follow" });
    if (!res.ok) throw new Error("Failed to delete exam");
    return res.json();
}

export async function updateExam(id: string, data: { title?: string; duration_minutes?: number; deadline?: string | null }) {
    const res = await apiFetch(url(`exams/${id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "follow",
    });
    if (!res.ok) throw new Error("Failed to update exam");
    return res.json();
}

export interface ExamCandidate {
    response_id: string;
    public_id:   string;
    name:        string;
    email:       string;
    submitted:   boolean;
    in_session:  boolean;
}

export async function fetchExamCandidates(id: string): Promise<ExamCandidate[]> {
    const res = await apiFetch(url(`exams/${id}/candidates`), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch exam candidates");
    return res.json();
}

export const publishExam = (id: string, data: {
    selected_response_ids: string[]; surveillant_ids: string[]; scheduled_at: string | null;
}) => apiJson<{ notified_candidates_count: number }>(`exams/${id}/publish`, "POST", data);

export async function reparseExam(id: string): Promise<{ message: string; exam_content_html_length: number; parsed_questions_count: number; exam: CandidateExam }> {
    const res = await apiFetch(url(`exams/${id}/reparse`), { method: "POST", redirect: "follow" });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(typeof err.detail === "string" ? err.detail : "Erreur lors du re-parsing");
    }
    return res.json();
}

export async function submitExamWithAntiCheat(
    responseId: string,
    data: {
        exam_document?: string;
        exam_answers?: { question_id: string, answer: string }[];
        cheat_alerts: string[];
        candidate_photos?: string[];
    }
) {
    const res = await apiFetch(url(`responses/${responseId}/anti-cheat`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = typeof err.detail === "string" ? err.detail : "Failed to submit exam with anti-cheat data";
        const e: any = new Error(msg);
        e.status = res.status;
        throw e;
    }
    return res.json();
}

export async function assignExaminer(responseId: string, examiner_email: string) {
    const res = await apiFetch(url(`responses/${responseId}/assign`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examiner_email }),
        redirect: "follow",
    });
    if (!res.ok) throw new Error("Failed to assign examiner");
    return res.json();
}

export async function submitFinalEvaluation(
    responseId: string,
    data: { final_grade: string; final_appreciation: string }
) {
    const res = await apiFetch(url(`responses/${responseId}/final-evaluation`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "follow",
    });
    if (!res.ok) throw new Error("Failed to submit final evaluation");
    return res.json();
}

// ──────────────────────────────────────────────────────────────
// Sessions (admin only for mutations)
// ──────────────────────────────────────────────────────────────

export interface Session {
    _id: string;
    name: string;
    description?: string | null;
    start_date?: string | null;
    end_date?: string | null;
    status: string;
    created_at?: string;
    updated_at?: string;
}

export async function fetchSessions(): Promise<Session[]> {
    const res = await apiFetch(url("sessions"), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch sessions");
    return res.json();
}

export async function fetchSession(id: string): Promise<Session> {
    const res = await apiFetch(url(`sessions/${id}`), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch session");
    return res.json();
}

export async function createSession(data: {
    name: string;
    description?: string;
    start_date?: string;
    end_date?: string;
    status?: string;
}): Promise<Session> {
    const res = await apiFetch(url("sessions"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "follow",
    });
    if (!res.ok) throw new Error("Failed to create session");
    return res.json();
}

export async function updateSession(id: string, data: Partial<Omit<Session, "_id">>): Promise<Session> {
    const res = await apiFetch(url(`sessions/${id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "follow",
    });
    if (!res.ok) throw new Error("Failed to update session");
    return res.json();
}

export async function deleteSession(id: string) {
    const res = await apiFetch(url(`sessions/${id}`), { method: "DELETE", redirect: "follow" });
    if (!res.ok) throw new Error("Failed to delete session");
    return res.json();
}

export async function fetchSessionResponses(sessionId: string) {
    const res = await apiFetch(url(`sessions/${sessionId}/responses`), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch session candidatures");
    return res.json();
}

export type ExportFilters = {
    mode?: "" | "online" | "onsite";
    formation?: string;
    status?: "" | "approved" | "rejected" | "pending";
};

function buildExportQuery(filters?: ExportFilters): string {
    if (!filters) return "";
    const p = new URLSearchParams();
    if (filters.mode) p.set("mode", filters.mode);
    if (filters.formation) p.set("formation", filters.formation);
    if (filters.status) p.set("status", filters.status);
    const qs = p.toString();
    return qs ? `?${qs}` : "";
}

async function triggerZipDownload(res: Response, fallbackName: string) {
    if (!res.ok) throw new Error("Failed to export dossiers");
    const blob = await res.blob();
    const disposition = res.headers.get("Content-Disposition") || "";
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match?.[1] || fallbackName;
    const objectUrl = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(objectUrl);
}

export async function downloadSessionDossiersZip(
    sessionId: string,
    sessionName?: string,
    filters?: ExportFilters,
) {
    const res = await apiFetch(
        url(`sessions/${sessionId}/export${buildExportQuery(filters)}`),
        { redirect: "follow" },
    );
    const fallback = `dossiers_${(sessionName || "session").replace(/[^A-Za-z0-9._-]+/g, "_")}.zip`;
    return triggerZipDownload(res, fallback);
}

export async function downloadAllDossiersZip(filters?: ExportFilters & { sessionId?: string }) {
    const p = new URLSearchParams();
    if (filters?.mode) p.set("mode", filters.mode);
    if (filters?.formation) p.set("formation", filters.formation);
    if (filters?.status) p.set("status", filters.status);
    if (filters?.sessionId) p.set("session_id", filters.sessionId);
    const qs = p.toString() ? `?${p.toString()}` : "";
    const res = await apiFetch(url(`sessions/export-all${qs}`), { redirect: "follow" });
    return triggerZipDownload(res, "dossiers.zip");
}

// ──────────────────────────────────────────────────────────────
// Document validation checklist (admin / RH)
// ──────────────────────────────────────────────────────────────

export interface DocumentValidationEntry {
    valid?: boolean;
    notes?: string;
    resubmit_requested?: boolean;
    resubmit_requested_at?: string;
    resubmit_message?: string;
    resubmitted_at?: string;
    previous_url?: string;
}

export async function updateCertification(
    responseId: string,
    certification: string,
): Promise<any> {
    const res = await apiFetch(url(`responses/${responseId}/certification`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ certification }),
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Erreur lors du changement de certification");
    }
    return res.json();
}

export async function updateDocumentsValidation(
    responseId: string,
    documents_validation: Record<string, DocumentValidationEntry>,
) {
    const res = await apiFetch(url(`responses/${responseId}/documents-validation`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documents_validation }),
        redirect: "follow",
    });
    if (!res.ok) throw new Error("Failed to update documents validation");
    return res.json();
}

export async function requestDocumentResubmit(
    responseId: string,
    data: { document_name: string; message?: string },
) {
    const res = await apiFetch(url(`responses/${responseId}/request-document-resubmit`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "follow",
    });
    if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || "Failed to request document resubmit");
    }
    return res.json();
}

// ──────────────────────────────────────────────────────────────
// Audit logs (admin / RH only)
// ──────────────────────────────────────────────────────────────

export interface AuditLog {
    _id: string;
    timestamp: string;
    user_email: string;
    user_role: string;
    user_name: string;
    action: string;
    action_label: string;
    resource_type: string;
    resource_id: string;
    resource_label: string;
    details: Record<string, unknown>;
}

export interface AuditLogsResponse {
    total: number;
    page: number;
    limit: number;
    pages: number;
    logs: AuditLog[];
}

export interface AuditLogsFilters {
    page?: number;
    limit?: number;
    action?: string;
    actions?: string;
    user_email?: string;
    resource_type?: string;
    date_from?: string;
    date_to?: string;
}

export async function fetchAuditLogs(filters?: AuditLogsFilters): Promise<AuditLogsResponse> {
    const p = new URLSearchParams();
    if (filters?.page) p.set("page", String(filters.page));
    if (filters?.limit) p.set("limit", String(filters.limit));
    if (filters?.actions) p.set("actions", filters.actions);
    else if (filters?.action) p.set("action", filters.action);
    if (filters?.user_email) p.set("user_email", filters.user_email);
    if (filters?.resource_type) p.set("resource_type", filters.resource_type);
    if (filters?.date_from) p.set("date_from", filters.date_from);
    if (filters?.date_to) p.set("date_to", filters.date_to);
    const qs = p.toString() ? `?${p.toString()}` : "";
    const res = await apiFetch(url(`audit-logs${qs}`), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch audit logs");
    return res.json();
}

export async function deleteAuditLog(logId: string): Promise<{ status: string; id: string }> {
    const res = await apiFetch(url(`audit-logs/${logId}`), { method: "DELETE", redirect: "follow" });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to delete audit log");
    }
    return res.json();
}

export async function fetchAuditActionTypes(): Promise<{ value: string; label: string }[]> {
    const res = await apiFetch(url("audit-logs/actions"), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch action types");
    return res.json();
}

// ──────────────────────────────────────────────────────────────
// Correcteurs (evaluateur only)
// ──────────────────────────────────────────────────────────────

export interface Correcteur {
    id: string;
    email: string;
    full_name?: string | null;
    role: string;
    is_active: boolean;
    created_at?: string;
    correction_signed_at?: string | null;
}

export async function fetchCorrecteurs(): Promise<Correcteur[]> {
    const res = await apiFetch(url("correcteurs"), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch correcteurs");
    return res.json();
}

export async function createCorrecteur(data: {
    email: string;
    password: string;
    full_name?: string;
}): Promise<Correcteur> {
    const res = await apiFetch(url("correcteurs"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, role: "CORRECTEUR" }),
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to create correcteur");
    }
    return res.json();
}

export interface UnassignedResponse {
    id: string;
    public_id?: string;
    name?: string;
    profile?: string;
    session_id?: string;
    exam_mode?: string;
}

export async function fetchUnassignedResponses(): Promise<UnassignedResponse[]> {
    const res = await apiFetch(url("correcteurs/unassigned-responses"), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch unassigned responses");
    return res.json();
}

export async function bulkAssignCorrecteur(
    correcteur_email: string,
    response_ids: string[],
): Promise<{ assigned: number }> {
    const res = await apiFetch(url("correcteurs/assign-bulk"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ correcteur_email, response_ids }),
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to assign");
    }
    return res.json();
}

export async function deleteCorrecteur(id: string): Promise<{ id: string; deleted: boolean }> {
    const res = await apiFetch(url(`correcteurs/${id}`), {
        method: "DELETE",
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to delete correcteur");
    }
    return res.json();
}

export async function signCorrections(): Promise<{ signed: boolean; signed_at: string; count: number }> {
    const res = await apiFetch(url("correcteur/sign"), { method: "POST", redirect: "follow" });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Erreur lors de la signature");
    }
    return res.json();
}

export async function relancerCorrecteur(id: string): Promise<{ sent: boolean; pending_count: number }> {
    const res = await apiFetch(url(`correcteurs/${id}/relancer`), { method: "POST", redirect: "follow" });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Erreur lors de la relance");
    }
    return res.json();
}

// ──────────────────────────────────────────────────────────────
// Surveillants, sessions d'examen et suivi en direct
// ──────────────────────────────────────────────────────────────

export interface Surveillant {
    id: string;
    email: string;
    full_name: string;
    is_active: boolean;
}

export type RoomStatus = "planned" | "open" | "closed";

export interface ExamRoom {
    id: string;
    exam_id: string;
    exam_title?: string;
    certification?: string;
    surveillants: { id: string; name: string }[];
    scheduled_at: string;
    status: RoomStatus;
    candidate_count: number;
}

export interface LiveCandidate {
    id: string;
    name: string;
    public_id?: string;
    submitted: boolean;
    live: {
        phase: "waiting" | "exam";
        online: boolean;
        answered: number;
        total: number;
        time_left: number;
        camera: boolean;
        fullscreen: boolean;
        alert_count: number;
        alerts: string[];
        frame: string | null;
        frame_ago: number | null;
    } | null;
}

export interface VideoOffer { response_id: string; conn_id: string; sdp: string }

export interface RoomLive {
    room: ExamRoom;
    candidates: LiveCandidate[];
    answers: VideoOffer[];
    /** Nom du surveillant à qui appartient le lien */
    me?: string;
}

async function apiJson<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    const res = await apiFetch(url(path), {
        method,
        ...(body === undefined ? {} : {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(typeof err.detail === "string" ? err.detail : "Une erreur est survenue. Réessayez.");
    }
    return res.json();
}

export const fetchSurveillants = () => apiJson<Surveillant[]>("surveillants");
export const createSurveillant = (data: { email: string; full_name: string }) =>
    apiJson<Surveillant & { email_sent: boolean }>("surveillants", "POST", data);
export const toggleSurveillant = (id: string) =>
    apiJson<{ id: string; is_active: boolean }>(`surveillants/${id}/toggle`, "PATCH");
export const deleteSurveillant = (id: string) => apiJson<{ id: string }>(`surveillants/${id}`, "DELETE");

export const fetchExamRooms = () => apiJson<ExamRoom[]>("exam-rooms");
export const updateExamRoom = (id: string, data: { surveillant_ids: string[]; scheduled_at: string }) =>
    apiJson<ExamRoom>(`exam-rooms/${id}`, "PATCH", data);
export const resendRoomEmails = (id: string) => apiJson<{ ok: boolean }>(`exam-rooms/${id}/notify`, "POST");
export const deleteExamRoom = (id: string) => apiJson<{ id: string }>(`exam-rooms/${id}`, "DELETE");

/** `base` : "exam-rooms/<id>" (évaluateur) ou "surveillance/<lien>" (surveillant, sans connexion). */
export const pollRoomLive = (base: string, data: { viewer_id: string; connected: string[]; offers: VideoOffer[] }) =>
    apiJson<RoomLive>(`${base}/live`, "POST", data);
export const setRoomOpen = (base: string, open: boolean) =>
    apiJson<ExamRoom>(`${base}/${open ? "open" : "close"}`, "POST");

// ──────────────────────────────────────────────────────────────
// Partage de copies (evaluateur → plateforme externe)
// ──────────────────────────────────────────────────────────────

export interface ShareCopyResult {
    response_id: string;
    shared: boolean;
    shared_at: string;
}

export async function shareExamCopy(responseId: string): Promise<ShareCopyResult> {
    const res = await apiFetch(url(`responses/${responseId}/share-copy`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shared_at: new Date().toISOString() }),
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Échec du partage de la copie");
    }
    return res.json();
}

export async function toggleCorrecteurStatus(id: string): Promise<{ id: string; is_active: boolean }> {
    const res = await apiFetch(url(`correcteurs/${id}/toggle`), {
        method: "PATCH",
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to toggle correcteur status");
    }
    return res.json();
}

// ──────────────────────────────────────────────────────────────
// Candidate space (self-service)
// ──────────────────────────────────────────────────────────────

const CANDIDATE_TOKEN_KEY = "candidate_token";

export function getCandidateToken(): string | null {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(CANDIDATE_TOKEN_KEY);
}

export function setCandidateToken(token: string) {
    if (typeof window === "undefined") return;
    localStorage.setItem(CANDIDATE_TOKEN_KEY, token);
}

export function clearCandidateToken() {
    if (typeof window === "undefined") return;
    localStorage.removeItem(CANDIDATE_TOKEN_KEY);
}

async function candidateFetch(input: RequestInfo | URL, init?: RequestInit) {
    const headers = new Headers(init?.headers || {});
    const token = getCandidateToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return fetch(input, { ...init, headers });
}

export interface CandidateDossier {
    _id: string;
    public_id?: string;
    candidate_id?: string;
    name?: string;
    email?: string;
    status?: string;
    session_id?: string;
    submitted_at?: string;
    answers?: Record<string, any>;
    documents_validation?: Record<string, DocumentValidationEntry>;
    exam_status?: string;
    exam_grade?: string;
    exam_mode?: string;
    exam_type?: string;
    final_grade?: string;
    final_appreciation?: string;
    final_decision?: "certified" | "rejected" | null;
    must_change_password?: boolean;
    exam_token?: string;
    /** True uniquement si l'évaluateur a publié l'examen ET sélectionné ce candidat.
     *  C'est CE champ (et non exam_token) qui contrôle la visibilité du bouton Examen. */
    exam_convoked?: boolean;
    /** Positionné à true par le système si le candidat a rechargé la page pendant l'examen.
     *  Repassé à false par l'évaluateur via le bouton "Débloquer l'accès". */
    exam_blocked?: boolean;
    exam_blocked_reason?: string;
    exam_blocked_at?: string;
}

export interface CandidateRoom {
    status: RoomStatus;
    scheduled_at?: string;
}

export interface CandidateExam {
    _id: string;
    /** Session du candidat ; null = accès libre. Sujet masqué tant qu'elle n'est pas ouverte. */
    room?: CandidateRoom | null;
    certification?: string;
    title?: string;
    duration_minutes?: number;
    deadline?: string;
    session_id?: string;
    document_url?: string;
    exam_content_html?: string;
    created_at?: string;
    parsed_questions?: Array<{
        id: string;
        part?: string;
        section?: string;
        subsection?: string;
        number?: string;            // numéro tel qu'écrit dans le document
        context?: string;           // énoncé de l'étude de cas ("Cas N°1 : …")
        text: string;
        type: string;          // "open" | "qcm" | "compound"
        options?: string[];
        has_justification?: boolean;
        table_html?: string;        // version statique en lecture seule (aperçu évaluateur)
        legend_html?: string;       // légende Probabilité/Gravité + matrice de criticité (lecture seule)
        table_headers?: string[];   // en-têtes du tableau d'activités à compléter
        table_activities?: string[]; // noms d'activités (1ère colonne, pré-remplie) — le candidat complète les autres colonnes
        parts?: Array<{        // sous-questions pour type "compound"
            id: string;
            label: string;
            type: string;      // "vraifaux" | "open"
        }>;
    }>;
}

export interface CandidateLoginResult {
    access_token: string;
    response_id: string;
    must_change_password: boolean;
}

export async function candidateLogin(publicId: string, password: string): Promise<CandidateLoginResult> {
    const res = await fetch(url("candidate/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ public_id: publicId.trim(), password }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        if (Array.isArray(err.detail)) {
            const msg = err.detail.map((d: any) => d.msg || JSON.stringify(d)).join(", ");
            throw new Error(msg || "Identifiants invalides");
        }
        throw new Error(typeof err.detail === "string" ? err.detail : "Identifiants invalides");
    }
    return res.json();
}

export async function candidateForgotPassword(publicId: string, email: string): Promise<{ message: string }> {
    const res = await fetch(url("candidate/forgot-password"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ public_id: publicId, email }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Erreur lors de la réinitialisation du mot de passe");
    }
    return res.json();
}

export async function candidateChangePassword(currentPassword: string, newPassword: string): Promise<CandidateLoginResult> {
    const res = await candidateFetch(url("candidate/change-password"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Échec du changement de mot de passe");
    }
    return res.json();
}

export async function notifyExamStart(): Promise<void> {
    try {
        await candidateFetch(url("candidate/exam/start"), { method: "POST" });
    } catch { /* silencieux — la notification est non-bloquante */ }
}

export interface ExamLiveReply {
    room: CandidateRoom | null;
    active: boolean;
    frame: boolean;
    offers: { viewer_id: string; conn_id: string; sdp: string }[];
}

/** Signal régulier du candidat pendant une session d'examen (présence, avancement, vidéo). */
export async function sendExamLive(data: {
    response_id: string;
    exam_id: string;
    phase: "waiting" | "exam";
    camera: boolean;
    answered?: number;
    total?: number;
    time_left?: number;
    fullscreen?: boolean;
    alert_count?: number;
    alerts?: string[];
    frame?: string;
    answers?: { viewer_id: string; conn_id: string; sdp: string }[];
}): Promise<ExamLiveReply | null> {
    try {
        const res = await candidateFetch(url("candidate/exam/live"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
        });
        return res.ok ? await res.json() : null;
    } catch { return null; }
}

/** Connexion du candidat par le lien personnel de sa convocation. */
export const openExamLink = (token: string) =>
    apiJson<CandidateLoginResult>(`candidate/exam-link/${encodeURIComponent(token)}`, "POST");

export async function candidateMe(): Promise<CandidateDossier> {
    const res = await candidateFetch(url("candidate/me"));
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(typeof err.detail === "string" ? err.detail : "Session expirée");
    }
    return res.json();
}

export async function fetchCandidateExam(): Promise<CandidateExam | null> {
    const res = await candidateFetch(url("candidate/exam"));
    if (!res.ok) return null;
    return res.json();
}

/** Retourne le dernier examen pour chaque certification du candidat (multi-formations). */
export async function fetchCandidateExams(): Promise<CandidateExam[]> {
    const res = await candidateFetch(url("candidate/exams-all"));
    if (!res.ok) return [];
    return res.json();
}

/**
 * Re-parse le document de l'examen si exam_content_html est vide.
 * Accessible aux candidats (pas besoin du rôle ÉVALUATEUR).
 */
export async function ensureExamContent(examId: string): Promise<CandidateExam | null> {
    const res = await candidateFetch(url(`candidate/exam/${examId}/ensure-content`), { method: "POST" });
    if (!res.ok) return null;
    return res.json();
}

// ──────────────────────────────────────────────────────────────
// Admin documents (documents officiels partagés avec les candidats)
// ──────────────────────────────────────────────────────────────

export interface AdminDocument {
    _id: string;
    title: string;
    description?: string;
    category?: string;
    file_url: string;
    original_name?: string;
    uploaded_by?: string;
    uploaded_at?: string;
}

export async function fetchAdminDocuments(): Promise<AdminDocument[]> {
    const res = await apiFetch(url("admin-documents"), { redirect: "follow" });
    if (!res.ok) throw new Error("Failed to fetch admin documents");
    return res.json();
}

export async function fetchAdminDocumentsPublic(): Promise<AdminDocument[]> {
    // accessible sans auth (candidat) — utilise candidateFetch
    const res = await candidateFetch(url("admin-documents"));
    if (!res.ok) return [];
    return res.json();
}

export async function createAdminDocument(data: {
    title: string;
    description?: string;
    category?: string;
    file_url: string;
    original_name?: string;
}): Promise<AdminDocument> {
    const res = await apiFetch(url("admin-documents"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Erreur lors de la création du document");
    }
    return res.json();
}

export async function deleteAdminDocument(docId: string): Promise<void> {
    const res = await apiFetch(url(`admin-documents/${docId}`), {
        method: "DELETE",
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Erreur lors de la suppression");
    }
}

export async function sendTestEmail(toEmail: string): Promise<{ success: boolean; message: string; sender: string }> {
    const res = await apiFetch(url("admin/test-email"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to_email: toEmail }),
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const detail = err.detail;
        if (typeof detail === "object" && detail?.error) throw new Error(detail.error + (detail.brevo_response ? ` — ${detail.brevo_response}` : ""));
        throw new Error(typeof detail === "string" ? detail : "Erreur lors du test email");
    }
    return res.json();
}

// ── Nouvelle demande (candidat authentifié) ───────────────────────────────────
export async function candidateApply(data: {
    form_id: string;
    session_id?: string | null;
    exam_mode: string;
    exam_type?: string | null;
    answers?: Record<string, any>;
}): Promise<any> {
    const res = await candidateFetch(url("candidate/apply"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        redirect: "follow",
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Erreur lors de la soumission de la demande");
    }
    return res.json();
}

export async function candidateResubmitDocument(documentName: string, fileUrl: string): Promise<CandidateDossier> {
    const res = await candidateFetch(url("candidate/resubmit-document"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document_name: documentName, file_url: fileUrl }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Échec du renvoi du document");
    }
    return res.json();
}

/** Soumettre une nouvelle candidature depuis l'espace candidat. */
export async function candidateNewApplication(
    certification: string,
    examMode: "online" | "onsite" = "online",
    documents: Record<string, string> = {},
): Promise<CandidateDossier> {
    const res = await candidateFetch(url("candidate/new-application"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ certification, exam_mode: examMode, documents }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Erreur lors de la soumission de la demande");
    }
    return res.json();
}
