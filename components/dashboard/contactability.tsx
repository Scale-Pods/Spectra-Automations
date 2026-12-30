"use client";

import React, { useEffect, useMemo, useState } from "react";

export type ContactView = "all" | "contactable" | "not";
export const CONTACT_TABS: [ContactView, string][] = [["all", "All"], ["contactable", "Contactable"], ["not", "Not contactable"]];
const PAGE_SIZE = 20;
const aed = (v: any) => `AED ${Number(v || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/** "No contact info", "Missing phone" or "Missing email"; nothing when both are on file. */
export function ContactBadge({ c }: { c: any }) {
    const label = c.is_reachable === false ? "No contact info" : c.has_phone === false ? "Missing phone" : c.has_email === false ? "Missing email" : null;
    if (!label) return null;
    return (
        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${c.is_reachable === false ? "border-rose-200 bg-rose-50 text-rose-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
            {label}
        </span>
    );
}

interface Props {
    /** which tab is chosen; the page's own table follows the same value */
    view?: ContactView;
    onViewChange?: (v: ContactView) => void;
    /** Outreach Leads: only the people who cannot be messaged, with a disabled Stop button */
    readOnlyMissing?: boolean;
}

/** Who can be messaged, and whose contact details need fixing in eWorks. Ignores any date filter. */
export function Contactability({ view = "not", onViewChange, readOnlyMissing = false }: Props) {
    const [rows, setRows] = useState<any[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);

    const load = () => {
        setFailed(false);
        fetch("/api/eworks/contactability", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : Promise.reject()))
            .then((d) => setRows(d.customers || []))
            .catch(() => setFailed(true));
    };
    useEffect(load, []);

    const groups = useMemo(() => {
        const all = rows || [];
        return { all, contactable: all.filter((c) => c.is_reachable === true), not: all.filter((c) => c.is_reachable === false) };
    }, [rows]);

    const showList = readOnlyMissing || view === "not";
    const q = search.trim().toLowerCase();
    const list = q
        ? groups.not.filter((c) => [c.full_name, c.customer_name, c.eworks_customer_id, c.city, c.mobile_raw, c.telephone_raw].some((v) => String(v ?? "").toLowerCase().includes(q)))
        : groups.not;
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    const current = Math.min(page, pages);
    const shown = list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
    const withEmail = groups.contactable.filter((c) => c.has_email).length;
    const withPhone = groups.contactable.filter((c) => c.has_phone).length;

    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div>
                <h2 className="text-lg font-bold text-slate-900">{readOnlyMissing ? "Not contactable (Missing Info)" : "Contact details"}</h2>
                {rows && (
                    <p className="text-xs text-slate-600">
                        <strong>{groups.contactable.length} of {groups.all.length}</strong> eWorks customers have contact details, {groups.all.length - groups.contactable.length} left.
                        {" "}Of those with details, {withEmail} have an email and {withPhone} have a phone number.
                        {readOnlyMissing && " Add the details in eWorks; these people cannot be messaged until then."}
                    </p>
                )}
            </div>

            {failed ? (
                <div className="flex items-center gap-3 text-xs font-semibold text-rose-700">
                    Could not load the contact details.
                    <button type="button" onClick={load} className="rounded-lg border border-rose-300 bg-white px-3 py-1 hover:bg-rose-50">Retry</button>
                </div>
            ) : !rows ? (
                <p className="text-xs text-slate-500">Loading…</p>
            ) : (
                <>
                    {!readOnlyMissing && onViewChange && (
                        <div className="flex flex-wrap gap-2">
                            {CONTACT_TABS.map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => { onViewChange(key); setPage(1); }}
                                    className={`rounded-full border px-3.5 py-1 text-xs font-semibold ${view === key ? "border-violet-600 bg-violet-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
                                >
                                    {label} ({groups[key].length})
                                </button>
                            ))}
                        </div>
                    )}

                    {showList && (
                        <>
                            <input
                                value={search}
                                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                                placeholder="Search name, eWorks ID, city or number"
                                className="w-72 max-w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                            />
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead>
                                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase font-semibold">
                                            <th className="p-3">Name</th>
                                            <th className="p-3">eWorks ID</th>
                                            <th className="p-3">City</th>
                                            <th className="p-3 text-right">Jobs</th>
                                            <th className="p-3 text-right">Invoiced</th>
                                            <th className="p-3">Mobile, as typed</th>
                                            <th className="p-3">Telephone, as typed</th>
                                            {readOnlyMissing && <th className="p-3" />}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 text-slate-800">
                                        {shown.length === 0 && (
                                            <tr><td colSpan={8} className="p-6 text-center text-slate-500">No customers match.</td></tr>
                                        )}
                                        {shown.map((c) => (
                                            <tr key={c.id}>
                                                <td className="p-3 font-semibold">{c.full_name || c.customer_name || "No name"}</td>
                                                <td className="p-3">#{c.eworks_customer_id}</td>
                                                <td className="p-3">{c.city || "—"}</td>
                                                <td className="p-3 text-right">{c.eworks_jobs_synced_at ? c.total_job_count ?? 0 : "Pending sync"}</td>
                                                <td className="p-3 text-right">{c.eworks_invoices_synced_at ? aed(c.total_invoiced_value) : "Pending sync"}</td>
                                                <td className="p-3 break-all">{c.mobile_raw || "—"}</td>
                                                <td className="p-3 break-all">{c.telephone_raw || "—"}</td>
                                                {readOnlyMissing && (
                                                    <td className="p-3">
                                                        <button type="button" disabled title="No contact details, so there is nothing to stop" className="rounded-lg border border-slate-200 px-3 py-1 text-slate-400 cursor-not-allowed">Stop</button>
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            {pages > 1 && (
                                <div className="flex items-center justify-end gap-3 text-xs text-slate-600">
                                    <button type="button" disabled={current === 1} onClick={() => setPage(current - 1)} className="rounded-lg border border-slate-200 bg-white px-3 py-1 disabled:opacity-40">Previous</button>
                                    Page {current} of {pages}
                                    <button type="button" disabled={current === pages} onClick={() => setPage(current + 1)} className="rounded-lg border border-slate-200 bg-white px-3 py-1 disabled:opacity-40">Next</button>
                                </div>
                            )}
                        </>
                    )}
                </>
            )}
        </div>
    );
}
