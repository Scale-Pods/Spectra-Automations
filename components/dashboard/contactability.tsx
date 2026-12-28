"use client";

import React, { useEffect, useMemo, useState } from "react";

type View = "all" | "contactable" | "not";
const PAGE_SIZE = 20;
const aed = (v: any) => `AED ${Number(v || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/** Who can be messaged, and whose contact details need fixing in eWorks. Ignores the page's date filter. */
export function Contactability() {
    const [rows, setRows] = useState<any[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [view, setView] = useState<View>("not");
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
        const contactable = all.filter((c) => c.is_reachable === true);
        return { all, contactable, not: all.filter((c) => c.is_reachable === false) };
    }, [rows]);

    const list = groups[view];
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    const shown = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const withEmail = groups.contactable.filter((c) => c.has_email).length;
    const withPhone = groups.contactable.filter((c) => c.has_phone).length;

    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div>
                <h2 className="text-lg font-bold text-slate-900">Contact details</h2>
                {rows && (
                    <p className="text-xs text-slate-600">
                        <strong>{groups.contactable.length} of {groups.all.length}</strong> eWorks customers have contact details, {groups.all.length - groups.contactable.length} left.
                        {" "}Of those with details, {withEmail} have an email and {withPhone} have a phone number.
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
                    <div className="flex flex-wrap gap-2">
                        {([["all", "All"], ["contactable", "Contactable"], ["not", "Not contactable"]] as [View, string][]).map(([key, label]) => (
                            <button
                                key={key}
                                type="button"
                                onClick={() => { setView(key); setPage(1); }}
                                className={`rounded-full border px-3.5 py-1 text-xs font-semibold ${view === key ? "border-violet-600 bg-violet-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
                            >
                                {label} ({groups[key].length})
                            </button>
                        ))}
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase font-semibold">
                                    <th className="p-3">Name</th>
                                    <th className="p-3">eWorks ID</th>
                                    <th className="p-3">City</th>
                                    <th className="p-3 text-right">Jobs</th>
                                    <th className="p-3 text-right">Invoiced</th>
                                    <th className="p-3">{view === "not" ? "Mobile, as typed" : "Email"}</th>
                                    <th className="p-3">{view === "not" ? "Telephone, as typed" : "Phone"}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-slate-800">
                                {shown.length === 0 && (
                                    <tr><td colSpan={7} className="p-6 text-center text-slate-500">No customers in this view.</td></tr>
                                )}
                                {shown.map((c) => (
                                    <tr key={c.id}>
                                        <td className="p-3 font-semibold">{c.full_name || c.customer_name || "No name"}</td>
                                        <td className="p-3">#{c.eworks_customer_id}</td>
                                        <td className="p-3">{c.city || "—"}</td>
                                        <td className="p-3 text-right">{c.total_job_count ?? 0}</td>
                                        <td className="p-3 text-right">{aed(c.total_invoiced_value)}</td>
                                        <td className="p-3 break-all">{(view === "not" ? c.mobile_raw : c.email) || "—"}</td>
                                        <td className="p-3 break-all">{(view === "not" ? c.telephone_raw : c.phone_e164) || "—"}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {pages > 1 && (
                        <div className="flex items-center justify-end gap-3 text-xs text-slate-600">
                            <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-slate-200 bg-white px-3 py-1 disabled:opacity-40">Previous</button>
                            Page {page} of {pages}
                            <button type="button" disabled={page === pages} onClick={() => setPage(page + 1)} className="rounded-lg border border-slate-200 bg-white px-3 py-1 disabled:opacity-40">Next</button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
