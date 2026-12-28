"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Moon, Sun } from "lucide-react";

/** Light / dark switch. The choice is kept in this browser; app/layout.tsx applies it before first paint. */
export function ThemeToggle({ className = "" }: { className?: string }) {
    const [dark, setDark] = useState(false);
    useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);

    const toggle = () => {
        const root = document.documentElement;
        const next = !root.classList.contains("dark");
        const apply = () => {
            root.classList.toggle("dark", next);
            root.classList.toggle("light", !next);
            flushSync(() => setDark(next));
        };
        try { localStorage.setItem("theme", next ? "dark" : "light"); } catch { /* private mode */ }

        // Elements have their own transitions of different lengths; switch them off so nothing lags behind.
        root.classList.add("theme-switching");
        const done = () => root.classList.remove("theme-switching");
        const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
        if (!doc.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            apply();
            void root.offsetHeight; // apply the new colours while transitions are still off
            done();
            return;
        }
        // The browser cross-fades one picture of the old page into the new one.
        doc.startViewTransition(apply).finished.finally(done);
    };

    const label = dark ? "Switch to light theme" : "Switch to dark theme";
    return (
        <button
            type="button"
            onClick={toggle}
            aria-label={label}
            title={label}
            className={`no-hover-shift inline-flex h-9 items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 ${className}`}
        >
            {dark ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4 text-violet-600" />}
            {dark ? "Light" : "Dark"}
        </button>
    );
}
