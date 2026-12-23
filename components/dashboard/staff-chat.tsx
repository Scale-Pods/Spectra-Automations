"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, CheckCheck, Clock, Loader2, Mail, MessageCircle, RotateCcw, Send, Hand } from "lucide-react";
import { fetchHandoffState, formatDubai } from "@/lib/human-handoff";
import {
    ApiError,
    ChatMessage,
    ChatState,
    getChat,
    newClientMessageId,
    sendMessage,
} from "@/lib/staff-chat";

const POLL_MS = 5_000;
const MAX_WA = 4096;
const MAX_EMAIL = 10000;

/** WhatsApp-style *bold* and _italic_. */
function renderFormatted(text: string): React.ReactNode[] {
    return text.split(/(\*[^*\n]+\*|_[^_\n]+_)/g).map((part, i) => {
        if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) return <strong key={i}>{part.slice(1, -1)}</strong>;
        if (part.length > 2 && part.startsWith("_") && part.endsWith("_")) return <em key={i}>{part.slice(1, -1)}</em>;
        return <React.Fragment key={i}>{part}</React.Fragment>;
    });
}

function StatusTicks({ status }: { status: string }) {
    if (status === "PENDING") return <Clock className="h-3 w-3" aria-label="Sending" />;
    if (status === "DELIVERED" || status === "READ") return <CheckCheck className="h-3 w-3" aria-label="Delivered" />;
    if (status === "FAILED") return <AlertCircle className="h-3 w-3" aria-label="Failed" />;
    return <Check className="h-3 w-3" aria-label="Sent" />;
}

function attachmentLink(a: any, i: number) {
    const url = typeof a === "string" ? a : a?.url || a?.href || a?.signed_url;
    if (!url) return null;
    const name = typeof a === "string" ? "Attachment" : a?.name || a?.filename || "Attachment";
    return (
        <a key={i} href={url} target="_blank" rel="noreferrer" className="block text-xs underline break-all">
            {name}
        </a>
    );
}

const REASON_TEXT: Record<string, string> = {
    WHATSAPP_CONVERSATION: "Customer wrote on WhatsApp within 24 hours",
    WHATSAPP_WINDOW_CLOSED: "WhatsApp is closed until the customer writes again, so this goes by email",
    EMAIL_CONVERSATION: "Customer last wrote by email",
    NO_CONVERSATION_YET: "Customer has not written yet, so this goes by email",
    NO_EMAIL_ON_FILE: "No email on file, so this goes by WhatsApp",
    NO_CHANNEL: "No email on file and no WhatsApp from this customer in the last 24 hours",
};

export function StaffChat({
    customerId,
    phone,
    email,
}: {
    customerId?: string | null;
    phone?: string | null;
    email?: string | null;
}) {
    const [resolvedId, setResolvedId] = useState<string | null>(null);
    const [resolving, setResolving] = useState(true);
    const [chat, setChat] = useState<ChatState | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<ApiError | null>(null);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [lastOkAt, setLastOkAt] = useState<Date | null>(null);
    const [pollFailed, setPollFailed] = useState<string | null>(null);
    const inFlightSince = useRef(0);
    const sharedHandoff = useRef<string | null>(null);

    const [text, setText] = useState("");
    const [subject, setSubject] = useState("");
    const [channel, setChannel] = useState<"auto" | "whatsapp" | "email">("auto");
    const [newThread, setNewThread] = useState(false);
    const [ackOptOut, setAckOptOut] = useState(false);
    const [sending, setSending] = useState(false);
    const [sendError, setSendError] = useState<string | null>(null);

    const clientIdRef = useRef<string | null>(null); // reused when retrying the same request
    const endRef = useRef<HTMLDivElement>(null);
    const stickToBottom = useRef(true);
    const scrollRef = useRef<HTMLDivElement>(null);

    // Resolve the real customer id (the list can carry a phone number instead).
    useEffect(() => {
        let alive = true;
        setResolving(true);
        fetchHandoffState({ customer_id: customerId, phone, email }).then((r) => {
            if (!alive) return;
            setResolvedId(r?.customer_id || null);
            setResolving(false);
        });
        return () => {
            alive = false;
        };
    }, [customerId, phone, email]);

    const merge = useCallback((incoming: ChatMessage[], keepOptimistic = true) => {
        setMessages((prev) => {
            const map = new Map<string, ChatMessage>();
            prev.filter((m) => !m.optimistic || keepOptimistic).forEach((m) => map.set(m.id, m));
            incoming.forEach((m) => map.set(m.id, m));
            return Array.from(map.values()).sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
        });
    }, []);

    const load = useCallback(
        async (silent = false) => {
            if (!resolvedId) return;
            if (silent && Date.now() - inFlightSince.current < 20_000) return; // don't stack requests while one is running
            inFlightSince.current = Date.now();
            if (!silent) setLoading(true);
            const res = await getChat(resolvedId, { limit: 50 });
            inFlightSince.current = 0;
            if (!res.ok) {
                if (!silent) setLoadError(res);
                else setPollFailed(res.message || res.error_code);
                setLoading(false);
                return;
            }
            setLoadError(null);
            setPollFailed(null);
            setLastOkAt(new Date());
            setChat(res);
            // Tell the banner / header controls what the live state is, so they never contradict the chat.
            const h = res.handoff;
            const key = `${resolvedId}|${h?.active}|${h?.mode}|${h?.until}`;
            if (h && sharedHandoff.current !== key) {
                sharedHandoff.current = key;
                window.dispatchEvent(
                    new CustomEvent("spectra-handoff-changed", {
                        detail: {
                            source: "staff-chat",
                            customerId: resolvedId,
                            handoff: { active: !!h.active, mode: h.mode ?? null, until: h.until ?? null, at: h.since ?? null, by: h.by ?? null },
                        },
                    })
                );
            }
            // Drop optimistic rows once the server has the real ones.
            setMessages((prev) => {
                const map = new Map<string, ChatMessage>();
                prev.filter((m) => !m.optimistic).forEach((m) => map.set(m.id, m));
                res.messages.forEach((m) => map.set(m.id, m));
                return Array.from(map.values()).sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
            });
            setLoading(false);
        },
        [resolvedId]
    );

    useEffect(() => {
        if (resolvedId) load();
    }, [resolvedId, load]);

    // Poll while the tab is open (and the page is visible).
    useEffect(() => {
        if (!resolvedId) return;
        const t = setInterval(() => {
            if (document.visibilityState === "visible" && !sending) load(true);
        }, POLL_MS);
        // Catch up immediately when the user comes back to this tab/window.
        const onWake = () => {
            if (document.visibilityState === "visible") load(true);
        };
        document.addEventListener("visibilitychange", onWake);
        window.addEventListener("focus", onWake);
        return () => {
            clearInterval(t);
            document.removeEventListener("visibilitychange", onWake);
            window.removeEventListener("focus", onWake);
        };
    }, [resolvedId, load, sending]);

    // Reload right away when staff pause/resume the AI from the header.
    useEffect(() => {
        const onChange = (e: Event) => {
            const d = (e as CustomEvent).detail;
            if (d?.source !== "staff-chat" && d?.customerId === resolvedId) load(true);
        };
        window.addEventListener("spectra-handoff-changed", onChange);
        return () => window.removeEventListener("spectra-handoff-changed", onChange);
    }, [resolvedId, load]);

    useEffect(() => {
        if (stickToBottom.current) endRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    const loadOlder = async () => {
        if (!resolvedId || !chat?.next_before) return;
        setLoadingOlder(true);
        stickToBottom.current = false;
        const res = await getChat(resolvedId, { limit: 50, before: chat.next_before });
        setLoadingOlder(false);
        if (res.ok) {
            merge(res.messages);
            setChat((c) => (c ? { ...c, has_more: res.has_more, next_before: res.next_before } : c));
        }
    };

    const effectiveChannel: "whatsapp" | "email" | null = useMemo(() => {
        if (!chat) return null;
        return channel === "auto" ? chat.reply_channel.channel : channel;
    }, [chat, channel]);

    const handoffActive = !!chat?.handoff?.active;
    const needsSubject = effectiveChannel === "email" && (newThread || !chat?.email.can_reply_in_thread);
    const limit = effectiveChannel === "email" ? MAX_EMAIL : MAX_WA;
    const optedOutEmail = effectiveChannel === "email" && !!chat?.email.opted_out;

    const disabledReason: string | null = !chat
        ? null
        : !handoffActive
          ? "Take over this customer to reply (use Pause AI above)."
          : channel === "auto" && !chat.reply_channel.channel
            ? REASON_TEXT.NO_CHANNEL
            : channel === "whatsapp" && !chat.whatsapp.window?.open
              ? "WhatsApp is closed until the customer writes again. Send by email instead."
              : channel === "email" && !chat.email.address
                ? "No email on file for this customer."
                : null;

    const canSubmit =
        !!chat &&
        !disabledReason &&
        !sending &&
        text.trim().length > 0 &&
        text.length <= limit &&
        (!needsSubject || subject.trim().length > 0) &&
        (!optedOutEmail || ackOptOut);

    const doSend = async (opts: { text: string; channel: "auto" | "whatsapp" | "email"; subject?: string; newThread?: boolean; ack?: boolean; reuseId?: boolean }) => {
        if (!resolvedId) return;
        setSending(true);
        setSendError(null);
        if (!opts.reuseId || !clientIdRef.current) clientIdRef.current = newClientMessageId();
        const clientId = clientIdRef.current;

        const optimisticChannel =
            opts.channel === "auto" ? (chat?.reply_channel.channel === "email" ? "EMAIL" : "WHATSAPP") : opts.channel === "email" ? "EMAIL" : "WHATSAPP";
        const optimistic: ChatMessage = {
            id: `optimistic-${clientId}`,
            channel: optimisticChannel as any,
            status: "PENDING",
            from: "STAFF",
            at: new Date().toISOString(),
            subject: opts.subject || null,
            text: opts.text,
            optimistic: true,
        };
        stickToBottom.current = true;
        merge([optimistic]);

        const res = await sendMessage({
            customer_id: resolvedId,
            channel: opts.channel,
            text: opts.text,
            ...(opts.subject ? { subject: opts.subject.trim() } : {}),
            ...(opts.newThread ? { new_thread: true } : {}),
            ...(opts.ack ? { acknowledge_opt_out: true } : {}),
            client_message_id: clientId!,
        });
        setSending(false);

        if (!res.ok) {
            // Remove the optimistic bubble; the server has the real FAILED row if the send was attempted.
            setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
            // Network error: keep the same client id so a retry can never double-send.
            if (res.error_code !== "NETWORK_ERROR") clientIdRef.current = null;
            setSendError(
                res.error_code === "OPTED_OUT_CONFIRM"
                    ? "This customer opted out. Tick “The customer asked us to reply” to send."
                    : res.error_code === "HANDOFF_NOT_ACTIVE"
                      ? "Take over this customer first (Pause AI)."
                      : res.error_code === "NOT_IN_TEST_LIST"
                        ? "While testing, live sends only work for the test customer."
                        : res.message || "Could not send."
            );
            load(true);
            return false;
        }
        clientIdRef.current = null;
        await load(true);
        return true;
    };

    const onSend = async () => {
        if (!canSubmit) return;
        const ok = await doSend({
            text: text.trim(),
            channel,
            subject: needsSubject ? subject : undefined,
            newThread,
            ack: optedOutEmail ? ackOptOut : false,
            reuseId: true,
        });
        if (ok) {
            setText("");
            setSubject("");
            setNewThread(false);
            setAckOptOut(false);
        }
    };

    const onRetry = async (m: ChatMessage) => {
        await doSend({
            text: m.text,
            channel: m.channel === "EMAIL" ? "email" : "whatsapp",
            subject: m.channel === "EMAIL" ? (m.subject || undefined) : undefined,
            ack: m.channel === "EMAIL" ? chat?.email.opted_out : false,
        });
    };

    // ---------- render ----------
    if (resolving || (loading && !chat && !loadError)) {
        return (
            <div className="flex-1 flex items-center justify-center text-slate-500 gap-2 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading chat…
            </div>
        );
    }
    if (!resolvedId) {
        return (
            <div className="flex-1 flex items-center justify-center p-6 text-center text-sm text-slate-500">
                This contact has no customer record yet, so staff chat is not available.
            </div>
        );
    }
    if (loadError && !chat) {
        const denied = loadError.error_code === "UNAUTHORIZED_STAFF" || loadError.error_code === "STAFF_REQUIRED";
        return (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <AlertCircle className="h-6 w-6 text-rose-500" />
                <p className="text-sm text-slate-700 max-w-sm">
                    {denied ? `You don't have access to staff chat (${loadError.error_code}): ${loadError.message}` : loadError.message}
                </p>
                {!denied && (
                    <button
                        type="button"
                        onClick={() => load()}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                    >
                        Retry
                    </button>
                )}
            </div>
        );
    }
    if (!chat) return null;

    const h = chat.handoff;
    const wa = chat.whatsapp;

    return (
        <div className="flex flex-col flex-1 min-h-0">
            {/* Handoff status */}
            <div
                className={`shrink-0 px-4 py-2 text-xs flex items-center gap-2 border-b ${
                    handoffActive ? "bg-rose-50 text-rose-800 border-rose-200" : "bg-slate-50 text-slate-600 border-slate-200"
                }`}
            >
                <Hand className="h-3.5 w-3.5 shrink-0" />
                {handoffActive ? (
                    <span>
                        <strong>Staff are handling this customer</strong>
                        {h.since ? ` since ${formatDubai(h.since)}` : ""}
                        {h.by ? ` by ${h.by}` : ""}
                        {h.mode === "PERMANENT" ? " (until resumed)" : h.until ? ` (until ${formatDubai(h.until)})` : ""}.
                    </span>
                ) : (
                    <span>The AI is active. Pause AI above to take over and reply from here.</span>
                )}
                <span className="ml-auto flex shrink-0 items-center gap-1.5 text-[10px] font-semibold">
                    {pollFailed ? (
                        <>
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            <span className="text-amber-700" title={pollFailed}>Live updates paused</span>
                            <button type="button" onClick={() => load(true)} className="underline text-slate-700">Retry</button>
                        </>
                    ) : (
                        <>
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="text-slate-500">Live{lastOkAt ? ` · ${lastOkAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : ""}</span>
                        </>
                    )}
                </span>
            </div>

            {/* Messages */}
            <div
                ref={scrollRef}
                className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3"
                onScroll={(e) => {
                    const el = e.currentTarget;
                    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
                }}
            >
                {chat.has_more && (
                    <div className="text-center">
                        <button
                            type="button"
                            disabled={loadingOlder}
                            onClick={loadOlder}
                            className="rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                        >
                            {loadingOlder ? "Loading…" : "Load older messages"}
                        </button>
                    </div>
                )}
                {messages.length === 0 && <p className="text-center text-sm text-slate-400 py-10">No messages yet.</p>}
                {messages.map((m) => {
                    const mine = m.from !== "CUSTOMER";
                    const failed = m.status === "FAILED";
                    const bubble = failed
                        ? "bg-rose-50 border border-rose-300 text-rose-900"
                        : m.from === "CUSTOMER"
                          ? "bg-white border border-slate-200 text-slate-900"
                          : m.from === "STAFF"
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-200 text-slate-800";
                    return (
                        <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                            <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm ${bubble} ${mine ? "rounded-tr-sm" : "rounded-tl-sm"}`}>
                                <div className="flex items-center gap-1.5 mb-1 text-[10px] font-bold uppercase tracking-wide opacity-80">
                                    {m.channel === "EMAIL" ? <Mail className="h-3 w-3" /> : <MessageCircle className="h-3 w-3" />}
                                    <span>
                                        {m.from === "CUSTOMER" ? "Customer" : m.from === "STAFF" ? `Staff${m.staff ? ` · ${m.staff}` : ""}` : "Sent automatically"}
                                    </span>
                                </div>
                                {m.channel === "EMAIL" && m.subject && <div className="text-xs font-bold mb-1">{m.subject}</div>}
                                <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                                    {m.channel === "WHATSAPP" ? renderFormatted(m.text || "") : m.text}
                                </p>
                                {m.attachments && m.attachments.length > 0 && (
                                    <div className="mt-1.5 space-y-0.5">{m.attachments.map((a, i) => attachmentLink(a, i))}</div>
                                )}
                                {failed && (
                                    <div className="mt-2 flex items-center gap-2 text-xs">
                                        <span className="font-semibold">Not sent{m.error ? `: ${m.error}` : ""}</span>
                                        <button
                                            type="button"
                                            disabled={sending}
                                            onClick={() => onRetry(m)}
                                            className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                                        >
                                            <RotateCcw className="h-3 w-3" /> Retry
                                        </button>
                                    </div>
                                )}
                            </div>
                            <div className="mt-0.5 px-1 flex items-center gap-1 text-[10px] text-slate-400">
                                {new Date(m.at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                                {mine && (
                                    <span className={failed ? "text-rose-500" : ""}>
                                        <StatusTicks status={m.status} />
                                    </span>
                                )}
                            </div>
                        </div>
                    );
                })}
                <div ref={endRef} />
            </div>

            {/* Composer */}
            <div className="shrink-0 border-t border-slate-200 bg-white p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-slate-500 uppercase text-[10px]">Send by</span>
                    {(["auto", "whatsapp", "email"] as const).map((c) => (
                        <button
                            key={c}
                            type="button"
                            onClick={() => setChannel(c)}
                            className={`rounded-full border px-2.5 py-0.5 font-bold ${
                                channel === c ? "bg-slate-900 border-slate-900 text-white" : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
                            }`}
                        >
                            {c === "auto" ? `Auto${chat.reply_channel.channel ? ` (${chat.reply_channel.channel})` : ""}` : c === "whatsapp" ? "WhatsApp" : "Email"}
                        </button>
                    ))}
                </div>

                <p className="text-[11px] text-slate-500">
                    {channel === "auto" && REASON_TEXT[chat.reply_channel.reason] ? `${REASON_TEXT[chat.reply_channel.reason]}. ` : ""}
                    {effectiveChannel === "whatsapp" && wa.window?.open && wa.window.closes_at
                        ? `You can reply on WhatsApp until ${formatDubai(wa.window.closes_at)}.`
                        : ""}
                    {effectiveChannel === "email" && chat.email.address
                        ? chat.email.can_reply_in_thread && !newThread
                            ? `Replies in the email thread: Re: ${chat.email.reply_subject || ""}`
                            : "Starts a new email."
                        : ""}
                </p>

                {effectiveChannel === "email" && chat.email.can_reply_in_thread && (
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input type="checkbox" checked={newThread} onChange={(e) => setNewThread(e.target.checked)} />
                        Start a new email instead of replying in the thread
                    </label>
                )}
                {needsSubject && (
                    <input
                        value={subject}
                        maxLength={150}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Email subject"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
                    />
                )}
                {optedOutEmail && (
                    <label className="flex items-start gap-2 text-xs text-rose-700">
                        <input type="checkbox" className="mt-0.5" checked={ackOptOut} onChange={(e) => setAckOptOut(e.target.checked)} />
                        This customer opted out of messages. Tick if the customer asked us to reply.
                    </label>
                )}

                <div className="flex items-end gap-2">
                    <textarea
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        disabled={!!disabledReason}
                        rows={3}
                        placeholder={disabledReason || (effectiveChannel === "whatsapp" ? "Type a WhatsApp message… (*bold*, _italic_)" : "Type your message…")}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                                e.preventDefault();
                                onSend();
                            }
                        }}
                        className="flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 disabled:bg-slate-100 disabled:cursor-not-allowed"
                    />
                    <button
                        type="button"
                        disabled={!canSubmit}
                        onClick={onSend}
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed"
                    >
                        {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        Send
                    </button>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Ctrl+Enter to send</span>
                    <span className={text.length > limit ? "text-rose-600 font-bold" : ""}>
                        {text.length}/{limit}
                    </span>
                </div>
                {sendError && <p className="text-xs text-rose-600">{sendError}</p>}
                {chat.test_only && <p className="text-[10px] text-amber-600">Testing mode: live sends only work for the test customer.</p>}
            </div>
        </div>
    );
}
