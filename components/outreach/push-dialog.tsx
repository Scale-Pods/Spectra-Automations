"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Banner, Btn, Skeleton, inputCls } from "@/components/outreach/ui";
import { denyMsg, isAccessDenied, outreachCall } from "@/lib/outreach-api";

/** The word staff type (or copy and paste) to confirm. The campaign id is still sent to the server behind the scenes. */
const CONFIRM_WORD = "UPDATE";

/** Section 2.4: dry run first, then "Push live" behind a typed confirmation. */
export function PushDialog({ campaignId, onClose, onPushed }: { campaignId: string; onClose: () => void; onPushed: () => void }) {
    const [loading, setLoading] = useState(true);
    const [dry, setDry] = useState<any>(null);
    const [error, setError] = useState<{ message: string; code?: string; report?: any } | null>(null);
    const [applyDelays, setApplyDelays] = useState(false);
    const [typed, setTyped] = useState("");
    const [wordCopied, setWordCopied] = useState(false);
    const [showTech, setShowTech] = useState(false);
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
                          ? denyMsg(res)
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
    const canPush = !!dry && (dry.approved_steps || []).length > 0 && typed.trim().toUpperCase() === CONFIRM_WORD && !pushing && !done;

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
                                {Array.isArray(dry.copy_push?.warnings) && dry.copy_push.warnings.length > 0 && (
                                    <Banner tone="amber">
                                        <div className="font-bold mb-1">Please check before pushing</div>
                                        <ul className="list-disc pl-4 space-y-1 text-xs">
                                            {dry.copy_push.warnings.map((w: string, i: number) => (
                                                <li key={i}>{friendlyWarning(w)}</li>
                                            ))}
                                        </ul>
                                    </Banner>
                                )}
                                <div>
                                    <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">What will change (nothing has changed yet)</div>
                                    <CopyPushReport report={dry.copy_push} />
                                    <button type="button" onClick={() => setShowTech((v) => !v)} className="mt-2 text-[11px] font-semibold text-slate-500 underline">
                                        {showTech ? "Hide technical details" : "Show technical details"}
                                    </button>
                                    {showTech && <pre className="mt-1 max-h-64 overflow-auto rounded-lg bg-slate-50 p-2 text-[11px] text-slate-800 whitespace-pre-wrap">{JSON.stringify(dry.copy_push, null, 2)}</pre>}
                                </div>
                                {!done && (
                                    <>
                                        <label className="flex items-center gap-2 text-xs text-slate-700">
                                            <input type="checkbox" checked={applyDelays} onChange={(e) => setApplyDelays(e.target.checked)} />
                                            Also update the wait days in Instantly
                                        </label>
                                        <div>
                                            <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-slate-700">
                                                <span>To push live, type</span>
                                                <code className="rounded bg-slate-900 px-2 py-0.5 text-[12px] font-bold tracking-wider text-white">{CONFIRM_WORD}</code>
                                                <span>below, or</span>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        navigator.clipboard?.writeText(CONFIRM_WORD).catch(() => {});
                                                        setWordCopied(true);
                                                        setTimeout(() => setWordCopied(false), 2000);
                                                    }}
                                                    className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                                                >
                                                    {wordCopied ? "Copied ✓ now paste it" : "Copy it"}
                                                </button>
                                            </div>
                                            <input className={`${inputCls} text-sm`} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={`Type ${CONFIRM_WORD} to confirm`} autoComplete="off" />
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

/** Turns the workflow's warning codes into plain sentences. Unknown ones are shown as they come. */
function friendlyWarning(w: string): string {
    const m = String(w).match(/^([A-Z_]+):\s*(.*)$/s);
    if (m?.[1] === "CAMPAIGN_COMPLETED")
        return "This Instantly campaign is marked Completed. The new copy will be saved, but check its schedule and end date before expecting new leads to get emails.";
    return m ? m[2] || m[1] : String(w);
}

function CopyPushReport({ report }: { report: any }) {
    if (!report) return <p className="text-xs text-slate-400">No report returned.</p>;
    // Show per-step before/after when the report has a recognisable list; otherwise raw JSON.
    const list: any[] | null = Array.isArray(report) ? report : Array.isArray(report.steps) ? report.steps : Array.isArray(report.changes) ? report.changes : Array.isArray(report.diff) ? report.diff : null;
    const hasBeforeAfter = (x: any) => x && typeof x === "object" && ["before", "after", "current", "new", "proposed"].some((k) => k in x);
    if (list && list.length && list.every(hasBeforeAfter)) {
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
