/**
 * Markdown as HTML for the pages' instructions and confirmation (docs/docs/documentation.md). These texts hold values of
 * the case, so what is made here must be safe whatever the data says: every character is escaped first, and only a small
 * set of Markdown is then turned back into tags that this code makes itself. No HTML of the text is ever passed through.
 *
 * Supported: paragraphs, `#`–`###` headings, `-`/`*` and `1.` lists, **bold**, *italic*, `code`, and [links](https://…)
 * (http, https and mailto only; opened in a new tab). Anything else is shown as the text it is.
 */

const escape = (text: string): string => text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** A link's address, when it is one the pages may send a person to. */
const safeUrl = (raw: string): string | null => {
    const url = raw.replace(/&amp;/g, '&').trim();
    return /^(https?:\/\/|mailto:)[^\s<>"']+$/i.test(url) ? escape(url) : null;
};

/** One line's inline marks, on text that is already escaped. */
function inline(escaped: string): string {
    // code first, and set aside, so nothing inside it is marked up
    const codes: string[] = [];
    let text = escaped.replace(/`([^`]+)`/g, (_, code) => { codes.push(`<code>${code}</code>`); return `\u0000${codes.length - 1}\u0000`; });
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (whole, label, url) => {
        const safe = safeUrl(url);
        return safe ? `<a href="${safe}" target="_blank" rel="noopener noreferrer">${label}</a>` : whole;
    });
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*(?!\*)/g, '$1<em>$2</em>');
    return text.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[Number(i)]);
}

/** The Markdown as HTML, safe to put in a page. '' for nothing. */
export function markdownHtml(markdown: string | undefined | null): string {
    const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
    const out: string[] = [];
    let paragraph: string[] = [];
    let list: { tag: 'ul' | 'ol'; items: string[] } | null = null;
    const flushParagraph = () => { if (paragraph.length) out.push(`<p>${paragraph.map(l => inline(escape(l))).join('<br>')}</p>`); paragraph = []; };
    const flushList = () => { if (list) out.push(`<${list.tag}>${list.items.map(i => `<li>${i}</li>`).join('')}</${list.tag}>`); list = null; };

    for (const line of lines) {
        const heading = /^(#{1,3})\s+(.*)$/.exec(line);
        const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
        const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
        if (!line.trim()) { flushParagraph(); flushList(); continue; }
        if (heading) { flushParagraph(); flushList(); const level = heading[1].length + 3; out.push(`<h${level}>${inline(escape(heading[2]))}</h${level}>`); continue; }
        const item = bullet ?? numbered;
        if (item) {
            flushParagraph();
            const tag = bullet ? 'ul' : 'ol';
            if (list && list.tag !== tag) flushList();
            (list ??= { tag, items: [] }).items.push(inline(escape(item[1])));
            continue;
        }
        flushList();
        paragraph.push(line.trim());
    }
    flushParagraph();
    flushList();
    return out.join('');
}
