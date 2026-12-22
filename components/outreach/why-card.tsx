"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";
import { fmtDate } from "@/lib/outreach-api";
import { DECISION_RULES, Facts, describeSignal } from "@/lib/decision-rules";

const nice = (v: any): string => {
    const t = String(v ?? "").replace(/_/g, " ").trim().toLowerCase();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
};
const text = (v: any): string => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

type Tone = "ok" | "bad" | "warn" | "idle";
const TONE: Record<Tone, string> = {
    ok: "bg-emerald-100 text-emerald-700",
    bad: "bg-rose-100 text-rose-700",
    warn: "bg-amber-100 text-amber-800",
    idle: "bg-slate-100 text-slate-500",
};

function Row({ tone, title, badge, children }: { tone: Tone; title: string; badge?: string; children?: React.ReactNode }) {
    return (
        <li className="flex gap-2">
            <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${TONE[tone]}`}>
                {tone === "ok" ? <Check className="h-3 w-3" /> : tone === "bad" ? <X className="h-3 w-3" /> : tone === "warn" ? "!" : "?"}
            </span>
            <div className="min-w-0">
                <div className="font-semibold text-slate-900">
                    {title}
                    {badge && <span className="ml-1.5 rounded-full bg-slate-900 px-1.5 py-px align-middle text-[9px] font-bold uppercase text-white">{badge}</span>}
                </div>
                {children && <div className="space-y-0.5 text-slate-600 break-words">{children}</div>}
            </div>
        </li>
    );
}

const factsCache = new Map<string, { at: number; p: Promise<Facts | null> }>();
function loadFacts(customerId: string): Promise<Facts | null> {
    const hit = factsCache.get(customerId);
    if (hit && Date.now() - hit.at < 60_000) return hit.p;
    const p = fetch(`/api/outreach/decision-facts?customer_id=${encodeURIComponent(customerId)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => (d?.ok ? (d.facts as Facts) : null))
        .catch(() => null);
    factsCache.set(customerId, { at: Date.now(), p });
    return p;
}
/** undefined while loading, null when unavailable. */
function useFacts(customerId?: string | null): Facts | null | undefined {
    const [facts, setFacts] = useState<Facts | null | undefined>(customerId ? undefined : null);
    useEffect(() => {
        let alive = true;
        if (!customerId) return setFacts(null);
        setFacts(undefined);
        loadFacts(customerId).then((f) => alive && setFacts(f));
        return () => {
            alive = false;
        };
    }, [customerId]);
    return facts;
}

/** One matched rule: what it needs, and what this lead actually has (from the customer record). */
function RuleRow({ m, facts, badge }: { m: any; facts: Facts | null | undefined; badge: string }) {
    const def = DECISION_RULES[String(m.rule_id)];
    const meta = `Rule ${text(m.rule_id)}${m.priority != null ? ` · priority ${text(m.priority)}` : ""}`;
    if (!def) {
        return (
            <Row tone="ok" title={nice(m.action)} badge={badge}>
                <div>{meta}</div>
            </Row>
        );
    }
    const res = facts ? def.check(facts, new Date()) : null;
    const tone: Tone = !res ? "idle" : res.met === null ? "idle" : res.met ? (def.blocks ? "bad" : "ok") : "warn";
    return (
        <Row tone={tone} title={`${def.title} → ${nice(m.action)}`} badge={badge}>
            <div className="text-[10px] text-slate-400">{meta}</div>
            <div><span className="font-semibold text-slate-700">Needs:</span> {res ? res.needs : def.check({}, new Date()).needs}</div>
            {facts === undefined && <div className="text-slate-400">Loading this lead&apos;s data…</div>}
            {facts === null && <div className="text-slate-400">This lead&apos;s data could not be loaded.</div>}
            {res && (
                <div>
                    <span className="font-semibold text-slate-700">This lead:</span> {res.proof}
                    {res.met === false && <span className="ml-1 font-semibold text-amber-700">Not true on today&apos;s data, so something changed since this decision.</span>}
                </div>
            )}
        </Row>
    );
}

/** The decision behind "why this lead is here": the conditions that were checked and how this lead met them. */
export function WhyDetails({ why, customerId }: { why: any; customerId?: string | null }) {
    const facts = useFacts(customerId);
    if (!why || typeof why !== "object") {
        return <p className="text-xs text-slate-600">{text(why) || "No explanation recorded."}</p>;
    }
    const matched: any[] = Array.isArray(why.matched_rules) ? why.matched_rules : [];
    const primary = matched.find((m) => m.role === "PRIMARY") || matched[0];
    const others = matched.filter((m) => m !== primary);
    const codes: any[] = Array.isArray(why.reason_codes) ? why.reason_codes : [];
    const signals: any[] = Array.isArray(why.secondary_signals) ? why.secondary_signals : [];
    const eligible = why.communication_eligible;

    return (
        <div className="space-y-3 text-xs">
            <div className="rounded-lg bg-slate-900 px-3 py-2 text-white">
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-300">Decision</div>
                <div className="text-sm font-bold">{nice(why.action) || "No action"}</div>
                {why.rule_name && <div className="text-[11px] text-slate-300">Because of the rule “{text(why.rule_name)}”{why.rule_version ? ` (version ${text(why.rule_version)})` : ""}</div>}
            </div>

            <div>
                <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">Conditions checked, and how this lead meets them</div>
                {matched.length > 1 && <p className="mb-2 text-[11px] text-slate-500">When several rules match, the lowest priority number wins.</p>}
                <ul className="space-y-2">
                    {why.segment && <Row tone="ok" title="Customer segment">This lead is in the “{nice(why.segment)}” segment.</Row>}
                    {primary && <RuleRow m={primary} facts={facts} badge="Chosen" />}
                    {others.map((m, i) => (
                        <RuleRow key={i} m={m} facts={facts} badge="Also matched" />
                    ))}
                    {eligible !== undefined && eligible !== null && (
                        eligible ? (
                            <Row tone="ok" title="Allowed to be contacted">No opt-out, block or suppression stops outreach.</Row>
                        ) : (
                            <Row tone="bad" title="Not allowed to be contacted">{why.suppression_reason ? nice(why.suppression_reason) : "Something blocks outreach for this lead."}</Row>
                        )
                    )}
                    {eligible !== false && why.suppression_reason && <Row tone="bad" title="Suppressed">{nice(why.suppression_reason)}</Row>}
                    {codes.map((c, i) => (
                        <Row key={i} tone="bad" title={nice(c)} />
                    ))}
                </ul>
            </div>

            {signals.length > 0 && (
                <div>
                    <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">Other signals</div>
                    <ul className="space-y-1">
                        {signals.map((sig, i) => (
                            <li key={i} className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-900">
                                <span className="font-bold">Note: </span>{describeSignal(sig)}
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {why.logged_at && <div className="text-[10px] text-slate-400">Decision recorded {fmtDate(why.logged_at)}</div>}
        </div>
    );
}

/** The table cell: one clean line; hovering (or focusing) shows the full explanation in a floating card. */
export function WhyCell({ why, customerId }: { why: any; customerId?: string | null }) {
    const ref = useRef<HTMLDivElement>(null);
    const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
    const summary = typeof why === "string" ? why : text(why?.summary);
    const rich = why && typeof why === "object";

    const show = () => {
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        const width = 380;
        const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
        const up = r.bottom > window.innerHeight * 0.55;
        setPos({ left, top: up ? r.top - 8 : r.bottom + 8, up });
    };

    if (!summary && !rich) return <span>—</span>;
    return (
        <>
            <div
                ref={ref}
                tabIndex={rich ? 0 : undefined}
                onMouseEnter={rich ? show : undefined}
                onMouseLeave={() => setPos(null)}
                onFocus={rich ? show : undefined}
                onBlur={() => setPos(null)}
                className={`line-clamp-2 break-words ${rich ? "cursor-help underline decoration-dotted decoration-slate-300 underline-offset-2" : ""}`}
            >
                {summary || nice(why?.action) || "—"}
            </div>
            {rich && pos &&
                createPortal(
                    <div
                        style={{ position: "fixed", left: pos.left, top: pos.top, width: 380, transform: pos.up ? "translateY(-100%)" : undefined, zIndex: 60 }}
                        className="pointer-events-none max-h-[70vh] overflow-hidden rounded-xl border border-slate-200 bg-white p-3 text-slate-800 shadow-2xl"
                    >
                        <WhyDetails why={why} customerId={customerId} />
                    </div>,
                    document.body
                )}
        </>
    );
}
