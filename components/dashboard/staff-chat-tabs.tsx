"use client";

import React, { useEffect, useState } from "react";

/** True when the viewer is logged in as staff (the share pages are public, so the chat is only offered to staff). */
export function useIsStaff(): boolean {
    const [staff, setStaff] = useState(false);
    useEffect(() => {
        let alive = true;
        fetch("/api/auth/session", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => alive && setStaff(!!d?.authenticated))
            .catch(() => {});
        return () => {
            alive = false;
        };
    }, []);
    return staff;
}

export type ChatView = "timeline" | "staff";

/** The "Conversation | Staff Chat" switch used above every message preview. */
export function ChatViewTabs({
    view,
    onChange,
    timelineLabel = "Conversation Timeline",
}: {
    view: ChatView;
    onChange: (v: ChatView) => void;
    timelineLabel?: string;
}) {
    return (
        <div className="flex items-center gap-1.5">
            {(
                [
                    ["timeline", timelineLabel],
                    ["staff", "Staff Chat"],
                ] as const
            ).map(([key, label]) => (
                <button
                    key={key}
                    type="button"
                    onClick={() => onChange(key)}
                    className={`rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
                        view === key ? "bg-slate-900 border-slate-900 text-white" : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
                    }`}
                >
                    {label}
                </button>
            ))}
        </div>
    );
}
