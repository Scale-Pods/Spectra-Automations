"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";
import { fmtDate, fullWords } from "@/lib/outreach-api";
import { DECISION_RULES, Facts, describeSignal, overdueSummary } from "@/lib/decision-rules";

const nice = (v: any): string => fullWords(String(v ?? ""));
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
let queued: { id: string; done: (f: Facts | null) => void }[] = [];
/** Ids asked for in the same tick go to the server together (100 per request). */
function requestFacts(id: string): Promise<Facts | null> {
    return new Promise((done) => {
        if (!queued.length) {
            setTimeout(() => {
                const all = queued;
                queued = [];
                for (let i = 0; i < all.length; i += 100) {
                    const batch = all.slice(i, i + 100);
                    fetch(`/api/outreach/decision-facts?customer_ids=${batch.map((b) => encodeURIComponent(b.id)).join(",")}`, { cache: "no-store" })
                        .then((r) => (r.ok ? r.json() : null))
                        .catch(() => null)
                        .then((d) => batch.forEach((b) => b.done((d?.ok && d.facts?.[b.id]) || null)));
                }
            }, 0);
        }
        queued.push({ id, done });
    });
}
function loadFacts(customerId: string): Promise<Facts | null> {
    const hit = factsCache.get(customerId);
    if (hit && Date.now() - hit.at < 60_000) return hit.p;
    const p = requestFacts(customerId);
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
            {facts && def.extra?.(facts).map(([label, value]) => (
                <div key={label}><span className="font-semibold text-slate-700">{label}:</span> {value}</div>
            ))}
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
                        eligible && why.suppression_reason ? (
                            <Row tone="warn" title={marketingHeld(why.suppression_reason)} />
                        ) : eligible ? (
                            <Row tone="ok" title="Allowed to be contacted">No opt-out or block stops outreach.</Row>
                        ) : (
                            <Row tone="bad" title="Not allowed to be contacted">{why.suppression_reason ? nice(why.suppression_reason) : "Something blocks outreach for this lead."}</Row>
                        )
                    )}
                    {(eligible === undefined || eligible === null) && why.suppression_reason && <Row tone="bad" title="Suppressed">{nice(why.suppression_reason)}</Row>}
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

/** One plain sentence per rule, for the table. The hover card has the details. */
const PLAIN_REASON: Record<string, string> = {
    SUPP_HARD_OPTOUT: "They asked not to be contacted.",
    SUPP_HARD_UNREACHABLE: "No email or phone number to reach them.",
    SUPP_OPERATIONAL_ACTIVE_JOB: "They have a job in progress.",
    FIN_OVERDUE_COLLECTION: "They have an overdue invoice.",
    OPP_PENDING_QUOTE: "They have a quote waiting for a reply.",
    CONTRACT_AMC_RENEWAL: "They have an annual maintenance contract or quote on file.",
    PERIODIC_AC_SERVICE_RENEWAL: "Their air conditioning is due for its regular service.",
    ANNUAL_MAINTENANCE_RENEWAL: "Their yearly maintenance is due.",
    SEASONAL_AC_MAINTENANCE: "Time for their summer air conditioning service.",
    WINBACK_DORMANT_180_PLUS: "No service from us in over six months.",
    ACQ_UNCONVERTED_INQUIRY: "They got a quote but never booked a job.",
};

const primaryRuleId = (why: any): string => {
    const matched: any[] = why && Array.isArray(why.matched_rules) ? why.matched_rules : [];
    return String((matched.find((m) => m?.role === "PRIMARY") || matched[0])?.rule_id);
};
/** The amber line for a lead that may be contacted while marketing is held back. */
function marketingHeld(reason: any): string {
    return /overdue|invoice/i.test(String(reason))
        ? "Marketing messages held: overdue invoice. Payment follow-up still runs."
        : `Marketing messages held: ${nice(reason).toLowerCase()}.`;
}

export function plainReason(why: any): string {
    if (!why || typeof why !== "object") return text(why);
    return PLAIN_REASON[primaryRuleId(why)] || nice(why.action) || text(why.summary);
}

/** Beside the cell if there is room, otherwise over it; always fully inside the window. */
export function placeCard(cell: { left: number; right: number; top: number }, height: number, vw: number, vh: number) {
    const gap = 8;
    const width = Math.min(380, vw - gap * 2);
    const maxHeight = vh - gap * 2;
    const beside = cell.left - width - gap >= gap ? cell.left - width - gap : cell.right + gap;
    const left = Math.max(gap, Math.min(beside, vw - width - gap));
    const top = Math.max(gap, Math.min(cell.top, vh - Math.min(height, maxHeight) - gap));
    return { left, top, width, maxHeight };
}

/** The table cell: one clean line; hovering (or focusing) shows the full explanation in a floating card. */
export function WhyCell({ why, customerId }: { why: any; customerId?: string | null }) {
    const ref = useRef<HTMLDivElement>(null);
    const card = useRef<HTMLDivElement>(null);
    const closing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const [open, setOpen] = useState(false);
    const owes = useFacts(primaryRuleId(why) === "FIN_OVERDUE_COLLECTION" ? customerId : null);
    const amount = owes ? overdueSummary(owes) : "";
    const summary = amount ? `Overdue invoice: ${amount}.` : plainReason(why);
    const rich = why && typeof why === "object";

    const show = () => {
        clearTimeout(closing.current);
        setOpen(true);
    };
    // A short delay lets the pointer travel from the cell onto the card, to scroll it.
    const hide = () => {
        closing.current = setTimeout(() => setOpen(false), 150);
    };
    useEffect(() => () => clearTimeout(closing.current), []);

    // Keep the whole card on screen. Its height changes when the lead's data arrives, so watch its size.
    useLayoutEffect(() => {
        const el = card.current;
        if (!open || !el) return;
        const place = () => {
            const r = ref.current?.getBoundingClientRect();
            if (!r) return;
            const { left, top, width, maxHeight } = placeCard(r, el.scrollHeight + 2, window.innerWidth, window.innerHeight);
            Object.assign(el.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, maxHeight: `${maxHeight}px`, visibility: "visible" });
        };
        place();
        const watch = new ResizeObserver(place);
        if (el.firstElementChild) watch.observe(el.firstElementChild);
        window.addEventListener("resize", place);
        return () => {
            watch.disconnect();
            window.removeEventListener("resize", place);
        };
    }, [open]);

    if (!summary && !rich) return <span>—</span>;
    return (
        <>
            <div
                ref={ref}
                tabIndex={rich ? 0 : undefined}
                onMouseEnter={rich ? show : undefined}
                onMouseLeave={hide}
                onFocus={rich ? show : undefined}
                onBlur={hide}
                className={`line-clamp-2 break-words ${rich ? "cursor-help underline decoration-dotted decoration-slate-300 underline-offset-2" : ""}`}
            >
                {summary || "—"}
            </div>
            {rich && open &&
                createPortal(
                    <div
                        ref={card}
                        onMouseEnter={show}
                        onMouseLeave={hide}
                        style={{ position: "fixed", left: 0, top: 0, visibility: "hidden", zIndex: 60 }}
                        className="overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white text-slate-800 shadow-2xl"
                    >
                        <div className="p-3">
                            <WhyDetails why={why} customerId={customerId} />
                        </div>
                    </div>,
                    document.body
                )}
        </>
    );
}
