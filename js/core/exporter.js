// Print / PDF and CSV for the pages that show a table of a whole class or the whole school.
// The page head calls ELF.exporter.buttons() on the listed pages; at click time the tables on screen are read,
// cleaned and sent to the printer (Save as PDF) or saved as a CSV file. Nothing is stored.
(function(){
  const { el, icon } = ELF.utils;
  const PAGES = ['class-register', 'rankings', 'statistics', 'marks-database', 'attendance-reports', 'balances', 'holidays-database', 'holidays-register'];

  const txt = n => String(n.innerText || n.textContent || '').replace(/\s+/g, ' ').trim();
  const isNum = s => /^[-+]?[\d\s.,]+%?$/.test(s) && /\d/.test(s);
  function isRed(c){
    if (c.matches('.is-low, .bad, .low')) return true;
    const on = x => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(x).color); return m && +m[1] > 150 && +m[2] < 90 && +m[3] < 90; };
    return on(c) || Array.from(c.querySelectorAll('*')).some(on);
  }
  function cellText(c){
    const inp = c.querySelector('input, select');
    return inp && !txt(c) ? String(inp.value || '') : txt(c);
  }
  function visible(t){ return !!(t.offsetWidth || t.offsetHeight) && !t.closest('.modal'); }
  function heading(t){
    const card = t.closest('.card');
    const h = card && card.querySelector('.card__title, h2, h3');
    return h ? txt(h) : '';
  }
  function read(){
    const root = document.getElementById('page-root') || document.body;
    return Array.from(root.querySelectorAll('table')).filter(visible).map(t => {
      const rows = Array.from(t.querySelectorAll('tr')).filter(r => r.offsetParent !== null || r.offsetHeight).map(r => ({
        head: !!r.closest('thead') || !!r.querySelector('th') && !r.querySelector('td'),
        cells: Array.from(r.children).filter(c => c.matches('td,th')).map(c => ({ t: cellText(c), red: !c.matches('th') && isRed(c), span: +c.getAttribute('colspan') || 1, num: isNum(cellText(c)) }))
      })).filter(r => r.cells.length && r.cells.some(c => c.t));
      return { title: heading(t), rows };
    }).filter(t => t.rows.length);
  }
  function context(){
    const title = (document.querySelector('.page__title') || {}).textContent || 'List';
    // The line under the school name: what is on screen (year, term, class from the pickers) rather than the page's long description.
    const root = document.getElementById('page-root') || document.body;
    const picked = Array.from(root.querySelectorAll('select')).filter(x => x.offsetParent !== null && x.selectedOptions[0] && x.value !== '' && !/order|sort|show|per page/i.test(x.getAttribute('aria-label') || '')).map(x => txt(x.selectedOptions[0]));
    const chips = Array.from(root.querySelectorAll('.chip.is-on, .tabs .is-on, [role=tab][aria-selected=true]')).map(txt).filter(Boolean);
    const desc = txt(document.querySelector('.page__sub') || document.createElement('i'));
    const parts = picked.concat(chips).map(v => v.replace(/\s*[·•]?\s*now$/i, '').trim()).filter((v, i, a) => v && a.indexOf(v) === i);
    const sub = parts.length ? parts.join(' · ') : (desc.length <= 90 ? desc : '');
    const who = ELF.state && ELF.state.user ? ELF.state.user.name : '';
    const day = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    return { title: title.trim(), sub, who, day };
  }
  function widest(tables){ return Math.max(1, ...tables.map(t => Math.max(...t.rows.map(r => r.cells.reduce((a, c) => a + c.span, 0))))); }
  function tableHtml(t){
    const esc = ELF.printkit.esc;
    const head = t.rows.filter(r => r.head), body = t.rows.filter(r => !r.head);
    const tr = (r, tag) => '<tr>' + r.cells.map(c => `<${tag}${c.span > 1 ? ' colspan="' + c.span + '"' : ''} class="${c.num ? 'n' : ''}${c.red ? ' bad' : ''}">${esc(c.t)}</${tag}>`).join('') + '</tr>';
    return (t.title ? `<div class="ex-h">${esc(t.title)}</div>` : '') + `<table class="ex"><thead>${head.map(r => tr(r, 'th')).join('')}</thead><tbody>${body.map(r => tr(r, 'td')).join('')}</tbody></table>`;
  }
  function printNow(){
    const tables = read(); if (!tables.length) { ELF.ui.toast('There is nothing to print yet. Pick a class or term first.', 'warn'); return; }
    const c = context(), cols = widest(tables), size = Math.max(6.2, Math.min(10.5, 11 - Math.max(0, cols - 7) * 0.42));
    const css = `table.ex{font-size:${size}px;margin-bottom:12px}table.ex th{font-size:${size}px;text-align:center;vertical-align:bottom}table.ex td,table.ex th{padding:${size > 8 ? 3 : 2}px ${size > 8 ? 5 : 3}px;border:1px solid #cfd6df}table.ex tbody tr:nth-child(even){background:#f4f7fa}
thead{display:table-header-group}tr{page-break-inside:avoid}.ex-h{font-weight:800;color:#1a3a5c;margin:10px 0 4px;font-size:${Math.max(size + 1, 9)}px}.n{text-align:right}.bad{color:#b91c1c;font-weight:700}`;
    const html = ELF.printkit.header(c.title, c.sub) + tables.map(tableHtml).join('') + `<div class="pk-f">Printed on ${ELF.printkit.esc(c.day)}${c.who ? ' by ' + ELF.printkit.esc(c.who) : ''}</div>`;
    ELF.printkit.print(html, css, cols > 7);
  }
  function csvNow(){
    const tables = read(); if (!tables.length) { ELF.ui.toast('There is nothing to save yet. Pick a class or term first.', 'warn'); return; }
    const c = context(), rows = [];
    tables.forEach((t, i) => { if (i) rows.push([]); if (t.title && tables.length > 1) rows.push([t.title]); t.rows.forEach(r => rows.push(r.cells.flatMap(x => [x.t].concat(Array(x.span - 1).fill(''))))); });
    const name = (c.title + ' ' + c.sub).replace(/[^\w\u00C0-\u024F]+/g, ' ').trim().slice(0, 70).replace(/\s+/g, '-');
    ELF.printkit.csv(name + '.csv', rows);
  }
  function buttons(){
    const id = (location.hash || '').replace(/^#\//, '').split(/[?\/]/)[0];
    if (PAGES.indexOf(id) < 0) return null;
    return el('div', { class: 'row ex-btns' },
      el('button', { class: 'btn btn--ghost', type: 'button', onclick: printNow, title: 'Print, or choose Save as PDF in the print window' }, icon('print'), 'Print / PDF'),
      el('button', { class: 'btn btn--ghost', type: 'button', onclick: csvNow, title: 'Save the table as a CSV file for Excel' }, icon('file-csv'), 'CSV'));
  }
  ELF.exporter = { buttons, PAGES, read };
})();
