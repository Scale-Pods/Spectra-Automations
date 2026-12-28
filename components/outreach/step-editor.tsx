"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Banner, Btn, Chip, ConfirmDialog, Skeleton, inputCls } from "@/components/outreach/ui";
import { ApiFail, fmtDate, isAccessDenied, denyMsg, outreachCall, readableSequence, validateEmail, validateWhatsapp } from "@/lib/outreach-api";
import { sanitizeHtml } from "@/lib/sanitize-html";

// One name per meaning: invoice_ref, outstanding_balance and service_category are hidden duplicates of
// invoice_no, invoice_amount and service_type, so they are not offered (fields already on a step stay visible).
const COMMON_FIELDS = ["property_name", "city"];
const FIELDS_BY_TOPIC: { match: RegExp; fields: string[] }[] = [
    { match: /INVOICE|PAYMENT|OVERDUE|DUNNING|BALANCE|UNPAID/, fields: ["invoice_no", "invoice_amount", "due_date"] },
    { match: /QUOTE|QUOTATION/, fields: ["quote_ref"] },
    { match: /AMC|RENEW|EXPIR/, fields: ["expiry_date", "service_type"] },
    { match: /AC|SERVICE|MAINTENANCE|CADENCE|SEASONAL|WINBACK|DORMANT|REACTIVAT/, fields: ["service_type", "last_service_date", "last_ac_service_date"] },
];
const ALL_OFFERED = ["property_name", "city", "expiry_date", "invoice_no", "invoice_amount", "due_date", "quote_ref", "service_type", "last_service_date", "last_ac_service_date"];

/** Only the fields that make sense for this sequence; every field if the sequence is not recognised. */
function offeredFields(sequenceId: string | undefined): string[] {
    const id = String(sequenceId || "").toUpperCase();
    const matched = FIELDS_BY_TOPIC.filter((t) => t.match.test(id));
    if (!matched.length) return ALL_OFFERED;
    const set = new Set<string>(COMMON_FIELDS);
    matched.forEach((t) => t.fields.forEach((f) => set.add(f)));
    // an invoice reminder never needs the AC-service dates, and an AC reminder never needs invoice fields
    return ALL_OFFERED.filter((f) => set.has(f));
}

type Row = Record<string, any>;

export function StepEditor({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
    const [row, setRow] = useState<Row | null>(null);
    const [history, setHistory] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [fail, setFail] = useState<ApiFail | null>(null);
    const [form, setForm] = useState<Row>({});
    const [note, setNote] = useState("");
    const [tab, setTab] = useState<"edit" | "history">("edit");
    const [busy, setBusy] = useState<null | "save" | "approve" | "unapprove" | "preview">(null);
    const [serverErrors, setServerErrors] = useState<Record<string, string[]>>({});
    const [conflict, setConflict] = useState(false);
    const [toast, setToast] = useState<string | null>(null);
    const [confirm, setConfirm] = useState<null | "save" | "approve" | "unapprove" | "close">(null);

    const [preview, setPreview] = useState<any>(null);
    const [previewedFor, setPreviewedFor] = useState<string>("");
    const [previewFail, setPreviewFail] = useState<string | null>(null);
    const [sample, setSample] = useState<Row>({});
    const [showInstantly, setShowInstantly] = useState(false);

    const refs = useRef<Record<string, HTMLTextAreaElement | HTMLInputElement | null>>({});
    const lastFocus = useRef<string>("var_2_template");

    const isWa = row?.channel === "whatsapp";
    const fieldsOf = (r: Row) =>
        r.channel === "whatsapp"
            ? { var_2_template: r.var_2_template ?? "", var_3_template: r.var_3_template ?? "", allowed_merge_fields: r.allowed_merge_fields ?? [] }
            : { subject_template: r.subject_template ?? "", body_template: r.body_template ?? "", delay_days: r.delay_days ?? 0 };

    const load = useCallback(async () => {
        setLoading(true);
        const res = await outreachCall({ action: "GET", id });
        if (!res.ok) {
            setFail(res);
            setLoading(false);
            return;
        }
        setFail(null);
        setRow(res.row);
        setHistory(res.history || []);
        setForm(fieldsOf(res.row));
        setServerErrors({});
        setConflict(false);
        setLoading(false);
    }, [id]);

    useEffect(() => {
        load();
    }, [load]);

    const changes = useMemo(() => {
        if (!row) return {} as Row;
        const base = fieldsOf(row);
        const out: Row = {};
        Object.keys(base).forEach((k) => {
            if (JSON.stringify((base as any)[k]) !== JSON.stringify(form[k])) out[k] = form[k];
        });
        return out;
    }, [row, form]);
    const dirty = Object.keys(changes).length > 0;

    // Warn when leaving the page with unsaved changes.
    useEffect(() => {
        if (!dirty) return;
        const h = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", h);
        return () => window.removeEventListener("beforeunload", h);
    }, [dirty]);

    const allowed: string[] = (form.allowed_merge_fields as string[]) || [];

    const clientErrors: Record<string, string[]> = useMemo(() => {
        if (!row) return {};
        const e: Record<string, string[]> = {};
        if (isWa) {
            e.var_2_template = validateWhatsapp("var_2_template", form.var_2_template ?? "", allowed);
            e.var_3_template = validateWhatsapp("var_3_template", form.var_3_template ?? "", allowed);
        } else {
            e.subject_template = validateEmail("subject_template", form.subject_template, row.step);
            e.body_template = validateEmail("body_template", form.body_template, row.step);
            e.delay_days = validateEmail("delay_days", form.delay_days, row.step);
        }
        return e;
    }, [row, form, isWa, allowed]);
    const hasClientErrors = Object.values(clientErrors).some((a) => a.length > 0);

    const setField = (k: string, v: any) => {
        setForm((f) => ({ ...f, [k]: v }));
        setServerErrors((s) => ({ ...s, [k]: [] }));
    };
    const oneLine = (s: string) => s.replace(/[\r\n\t]+/g, " ");

    const insertAt = (field: string, text: string) => {
        const el = refs.current[field];
        const cur = String(form[field] ?? "");
        if (!el) return setField(field, cur + text);
        const s = el.selectionStart ?? cur.length;
        const e = el.selectionEnd ?? cur.length;
        const next = cur.slice(0, s) + text + cur.slice(e);
        setField(field, next);
        requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(s + text.length, s + text.length);
        });
    };

    const runPreview = useCallback(
        async (sampleOverride?: Row) => {
            if (!row) return;
            setBusy("preview");
            const askedFor = JSON.stringify(changes);
            const res = await outreachCall({
                action: "PREVIEW",
                id,
                ...(dirty ? { draft: changes } : {}),
                ...(Object.keys(sampleOverride ?? sample).length ? { sample: sampleOverride ?? sample } : {}),
            });
            setBusy(null);
            if (!res.ok) {
                setPreview(null);
                setPreviewFail(res.message);
                return;
            }
            setPreviewFail(res.ok && res.errors?.length ? res.errors.map((e: any) => (typeof e === "string" ? e : e.message)).join(" ") : null);
            setPreview(res);
            setPreviewedFor(askedFor);
            if (res.sample_customer && Object.keys(sample).length === 0) setSample(res.sample_customer);
        },
        [row, id, dirty, changes, sample]
    );

    useEffect(() => {
        if (row && !preview && !previewFail) runPreview();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [row]);

    // Refresh the preview a moment after typing stops, so it never shows old text under "unsaved draft".
    const changesKey = JSON.stringify(changes);
    const previewStale = !!row && changesKey !== previewedFor && !!preview;
    useEffect(() => {
        if (!row || !preview || changesKey === previewedFor) return;
        const t = setTimeout(() => runPreview(), 800);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [changesKey, row, preview]);

    const handleFail = (res: ApiFail) => {
        if (res.error_code === "VERSION_CONFLICT") return setConflict(true);
        if (res.error_code === "ALREADY_APPROVED" || res.error_code === "NOT_APPROVED") {
            load();
            return;
        }
        if (res.error_code === "VALIDATION_FAILED") {
            const map: Record<string, string[]> = {};
            (res.details?.errors || []).forEach((e: any) => {
                (map[e.field] = map[e.field] || []).push(e.message);
            });
            setServerErrors(map);
            const first = Object.keys(map)[0];
            if (first) refs.current[first]?.focus();
            return;
        }
        setToast(isAccessDenied(res) ? denyMsg(res) : res.message);
    };

    const doSave = async () => {
        setConfirm(null);
        setBusy("save");
        const res = await outreachCall({ action: "UPDATE", id, expected_version: row!.version, ...(note.trim() ? { note: note.trim() } : {}), changes });
        setBusy(null);
        if (!res.ok) return handleFail(res);
        setToast(res.effect || "Saved.");
        setNote("");
        setRow(res.row);
        setForm(fieldsOf(res.row));
        setServerErrors({});
        onChanged();
        outreachCall({ action: "GET", id }).then((g) => g.ok && setHistory(g.history || []));
    };

    const doApprove = async (action: "APPROVE" | "UNAPPROVE") => {
        setConfirm(null);
        setBusy(action === "APPROVE" ? "approve" : "unapprove");
        const res = await outreachCall({ action, id, expected_version: row!.version, ...(note.trim() ? { note: note.trim() } : {}) });
        setBusy(null);
        if (!res.ok) return handleFail(res);
        setToast(res.effect || "Done.");
        setNote("");
        setRow(res.row);
        setForm(fieldsOf(res.row));
        onChanged();
        outreachCall({ action: "GET", id }).then((g) => g.ok && setHistory(g.history || []));
    };

    const errorsFor = (k: string) => [...(clientErrors[k] || []), ...(serverErrors[k] || [])];
    const FieldErrors = ({ k }: { k: string }) => {
        const errs = Array.from(new Set(errorsFor(k)));
        if (!errs.length) return null;
        return (
            <ul className="mt-1 space-y-0.5">
                {errs.map((m) => (
                    <li key={m} className="text-[11px] text-rose-600">
                        {m}
                    </li>
                ))}
            </ul>
        );
    };

    const counter = (v: string, max: number) => (
        <span className={`text-[10px] ${v.length > max ? "text-rose-600 font-bold" : "text-slate-400"}`}>
            {v.length}/{max}
        </span>
    );

    const requestClose = () => (dirty ? setConfirm("close") : onClose());

    return (
        <Dialog open onOpenChange={(o) => !o && requestClose()}>
            <DialogContent className="max-w-6xl max-h-[92vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>
                        {row ? `${readableSequence(row.sequence_id)} · Step ${row.step}` : "Message"}
                    </DialogTitle>
                    <DialogDescription>
                        {row && (
                            <span className="flex flex-wrap items-center gap-2">
                                <Chip tone="blue">{row.channel === "whatsapp" ? "WhatsApp" : "Email"}</Chip>
                                <Chip tone={row.is_approved ? "green" : "slate"}>{row.is_approved ? "Approved" : "Draft"}</Chip>
                                <span className="text-[11px]">Version {row.version}</span>
                                {row.is_approved && row.approved_by && (
                                    <span className="text-[11px]">
                                        Approved by {row.approved_by} on {fmtDate(row.approved_at)}
                                    </span>
                                )}
                                {dirty && <Chip tone="amber">Unsaved changes</Chip>}
                            </span>
                        )}
                    </DialogDescription>
                </DialogHeader>

                {loading ? (
                    <div className="space-y-3">
                        <Skeleton className="h-10" />
                        <Skeleton className="h-40" />
                    </div>
                ) : fail ? (
                    <div className="space-y-3">
                        <Banner>{isAccessDenied(fail) ? denyMsg(fail) : fail.message}</Banner>
                        {!isAccessDenied(fail) && <Btn onClick={load}>Retry</Btn>}
                    </div>
                ) : row ? (
                    <>
                        {toast && (
                            <Banner tone="green">
                                <div className="flex items-start justify-between gap-2">
                                    <span>{toast}</span>
                                    <button className="font-bold" onClick={() => setToast(null)}>×</button>
                                </div>
                            </Banner>
                        )}
                        {conflict && (
                            <Banner tone="amber">
                                <div className="space-y-2">
                                    <div>Someone changed this message since you opened it.</div>
                                    <div className="flex gap-2">
                                        <Btn small onClick={load}>Reload (discard mine)</Btn>
                                        <Btn
                                            small
                                            onClick={async () => {
                                                const mine = Object.entries(changes).map(([k, v]) => `${k}:\n${v}`).join("\n\n");
                                                try { await navigator.clipboard.writeText(mine); } catch {}
                                                load();
                                            }}
                                        >
                                            Copy my text, then reload
                                        </Btn>
                                    </div>
                                </div>
                            </Banner>
                        )}

                        <div className="flex gap-1.5">
                            <Chip tone={tab === "edit" ? "violet" : "slate"} active={tab === "edit"} onClick={() => setTab("edit")}>Edit</Chip>
                            <Chip tone={tab === "history" ? "violet" : "slate"} active={tab === "history"} onClick={() => setTab("history")}>History ({history.length})</Chip>
                        </div>

                        {tab === "history" ? (
                            <div className="space-y-2">
                                {history.length === 0 && <p className="text-sm text-slate-500">No history yet.</p>}
                                {history.map((h, i) => {
                                    const before = h.before || {};
                                    const after = h.after || {};
                                    const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
                                    const actionLabel: Record<string, string> = {
                                        UPDATE: "Updated", UPDATE_AND_UNAPPROVE: "Updated and unapproved", APPROVE: "Approved", UNAPPROVE: "Unapproved",
                                    };
                                    return (
                                        <div key={i} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1.5">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <strong>{actionLabel[h.action] || h.action}</strong>
                                                <span className="text-slate-500">{fmtDate(h.at || h.created_at)}</span>
                                                <span className="text-slate-500">{h.by || h.actor || h.reviewer_email || h.updated_by || ""}</span>
                                                {(h.version_from ?? h.from_version) !== undefined && (
                                                    <span className="text-slate-400">v{h.version_from ?? h.from_version} → v{h.version_to ?? h.to_version}</span>
                                                )}
                                            </div>
                                            {h.note && <div className="text-slate-700">“{h.note}”</div>}
                                            {keys.map((k) => (
                                                <div key={k} className="grid grid-cols-2 gap-2">
                                                    <div className="rounded bg-rose-50 p-2 whitespace-pre-wrap break-words"><div className="text-[10px] font-bold text-rose-700">{k} · before</div>{String(before[k] ?? "")}</div>
                                                    <div className="rounded bg-emerald-50 p-2 whitespace-pre-wrap break-words"><div className="text-[10px] font-bold text-emerald-700">{k} · after</div>{String(after[k] ?? "")}</div>
                                                </div>
                                            ))}
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                {/* Editor */}
                                <div className="space-y-4">
                                    {isWa ? (
                                        <>
                                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-sm text-slate-800">
                                                <div className="text-slate-500">Hello <em>{"{first name}"}</em>,</div>
                                                <div>
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[10px] font-bold uppercase text-slate-500">Main message</span>
                                                        {counter(String(form.var_2_template ?? ""), 700)}
                                                    </div>
                                                    <textarea
                                                        ref={(el) => { refs.current.var_2_template = el; }}
                                                        rows={4}
                                                        className={inputCls}
                                                        value={form.var_2_template ?? ""}
                                                        onFocus={() => (lastFocus.current = "var_2_template")}
                                                        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                                                        onChange={(e) => setField("var_2_template", oneLine(e.target.value))}
                                                    />
                                                    <FieldErrors k="var_2_template" />
                                                </div>
                                                <div>
                                                    <div className="text-slate-500 mb-1">Please reply to this message or contact our</div>
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[10px] font-bold uppercase text-slate-500">Closing line</span>
                                                        {counter(String(form.var_3_template ?? ""), 200)}
                                                    </div>
                                                    <textarea
                                                        ref={(el) => { refs.current.var_3_template = el; }}
                                                        rows={2}
                                                        className={inputCls}
                                                        value={form.var_3_template ?? ""}
                                                        onFocus={() => (lastFocus.current = "var_3_template")}
                                                        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                                                        onChange={(e) => setField("var_3_template", oneLine(e.target.value))}
                                                    />
                                                    <p className="text-[11px] text-slate-500 mt-1">This follows “contact our”, so start with a word like “team”.</p>
                                                    <FieldErrors k="var_3_template" />
                                                </div>
                                                <div className="text-slate-500">Spectra Property Care</div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-[10px] font-bold uppercase text-slate-500">Insert field</span>
                                                {allowed.filter((f) => f !== "first_name").map((f) => (
                                                    <div key={f} className="inline-flex items-center gap-1">
                                                        <Btn small onClick={() => insertAt(lastFocus.current, `{{${f}}}`)}>{`{{${f}}}`}</Btn>
                                                    </div>
                                                ))}
                                                {allowed.filter((f) => f !== "first_name").length === 0 && <span className="text-[11px] text-slate-400">No fields allowed in this step.</span>}
                                            </div>
                                            <p className="text-[10px] text-slate-400 -mt-2">Inserts at the cursor in whichever box you last clicked.</p>

                                            <div>
                                                <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Fields this step may use</div>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {allowed.map((f) => (
                                                        <Chip key={f} tone="violet">
                                                            {f}
                                                            <button type="button" className="ml-1 font-bold" aria-label={`Remove ${f}`} onClick={() => setField("allowed_merge_fields", allowed.filter((x) => x !== f))}>×</button>
                                                        </Chip>
                                                    ))}
                                                    <select
                                                        className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] text-slate-700"
                                                        value=""
                                                        onChange={(e) => e.target.value && setField("allowed_merge_fields", [...allowed, e.target.value])}
                                                    >
                                                        <option value="">+ add field</option>
                                                        {offeredFields(row.sequence_id ?? row.sequence).filter((f) => !allowed.includes(f)).map((f) => <option key={f} value={f}>{f}</option>)}
                                                    </select>
                                                </div>
                                                <p className="text-[10px] text-slate-400 mt-1">The greeting always uses the first name, whatever this list says.</p>
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <div>
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[10px] font-bold uppercase text-slate-500">Subject</span>
                                                    {counter(String(form.subject_template ?? ""), 150)}
                                                </div>
                                                <input
                                                    ref={(el) => { refs.current.subject_template = el; }}
                                                    className={inputCls}
                                                    value={form.subject_template ?? ""}
                                                    onChange={(e) => setField("subject_template", oneLine(e.target.value))}
                                                />
                                                {row.step !== 1 && !String(form.subject_template ?? "").trim() && (
                                                    <p className="text-[11px] text-slate-500 mt-1">Sent as a reply in the same email thread.</p>
                                                )}
                                                <FieldErrors k="subject_template" />
                                            </div>
                                            <div>
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[10px] font-bold uppercase text-slate-500">Body</span>
                                                    {counter(String(form.body_template ?? ""), 5000)}
                                                </div>
                                                <textarea
                                                    ref={(el) => { refs.current.body_template = el; }}
                                                    rows={12}
                                                    className={inputCls}
                                                    value={form.body_template ?? ""}
                                                    onChange={(e) => setField("body_template", e.target.value)}
                                                />
                                                <div className="mt-1 flex gap-2">
                                                    <Btn small onClick={() => insertAt("body_template", "{{firstName}}")}>Insert first name</Btn>
                                                    <Btn small onClick={() => insertAt("body_template", "{{firstName|there}}")}>Insert first name (fallback “there”)</Btn>
                                                </div>
                                                <FieldErrors k="body_template" />
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-bold uppercase text-slate-500">Wait before this email (days)</span>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={366}
                                                    className={`${inputCls} w-32`}
                                                    value={form.delay_days ?? ""}
                                                    onChange={(e) => setField("delay_days", e.target.value === "" ? "" : Number(e.target.value))}
                                                />
                                                <FieldErrors k="delay_days" />
                                            </div>
                                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                                                <div className="text-[10px] font-bold uppercase text-slate-500">Live in Instantly now</div>
                                                <div><strong>Subject:</strong> {row.current_subject || "—"}</div>
                                                <div><strong>Wait:</strong> {row.current_delay_days ?? "—"} days</div>
                                                <div className="whitespace-pre-wrap break-words text-slate-700">{row.current_body || "—"}</div>
                                            </div>
                                            {row.notes && <Banner tone="blue">{row.notes}</Banner>}
                                        </>
                                    )}

                                    <div>
                                        <span className="text-[10px] font-bold uppercase text-slate-500">What did you change? (optional)</span>
                                        <input className={inputCls} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="e.g. shorter closing line" />
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        <Btn busy={busy === "preview"} onClick={() => runPreview()}>Preview</Btn>
                                        <Btn
                                            kind="primary"
                                            busy={busy === "save"}
                                            disabled={!dirty || hasClientErrors || busy !== null}
                                            onClick={() => (row.is_approved ? setConfirm("save") : doSave())}
                                        >
                                            Save
                                        </Btn>
                                        {row.is_approved ? (
                                            <Btn busy={busy === "unapprove"} disabled={busy !== null} onClick={() => setConfirm("unapprove")}>Unapprove</Btn>
                                        ) : (
                                            <Btn kind="success" busy={busy === "approve"} disabled={dirty || busy !== null} onClick={() => setConfirm("approve")}>
                                                Approve
                                            </Btn>
                                        )}
                                        {!row.is_approved && dirty && <span className="text-[11px] text-slate-500">Save first</span>}
                                    </div>
                                </div>

                                {/* Preview */}
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[10px] font-bold uppercase text-slate-500">Preview {dirty && "(unsaved draft)"}</span>
                                        {busy === "preview" ? (
                                            <span className="text-[11px] text-slate-400">Refreshing…</span>
                                        ) : (
                                            previewStale && <span className="text-[11px] font-bold text-amber-700">Press Preview to update</span>
                                        )}
                                    </div>
                                    {previewFail && <Banner tone="amber">{previewFail}</Banner>}
                                    {preview?.ok && preview.preview && isWa && (
                                        <div>
                                            <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-emerald-50 border border-emerald-200 p-3 text-sm text-slate-900 whitespace-pre-wrap">
                                                {preview.preview.rendered_message}
                                            </div>
                                            <div className="text-[10px] text-slate-400 mt-1">{preview.preview.length} characters</div>
                                            {preview.preview.first_name_standin && (
                                                <p className="text-[11px] text-amber-700 mt-1">This customer has no usable first name, so the greeting says “there”.</p>
                                            )}
                                        </div>
                                    )}
                                    {preview?.ok && preview.preview && !isWa && (
                                        <div className="rounded-xl border border-slate-200 bg-white dark:!bg-white p-4 space-y-2">
                                            <div className="text-sm font-bold text-slate-900 dark:!text-slate-900">{preview.preview.subject}</div>
                                            {preview.preview.subject_note && <div className="text-[11px] text-slate-500 dark:!text-slate-500">{preview.preview.subject_note}</div>}
                                            <div
                                                className="text-sm text-slate-800 dark:!text-slate-800 [&_a]:text-blue-600 [&_a]:underline"
                                                dangerouslySetInnerHTML={{ __html: sanitizeHtml(preview.preview.body_html || "") }}
                                            />
                                            <label className="flex items-center gap-2 text-[11px] text-slate-600 pt-2 border-t border-slate-100">
                                                <input type="checkbox" checked={showInstantly} onChange={(e) => setShowInstantly(e.target.checked)} />
                                                Show what Instantly stores
                                            </label>
                                            {showInstantly && (
                                                <pre className="text-[11px] bg-slate-50 rounded p-2 whitespace-pre-wrap break-all text-slate-700">{preview.preview.instantly_body_html}</pre>
                                            )}
                                        </div>
                                    )}

                                    {Object.keys(sample).length > 0 && (
                                        <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[10px] font-bold uppercase text-slate-500">Sample customer</span>
                                                <Btn
                                                    small
                                                    onClick={() => {
                                                        const s = { ...sample, customer_name: "ABC Properties LLC", first_name: "" };
                                                        setSample(s);
                                                        runPreview(s);
                                                    }}
                                                >
                                                    Company name preset
                                                </Btn>
                                            </div>
                                            <div className="grid grid-cols-2 gap-2">
                                                {Object.keys(sample).map((k) => (
                                                    <label key={k} className="text-[10px] text-slate-500">
                                                        {k}
                                                        <input
                                                            className={`${inputCls} py-1 text-xs`}
                                                            value={sample[k] ?? ""}
                                                            onChange={(e) => setSample((s) => ({ ...s, [k]: e.target.value }))}
                                                            onBlur={() => runPreview()}
                                                        />
                                                    </label>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </>
                ) : null}

                <ConfirmDialog
                    open={confirm === "save"}
                    title="Save this change?"
                    body={isWa
                        ? "Saving will unapprove this step. WhatsApp customers due for it are skipped until it is approved again."
                        : "Saving will unapprove this step. Instantly keeps its current copy until you push again."}
                    onConfirm={doSave}
                    onCancel={() => setConfirm(null)}
                />
                <ConfirmDialog
                    open={confirm === "approve"}
                    title="Approve this message?"
                    body={isWa ? "The next customers due for this step will get it." : "It goes to Instantly only when you push the campaign."}
                    confirmLabel="Approve"
                    onConfirm={() => doApprove("APPROVE")}
                    onCancel={() => setConfirm(null)}
                />
                <ConfirmDialog
                    open={confirm === "unapprove"}
                    title="Unapprove this message?"
                    body={isWa ? "Customers due for this step will be skipped until it is approved again." : "The next push leaves this step's Instantly copy as it is."}
                    confirmLabel="Unapprove"
                    onConfirm={() => doApprove("UNAPPROVE")}
                    onCancel={() => setConfirm(null)}
                />
                <ConfirmDialog
                    open={confirm === "close"}
                    title="Discard unsaved changes?"
                    body="You have changes that are not saved."
                    confirmLabel="Discard"
                    danger
                    onConfirm={onClose}
                    onCancel={() => setConfirm(null)}
                />
            </DialogContent>
        </Dialog>
    );
}
