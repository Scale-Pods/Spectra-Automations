"use client";

import React, { useEffect, useState } from "react";

/** null while checking, then whether the viewer is signed in as staff. */
export function useStaffStatus(): boolean | null {
    const [staff, setStaff] = useState<boolean | null>(null);
    useEffect(() => {
        let alive = true;
        fetch("/api/auth/session", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => alive && setStaff(!!d?.authenticated))
            .catch(() => alive && setStaff(false));
        return () => {
            alive = false;
        };
    }, []);
    return staff;
}

/** True when the viewer is logged in as staff (the share pages are public, so the chat is only offered to staff). */
export function useIsStaff(): boolean {
    return useStaffStatus() === true;
}

/** Shown to signed-out viewers of a share page: sign in, then come back here with Staff Chat open. */
export function StaffSignInButton() {
    return (
        <button
            type="button"
            onClick={() => {
                const back = `${window.location.pathname}?view=staff`;
                window.location.assign(`/?next=${encodeURIComponent(back)}`);
            }}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-[10px] font-bold uppercase text-white hover:bg-slate-700"
        >
            Staff sign in to pause AI &amp; reply
        </button>
    );
}

/** Goes to the dashboard; a signed-out viewer is asked to sign in first and then lands there. */
export function DashboardButton({ signedIn }: { signedIn: boolean }) {
    return (
        <a
            href={signedIn ? "/dashboard" : "/?next=%2Fdashboard%2F"}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[10px] font-bold uppercase text-slate-800 hover:bg-slate-100"
        >
            Dashboard
        </a>
    );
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
