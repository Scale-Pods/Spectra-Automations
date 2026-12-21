"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Banner, Btn, Skeleton, inputCls } from "@/components/outreach/ui";
import { isAccessDenied, outreachCall } from "@/lib/outreach-api";

/** Section 2.4: dry run first, then "Push live" behind a typed confirmation. */
export function PushDialog({ campaignId, onClose, onPushed }: { campaignId: string; onClose: () => void; onPushed: () => void }) {
    const [loading, setLoading] = useState(true);
    const [dry, setDry] = useState<any>(null);
    const [error, setError] = useState<{ message: string; code?: string; report?: any } | null>(null);
    const [applyDelays, setApplyDelays] = useState(false);
    const [typed, setTyped] = useState("");
    const [pushing, setPushing] = useState(false);
    const [done, setDone] = useState<any>(null);

    const runDry = useCallback(async () => {
        setLoading(true);
        setError(null);
        const res = await outreachCall({ action: "PUSH_CAMPAIGN", campaign_id: campaignId });
        setLoading(false);
        if (!res.ok) {
            setDry(null);
            setError({
                code: res.error_code,
                message:
                    res.error_code === "PUSH_NOT_CONFIGURED"
                        ? "Pushing isn't set up yet."
                        : isAccessDenied(res)
                          ? "You don't have access to edit outreach messages."
                          : res.message,
                report: (res as any).copy_push,
            });
            return;
        }
        setDry(res);
    }, [campaignId]);

    useEffect(() => {
        runDry();
    }, [runDry]);

    const pushLive = async () => {
        setPushing(true);
        setError(null);
        const res = await outreachCall({
            action: "PUSH_CAMPAIGN",
            campaign_id: campaignId,
            dry_run: false,
            confirm_campaign_id: campaignId,
            apply_delays: applyDelays,
        });
        setPushing(false);
        if (!res.ok) {
            setError({ message: res.message, code: res.error_code, report: (res as any).copy_push });
            return;
        }
        setDone(res);
        onPushed();
    };

    const blocked = error?.code === "PUSH_NOT_CONFIGURED" || error?.code === "NO_APPROVED_ROWS";
    const canPush = !!dry && (dry.approved_steps || []).length > 0 && typed.trim() === campaignId && !pushing && !done;

    return (
        <Dialog open onOpenChange={(o) => !o && !pushing && onClose()}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Push to Instantly</DialogTitle>
                    <DialogDescription>
                        This replaces the copy of a running campaign for every lead in it. Campaign <code className="text-[11px]">{campaignId}</code>
                    </DialogDescription>
                </DialogHeader>

                {loading ? (
                    <div className="space-y-2"><Skeleton className="h-8" /><Skeleton className="h-32" /></div>
                ) : (
                    <div className="space-y-3">
                        {done && <Banner tone="green">Pushed. Instantly now has the approved copy.</Banner>}
                        {error && (
                            <Banner>
                                <div className="font-bold">{error.message}</div>
                                {error.report && <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-[11px]">{JSON.stringify(error.report, null, 2)}</pre>}
                            </Banner>
                        )}
                        {dry && (
                            <>
                                <div className="text-sm text-slate-800">
                                    <div><strong>Will be pushed:</strong> {(dry.approved_steps || []).length ? `step ${dry.approved_steps.join(", ")}` : "nothing (no approved steps)"}</div>
                                    <div><strong>Stay as they are (drafts):</strong> {(dry.draft_steps || []).length ? `step ${dry.draft_steps.join(", ")}` : "none"}</div>
                                    {dry.note && <div className="text-xs text-slate-500 mt-1">{dry.note}</div>}
                                </div>
                                <div>
                                    <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Dry run report (nothing changed yet)</div>
                                    <CopyPushReport report={dry.copy_push} />
                                </div>
                                {!done && (
                                    <>
                                        <label className="flex items-center gap-2 text-xs text-slate-700">
                                            <input type="checkbox" checked={applyDelays} onChange={(e) => setApplyDelays(e.target.checked)} />
                                            Also update the wait days in Instantly
                                        </label>
                                        <div>
                                            <div className="text-xs text-slate-700 mb-1">To push live, type the campaign id to confirm:</div>
                                            <input className={`${inputCls} font-mono text-xs`} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={campaignId} />
                                        </div>
                                    </>
                                )}
                            </>
                        )}
                        <div className="flex justify-end gap-2">
                            <Btn onClick={onClose} disabled={pushing}>{done ? "Close" : "Cancel"}</Btn>
                            {!done && (
                                <>
                                    <Btn onClick={runDry} disabled={pushing}>Re-run dry run</Btn>
                                    <Btn kind="danger" busy={pushing} disabled={!canPush || blocked} onClick={pushLive}>Push live</Btn>
                                </>
                            )}
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}

function CopyPushReport({ report }: { report: any }) {
    if (!report) return <p className="text-xs text-slate-400">No report returned.</p>;
    // Show per-step before/after when the report has a recognisable list; otherwise raw JSON.
    const list: any[] | null = Array.isArray(report) ? report : Array.isArray(report.steps) ? report.steps : Array.isArray(report.changes) ? report.changes : null;
    if (list && list.length && list.every((x) => x && typeof x === "object")) {
        return (
            <div className="space-y-2">
                {list.map((s, i) => (
                    <div key={i} className="rounded-lg border border-slate-200 p-2 text-xs">
                        <div className="font-bold mb-1">Step {s.step ?? i + 1}</div>
                        <div className="grid grid-cols-2 gap-2">
                            <div className="rounded bg-rose-50 p-2 whitespace-pre-wrap break-words"><div className="text-[10px] font-bold text-rose-700">Before</div>{typeof s.before === "string" ? s.before : JSON.stringify(s.before ?? s.current ?? "", null, 1)}</div>
                            <div className="rounded bg-emerald-50 p-2 whitespace-pre-wrap break-words"><div className="text-[10px] font-bold text-emerald-700">After</div>{typeof s.after === "string" ? s.after : JSON.stringify(s.after ?? s.new ?? s.proposed ?? "", null, 1)}</div>
                        </div>
                    </div>
                ))}
            </div>
        );
    }
    return <pre className="max-h-64 overflow-auto rounded-lg bg-slate-50 p-2 text-[11px] whitespace-pre-wrap">{JSON.stringify(report, null, 2)}</pre>;
}
