"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Plain buttons with explicit colors (the shared Button's gradient/white text clashes with light pages). */
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
    kind?: "primary" | "secondary" | "danger" | "ghost" | "success";
    busy?: boolean;
    small?: boolean;
};
export function Btn({ kind = "secondary", busy, small, className = "", children, disabled, ...rest }: BtnProps) {
    const tone = {
        primary: "bg-slate-900 text-white border-slate-900 hover:bg-slate-800",
        success: "bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700",
        danger: "bg-rose-600 text-white border-rose-700 hover:bg-rose-700",
        secondary: "bg-white text-slate-800 border-slate-300 hover:bg-slate-100",
        ghost: "bg-transparent text-slate-700 border-transparent hover:bg-slate-100",
    }[kind];
    return (
        <button
            type="button"
            disabled={disabled || busy}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border font-bold disabled:opacity-50 disabled:cursor-not-allowed ${
                small ? "px-2.5 py-1 text-[11px]" : "px-3.5 py-2 text-xs"
            } ${tone} ${className}`}
            {...rest}
        >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {children}
        </button>
    );
}

export function Chip({
    children,
    tone = "slate",
    active,
    onClick,
    title,
}: {
    children: React.ReactNode;
    tone?: "slate" | "green" | "amber" | "red" | "blue" | "violet";
    active?: boolean;
    onClick?: () => void;
    title?: string;
}) {
    const t = {
        slate: "bg-slate-100 text-slate-700 border-slate-200",
        green: "bg-emerald-50 text-emerald-700 border-emerald-200",
        amber: "bg-amber-50 text-amber-800 border-amber-200",
        red: "bg-rose-50 text-rose-700 border-rose-200",
        blue: "bg-blue-50 text-blue-700 border-blue-200",
        violet: "bg-violet-50 text-violet-700 border-violet-200",
    }[tone];
    const cls = `inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${t} ${
        active ? "ring-2 ring-slate-900" : ""
    } ${onClick ? "cursor-pointer hover:brightness-95" : ""}`;
    return onClick ? (
        <button type="button" title={title} onClick={onClick} className={cls}>
            {children}
        </button>
    ) : (
        <span title={title} className={cls}>
            {children}
        </span>
    );
}

export function Skeleton({ className = "" }: { className?: string }) {
    return <div className={`animate-pulse rounded-lg bg-slate-200/70 ${className}`} />;
}

export function Banner({ tone = "red", children }: { tone?: "red" | "amber" | "green" | "blue"; children: React.ReactNode }) {
    const t = {
        red: "bg-rose-50 border-rose-200 text-rose-800",
        amber: "bg-amber-50 border-amber-200 text-amber-900",
        green: "bg-emerald-50 border-emerald-200 text-emerald-800",
        blue: "bg-blue-50 border-blue-200 text-blue-800",
    }[tone];
    return <div className={`rounded-lg border px-3 py-2 text-xs ${t}`}>{children}</div>;
}

export function ConfirmDialog({
    open,
    title,
    body,
    confirmLabel = "Continue",
    danger,
    busy,
    onConfirm,
    onCancel,
    children,
    confirmDisabled,
}: {
    open: boolean;
    title: string;
    body?: React.ReactNode;
    confirmLabel?: string;
    danger?: boolean;
    busy?: boolean;
    confirmDisabled?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
    children?: React.ReactNode;
}) {
    return (
        <Dialog open={open} onOpenChange={(o) => !o && !busy && onCancel()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    {body && <DialogDescription>{body}</DialogDescription>}
                </DialogHeader>
                {children}
                <DialogFooter className="gap-2 sm:gap-2">
                    <Btn disabled={busy} onClick={onCancel}>
                        Cancel
                    </Btn>
                    <Btn kind={danger ? "danger" : "primary"} busy={busy} disabled={confirmDisabled} onClick={onConfirm}>
                        {confirmLabel}
                    </Btn>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export const inputCls =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 disabled:bg-slate-100";

/** Catches a render error inside a section so one bad row can't take the whole page down; shows the real reason. */
export class SafeBoundary extends React.Component<{ children: React.ReactNode; resetKey?: string }, { error: Error | null }> {
    state = { error: null as Error | null };
    static getDerivedStateFromError(error: Error) {
        return { error };
    }
    componentDidUpdate(prev: { resetKey?: string }) {
        if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
    }
    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div className="p-4 space-y-2">
                <Banner>This list couldn&apos;t be displayed: {this.state.error.message}</Banner>
                <Btn onClick={() => this.setState({ error: null })}>Try again</Btn>
            </div>
        );
    }
}
