"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { Banner, Btn, Chip, Skeleton, SafeBoundary, inputCls } from "@/components/outreach/ui";
import { WhyCell } from "@/components/outreach/why-card";
import { Contactability } from "@/components/dashboard/contactability";
import { LeadDrawer } from "@/components/outreach/lead-drawer";
import { LeadActionDialog, SequenceSwitchDialog } from "@/components/outreach/lead-actions";
import { StepEditor } from "@/components/outreach/step-editor";
import { ApiFail, fmtDate, isAccessDenied, denyMsg, outreachCall, readableSequence } from "@/lib/outreach-api";

const STATUS_LABEL: Record<string, string> = {
    QUEUED: "Queued", WAITING: "Waiting", SENDING: "Sending", IN_EMAIL_CAMPAIGN: "In email campaign",
    MOVING_TO_NEXT_STEP: "Moving to next step", COMPLETED: "Completed", STOPPED_BY_SYSTEM: "Stopped by system", OTHER: "Other",
};
const HELD_LABEL: Record<string, string> = {
    STOPPED: "Stopped", HUMAN_HANDOFF: "Staff handling", OPTED_OUT: "Opted out", SUPPRESSED: "Suppressed",
    DECISION_NOT_READY: "Decision changed", SEQUENCE_PAUSED: "Sequence paused",
};
/** Any value as plain text, so an unexpected object from the API can never break the page. */
const T = (v: any): string => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
/** WhatsApp status can arrive as a JSON string; show it as a short sentence instead of raw JSON. */
function waText(v: any): string {
    let o = v;
    if (typeof v === "string" && v.trim().startsWith("{")) {
        try { o = JSON.parse(v); } catch { return v; }
    }
    if (o && typeof o === "object") {
        const parts = [o.step != null ? `step ${T(o.step)}` : "", T(o.status).toLowerCase(), o.sent_at ? fmtDate(o.sent_at) : ""].filter(Boolean);
        return parts.length ? parts.join(", ") : T(v);
    }
    return T(v);
}
const seqName = (x: any) => readableSequence(T(x));

const STATUS_TONE: Record<string, any> = {
    QUEUED: "slate", WAITING: "amber", SENDING: "blue", IN_EMAIL_CAMPAIGN: "violet", MOVING_TO_NEXT_STEP: "blue", COMPLETED: "green", STOPPED_BY_SYSTEM: "red",
};

export function LeadsScreen() {
    const [overview, setOverview] = useState<any>(null);
    const [fail, setFail] = useState<ApiFail | null>(null);
    const [loading, setLoading] = useState(true);
    const [mode, setMode] = useState<"sequence" | "campaign">("sequence");
    const [showMissing, setShowMissing] = useState(false);
    const [selected, setSelected] = useState<string | null>(null);

    const [statusFilter, setStatusFilter] = useState<string | null>(null);
    const [heldFilter, setHeldFilter] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [debounced, setDebounced] = useState("");
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState<any[]>([]);
    const [meta, setMeta] = useState<{ total: number; pages: number }>({ total: 0, pages: 1 });
    const [tableLoading, setTableLoading] = useState(false);
    const [tableFail, setTableFail] = useState<string | null>(null);

    const [viewLead, setViewLead] = useState<string | null>(null);
    const [leadAction, setLeadAction] = useState<null | { id: string; name?: string; action: "STOP_LEAD" | "RESUME_LEAD" }>(null);
    const [switchDlg, setSwitchDlg] = useState<null | { id: string; pause: boolean }>(null);
    const [templateIds, setTemplateIds] = useState<Record<string, string>>({});
    const [editId, setEditId] = useState<string | null>(null);

    const loadOverview = useCallback(async () => {
        const res = await outreachCall({ action: "SEQUENCE_OVERVIEW" });
        setLoading(false);
        if (!res.ok) return setFail(res);
        setFail(null);
        setOverview(res);
        setSelected((cur) => cur ?? res.sequences?.find((s: any) => s.total_leads > 0)?.sequence_id ?? res.sequences?.[0]?.sequence_id ?? null);
    }, []);

    useEffect(() => {
        loadOverview();
        outreachCall({ action: "LIST" }).then((r) => {
            if (!r.ok) return;
            const m: Record<string, string> = {};
            (r.sequences || []).forEach((s: any) => (s.steps || []).forEach((st: any) => (m[`${s.sequence_id}#${st.step}`] = st.id)));
            setTemplateIds(m);
        });
    }, [loadOverview]);

    useEffect(() => {
        const t = setTimeout(() => setDebounced(search.trim()), 350);
        return () => clearTimeout(t);
    }, [search]);

    const loadLeads = useCallback(async () => {
        if (!selected) return;
        setTableLoading(true);
        setTableFail(null);
        const res = await outreachCall({
            action: "LIST_LEADS",
            ...(mode === "sequence" ? { sequence_id: selected } : { campaign_id: selected }),
            ...(statusFilter ? { status_group: statusFilter } : {}),
            ...(heldFilter ? { held: heldFilter } : {}),
            ...(debounced ? { search: debounced } : {}),
            page,
            page_size: 50,
        });
        setTableLoading(false);
        if (!res.ok) return setTableFail(isAccessDenied(res) ? denyMsg(res) : res.message);
        setRows(res.leads || []);
        setMeta({ total: res.total ?? 0, pages: res.pages ?? 1 });
    }, [selected, mode, statusFilter, heldFilter, debounced, page]);

    useEffect(() => {
        loadLeads();
    }, [loadLeads]);

    useEffect(() => setPage(1), [selected, mode, statusFilter, heldFilter, debounced]);

    const refreshAll = () => {
        loadOverview();
        loadLeads();
    };

    const seq = useMemo(() => (mode === "sequence" ? overview?.sequences?.find((s: any) => s.sequence_id === selected) : null), [overview, mode, selected]);
    const campaign = useMemo(() => (mode === "campaign" ? overview?.campaigns?.find((c: any) => c.instantly_campaign_id === selected) : null), [overview, mode, selected]);
    const statusTexts = overview?.status_groups || {};
    const heldTexts = overview?.held_reasons || {};

    const switchMode = (m: "sequence" | "campaign") => {
        setMode(m);
        setStatusFilter(null);
        setHeldFilter(null);
        setSelected(
            m === "sequence"
                ? overview?.sequences?.find((s: any) => s.total_leads > 0)?.sequence_id ?? overview?.sequences?.[0]?.sequence_id ?? null
                : overview?.campaigns?.[0]?.instantly_campaign_id ?? null
        );
    };

    if (loading)
        return <div className="space-y-3"><Skeleton className="h-12" /><Skeleton className="h-64" /></div>;
    if (fail)
        return (
            <div className="space-y-2">
                <Banner>{isAccessDenied(fail) ? denyMsg(fail) : fail.error_code === "CONTROLS_NOT_INSTALLED" ? "Outreach controls are not installed yet (database migration pending)." : fail.message}</Banner>
                {!isAccessDenied(fail) && <Btn onClick={() => { setLoading(true); loadOverview(); }}>Retry</Btn>}
            </div>
        );

    const sequences: any[] = overview?.sequences || [];
    const campaigns: any[] = overview?.campaigns || [];

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                <Chip tone={!showMissing && mode === "sequence" ? "violet" : "slate"} active={!showMissing && mode === "sequence"} onClick={() => { setShowMissing(false); switchMode("sequence"); }}>By sequence</Chip>
                <Chip tone={!showMissing && mode === "campaign" ? "violet" : "slate"} active={!showMissing && mode === "campaign"} onClick={() => { setShowMissing(false); switchMode("campaign"); }}>By Instantly campaign</Chip>
                <Chip tone={showMissing ? "violet" : "slate"} active={showMissing} onClick={() => setShowMissing(true)}>Not contactable (Missing Info)</Chip>
                <Btn className="ml-auto" onClick={refreshAll}><RefreshCw className="h-3.5 w-3.5" />Refresh</Btn>
            </div>

            {showMissing ? <Contactability readOnlyMissing /> : (
            <>
            <div className="flex flex-wrap gap-2">
                {mode === "sequence"
                    ? sequences.map((s) => {
                          const idle = !s.run_by_dispatcher && s.total_leads === 0;
                          return (
                              <button
                                  key={s.sequence_id}
                                  type="button"
                                  onClick={() => { setSelected(s.sequence_id); setStatusFilter(null); setHeldFilter(null); }}
                                  title={idle ? "Not run by the outreach workflows yet" : undefined}
                                  className={`rounded-xl border px-3 py-2 text-left text-xs ${
                                      selected === s.sequence_id ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                                  } ${idle ? "opacity-50" : ""}`}
                              >
                                  <div className="font-bold">{readableSequence(s.sequence_id)}</div>
                                  <div className="opacity-80">{s.total_leads} leads {s.paused && <span className="ml-1 rounded bg-amber-400 px-1 font-bold text-amber-950">Paused</span>}</div>
                                  {idle && <div className="text-[10px]">Not run by the outreach workflows yet</div>}
                              </button>
                          );
                      })
                    : campaigns.map((c) => (
                          <button
                              key={c.instantly_campaign_id}
                              title={`Instantly campaign ${T(c.instantly_campaign_id)}`}
                              type="button"
                              onClick={() => { setSelected(c.instantly_campaign_id); setStatusFilter(null); setHeldFilter(null); }}
                              className={`rounded-xl border px-3 py-2 text-left text-xs ${
                                  selected === c.instantly_campaign_id ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                              }`}
                          >
                              <div className="font-bold">{(c.sequences || []).map(seqName).join(" and ") || `Campaign ${T(c.instantly_campaign_id).slice(0, 8)}`}</div>
                              <div className="opacity-80">{c.total_leads} leads</div>
                              {c.shared && <div className="text-[10px]">One campaign shared by both sequences</div>}
                          </button>
                      ))}
                {(mode === "sequence" ? sequences : campaigns).length === 0 && <p className="text-sm text-slate-500">Nothing to show.</p>}
            </div>

            {mode === "campaign" && campaign && (
                <Banner tone="blue">
                    This tab lists every lead of {(campaign.sequences || []).map(seqName).join(" and ")}, at any step, including WhatsApp steps and leads not started yet. To see only the leads in Instantly right now, click “In email campaign”.
                </Banner>
            )}

            {seq && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <div className="font-extrabold text-slate-900">{readableSequence(seq.sequence_id)}</div>
                            <div className="text-[11px] text-slate-500">
                                {seq.total_leads} leads · {seq.active_leads} active · Templates: WhatsApp {seq.templates?.whatsapp?.approved ?? 0}/{seq.templates?.whatsapp?.steps ?? 0} approved, email {seq.templates?.email?.approved ?? 0}/{seq.templates?.email?.steps ?? 0}
                            </div>
                        </div>
                        <label className="flex items-center gap-2 text-xs font-bold text-slate-800" title={seq.can_pause ? "" : "This sequence has no definition and cannot be paused"}>
                            <input
                                type="checkbox"
                                className="h-4 w-4"
                                disabled={!seq.can_pause}
                                checked={!seq.paused}
                                onChange={() => setSwitchDlg({ id: seq.sequence_id, pause: !seq.paused })}
                            />
                            {seq.paused ? "Paused (switch on)" : "Running (pause)"}
                        </label>
                    </div>
                    {seq.paused && (
                        <Banner tone="amber">Paused{seq.paused_by ? ` by ${seq.paused_by}` : ""}{seq.paused_at ? ` on ${fmtDate(seq.paused_at)}` : ""}{seq.pause_reason ? `: ${seq.pause_reason}` : ""}</Banner>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                        {Object.entries(seq.by_status || {}).filter(([k, v]) => k !== "OTHER" || Number(v) > 0).map(([k, v]) => (
                            <Chip key={k} tone={STATUS_TONE[k] || "slate"} active={statusFilter === k} title={statusTexts[k]} onClick={() => setStatusFilter(statusFilter === k ? null : k)}>
                                {STATUS_LABEL[k] || k}: {String(v)}
                            </Chip>
                        ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase text-slate-400">Held (skipped by workflows)</span>
                        {Object.entries(seq.held || {}).map(([k, v]) => (
                            <Chip key={k} tone={k === "STOPPED" ? "red" : "amber"} active={heldFilter === k} title={heldTexts[k]} onClick={() => setHeldFilter(heldFilter === k ? null : k)}>
                                {HELD_LABEL[k] || k}: {String(v)}
                            </Chip>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-700">
                        {(seq.steps || []).map((st: any, i: number) => {
                            const id = templateIds[`${seq.sequence_id}#${st.step}`];
                            return (
                                <React.Fragment key={st.step}>
                                    {i > 0 && <span className="text-slate-400">→</span>}
                                    <button
                                        type="button"
                                        disabled={!id}
                                        onClick={() => id && setEditId(id)}
                                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-semibold hover:bg-slate-100 disabled:opacity-60"
                                        title={id ? "Open this message" : undefined}
                                    >
                                        Step {st.step} {st.channel === "whatsapp" ? "WhatsApp" : "Email"}, {st.day_label}
                                    </button>
                                </React.Fragment>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Leads table */}
            {selected && (
                <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
                        <div className="relative w-72">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                            <input className={`${inputCls} pl-8`} placeholder="Search name, email, phone or eWorks id" value={search} onChange={(e) => setSearch(e.target.value)} />
                        </div>
                        {(statusFilter || heldFilter) && (
                            <Btn small onClick={() => { setStatusFilter(null); setHeldFilter(null); }}>Clear filters</Btn>
                        )}
                        <span className="ml-auto text-xs text-slate-500">{meta.total} leads</span>
                    </div>
                    {tableFail ? (
                        <div className="p-4 space-y-2"><Banner>{tableFail}</Banner><Btn onClick={loadLeads}>Retry</Btn></div>
                    ) : (
                        <SafeBoundary resetKey={`${mode}-${selected}-${page}-${rows.length}`}>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide">
                                    <tr>
                                        {["Customer", "Step", "Status", "Last message", "Next due", "Why here", ""].map((h) => (
                                            <th key={h} className="px-3 py-2.5 font-bold">{h}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {tableLoading && rows.length === 0 && (
                                        <tr><td colSpan={7} className="p-4"><Skeleton className="h-16" /></td></tr>
                                    )}
                                    {!tableLoading && rows.length === 0 && (
                                        <tr><td colSpan={7} className="p-8 text-center text-slate-400">No leads match.</td></tr>
                                    )}
                                    {rows.map((l, idx) => (
                                        <tr key={`${l.customer_id}-${l.sequence_id}-${idx}`} className="hover:bg-slate-50">
                                            <td className="px-3 py-2.5">
                                                <div className="font-bold text-slate-900">{T(l.customer_name) || "—"}</div>
                                                <div className="text-slate-500">{T(l.email)}</div>
                                                <div className="text-slate-500">{T(l.phone_e164)}{l.eworks_customer_id ? ` · #${T(l.eworks_customer_id)}` : ""}</div>
                                            </td>
                                            <td className="px-3 py-2.5 whitespace-nowrap">
                                                {l.started ? `${T(l.step)} of ${T(l.of_steps)} · ${l.channel === "whatsapp" ? "WhatsApp" : "Email"}` : "Not started"}
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <div className="flex flex-col items-start gap-1">
                                                    <Chip tone={STATUS_TONE[l.status_group] || "slate"} title={l.status_text}>{STATUS_LABEL[l.status_group] || T(l.status_group)}</Chip>
                                                    {l.held_reason && <Chip tone={l.held_reason === "STOPPED" ? "red" : "amber"} title={l.held_text}>{HELD_LABEL[l.held_reason] || T(l.held_reason)}</Chip>}
                                                </div>
                                            </td>
                                            <td className="px-3 py-2.5 max-w-[260px] whitespace-normal break-words">
                                                {l.last_event ? `${l.last_event.channel === "whatsapp" ? "WhatsApp" : "Email"} step ${T(l.last_event.step)} ${T(l.last_event.status).toLowerCase()}, ${fmtDate(l.last_event.at)}` : "—"}
                                                {l.whatsapp_status && <div className="text-slate-400">WhatsApp: {waText(l.whatsapp_status)}</div>}
                                            </td>
                                            <td className="px-3 py-2.5 whitespace-nowrap">
                                                {l.next_due_at ? fmtDate(l.next_due_at) : "—"}
                                                {l.next_step && <div className="text-slate-400">Step {T(l.next_step.step)} · {T(l.next_step.day_label)}</div>}
                                            </td>
                                            <td className="px-3 py-2.5 max-w-[260px] whitespace-normal break-words">
                                                <WhyCell why={l.why} customerId={l.customer_id} />
                                            </td>
                                            <td className="px-3 py-2.5 whitespace-nowrap">
                                                <div className="flex gap-1.5">
                                                    <Btn small onClick={() => setViewLead(l.customer_id)}>View</Btn>
                                                    {l.outreach_stopped ? (
                                                        <Btn small kind="success" onClick={() => setLeadAction({ id: l.customer_id, name: l.customer_name, action: "RESUME_LEAD" })}>Resume</Btn>
                                                    ) : (
                                                        <Btn small kind="danger" onClick={() => setLeadAction({ id: l.customer_id, name: l.customer_name, action: "STOP_LEAD" })}>Stop</Btn>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        </SafeBoundary>
                    )}
                    {meta.pages > 1 && (
                        <div className="flex items-center justify-between border-t border-slate-100 p-3 text-xs">
                            <span className="text-slate-500">Page {page} of {meta.pages}</span>
                            <div className="flex gap-2">
                                <Btn small disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Btn>
                                <Btn small disabled={page >= meta.pages} onClick={() => setPage((p) => p + 1)}>Next</Btn>
                            </div>
                        </div>
                    )}
                </div>
            )}
            </>
            )}

            {viewLead && <LeadDrawer customerId={viewLead} statusTexts={statusTexts} onClose={() => setViewLead(null)} onChanged={refreshAll} />}
            {leadAction && (
                <LeadActionDialog customerId={leadAction.id} customerName={leadAction.name} action={leadAction.action} onClose={() => setLeadAction(null)} onDone={refreshAll} />
            )}
            {switchDlg && <SequenceSwitchDialog sequenceId={switchDlg.id} pause={switchDlg.pause} onClose={() => setSwitchDlg(null)} onDone={refreshAll} />}
            {editId && <StepEditor id={editId} onClose={() => setEditId(null)} onChanged={() => outreachCall({ action: "SEQUENCE_OVERVIEW" }).then((r) => r.ok && setOverview(r))} />}
        </div>
    );
}
