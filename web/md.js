/* Offline XSS-safe Markdown renderer for Tiyu-local. */
function _mdEsc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function _mdInline(raw) {
  const slots = [];
  const stash = (html) => `\x00M${slots.push(html) - 1}\x00`;

  // 1. Protect inline code first (escaped literally)
  let s = raw.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code>${_mdEsc(code)}</code>`));

  // 2. Escape all remaining HTML before generating safe tags
  s = _mdEsc(s);

  // 3. Markdown links [label](https://...) - only allow http/https URLs
  s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
    return stash(`<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`);
  });

  // 4. Bare http/https URLs (ASCII URL chars only, exclude trailing punctuation)
  s = s.replace(/https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/g, (match) => {
    let url = match;
    let tail = '';
    while (url && /[.,;:!?，。；：！？、）)】》\]"']$/.test(url)) {
      const ch = url.slice(-1);
      if (ch === ')' && (url.match(/\(/g) || []).length >= (url.match(/\)/g) || []).length) break;
      tail = ch + tail;
      url = url.slice(0, -1);
    }
    if (!/^https?:\/\/\S+/.test(url)) return match;
    return stash(`<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`) + tail;
  });

  // 5. Bold, strikethrough, italic (avoid lone * or spaces around delimiters)
  s = s.replace(/\*\*([^\n]+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__([^\n]+?)__/g, '<strong>$1</strong>');
  s = s.replace(/~~([^\n]+?)~~/g, '<del>$1</del>');
  s = s.replace(/(^|[^*\w])\*([^*\s](?:[^*\n]*?[^*\s])?)\*(?!\*)/g, '$1<em>$2</em>');

  // 6. Restore protected tokens
  return s.replace(/\x00M(\d+)\x00/g, (_, i) => slots[Number(i)]);
}

function _mdSplitCells(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((c) => c.trim());
}

function _mdAligns(sepLine) {
  const cells = _mdSplitCells(sepLine);
  if (!cells.length) return null;
  const aligns = [];
  for (const c of cells) {
    if (!/^:?-{2,}:?$/.test(c)) return null;
    if (c.startsWith(':') && c.endsWith(':')) aligns.push('center');
    else if (c.endsWith(':')) aligns.push('right');
    else aligns.push('left');
  }
  return aligns;
}

function renderMd(src) {
  const text = String(src ?? '').replace(/\r\n?/g, '\n');
  if (!text.trim()) return '';

  // Extract fenced code blocks before line parsing
  const blocks = [];
  const stashBlock = (html) => `\n\x00B${blocks.push(html) - 1}\x00\n`;
  const prepped = text.replace(/```([a-zA-Z0-9_+-]*)[ \t]*\n([\s\S]*?)```/g, (_, lang, code) => {
    const cls = lang ? ` class="lang-${_mdEsc(lang)}"` : '';
    return stashBlock(`<pre><code${cls}>${_mdEsc(code.replace(/\n$/, ''))}</code></pre>`);
  });

  const lines = prepped.split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Stashed fenced code block
    const bMatch = trimmed.match(/^\x00B(\d+)\x00$/);
    if (bMatch) {
      out.push(blocks[Number(bMatch[1])]);
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      out.push('<hr>');
      i++;
      continue;
    }

    // Headings (# to #### -> h4..h6)
    const hMatch = line.match(/^(#{1,4})[ \t]+(.+?)[ \t]*#*$/);
    if (hMatch) {
      const lvl = hMatch[1].length;
      const tag = lvl <= 2 ? 'h4' : lvl === 3 ? 'h5' : 'h6';
      out.push(`<${tag} class="mdH${lvl}">${_mdInline(hMatch[2])}</${tag}>`);
      i++;
      continue;
    }

    // GFM pipe table
    if (line.includes('|') && i + 1 < lines.length && lines[i + 1].includes('|')) {
      const aligns = _mdAligns(lines[i + 1]);
      if (aligns) {
        const headers = _mdSplitCells(line);
        const ths = headers
          .map((h, idx) => `<th style="text-align:${aligns[idx] || 'left'}">${_mdInline(h)}</th>`)
          .join('');
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes('|') && !/^\x00B\d+\x00$/.test(lines[i].trim())) {
          const cells = _mdSplitCells(lines[i]);
          const tds = headers
            .map((_, idx) => `<td style="text-align:${aligns[idx] || 'left'}">${_mdInline(cells[idx] ?? '')}</td>`)
            .join('');
          rows.push(`<tr>${tds}</tr>`);
          i++;
        }
        out.push(`<div class="mdTableWrap"><table><thead><tr>${ths}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`);
        continue;
      }
    }

    // Blockquote
    if (/^>[ \t]?/.test(trimmed)) {
      const qLines = [];
      while (i < lines.length && /^>[ \t]?/.test(lines[i].trim())) {
        qLines.push(lines[i].trim().replace(/^>[ \t]?/, ''));
        i++;
      }
      out.push(`<blockquote>${renderMd(qLines.join('\n'))}</blockquote>`);
      continue;
    }

    // Unordered list
    if (/^[-*+•][ \t]+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*+•][ \t]+/.test(lines[i].trim())) {
        items.push(`<li>${_mdInline(lines[i].trim().replace(/^[-*+•][ \t]+/, ''))}</li>`);
        i++;
      }
      out.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+[.、)）][ \t]+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+[.、)）][ \t]+/.test(lines[i].trim())) {
        items.push(`<li>${_mdInline(lines[i].trim().replace(/^\d+[.、)）][ \t]+/, ''))}</li>`);
        i++;
      }
      out.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Paragraph (group consecutive plain lines until blank or block start)
    const pLines = [];
    while (i < lines.length) {
      const cur = lines[i];
      const ct = cur.trim();
      if (
        !ct ||
        /^\x00B\d+\x00$/.test(ct) ||
        /^(?:---+|\*\*\*+|___+)$/.test(ct) ||
        /^#{1,4}[ \t]+/.test(cur) ||
        /^>[ \t]?/.test(ct) ||
        /^[-*+•][ \t]+/.test(ct) ||
        /^\d+[.、)）][ \t]+/.test(ct) ||
        (cur.includes('|') && i + 1 < lines.length && lines[i + 1].includes('|') && _mdAligns(lines[i + 1]))
      ) {
        break;
      }
      pLines.push(_mdInline(cur));
      i++;
    }
    if (pLines.length) out.push(`<p>${pLines.join('<br>')}</p>`);
  }

  return out.join('');
}

function stripMd(src) {
  return String(src ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, ' ')
    .replace(/[*_~`|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
