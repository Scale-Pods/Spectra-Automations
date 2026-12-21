"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Search, RefreshCw, Upload } from "lucide-react";
import { Banner, Btn, Chip, Skeleton, inputCls } from "@/components/outreach/ui";
import { StepEditor } from "@/components/outreach/step-editor";
import { PushDialog } from "@/components/outreach/push-dialog";
import { ApiFail, fmtDate, isAccessDenied, outreachCall, readableSequence } from "@/lib/outreach-api";

export function MessagesScreen() {
    const [channel, setChannel] = useState<"whatsapp" | "email">("whatsapp");
    const [search, setSearch] = useState("");
    const [sequences, setSequences] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [fail, setFail] = useState<ApiFail | null>(null);
    const [editId, setEditId] = useState<string | null>(null);
    const [pushCampaign, setPushCampaign] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        const res = await outreachCall({ action: "LIST", channel });
        setLoading(false);
        if (!res.ok) {
            setFail(res);
            return;
        }
        setFail(null);
        setSequences(res.sequences || []);
    }, [channel]);

    useEffect(() => {
        load();
    }, [load]);

    const shown = useMemo(() => {
        const q = search.trim().toLowerCase();
        return sequences.filter((s) => !q || s.sequence_id.toLowerCase().includes(q) || readableSequence(s.sequence_id).toLowerCase().includes(q));
    }, [sequences, search]);

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                <Chip tone={channel === "whatsapp" ? "green" : "slate"} active={channel === "whatsapp"} onClick={() => setChannel("whatsapp")}>WhatsApp</Chip>
                <Chip tone={channel === "email" ? "blue" : "slate"} active={channel === "email"} onClick={() => setChannel("email")}>Email</Chip>
                <div className="relative ml-auto w-64">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                    <input className={`${inputCls} pl-8`} placeholder="Search sequence…" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <Btn onClick={load} disabled={loading}><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />Refresh</Btn>
            </div>

            {fail ? (
                <div className="space-y-2">
                    <Banner>{isAccessDenied(fail) ? "You don't have access to edit outreach messages." : fail.message}</Banner>
                    {!isAccessDenied(fail) && <Btn onClick={load}>Retry</Btn>}
                </div>
            ) : loading ? (
                <div className="space-y-3"><Skeleton className="h-40" /><Skeleton className="h-40" /></div>
            ) : shown.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">No sequences match.</p>
            ) : (
                <div className="space-y-4">
                    {shown.map((s) => (
                        <div key={s.sequence_id} className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                                <div>
                                    <div className="font-extrabold text-slate-900">{readableSequence(s.sequence_id)}</div>
                                    <div className="text-[10px] font-mono text-slate-400">{s.sequence_id}</div>
                                    {s.channel === "email" && s.instantly_campaign_id && (
                                        <div className="text-[10px] font-mono text-slate-400">Instantly: {s.instantly_campaign_id}</div>
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    <Chip tone={s.approved_count === s.step_count ? "green" : "amber"}>{s.approved_count} of {s.step_count} approved</Chip>
                                    {s.channel === "email" && s.instantly_campaign_id && (
                                        <Btn kind="primary" onClick={() => setPushCampaign(s.instantly_campaign_id)}><Upload className="h-3.5 w-3.5" />Push to Instantly</Btn>
                                    )}
                                </div>
                            </div>
                            <ul className="divide-y divide-slate-100">
                                {(s.steps || []).map((st: any) => (
                                    <li key={st.id}>
                                        <button type="button" onClick={() => setEditId(st.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50">
                                            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">{st.step}</span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block text-sm text-slate-800 break-words">{String(st.summary || "").slice(0, 120)}</span>
                                                <span className="block text-[11px] text-slate-400 mt-0.5">
                                                    {st.updated_by ? `Edited by ${st.updated_by}` : "Not edited yet"}
                                                    {st.updated_at ? ` · ${fmtDate(st.updated_at)}` : ""}
                                                </span>
                                                {s.channel === "whatsapp" && !st.is_approved && (
                                                    <span className="block text-[11px] text-amber-700 mt-0.5">Customers due for this step are skipped until it is approved.</span>
                                                )}
                                            </span>
                                            <Chip tone={st.is_approved ? "green" : "slate"}>{st.is_approved ? "Approved" : "Draft"}</Chip>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            )}

            {editId && <StepEditor id={editId} onClose={() => setEditId(null)} onChanged={load} />}
            {pushCampaign && <PushDialog campaignId={pushCampaign} onClose={() => setPushCampaign(null)} onPushed={load} />}
        </div>
    );
}
