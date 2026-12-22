"use client";

import { WhyDetails } from "@/components/outreach/why-card";
import React, { useCallback, useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Banner, Btn, Chip, Skeleton } from "@/components/outreach/ui";
import { LeadActionDialog } from "@/components/outreach/lead-actions";
import { ApiFail, fmtDate, isAccessDenied, denyMsg, outreachCall } from "@/lib/outreach-api";

const PLAN_TONE: Record<string, "green" | "blue" | "slate"> = { DONE: "green", CURRENT: "blue", LATER: "slate", NOT_STARTED: "slate" };

export function LeadDrawer({
    customerId,
    statusTexts,
    onClose,
    onChanged,
}: {
    customerId: string;
    statusTexts?: Record<string, string>;
    onClose: () => void;
    onChanged: () => void;
}) {
    const [lead, setLead] = useState<any>(null);
    const [fail, setFail] = useState<ApiFail | null>(null);
    const [loading, setLoading] = useState(true);
    const [action, setAction] = useState<null | "STOP_LEAD" | "RESUME_LEAD">(null);

    const load = useCallback(async () => {
        setLoading(true);
        const res = await outreachCall({ action: "GET_LEAD", customer_id: customerId });
        setLoading(false);
        if (!res.ok) return setFail(res);
        setFail(null);
        setLead(res.lead);
    }, [customerId]);

    useEffect(() => {
        load();
    }, [load]);

    const notIn = lead?.status_group === "NOT_IN_SEQUENCE";
    const stopped = !!lead?.outreach_stopped;

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{lead?.customer_name || "Lead"}</DialogTitle>
                    <DialogDescription>
                        {lead ? [lead.email, lead.phone_e164, lead.eworks_customer_id ? `eWorks #${lead.eworks_customer_id}` : null].filter(Boolean).join(" · ") : ""}
                    </DialogDescription>
                </DialogHeader>

                {loading ? (
                    <div className="space-y-2"><Skeleton className="h-10" /><Skeleton className="h-40" /></div>
                ) : fail ? (
                    <div className="space-y-2">
                        <Banner>{isAccessDenied(fail) ? denyMsg(fail) : fail.message}</Banner>
                        {!isAccessDenied(fail) && <Btn onClick={load}>Retry</Btn>}
                    </div>
                ) : lead ? (
                    <div className="space-y-5 text-sm text-slate-800">
                        <div className="flex flex-wrap items-center gap-2">
                            <Chip tone={notIn ? "slate" : "blue"} title={statusTexts?.[lead.status_group] || lead.status_text}>{lead.status_group}</Chip>
                            {stopped && <Chip tone="red">Stopped</Chip>}
                            {lead.held_reason && lead.held_reason !== "STOPPED" && <Chip tone="amber" title={lead.held_text}>{lead.held_reason}</Chip>}
                            <div className="ml-auto flex gap-2">
                                {stopped ? (
                                    <Btn kind="success" onClick={() => setAction("RESUME_LEAD")}>Resume outreach</Btn>
                                ) : (
                                    <Btn kind="danger" onClick={() => setAction("STOP_LEAD")}>Stop outreach</Btn>
                                )}
                            </div>
                        </div>
                        {lead.status_text && <p className="text-xs text-slate-500">{lead.status_text}</p>}
                        {lead.held_text && <Banner tone="amber">{lead.held_text}</Banner>}

                        {notIn ? (
                            <Banner tone="blue">
                                <strong>Not in any outreach sequence.</strong>
                                {lead.decision?.action ? ` Decision: ${lead.decision.action}.` : ""} {lead.why?.summary || (typeof lead.why === "string" ? lead.why : "")}
                            </Banner>
                        ) : (
                            <>
                                {lead.sequence_id && <div className="text-xs text-slate-500">Sequence <code>{lead.sequence_id}</code></div>}

                                <section>
                                    <h4 className="text-[10px] font-bold uppercase text-slate-500 mb-2">Step plan</h4>
                                    <div className="flex flex-wrap gap-2">
                                        {(lead.plan || []).map((p: any, i: number) => (
                                            <Chip key={i} tone={PLAN_TONE[p.state || p.status] || "slate"}>
                                                Step {p.step} · {p.channel} {p.day_label ? `· ${p.day_label}` : ""} · {p.state || p.status}
                                            </Chip>
                                        ))}
                                        {(lead.plan || []).length === 0 && <span className="text-xs text-slate-400">No plan.</span>}
                                    </div>
                                    {lead.instantly_lead_id && (
                                        <p className="text-[11px] text-slate-500 mt-2">
                                            Instantly campaign {lead.current_step?.instantly_campaign_id || "—"} · lead <code>{lead.instantly_lead_id}</code>
                                        </p>
                                    )}
                                </section>

                                <section>
                                    <h4 className="text-[10px] font-bold uppercase text-slate-500 mb-2">Timeline (newest first)</h4>
                                    <ul className="space-y-1.5">
                                        {(lead.timeline || []).map((t: any, i: number) => (
                                            <li key={i} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs">
                                                <span className="font-bold">{t.status || t.event}</span> · {t.channel} {t.step ? `step ${t.step}` : ""}
                                                <span className="text-slate-400"> · {fmtDate(t.at)}</span>
                                                {t.detail && <div className="text-slate-500">{typeof t.detail === "string" ? t.detail : JSON.stringify(t.detail)}</div>}
                                            </li>
                                        ))}
                                        {(lead.timeline || []).length === 0 && <li className="text-xs text-slate-400">Nothing yet.</li>}
                                    </ul>
                                </section>

                                <section>
                                    <h4 className="text-[10px] font-bold uppercase text-slate-500 mb-2">WhatsApp sent</h4>
                                    <ul className="space-y-1.5">
                                        {(lead.whatsapp_messages || []).map((m: any, i: number) => (
                                            <li key={i} className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs whitespace-pre-wrap break-words">
                                                {m.text || m.body_text || m.body}
                                                <div className="text-[10px] text-slate-400 mt-1">{m.status} · {fmtDate(m.at || m.sent_at)}</div>
                                            </li>
                                        ))}
                                        {(lead.whatsapp_messages || []).length === 0 && <li className="text-xs text-slate-400">None.</li>}
                                    </ul>
                                </section>
                            </>
                        )}

                        <section>
                            <h4 className="text-[10px] font-bold uppercase text-slate-500 mb-2">Why this lead is here</h4>
                            {lead.why?.summary && <p className="mb-2 text-xs text-slate-700">{lead.why.summary}</p>}
                            <div className="rounded-xl border border-slate-200 bg-white p-3"><WhyDetails why={lead.why} customerId={customerId} /></div>
                            {(lead.decision_log || []).length > 0 && (
                                <details className="mt-2">
                                    <summary className="text-xs font-bold cursor-pointer">History of decisions ({lead.decision_log.length})</summary>
                                    <ul className="mt-1 space-y-1">
                                        {lead.decision_log.map((d: any, i: number) => (
                                            <li key={i} className="text-xs text-slate-600">
                                                {fmtDate(d.logged_at)} · {d.rule_name} (v{d.rule_version}) → {d.action}
                                            </li>
                                        ))}
                                    </ul>
                                </details>
                            )}
                        </section>

                        <section className="space-y-2">
                            <div className="flex flex-wrap gap-1.5">
                                {lead.flags?.opted_out && <Chip tone="red">Opted out</Chip>}
                                {lead.flags?.suppressed && <Chip tone="red">Suppressed</Chip>}
                                {lead.flags?.email_unsubscribed && <Chip tone="amber">Email unsubscribed</Chip>}
                                {lead.human_handoff && <Chip tone="red">Staff handling</Chip>}
                            </div>
                            {(lead.control_history || []).length > 0 && (
                                <div>
                                    <h4 className="text-[10px] font-bold uppercase text-slate-500 mb-1">Stop / resume history</h4>
                                    <ul className="space-y-1">
                                        {lead.control_history.map((c: any, i: number) => (
                                            <li key={i} className="text-xs text-slate-600">
                                                <strong>{c.action}</strong> by {c.by} · {fmtDate(c.at)}{c.reason ? ` · “${c.reason}”` : ""}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </section>
                    </div>
                ) : null}

                {action && lead && (
                    <LeadActionDialog
                        customerId={customerId}
                        customerName={lead.customer_name}
                        action={action}
                        onClose={() => setAction(null)}
                        onDone={() => {
                            load();
                            onChanged();
                        }}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}
