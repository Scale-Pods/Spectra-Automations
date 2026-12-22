"use client";

import React, { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    RefreshCw,
    Download,
    MessageSquare,
    User,
    Bot,
    Link as LinkIcon,
    Check
} from "lucide-react";
import { ConsolidatedLead } from "@/lib/leads-utils";
import { useData } from "@/context/DataContext";
import { FollowUpBossButton } from "@/components/ui/followup-boss-button";
import { HandoffControls } from "@/components/dashboard/human-handoff";
import { StaffChat } from "@/components/dashboard/staff-chat";

import { parseMsgDate, cleanMessageContent } from "@/lib/reply-utils";
import { ChatAttachmentPreview, MessageAttachment } from "@/components/chat/chat-attachment-preview";
import { linkAttachmentsToMessages } from "@/lib/attachment-utils";

function parseActivityContent(content: string, summary?: string): any[] {
    if (!content) {
        if (summary) {
            return [{
                type: 'user' as const,
                content: summary,
                label: 'User Reply',
                date: null as string | null,
                sequence: 1,
            }];
        }
        return [];
    }
    
    // Ensure speaker headers starting on glued lines are split into separate lines
    let normalized = content.replace(/(User|AI|Agent|Bot|Template)\s*(?:\[([^\]]+)\])?\s*:/gi, '\n$&');

    const messages: any[] = [];
    const lines = normalized.split('\n');
    let currentMsg: any = null;
    let seq = 0;
    let lastKey = '';

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        // Skip standalone stage headers like W.P_1, Stage 1
        if (/^W\.P_\d+$/i.test(line) || /^Stage\s*\d+/i.test(line)) continue;

        // Check for speaker headers like User [2026-10-06 17:23]: or AI [timestamp]: or User: or Agent:
        const match = line.match(/^(User|AI|Agent|Bot|Template)\s*(?:\[([^\]]+)\])?\s*:(.*)$/i);
        if (match) {
            const speaker = match[1].toUpperCase();
            const rawTs = match[2] ? match[2].trim() : null;
            const textPart = match[3] ? match[3].trim() : '';

            const isUser = speaker === 'USER';
            let dateIso: string | null = null;
            if (rawTs) {
                const parsedDate = parseMsgDate(rawTs) || new Date(rawTs.includes('T') ? rawTs : rawTs.replace(' ', 'T'));
                if (parsedDate && !isNaN(parsedDate.getTime())) {
                    dateIso = parsedDate.toISOString();
                }
            }

            const cleanText = textPart ? cleanMessageContent(textPart, isUser ? 'User Reply' : 'Outreach Message') : '';
            const key = `${speaker}:${cleanText}`;
            if (key === lastKey && cleanText !== '') continue;
            lastKey = key;

            currentMsg = {
                type: isUser ? ('user' as const) : ('bot' as const),
                content: cleanText,
                label: isUser ? 'User' : (speaker === 'TEMPLATE' ? 'Template' : 'Spectra AI'),
                date: dateIso,
                sequence: ++seq,
            };
            messages.push(currentMsg);
            continue;
        }

        // Check for timestamp lines
        const parsedDate = parseMsgDate(line);
        if (parsedDate && messages.length > 0) {
            if (!messages[messages.length - 1].date) {
                messages[messages.length - 1].date = parsedDate.toISOString();
            }
            continue;
        }

        // Continuation of current message content or fallback initial message
        if (messages.length > 0) {
            const prev = messages[messages.length - 1];
            prev.content = (prev.content ? prev.content + '\n' : '') + line;
        } else {
            const cleanText = cleanMessageContent(line, 'Outreach Message');
            currentMsg = {
                type: 'bot' as const,
                content: cleanText,
                label: 'Spectra AI',
                date: null as string | null,
                sequence: ++seq,
            };
            messages.push(currentMsg);
        }
    }

    // Clean up message contents
    messages.forEach(msg => {
        if (msg.content) {
            msg.content = msg.content.replace(/\\$/, '').trim();
            msg.content = cleanMessageContent(msg.content, summary || (msg.type === 'user' ? 'Lead Replied' : 'Outreach Message'));
        }
    });

    return messages;
}

interface WhatsAppChatDetailProps {
    customerId: string;
    onClose?: () => void;
    initialLead?: ConsolidatedLead;
}

const EMPTY_LEADS: any[] = [];
const EMPTY_MESSAGES: any[] = [];

export function WhatsAppChatDetail({ customerId, onClose, initialLead }: WhatsAppChatDetailProps) {
    let dataContext: any = {};
    try {
        dataContext = useData();
    } catch (e) {
        // Fallback for public view without DataProvider
    }
    const { leads: allLeads = EMPTY_LEADS, loadingLeads = false, refreshLeads } = dataContext;
    const loadedOnce = React.useRef(false);
    const [lead, setLead] = useState<ConsolidatedLead | null>(initialLead || null);
    const [loading, setLoading] = useState(true);
    const [messages, setMessages] = useState<any[]>([]);
    const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
    const [copied, setCopied] = useState(false);
    const [view, setView] = useState<"timeline" | "staff">("timeline");

    const handleCopyLink = () => {
        if (!lead && !customerId) return;
        const baseUrl = window.location.origin;
        // Use customer_id from messages table as the unique factor for the URL
        const msgCustomerId =
            (lead as any)?.customer_id ||
            (lead as any)?.messages?.find((m: any) => m.customer_id)?.customer_id ||
            (messages && messages.find((m: any) => m.customer_id)?.customer_id) ||
            (lead as any)?.id ||
            customerId;
        const shareUrl = `${baseUrl}/share/whatsapp/${encodeURIComponent(msgCustomerId)}`;

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(shareUrl).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
            }).catch(err => {
                console.error("Failed to copy link:", err);
            });
        } else {
            const textArea = document.createElement("textarea");
            textArea.value = shareUrl;
            document.body.appendChild(textArea);
            textArea.select();
            try {
                document.execCommand('copy');
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
            } catch (err) {
                console.error("Fallback copy failed:", err);
            }
            document.body.removeChild(textArea);
        }
    };

    useEffect(() => {
        let isMounted = true;

        async function loadLeadData() {
            if (!initialLead && loadingLeads) {
                setLoading(true);
                return;
            }

            if (!loadedOnce.current) setLoading(true); // background refreshes must not flash the spinner
            const searchVal = String(customerId).toLowerCase().trim();
            const freshLead = allLeads.find((l: any) => {
                if (String(l.customer_id || '').toLowerCase() === searchVal) return true;
                if (String(l.id).toLowerCase() === searchVal) return true;
                if (l.phone) {
                    const lPhoneReplaced = String(l.phone).replace(/\D/g, '');
                    const searchReplaced = searchVal.replace(/\D/g, '');
                    if (searchReplaced && lPhoneReplaced === searchReplaced) return true;
                }
                return false;
            }) || null;
            // Prefer the freshest copy from the shared data (it updates every few seconds) over the snapshot the list passed in.
            let found: any = (freshLead && (freshLead as any).messages ? freshLead : null) || initialLead || freshLead || null;

            if (!found) {
                try {
                    const actRes = await fetch(`/api/activity?channel=WhatsApp&search=${encodeURIComponent(customerId)}`);
                    let actLogs: any[] = [];
                    if (actRes.ok) {
                        const actData = await actRes.json();
                        actLogs = actData.activities || [];
                    }

                    const leadsRes = await fetch(`/api/whatsapp-leads`);
                    if (leadsRes.ok) {
                        const data = await leadsRes.json();
                        const nr_wf = data.nr_wf || [];
                        const followup = data.followup || [];
                        const nurture = data.nurture || [];
                        const owners = data.owners || [];
                        const wa_activity = data.wa_activity || [];
                        const allFetched = [...nr_wf, ...followup, ...nurture, ...owners, ...wa_activity];

                        found = allFetched.find((l: any) => {
                            if (String(l.customer_id || '').toLowerCase() === searchVal) return true;
                            if (String(l.id || l["Lead ID"]).toLowerCase() === searchVal) return true;
                            if (l.phone || l.Phone || l.lead_phone) {
                                const lPhoneReplaced = String(l.phone || l.Phone || l.lead_phone).replace(/\D/g, '');
                                const searchReplaced = searchVal.replace(/\D/g, '');
                                if (searchReplaced && lPhoneReplaced === searchReplaced) return true;
                            }
                            return false;
                        }) || null;
                    }

                    if (!found && actLogs.length > 0) {
                        const first = actLogs[0];
                        found = {
                            id: first.lead_id || customerId,
                            name: first.lead_name || "WhatsApp Contact",
                            phone: first.lead_phone || customerId,
                            email: first.lead_email || "",
                            source_loop: first.campaign || first.source_loop || "WhatsApp",
                            status: first.status || "delivered",
                            content: first.content,
                            summary: first.summary
                        } as any;
                    }

                    if (!found) {
                        found = {
                            id: customerId,
                            name: customerId,
                            phone: customerId,
                            source_loop: "WhatsApp"
                        } as any;
                    }
                } catch (e) {
                    console.error("Error fetching WhatsApp lead:", e);
                }
            }

            if (!isMounted) return;

            if (found) {
                const rawName = (found as any).name || (found as any)["Name"] || "";
                const isPhoneNumber = /^\+?\d[\d\s\-().]{4,}$/.test(rawName.trim());
                const normalized = {
                    ...found,
                    name: rawName && !isPhoneNumber ? rawName : (customerId || "Unknown"),
                    phone: (found as any).phone || (found as any)["Phone"] || (found as any).lead_phone || customerId || "",
                    email: (found as any).email || (found as any)["Email"] || (found as any).lead_email || "",
                    source_loop: (found as any).source_loop || (found as any).campaign || "—",
                } as any;
                setLead(normalized);
                const f = found as any;
                let timeline: any[] = [];

                if (f.messages && Array.isArray(f.messages) && f.messages.length > 0) {
                    timeline = f.messages.map((m: any, idx: number) => ({
                        id: m.id,
                        customer_id: m.customer_id,
                        raw: m,
                        type: m.direction === 'INBOUND' ? 'user' : 'bot',
                        content: m.body_text || m.subject || '',
                        label: m.direction === 'INBOUND' ? 'User' : (m.provider || 'Spectra AI'),
                        date: m.sent_or_received_at || m.created_at,
                        sequence: idx + 1,
                        tsStatus: m.status
                    }));
                } else {
                    const rawContent = f.content || f.WA_text || f.whatsapp_text || f["WA_text"];
                    if (rawContent) {
                        timeline = parseActivityContent(rawContent, f.summary || f.WA_note);
                    } else {
                    const parseMsg = (raw: any, label: string, type: 'bot' | 'user', sequence: number) => {
                        if (!raw || !String(raw).trim()) return null;
                        const rawStr = String(raw).trim();
                        if (["no", "none", "0", "false"].includes(rawStr.toLowerCase())) return null;

                        const dateObj = parseMsgDate(rawStr);
                        const dateIso = dateObj ? dateObj.toISOString() : null;

                        const clean = cleanMessageContent(rawStr, f.summary || f.note || (type === 'user' ? 'Lead replied via WhatsApp' : 'Outreach Message'));

                        return {
                            type,
                            content: clean,
                            label,
                            date: dateIso,
                            sequence
                        };
                    };

                    const parseTsDate = (tsRaw: string | null): string | null => {
                        if (!tsRaw) return null;
                        const lastDash = tsRaw.lastIndexOf(' - ');
                        if (lastDash === -1) return null;
                        const datePart = tsRaw.slice(lastDash + 3).trim();
                        const d = parseMsgDate(datePart);
                        return d ? d.toISOString() : null;
                    };

                    let seq = 1;

                    for (let i = 1; i <= 12; i++) {
                        const raw = f[`W.P_${i}`] || f.stage_data?.[`WhatsApp ${i}`];
                        if (!raw) continue;
                        const tsRaw: string | null = f[`W.P_${i} TS`] || null;
                        const msg = parseMsg(raw, `W.P_${i}`, 'bot', seq++);
                        if (msg) {
                            (msg as any).tsStatus = tsRaw;
                            if (!msg.date) msg.date = parseTsDate(tsRaw);
                            timeline.push(msg);
                        }
                    }

                    for (let i = 1; i <= 10; i++) {
                        const rRaw = f[`W.P_Replied_${i}`] || f[`W.P_Replied ${i}`];
                        const rMsg = parseMsg(rRaw, `W.P_Replied ${i}`, 'user', seq++);
                        if (rMsg) timeline.push(rMsg);

                        const fRaw = f[`W.P_FollowUp_${i}`] || f[`W.P_FollowUp ${i}`];
                        const fTsRaw: string | null = f[`W.P_FollowUp_TS${i}`] || null;
                        const fMsg = parseMsg(fRaw, `W.P_FollowUp ${i}`, 'bot', seq++);
                        if (fMsg) {
                            (fMsg as any).tsStatus = fTsRaw;
                            if (!fMsg.date) fMsg.date = parseTsDate(fTsRaw);
                            timeline.push(fMsg);
                        }
                    }

                    if (timeline.length === 0) {
                        const rRaw = f.WP_Replied_track || f.whatsapp_replied || f.email_replied || f.replied;
                        if (rRaw && !["no", "none", "0", "false"].includes(String(rRaw).toLowerCase().trim())) {
                            const d = parseMsgDate(rRaw) || (f.replied_at ? new Date(f.replied_at) : null) || (f.created_at ? new Date(f.created_at) : null);
                            const text = cleanMessageContent(rRaw, f.summary || f.note || "Lead Replied via WhatsApp");
                            timeline.push({
                                type: 'user',
                                content: text,
                                label: 'User Reply',
                                date: d ? d.toISOString() : null,
                                sequence: 1
                            });
                        }
                    }
                }
            }

            setMessages(timeline);

            // Fetch attachments matching customer_id
            const effectiveCustId =
                (found as any)?.customer_id ||
                (found as any)?.id ||
                customerId;
            const effectiveEworksId = (found as any)?.eworks_customer_id;

            try {
                const attUrl = `/api/messages/attachments?customer_id=${encodeURIComponent(effectiveCustId)}${effectiveEworksId ? `&eworks_customer_id=${effectiveEworksId}` : ''}`;
                const attRes = await fetch(attUrl);
                if (attRes.ok) {
                    const attData = await attRes.json();
                    if (isMounted) {
                        setAttachments(attData.attachments || []);
                    }
                }
            } catch (err) {
                console.error("Error fetching attachments in WhatsAppChatDetail:", err);
            }
            } else {
                setLead(null);
                setMessages(EMPTY_MESSAGES);
                setAttachments([]);
            }
            loadedOnce.current = true;
            setLoading(false);
        }

        loadLeadData();

        return () => {
            isMounted = false;
        };
    }, [customerId, allLeads, loadingLeads, initialLead]);

    // Keep the timeline live: pull fresh conversations every few seconds while this tab is visible.
    useEffect(() => {
        if (view !== "timeline" || typeof refreshLeads !== "function") return;
        const t = setInterval(() => {
            if (document.visibilityState === "visible") refreshLeads({ force: true });
        }, 15000);
        return () => clearInterval(t);
    }, [view, refreshLeads]);

    // Fill missing timestamps by scanning neighbors and falling back to lead created_at
    const messagesWithDates = React.useMemo(() => {
        if (messages.length === 0) return messages;
        let lastDate: string | null = null;
        const fallbackDate = lead?.created_at || null;
        return messages.map((msg, idx) => {
            if (msg.date) {
                lastDate = msg.date;
                return msg;
            }
            let nextDate: string | null = null;
            for (let j = idx + 1; j < messages.length; j++) {
                if (messages[j].date) {
                    nextDate = messages[j].date;
                    break;
                }
            }
            const resolved = lastDate || nextDate || fallbackDate;
            return { ...msg, date: resolved };
        });
    }, [messages, lead]);

    // Link attachments to messages (matching by exact message_id or AI summary content)
    const messagesWithAttachments = React.useMemo(() => {
        const { messagesWithAttachments: mapped, unlinkedAttachments } = linkAttachmentsToMessages(messagesWithDates, attachments);
        if (unlinkedAttachments.length > 0 && mapped.length > 0) {
            const lastInbound = [...mapped].reverse().find(m => m.type === 'user');
            if (lastInbound) {
                lastInbound.attachments = [...(lastInbound.attachments || []), ...unlinkedAttachments];
            } else {
                mapped[mapped.length - 1].attachments = [
                    ...(mapped[mapped.length - 1].attachments || []),
                    ...unlinkedAttachments
                ];
            }
        }
        return mapped;
    }, [messagesWithDates, attachments]);

    const messagesEndRef = React.useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (messagesWithAttachments.length > 0) {
            setTimeout(() => {
                messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
            }, 100);
        }
    }, [messagesWithAttachments]);

    if (loading) {
        return (
            <div className="h-[500px] flex flex-col items-center justify-center space-y-4 text-[var(--label-tertiary)]">
                <RefreshCw className="h-8 w-8 animate-spin text-emerald-500" />
                <p className="font-medium">Fetching conversation history...</p>
            </div>
        );
    }

    if (!lead) {
        return (
            <div className="h-[500px] flex flex-col items-center justify-center space-y-4 text-[var(--label-tertiary)]">
                <MessageSquare className="h-12 w-12 opacity-20" />
                <p className="font-medium">Lead not found</p>
                {onClose && <Button variant="outline" onClick={onClose}>Close</Button>}
            </div>
        );
    }

    return (
        <div className="space-y-6 flex flex-col h-full overflow-hidden max-h-[85vh]">
            {/* Header */}
            <div className="flex items-center justify-between shrink-0">
                <div>
                    <div className="flex items-center gap-2">
                        <h2 className="text-xl font-bold text-[var(--label-primary)]">{lead.name}</h2>
                        {((lead as any).status || (lead as any).curr_lead_status) && (
                            <Badge className="bg-blue-100 text-blue-700 border-none text-[10px] font-bold uppercase">
                                {String((lead as any).status || (lead as any).curr_lead_status)}
                            </Badge>
                        )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[var(--label-secondary)] mt-0.5">
                        <span>{lead.phone}</span>
                        {lead.email && (
                            <>
                                <span>•</span>
                                <span>{lead.email}</span>
                            </>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-2 pr-12 flex-wrap justify-end">
                    <HandoffControls
                        customerId={(lead as any).customer_id || (lead as any).id || customerId}
                        phone={lead.phone}
                        email={lead.email}
                    />
                    <FollowUpBossButton lead={lead} variant="button" />
                    <Button
                        variant="default"
                        size="sm"
                        className={`gap-2 text-[10px] font-bold uppercase transition-all shadow-[var(--glass-shadow)] ${copied ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700 text-white'}`}
                        onClick={handleCopyLink}
                    >
                        {copied ? <Check className="h-3.5 w-3.5" /> : <LinkIcon className="h-3.5 w-3.5" />}
                        {copied ? 'Copied' : 'Share Link'}
                    </Button>
                </div>
            </div>

            {/* Content */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 overflow-hidden min-h-0">
                {/* Chat timeline */}
                <div className="lg:col-span-2 flex flex-col bg-[var(--glass-fill)] border border-[var(--separator)] rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_8px_rgba(0,0,0,0.06)] overflow-hidden h-full min-h-0">
                    <div className="bg-[var(--glass-fill)] border-b border-[var(--separator)] p-3 px-4 flex justify-between items-center shrink-0">
                        <div className="flex items-center gap-1.5">
                            {([["timeline", "Conversation Timeline"], ["staff", "Staff Chat"]] as const).map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => setView(key)}
                                    className={`rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
                                        view === key
                                            ? "bg-slate-900 border-slate-900 text-white"
                                            : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                        {view === "timeline" && <div className="text-[10px] text-[var(--label-tertiary)] font-bold">{messages.length} Messages</div>}
                    </div>

                    {view === "staff" && (
                        <StaffChat
                            customerId={(lead as any).customer_id || (lead as any).handoff_customer_id || (lead as any).id || customerId}
                            phone={lead.phone}
                            email={lead.email}
                        />
                    )}

                    <div className={`flex-1 overflow-y-auto p-4 space-y-6 min-h-0 ${view === "staff" ? "hidden" : ""}`}>
                        {messagesWithAttachments.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-[var(--label-tertiary)] space-y-2">
                                <MessageSquare className="h-10 w-10 opacity-20" />
                                <p className="text-sm">No WhatsApp messages found in database.</p>
                            </div>
                        ) : (
                            <>
                                {messagesWithAttachments.map((msg, idx) => {
                                    // Build delivery-status pill for outgoing messages
                                    let tsPill: React.ReactNode = null;
                                    if (msg.type === 'bot' && (msg as any).tsStatus) {
                                        const raw = String((msg as any).tsStatus);
                                        const label = raw.split(' - ')[0].trim();
                                        const formatted = label.charAt(0).toUpperCase() + label.slice(1).toLowerCase();
                                        let cls = 'bg-emerald-500/30 text-emerald-100';
                                        if (formatted.includes('Read')) cls = 'bg-blue-400/40 text-blue-100';
                                        if (formatted.includes('Failed')) cls = 'bg-red-400/40 text-red-100';
                                        if (formatted.includes('Sent')) cls = 'bg-white/20 text-emerald-50';
                                        tsPill = (
                                            <span className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full ${cls}`}>
                                                {formatted}
                                            </span>
                                        );
                                    }

                                    return (
                                        <div key={idx} className={`flex flex-col ${msg.type === 'user' ? 'items-start' : 'items-end'}`}>
                                            <div className={`max-w-[85%] rounded-2xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_8px_rgba(0,0,0,0.06)] ${msg.type === 'user'
                                                ? 'bg-[var(--bg-app)] text-[var(--label-primary)] border border-[var(--separator)] rounded-tl-none'
                                                : 'bg-emerald-600 text-white rounded-tr-none'
                                                }`}>
                                                <div className="flex items-center justify-between mb-2 gap-3">
                                                    <span className={`text-[10px] font-bold uppercase tracking-wide flex items-center gap-1 ${msg.type === 'user' ? 'text-[var(--label-tertiary)]' : 'text-emerald-100'}`}>
                                                        {msg.type === 'user' ? (
                                                            <>
                                                                <User className="h-3 w-3" />
                                                                <span>{msg.label || 'User'}</span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Bot className="h-3 w-3" />
                                                                <span>{msg.label || 'Spectra AI'}</span>
                                                            </>
                                                        )}
                                                    </span>
                                                    {tsPill}
                                                </div>
                                                <p className="text-sm leading-relaxed whitespace-pre-wrap font-sans">
                                                    {msg.content}
                                                </p>
                                                {msg.attachments && msg.attachments.length > 0 && (
                                                    <ChatAttachmentPreview
                                                        attachments={msg.attachments}
                                                        isDarkBubble={msg.type !== 'user'}
                                                    />
                                                )}
                                            </div>
                                            {msg.date && (
                                                <span className="text-[10px] text-[var(--label-tertiary)] mt-1 px-1">
                                                    {new Date(msg.date).toLocaleString([], { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                                <div ref={messagesEndRef} />
                            </>
                        )}
                    </div>
                </div>

                {/* Sidebar */}
                <div className="lg:col-span-1 space-y-4 overflow-y-auto pr-1 h-full pb-4">
                    <Card className="border-[var(--separator)] shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_8px_rgba(0,0,0,0.06)] bg-[var(--glass-fill)]">
                        <CardContent className="p-4 space-y-4">
                            <h3 className="text-sm font-bold text-[var(--label-primary)] flex items-center gap-2">
                                <User className="h-4 w-4 text-[var(--label-tertiary)]" /> Lead Information
                            </h3>
                            <div className="space-y-3 text-sm">
                                <div>
                                    <span className="text-[10px] font-bold text-[var(--label-tertiary)] uppercase">Contact info</span>
                                    <p className="font-medium text-[var(--label-primary)] mt-1">{lead.phone}</p>
                                    <p className="text-[var(--label-secondary)] text-xs">{lead.email}</p>
                                </div>
                                {((lead as any).status || (lead as any).curr_lead_status) && (
                                    <div>
                                        <span className="text-[10px] font-bold text-[var(--label-tertiary)] uppercase">Status</span>
                                        <Badge className="mt-1 bg-blue-100 text-blue-700 border-none text-[10px] font-bold uppercase block w-fit">
                                            {String((lead as any).status || (lead as any).curr_lead_status)}
                                        </Badge>
                                    </div>
                                )}
                                {((lead as any).lead_temp || (lead as any).lead_temperature || (lead as any)["Lead Temperature"] || (lead as any).sentiment) && (
                                    <div>
                                        <span className="text-[10px] font-bold text-[var(--label-tertiary)] uppercase">Lead Temperature</span>
                                        <Badge className="mt-1 bg-amber-100 text-amber-800 border-none text-[10px] font-bold uppercase block w-fit">
                                            {String((lead as any).lead_temp || (lead as any).lead_temperature || (lead as any)["Lead Temperature"] || (lead as any).sentiment)}
                                        </Badge>
                                    </div>
                                )}
                                {(lead as any)._source_table ? (
                                    <div>
                                        <span className="text-[10px] font-bold text-[var(--label-tertiary)] uppercase">Source Table</span>
                                        <p className="font-bold text-blue-600 mt-1 text-xs">
                                            {(lead as any)._source_table}
                                        </p>
                                    </div>
                                ) : (
                                    <div>
                                        <span className="text-[10px] font-bold text-[var(--label-tertiary)] uppercase">Source Table</span>
                                        <p className="font-bold text-blue-600 mt-1 text-xs">
                                            {String(lead.id || lead.source_loop || '').startsWith('intro') || String(lead.source_loop || '').toLowerCase() === 'intro' ? 'nr_wf' : (String(lead.id || lead.source_loop || '').startsWith('followup') || String(lead.source_loop || '').toLowerCase().includes('follow') ? 'followup' : 'nurture')}
                                        </p>
                                    </div>
                                )}
                                {(lead as any).summary ? (
                                    <div>
                                        <span className="text-[10px] font-bold text-[var(--label-tertiary)] uppercase">Summary</span>
                                        <p className="text-xs text-[var(--label-secondary)] mt-1 leading-relaxed">{(lead as any).summary}</p>
                                    </div>
                                ) : null}
                                {(lead as any).action_type ? (
                                    <div>
                                        <span className="text-[10px] font-bold text-[var(--label-tertiary)] uppercase">Action Type</span>
                                        <p className="font-bold text-purple-600 mt-1 text-xs capitalize">{(lead as any).action_type}</p>
                                    </div>
                                ) : null}
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-[var(--separator)] shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_8px_rgba(0,0,0,0.06)] bg-[var(--glass-fill)]">
                        <CardContent className="p-4 space-y-4">
                            <h3 className="text-sm font-bold text-[var(--label-primary)]">Activity Stats</h3>
                            <div className="grid grid-cols-1 gap-2">
                                <StatBox label="Total Messages" value={messages.length} icon={MessageSquare} />
                                <StatBox label="Incoming" value={messages.filter(m => m.type === 'user').length} icon={User} />
                                <StatBox label="Outgoing" value={messages.filter(m => m.type === 'bot').length} icon={Bot} />
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}

function StatBox({ label, value, icon: Icon }: any) {
    return (
        <div className="p-2 px-3 bg-[var(--bg-app)] rounded-lg border border-[var(--separator)] flex items-center justify-between">
            <div className="flex items-center gap-2">
                <Icon className="h-3.5 w-3.5 text-[var(--label-tertiary)]" />
                <span className="text-[10px] text-[var(--label-secondary)] uppercase tracking-wide font-bold">{label}</span>
            </div>
            <span className="text-sm font-bold text-[var(--label-primary)]">{value}</span>
        </div>
    );
}
