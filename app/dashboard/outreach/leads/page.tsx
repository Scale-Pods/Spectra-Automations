"use client";

import React from "react";
import Link from "next/link";
import { ListChecks } from "lucide-react";
import { LeadsScreen } from "@/components/outreach/leads-screen";

export default function OutreachLeadsPage() {
    return (
        <div className="space-y-6 pb-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
                        <span className="p-2 rounded-xl bg-violet-600 text-white shadow-sm"><ListChecks className="h-5 w-5" /></span>
                        Outreach Leads
                    </h1>
                    <p className="text-xs text-slate-500 mt-1">Which leads are in each WhatsApp and email sequence, why, and where. Stop one lead or pause a whole sequence. No button here sends a message.</p>
                </div>
                <Link href="/dashboard/outreach" className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100">
                    ← Outreach messages
                </Link>
            </div>
            <LeadsScreen />
        </div>
    );
}
