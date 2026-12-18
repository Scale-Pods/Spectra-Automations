"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bot, PauseCircle, PlayCircle, Loader2, Hand } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    HandoffState,
    NO_HANDOFF,
    fetchHandoffState,
    formatDubai,
    runHandoffAction,
} from "@/lib/human-handoff";

/** Badge: AI paused (permanent) / AI paused until <Dubai time> / AI active. */
export function HandoffBadge({
    handoff,
    hideWhenActive = false,
    className = "",
}: {
    handoff: HandoffState | null | undefined;
    /** Hide the green "AI active" pill (used in dense lists). */
    hideWhenActive?: boolean;
    className?: string;
}) {
    const h = handoff || NO_HANDOFF;
    let label: string;
    let tone: string;
    let Icon = Bot;

    if (h.active && h.mode === "PERMANENT") {
        label = "AI paused (permanent)";
        tone = "bg-rose-50 text-rose-700 border-rose-200";
        Icon = PauseCircle;
    } else if (h.active && h.mode === "SUSPENDED") {
        label = `AI paused until ${formatDubai(h.until)}`;
        tone = "bg-amber-50 text-amber-800 border-amber-200";
        Icon = PauseCircle;
    } else {
        if (hideWhenActive) return null;
        label = "AI active";
        tone = "bg-emerald-50 text-emerald-700 border-emerald-200";
    }

    return (
        <span
            title={h.active && h.reason ? `Reason: ${h.reason}` : undefined}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${tone} ${className}`}
        >
            <Icon className="h-3 w-3" />
            {label}
        </span>
    );
}

/** Warning line for the quote approval / job authorization screens. */
export function HandoffApprovalNotice({ handoff }: { handoff: HandoffState | null | undefined }) {
    if (!handoff?.active) return null;
    return (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <Hand className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
                <strong>AI is paused for this customer.</strong> Approving here still updates the approval and eWorks,
                but the message to the customer will be held and not sent.
            </span>
        </div>
    );
}

const DURATIONS = [
    { label: "1 day", days: 1 },
    { label: "3 days", days: 3 },
    { label: "7 days", days: 7 },
    { label: "14 days", days: 14 },
    { label: "30 days", days: 30 },
];

/**
 * Badge + Pause / Resume controls for one customer (conversation view).
 * Looks the customer up by id, phone or email; renders nothing if no customer row exists.
 */
export function HandoffControls({
    customerId,
    phone,
    email,
}: {
    customerId?: string | null;
    phone?: string | null;
    email?: string | null;
}) {
    const [resolvedId, setResolvedId] = useState<string | null>(null);
    const [handoff, setHandoff] = useState<HandoffState | null>(null);
    const [loaded, setLoaded] = useState(false);
    const [open, setOpen] = useState(false);
    const [days, setDays] = useState<number>(7);
    const [custom, setCustom] = useState<string>("");
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        const res = await fetchHandoffState({ customer_id: customerId, phone, email });
        if (res) {
            setResolvedId(res.customer_id);
            setHandoff(res.handoff);
        } else {
            setResolvedId(null);
            setHandoff(null);
        }
        setLoaded(true);
    }, [customerId, phone, email]);

    useEffect(() => {
        load();
    }, [load]);

    // Unauthenticated (public share view), or no customer row: show nothing.
    if (!loaded || !resolvedId || !handoff) return null;

    const run = async (action: "SUSPEND" | "PERMANENT" | "RESUME") => {
        setBusy(action);
        setError(null);
        const chosenDays = custom.trim() ? Math.floor(Number(custom)) : days;
        if (action === "SUSPEND" && (!Number.isFinite(chosenDays) || chosenDays < 1 || chosenDays > 365)) {
            setBusy(null);
            setError("Enter a number of days between 1 and 365.");
            return;
        }
        const res = await runHandoffAction({
            customer_id: resolvedId,
            action,
            days: action === "SUSPEND" ? chosenDays : undefined,
            reason: reason.trim() || undefined,
        });
        setBusy(null);
        if (!res.success) {
            setError(res.error || "Something went wrong.");
            return;
        }
        setHandoff(res.handoff || NO_HANDOFF);
        setOpen(false);
        setReason("");
        setCustom("");
    };

    return (
        <>
            <HandoffBadge handoff={handoff} />
            {handoff.active ? (
                <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-[10px] font-bold uppercase border-slate-300 bg-white text-slate-800 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400"
                    disabled={busy !== null}
                    onClick={() => run("RESUME")}
                >
                    {busy === "RESUME" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlayCircle className="h-3.5 w-3.5" />}
                    Resume AI
                </Button>
            ) : (
                <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-[10px] font-bold uppercase border-slate-300 bg-white text-slate-800 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400"
                    onClick={() => {
                        setError(null);
                        setOpen(true);
                    }}
                >
                    <PauseCircle className="h-3.5 w-3.5" />
                    Pause AI
                </Button>
            )}
            {error && !open && <span className="text-[11px] text-rose-600">{error}</span>}

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Pause AI for this customer</DialogTitle>
                        <DialogDescription>
                            While paused, messages are still saved, but the AI replies, creates no tasks or quotes, and
                            nothing automated (including approved quote messages and outreach) is sent to them.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-3">
                        <div>
                            <span className="text-[10px] font-bold uppercase text-[var(--label-tertiary)]">Pause for</span>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                                {DURATIONS.map((d) => (
                                    <Button
                                        key={d.days}
                                        type="button"
                                        size="sm"
                                        variant={!custom.trim() && days === d.days ? "default" : "outline"}
                                        className={!custom.trim() && days === d.days ? "" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400"}
                                        onClick={() => {
                                            setDays(d.days);
                                            setCustom("");
                                        }}
                                    >
                                        {d.label}
                                    </Button>
                                ))}
                                <Input
                                    type="number"
                                    min={1}
                                    max={365}
                                    placeholder="Custom days"
                                    value={custom}
                                    onChange={(e) => setCustom(e.target.value)}
                                    className="h-9 w-32 bg-white text-slate-900 border-slate-300"
                                />
                            </div>
                        </div>
                        <div>
                            <span className="text-[10px] font-bold uppercase text-[var(--label-tertiary)]">Reason (optional)</span>
                            <Input
                                className="mt-1 bg-white text-slate-900 border-slate-300"
                                placeholder="e.g. Handling by phone"
                                value={reason}
                                maxLength={500}
                                onChange={(e) => setReason(e.target.value)}
                            />
                        </div>
                        {error && <p className="text-xs text-rose-600">{error}</p>}
                    </div>

                    <DialogFooter className="gap-2 sm:gap-2">
                        <Button variant="outline" className="border-slate-300 bg-white text-slate-800 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400" disabled={busy !== null} onClick={() => run("PERMANENT")}>
                            {busy === "PERMANENT" && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
                            Pause permanently
                        </Button>
                        <Button disabled={busy !== null} onClick={() => run("SUSPEND")}>
                            {busy === "SUSPEND" && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
                            Pause {custom.trim() ? `${custom} days` : `${days} day${days === 1 ? "" : "s"}`}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
