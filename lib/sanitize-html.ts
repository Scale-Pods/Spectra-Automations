/** Minimal client-side HTML sanitizer for email previews (no extra dependency). Browser only. */
const BLOCKED = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "LINK", "META", "FORM", "INPUT", "BUTTON", "BASE", "SVG", "MATH"]);

export function sanitizeHtml(html: string): string {
    if (typeof window === "undefined" || !html) return "";
    const doc = new DOMParser().parseFromString(html, "text/html");
    const walk = (node: Element) => {
        Array.from(node.children).forEach((child) => {
            if (BLOCKED.has(child.tagName.toUpperCase())) {
                child.remove();
                return;
            }
            Array.from(child.attributes).forEach((a) => {
                const name = a.name.toLowerCase();
                const val = a.value.trim().toLowerCase();
                if (name.startsWith("on") || name === "srcdoc" || ((name === "href" || name === "src" || name === "xlink:href") && /^(javascript|data|vbscript):/.test(val))) {
                    child.removeAttribute(a.name);
                }
            });
            if (child.tagName === "A") {
                child.setAttribute("target", "_blank");
                child.setAttribute("rel", "noreferrer noopener");
            }
            walk(child);
        });
    };
    walk(doc.body);
    return doc.body.innerHTML;
}
