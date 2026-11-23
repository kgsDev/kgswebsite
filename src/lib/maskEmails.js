// src/lib/maskEmails.js
// Hides email addresses in rendered HTML from scrapers that read page source.
// Called by src/middleware.js on every HTML page, so addresses that are
// hard-coded in pages, come from Directus (staff, labs, etc.), or sit in CMS
// rich text are all covered without editing any page.
//
// What it does:
//   <a href="mailto:jdoe@uky.edu?subject=Hi">jdoe@uky.edu</a>
// becomes
//   <a href="/contact" data-eml="…" data-eml-q="?subject=Hi"><span data-eml="…">[email hidden]</span></a>
// and a small script added before </body> turns it back into a working
// mailto link with the real address once the page loads.

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

// Shown if JavaScript is off; the link itself falls back to /contact.
const FALLBACK_TEXT = '[email hidden]';

// Split HTML into: <script>/<style>/<textarea> blocks (left alone),
// comments (addresses removed), other tags (only mailto hrefs change),
// and the text between tags.
const TOKEN_RE = /(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<textarea\b[\s\S]*?<\/textarea>|<!--[\s\S]*?-->|<[^>]+>)/i;

const MAILTO_RE = /\bhref\s*=\s*(["'])mailto:([^"'?]*)(\?[^"']*)?\1/i;

// Reverse, then base64. Not encryption — just enough that the address
// never appears in the HTML as something@something.
export function encodeEmail(address) {
  return Buffer.from([...address].reverse().join(''), 'utf8').toString('base64');
}

function escapeAttr(value) {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

function maskTag(tag) {
  const match = tag.match(MAILTO_RE);
  if (!match) return tag;
  let address = match[2];
  try { address = decodeURIComponent(address); } catch { /* keep as written */ }
  address = address.trim();
  if (!address.includes('@')) return tag; // e.g. "mailto:?subject=…" share links
  const query = match[3] ? ` data-eml-q="${escapeAttr(match[3])}"` : '';
  return tag.replace(match[0], `href="/contact" data-eml="${encodeEmail(address)}"${query}`);
}

function maskText(text) {
  return text.replace(EMAIL_RE, (address) =>
    `<span data-eml="${encodeEmail(address)}">${FALLBACK_TEXT}</span>`
  );
}

// Decodes everything marked above. Runs once, at the end of <body>.
export const DECODE_SCRIPT = `<script>(function(){var d=function(s){return atob(s).split('').reverse().join('')};document.querySelectorAll('[data-eml]').forEach(function(el){var a=d(el.getAttribute('data-eml'));if(el.tagName==='A'){el.href='mailto:'+a+(el.getAttribute('data-eml-q')||'')}else{el.textContent=a}el.removeAttribute('data-eml')})})();</script>`;

export function maskEmails(html) {
  if (!html.includes('@')) return html;

  let changed = false;
  const parts = html.split(TOKEN_RE).map((part, i) => {
    // Odd indexes are the captured tags/blocks; even indexes are text.
    let out;
    if (i % 2 === 1) {
      if (part.startsWith('<!--')) out = part.replace(EMAIL_RE, '[email]'); // comments are in page source too
      else if (/^<(script|style|textarea)\b/i.test(part)) out = part;
      else out = maskTag(part);
    } else {
      out = maskText(part);
    }
    if (out !== part) changed = true;
    return out;
  });

  if (!changed) return html;

  const masked = parts.join('');
  const end = masked.lastIndexOf('</body>');
  return end === -1
    ? masked + DECODE_SCRIPT
    : masked.slice(0, end) + DECODE_SCRIPT + masked.slice(end);
}
