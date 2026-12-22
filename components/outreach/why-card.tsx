"use client";

import React, { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";
import { fmtDate } from "@/lib/outreach-api";

const nice = (v: any): string => {
    const t = String(v ?? "").replace(/_/g, " ").trim().toLowerCase();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
};
const text = (v: any): string => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

function Row({ ok, title, children }: { ok: boolean; title: string; children?: React.ReactNode }) {
    return (
        <li className="flex gap-2">
            <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${ok ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                {ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
            </span>
            <div className="min-w-0">
                <div className="font-semibold text-slate-900">{title}</div>
                {children && <div className="text-slate-600 break-words">{children}</div>}
            </div>
        </li>
    );
}

/** The decision behind "why this lead is here": the conditions that were checked and how this lead met them. */
export function WhyDetails({ why }: { why: any }) {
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
                <ul className="space-y-2">
                    {why.segment && <Row ok title="Customer segment">This lead is in the “{nice(why.segment)}” segment.</Row>}
                    {primary && (
                        <Row ok title={`Matched rule: ${nice(primary.action)}`}>
                            Rule {text(primary.rule_id)}{primary.rule_category ? ` · ${nice(primary.rule_category)}` : ""}{primary.priority != null ? ` · priority ${text(primary.priority)}` : ""}. This one was chosen.
                        </Row>
                    )}
                    {others.map((m, i) => (
                        <Row key={i} ok title={`Also matched: ${nice(m.action)}`}>
                            Rule {text(m.rule_id)}{m.priority != null ? ` · priority ${text(m.priority)}` : ""}. {m.role === "SECONDARY_OPPORTUNITY" ? "A secondary opportunity" : nice(m.role)}; not the chosen action.
                        </Row>
                    ))}
                    {eligible !== undefined && eligible !== null && (
                        eligible ? (
                            <Row ok title="Allowed to be contacted">No opt-out, block or suppression stops outreach.</Row>
                        ) : (
                            <Row ok={false} title="Not allowed to be contacted">{why.suppression_reason ? nice(why.suppression_reason) : "Something blocks outreach for this lead."}</Row>
                        )
                    )}
                    {eligible !== false && why.suppression_reason && <Row ok={false} title="Suppressed">{nice(why.suppression_reason)}</Row>}
                    {codes.map((c, i) => (
                        <Row key={i} ok={false} title={nice(c)} />
                    ))}
                </ul>
            </div>

            {signals.length > 0 && (
                <div>
                    <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">Other signals</div>
                    <div className="flex flex-wrap gap-1">
                        {signals.map((s, i) => (
                            <span key={i} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700">{nice(typeof s === "object" ? s.signal || s.name || JSON.stringify(s) : s)}</span>
                        ))}
                    </div>
                </div>
            )}

            {why.logged_at && <div className="text-[10px] text-slate-400">Decision recorded {fmtDate(why.logged_at)}</div>}
        </div>
    );
}

/** The table cell: one clean line; hovering (or focusing) shows the full explanation in a floating card. */
export function WhyCell({ why }: { why: any }) {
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
                        <WhyDetails why={why} />
                    </div>,
                    document.body
                )}
        </>
    );
}
