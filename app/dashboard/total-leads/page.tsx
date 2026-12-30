"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Search } from "lucide-react";
import { format } from "date-fns";
import { ContactBadge } from "@/components/dashboard/contactability";

type Tab = "contactable" | "not";
const PAGE_SIZE = 25;
const day = (v: any) => {
    const d = v ? new Date(v) : null;
    return d && !isNaN(d.getTime()) ? format(d, "d MMM yyyy") : "—";
};

export default function TotalLeadsPage() {
    // undefined until the address has been read; null means all dates
    const [range, setRange] = useState<{ from: string; to: string } | null | undefined>(undefined);
    const [leads, setLeads] = useState<any[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [tab, setTab] = useState<Tab>("contactable");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);

    useEffect(() => {
        const q = new URLSearchParams(window.location.search);
        const from = q.get("from");
        const to = q.get("to");
        setRange(from && to ? { from, to } : null);
        if (q.get("tab") === "not") setTab("not");
    }, []);

    const load = useCallback(() => {
        if (range === undefined) return;
        setFailed(false);
        setLeads(null);
        fetch(`/api/metrics/leads${range ? `?${new URLSearchParams(range)}` : ""}`, { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : Promise.reject()))
            .then((d) => setLeads(d.leads || []))
            .catch(() => setFailed(true));
    }, [range]);
    useEffect(load, [load]);

    const groups = useMemo(() => {
        const all = leads || [];
        return { contactable: all.filter((c) => c.is_reachable !== false), not: all.filter((c) => c.is_reachable === false) };
    }, [leads]);

    const q = search.trim().toLowerCase();
    const list = q
        ? groups[tab].filter((c) => [c.full_name, c.customer_name, c.eworks_customer_id, c.city, c.email, c.phone_e164, c.mobile_raw, c.telephone_raw].some((v) => String(v ?? "").toLowerCase().includes(q)))
        : groups[tab];
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    const current = Math.min(page, pages);
    const shown = list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
    const missing = tab === "not";

    return (
        <div className="space-y-5 pb-10">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <Link href="/dashboard" className="inline-flex items-center gap-1 text-xs font-semibold text-violet-600 hover:text-violet-700">
                        <ArrowLeft className="h-3.5 w-3.5" /> Master Overview
                    </Link>
                    <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">Total Leads{leads ? ` (${leads.length.toLocaleString()})` : ""}</h1>
                    <p className="text-xs text-slate-500">{range ? `Added ${day(range.from)} to ${day(range.to)}` : "All dates"}</p>
                </div>
                {range && (
                    <button type="button" onClick={() => { setRange(null); setPage(1); window.history.replaceState(null, "", window.location.pathname); }} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        Show all dates
                    </button>
                )}
            </div>

            <div role="tablist" className="flex gap-1 border-b border-slate-200">
                {([["contactable", "Contactable"], ["not", "Non-contactable"]] as [Tab, string][]).map(([key, label]) => (
                    <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={tab === key}
                        onClick={() => { setTab(key); setPage(1); }}
                        className={`no-hover-shift -mb-px border-b-2 px-4 py-2.5 text-sm font-bold ${tab === key ? "border-violet-600 text-violet-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}
                        style={{ borderRadius: 0 }}
                    >
                        {label}
                        <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] ${tab === key ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-600"}`}>
                            {leads ? groups[key].length.toLocaleString() : "…"}
                        </span>
                    </button>
                ))}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3">
                    <div className="relative w-80 max-w-full">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search name, eWorks ID, city, email or number" className="h-9 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-xs" />
                    </div>
                    <span className="text-xs text-slate-500">{missing ? "No phone or email on file. Add them in eWorks." : "Can be reached by phone or email."}</span>
                </div>

                {failed ? (
                    <div className="flex items-center gap-3 p-4 text-xs font-semibold text-rose-700">
                        Could not load the leads.
                        <button type="button" onClick={load} className="rounded-lg border border-rose-300 bg-white px-3 py-1 hover:bg-rose-50">Retry</button>
                    </div>
                ) : !leads ? (
                    <p className="p-6 text-xs text-slate-500">Loading…</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
                                    <th className="p-3">Name</th>
                                    <th className="p-3">eWorks ID</th>
                                    <th className="p-3">City</th>
                                    <th className="p-3">{missing ? "Mobile, as typed" : "Email"}</th>
                                    <th className="p-3">{missing ? "Telephone, as typed" : "Phone"}</th>
                                    <th className="p-3">Added</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-slate-800">
                                {shown.length === 0 && (
                                    <tr><td colSpan={6} className="p-8 text-center text-slate-500">{q ? "No leads match your search." : "No leads in this tab for these dates."}</td></tr>
                                )}
                                {shown.map((c) => (
                                    <tr key={c.id} className="hover:bg-slate-50">
                                        <td className="p-3">
                                            <div className="flex flex-wrap items-center gap-2 font-semibold">
                                                {c.full_name || c.customer_name || "No name"}
                                                <ContactBadge c={c} />
                                            </div>
                                        </td>
                                        <td className="p-3">{c.eworks_customer_id ? `#${c.eworks_customer_id}` : "—"}</td>
                                        <td className="p-3">{c.city || "—"}</td>
                                        <td className="p-3 break-all">{(missing ? c.mobile_raw : c.email) || "—"}</td>
                                        <td className="p-3 break-all">{(missing ? c.telephone_raw : c.phone_e164) || "—"}</td>
                                        <td className="p-3 whitespace-nowrap">{day(c.created_at || c.eworks_created_on)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {pages > 1 && (
                    <div className="flex items-center justify-between border-t border-slate-100 p-3 text-xs text-slate-600">
                        <span>Page {current} of {pages}</span>
                        <div className="flex gap-2">
                            <button type="button" disabled={current === 1} onClick={() => setPage(current - 1)} className="rounded-lg border border-slate-200 bg-white px-3 py-1 disabled:opacity-40">Previous</button>
                            <button type="button" disabled={current === pages} onClick={() => setPage(current + 1)} className="rounded-lg border border-slate-200 bg-white px-3 py-1 disabled:opacity-40">Next</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
