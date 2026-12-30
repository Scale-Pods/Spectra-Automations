import { MessageAttachment } from "@/components/chat/chat-attachment-preview";

/**
 * Puts each file under the message it belongs to (by message_id). Files with no matching
 * message are returned separately so the page can list them; they are never guessed onto one.
 */
export function linkAttachmentsToMessages<T extends { id?: string; attachments?: MessageAttachment[]; raw?: any }>(
    messages: T[],
    attachments: MessageAttachment[]
): { messagesWithAttachments: T[]; unlinkedAttachments: MessageAttachment[] } {
    const list: T[] = messages.map(m => ({ ...m, attachments: [...(m.attachments || [])] }));
    const unlinkedAttachments: MessageAttachment[] = [];

    for (const att of attachments || []) {
        const match = att.message_id
            ? list.find(m => m.id === att.message_id || m.raw?.id === att.message_id)
            : undefined;
        if (!match) unlinkedAttachments.push(att);
        else if (!match.attachments!.some(a => a.id === att.id)) match.attachments!.push(att);
    }

    return { messagesWithAttachments: list, unlinkedAttachments };
}
