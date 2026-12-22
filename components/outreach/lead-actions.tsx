"use client";

import React, { useState } from "react";
import { Banner, Btn, ConfirmDialog, inputCls } from "@/components/outreach/ui";
import { denyMsg, isAccessDenied, outreachCall } from "@/lib/outreach-api";

function failText(res: any): string {
    if (isAccessDenied(res)) return denyMsg(res);
    if (res.error_code === "STATE_CHANGED") return "Someone else just changed this lead. Reload and try again.";
    if (res.error_code === "LEAD_NOT_IN_TEST_LIST") return "While testing, live stop and resume only work on the test lead.";
    if (res.error_code === "CONTROLS_NOT_INSTALLED") return "Outreach controls are not installed yet (database migration pending).";
    if (res.partial) return "Stopped here, but Instantly did not confirm. Try Stop again to retry.";
    return res.message || "Something went wrong.";
}

/** Stop / resume one lead (7.4): reason, dry run, then confirm with confirm_customer_id. */
export function LeadActionDialog({
    customerId,
    customerName,
    action,
    onClose,
    onDone,
}: {
    customerId: string;
    customerName?: string;
    action: "STOP_LEAD" | "RESUME_LEAD";
    onClose: () => void;
    onDone: () => void;
}) {
    const stop = action === "STOP_LEAD";
    const [reason, setReason] = useState("");
    const [dry, setDry] = useState<any>(null);
    const [err, setErr] = useState<string | null>(null);
    const [busy, setBusy] = useState<"dry" | "live" | null>(null);
    const [result, setResult] = useState<any>(null);

    const reasonOk = stop ? reason.trim().length >= 3 : true;
    const body = (extra: object) => ({ action, customer_id: customerId, ...(reason.trim() ? { reason: reason.trim() } : {}), ...extra });

    const check = async () => {
        setBusy("dry");
        setErr(null);
        const res = await outreachCall(body({}));
        setBusy(null);
        if (!res.ok) return setErr(failText(res));
        setDry(res);
    };
    const confirm = async () => {
        setBusy("live");
        setErr(null);
        const res = await outreachCall(body({ dry_run: false, confirm_customer_id: customerId }));
        setBusy(null);
        if (!res.ok) {
            setErr(failText(res));
            if ((res as any).partial) onDone();
            return;
        }
        setResult(res);
        onDone();
    };

    return (
        <ConfirmDialog
            open
            title={`${stop ? "Stop" : "Resume"} outreach${customerName ? ` for ${customerName}` : ""}`}
            body={
                stop
                    ? "WhatsApp and email outreach stop for this lead. Replies from the customer are still answered as usual."
                    : "Outreach starts again for this lead."
            }
            confirmLabel={result ? "Done" : dry ? (stop ? "Confirm stop" : "Confirm resume") : stop ? "Review & stop" : "Review & resume"}
            danger={stop && !!dry}
            busy={busy !== null}
            confirmDisabled={!reasonOk || (!!dry && dry.live_allowed === false && !result)}
            onConfirm={result ? onClose : dry ? confirm : check}
            onCancel={onClose}
        >
            <div className="space-y-3">
                {!result && (
                    <div>
                        <span className="text-[10px] font-bold uppercase text-slate-500">Reason {stop ? "(required, at least 3 characters)" : "(optional)"}</span>
                        <input
                            className={inputCls}
                            value={reason}
                            maxLength={300}
                            onChange={(e) => {
                                setReason(e.target.value);
                                setDry(null);
                            }}
                            placeholder={stop ? "e.g. Customer asked us to call instead" : ""}
                        />
                    </div>
                )}
                {!dry && !result && <p className="text-[11px] text-slate-500">Nothing changes yet. You will see exactly what will happen, then confirm.</p>}
                {dry && !result && (
                    <div className="space-y-2 text-xs text-slate-700">
                        <Banner tone="blue">{dry.effect}</Banner>
                        {dry.what_happens_next && <p>{dry.what_happens_next}</p>}
                        {dry.would?.instantly_delete && <p className="font-semibold">This lead is also removed from the Instantly campaign.</p>}
                        {dry.live_allowed === false && <Banner tone="amber">Live stop is only on for the test lead while testing.</Banner>}
                    </div>
                )}
                {result && (
                    <Banner tone="green">
                        {result.changed === false ? "Nothing changed: the lead was already in that state." : result.effect}
                    </Banner>
                )}
                {err && <Banner>{err}</Banner>}
            </div>
        </ConfirmDialog>
    );
}

/** Pause or switch on a whole sequence (7.5). */
export function SequenceSwitchDialog({
    sequenceId,
    pause,
    onClose,
    onDone,
}: {
    sequenceId: string;
    pause: boolean;
    onClose: () => void;
    onDone: () => void;
}) {
    const [reason, setReason] = useState("");
    const [dry, setDry] = useState<any>(null);
    const [err, setErr] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<any>(null);

    const reasonOk = !pause || reason.trim().length >= 3;
    const base = { action: "SET_SEQUENCE_PAUSED", sequence_id: sequenceId, paused: pause, ...(reason.trim() ? { reason: reason.trim() } : {}) };
    const fail = (res: any) =>
        res.error_code === "SEQUENCE_DEFINITION_MISSING" ? "This sequence cannot be paused (no definition found)." : failText(res);

    const run = async () => {
        setBusy(true);
        setErr(null);
        if (!dry) {
            const res = await outreachCall(base);
            setBusy(false);
            if (!res.ok) return setErr(fail(res));
            return setDry(res);
        }
        const res = await outreachCall({ ...base, dry_run: false, confirm_sequence_id: sequenceId });
        setBusy(false);
        if (!res.ok) return setErr(fail(res));
        setResult(res);
        onDone();
    };

    const a = (dry || result)?.affected;
    return (
        <ConfirmDialog
            open
            title={pause ? "Pause this sequence?" : "Switch this sequence on?"}
            body={pause ? "No new leads start it and leads in it stop moving. The Instantly campaign itself is not paused." : "Leads carry on from where they were."}
            confirmLabel={result ? "Done" : dry ? (pause ? "Confirm pause" : "Confirm switch on") : pause ? "Review & pause" : "Review & switch on"}
            danger={pause && !!dry}
            busy={busy}
            confirmDisabled={!reasonOk}
            onConfirm={result ? onClose : run}
            onCancel={onClose}
        >
            <div className="space-y-3">
                {!result && (
                    <div>
                        <span className="text-[10px] font-bold uppercase text-slate-500">Reason {pause ? "(required)" : "(optional)"}</span>
                        <input
                            className={inputCls}
                            value={reason}
                            maxLength={300}
                            onChange={(e) => {
                                setReason(e.target.value);
                                setDry(null);
                            }}
                            placeholder={pause ? "e.g. copy review" : ""}
                        />
                    </div>
                )}
                {(dry || result) && (
                    <div className="space-y-2 text-xs text-slate-700">
                        <Banner tone={result ? "green" : "blue"}>{(result || dry).effect}</Banner>
                        {a && (
                            <p>
                                <strong>{a.total_leads} leads:</strong> {a.queued} queued, {a.mid_sequence} in progress, {a.in_email_campaign} in an email step.
                            </p>
                        )}
                    </div>
                )}
                {err && <Banner>{err}</Banner>}
            </div>
        </ConfirmDialog>
    );
}
