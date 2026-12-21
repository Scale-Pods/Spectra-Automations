"use client";

import React from "react";
import Link from "next/link";
import { FileEdit } from "lucide-react";
import { MessagesScreen } from "@/components/outreach/messages-screen";

export default function OutreachMessagesPage() {
    return (
        <div className="space-y-6 pb-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
                        <span className="p-2 rounded-xl bg-violet-600 text-white shadow-sm"><FileEdit className="h-5 w-5" /></span>
                        Outreach Messages
                    </h1>
                    <p className="text-xs text-slate-500 mt-1">View, edit, preview and approve the WhatsApp and email messages the outreach workflows send. No button here sends a message.</p>
                </div>
                <Link href="/dashboard/outreach/leads" className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100">
                    Outreach leads →
                </Link>
            </div>
            <MessagesScreen />
        </div>
    );
}
