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
        label = "AI STOPPED · Human handoff (permanent)";
        tone = "bg-rose-600 text-white border-rose-700 shadow-sm animate-pulse";
        Icon = PauseCircle;
    } else if (h.active && h.mode === "SUSPENDED") {
        label = `AI STOPPED · Human handoff until ${formatDubai(h.until)}`;
        tone = "bg-rose-600 text-white border-rose-700 shadow-sm animate-pulse";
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
    variant = "inline",
    initial,
}: {
    customerId?: string | null;
    phone?: string | null;
    email?: string | null;
    /** "inline": badge + button (chat header). "banner": full-width bar (approval cards). "compact": one small button (table rows). */
    variant?: "inline" | "banner" | "compact";
    /** Server-provided state to show immediately (avoids a flash while loading). */
    initial?: HandoffState | null;
}) {
    const [resolvedId, setResolvedId] = useState<string | null>(customerId || null);
    const [handoff, setHandoff] = useState<HandoffState | null>(initial || null);
    const [loaded, setLoaded] = useState(!!initial);
    const [open, setOpen] = useState(false);
    const [days, setDays] = useState<number>(7);
    const [custom, setCustom] = useState<string>("");
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Table rows rely on the list's state (no request per row). Everywhere else the list's copy can be
    // old, so it is only shown until the live state arrives.
    const trustInitial = variant === "compact" && !!initial;

    const load = useCallback(async () => {
        if (trustInitial) return;
        const res = await fetchHandoffState({ customer_id: customerId, phone, email });
        if (res) {
            setResolvedId(res.customer_id);
            setHandoff(res.handoff);
        } else if (!initial) {
            setResolvedId(null);
            setHandoff(null);
        }
        setLoaded(true);
        // `initial` is left out on purpose: a new object on every parent render must not refetch.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [customerId, phone, email, trustInitial]);

    useEffect(() => {
        load();
    }, [load]);

    // Someone else may pause or resume meanwhile: check again when the window is looked at again.
    useEffect(() => {
        if (variant === "compact") return;
        const onWake = () => {
            if (document.visibilityState === "visible") load();
        };
        window.addEventListener("focus", onWake);
        document.addEventListener("visibilitychange", onWake);
        return () => {
            window.removeEventListener("focus", onWake);
            document.removeEventListener("visibilitychange", onWake);
        };
    }, [load, variant]);

    // Keep every banner/badge for the same customer in sync after a pause/resume.
    useEffect(() => {
        const onChange = (e: Event) => {
            const d = (e as CustomEvent).detail;
            if (d?.customerId && d.customerId === resolvedId) setHandoff((prev) => ({ ...(prev || NO_HANDOFF), ...d.handoff }));
        };
        window.addEventListener("spectra-handoff-changed", onChange);
        return () => window.removeEventListener("spectra-handoff-changed", onChange);
    }, [resolvedId]);

    // Unauthenticated (public share view), or no customer row: show nothing.
    if (!loaded || !resolvedId || !handoff) return null;

    const run = async (action: "SUSPEND" | "PERMANENT" | "RESUME") => {
        setBusy(action);
        setError(null);
        const chosenDays = custom.trim() ? Math.floor(Number(custom)) : days;
        if (action === "SUSPEND" && (!Number.isFinite(chosenDays) || chosenDays < 1 || chosenDays > 30)) {
            setBusy(null);
            setError("Enter a number of days between 1 and 30.");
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
        window.dispatchEvent(
            new CustomEvent("spectra-handoff-changed", {
                detail: { customerId: resolvedId, handoff: res.handoff || NO_HANDOFF },
            })
        );
        setOpen(false);
        setReason("");
        setCustom("");
    };

    const dialog = (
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
                                    max={30}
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
    );

    if (variant === "banner") {
        const paused = handoff.active;
        return (
            <>
                <div
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 border-2 ${
                        paused
                            ? "bg-rose-600 border-rose-700 text-white shadow-md"
                            : "bg-emerald-50 border-emerald-200 text-emerald-900"
                    }`}
                >
                    <div className="flex items-start gap-2.5 min-w-0">
                        {paused ? <Hand className="h-5 w-5 shrink-0 mt-0.5" /> : <Bot className="h-5 w-5 shrink-0 mt-0.5 text-emerald-600" />}
                        <div className="min-w-0">
                            <div className="text-sm font-extrabold uppercase tracking-wide">
                                {paused ? "Human handoff active — AI stopped" : "AI active"}
                            </div>
                            <div className={`text-xs ${paused ? "text-rose-50" : "text-emerald-700"}`}>
                                {paused ? (
                                    <>
                                        {handoff.mode === "PERMANENT" ? "Paused until staff resume." : `Paused until ${formatDubai(handoff.until)}.`}{" "}
                                        The AI sends nothing to this customer. Approving here still updates eWorks, but the customer message is held.
                                        {handoff.by ? ` Paused by ${handoff.by}.` : ""}
                                        {handoff.reason ? ` Reason: ${handoff.reason}` : ""}
                                    </>
                                ) : (
                                    "Replying to this customer automatically. Pause it to take over manually."
                                )}
                            </div>
                        </div>
                    </div>
                    {paused ? (
                        <button
                            type="button"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                            disabled={busy !== null}
                            onClick={() => run("RESUME")}
                        >
                            {busy === "RESUME" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlayCircle className="h-3.5 w-3.5" />}
                            Resume AI
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400 bg-white px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                            onClick={() => {
                                setError(null);
                                setOpen(true);
                            }}
                        >
                            <PauseCircle className="h-3.5 w-3.5" />
                            Pause AI (human handoff)
                        </button>
                    )}
                </div>
                {error && !open && <p className="text-xs text-rose-600">{error}</p>}
                {dialog}
            </>
        );
    }

    if (variant === "compact") {
        const paused = handoff.active;
        return (
            <div className="inline-flex flex-col items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => {
                        if (paused) run("RESUME");
                        else {
                            setError(null);
                            setOpen(true);
                        }
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold disabled:opacity-60 ${
                        paused
                            ? "bg-rose-600 border-rose-700 text-white hover:bg-rose-700"
                            : "bg-white border-slate-300 text-slate-800 hover:bg-slate-100"
                    }`}
                >
                    {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : paused ? <PlayCircle className="h-3 w-3" /> : <PauseCircle className="h-3 w-3" />}
                    {paused ? "Resume AI" : "Pause AI"}
                </button>
                {error && !open && <span className="text-[10px] text-rose-600 max-w-[140px]">{error}</span>}
                {dialog}
            </div>
        );
    }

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

            {dialog}
        </>
    );
}
