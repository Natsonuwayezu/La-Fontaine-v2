// Small shared helpers: print a block of HTML on its own A4 page, and save rows as a CSV file.
(function(){
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // The school header used on printed lists: logo, school name, a title and a line of details.
  function header(title, line){
    const name = (ELF.state && ELF.state.schoolName) ? ELF.state.schoolName() : 'School';
    return `<div class="pk-h"><img class="pk-logo" src="assets/logo.png" alt="" onerror="this.style.display='none'"><div><div class="pk-n">${esc(name)}</div><div class="pk-s">${esc(line || '')}</div></div></div><div class="pk-t">${esc(title)}</div>`;
  }
  const BASE = `@page{size:A4 portrait;margin:12mm}*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#111;line-height:1.4}
.pk-h{display:flex;align-items:center;gap:14px;border-bottom:2px solid #1a3a5c;padding-bottom:8px;margin-bottom:10px}.pk-logo{height:54px;max-width:120px;object-fit:contain}
.pk-n{font-size:17px;font-weight:800;color:#1a3a5c;text-transform:uppercase}.pk-s{color:#555;font-size:10.5px}.pk-t{font-size:14px;font-weight:800;letter-spacing:.8px;text-align:center;margin:2px 0 10px;text-transform:uppercase}
table{width:100%;border-collapse:collapse}th{background:#1a3a5c;color:#fff;padding:4px 6px;font-size:10px;text-align:left}td{padding:4px 6px;border-bottom:1px solid #ddd}
.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.bad{color:#b91c1c;font-weight:700}.pk-f{margin-top:14px;color:#777;font-size:10px;text-align:center}
.pk-sig{display:flex;justify-content:space-between;gap:30px;margin-top:30px}.pk-sig div{width:46%;border-top:1px solid #000;padding-top:4px;text-align:center;color:#555}`;

  function print(html, extraCss, landscape){
    return new Promise(resolve => {
      const fr = document.createElement('iframe');
      fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
      fr.onload = async () => {
        const d = fr.contentDocument;
        await Promise.all(Array.from(d.images).map(im => im.complete ? 1 : new Promise(x => { im.onload = im.onerror = x; })));
        fr.contentWindow.focus(); fr.contentWindow.print();
        setTimeout(() => { fr.remove(); resolve(); }, 1500);
      };
      const css = BASE.replace('A4 portrait', landscape ? 'A4 landscape' : 'A4 portrait') + (extraCss || '');
      fr.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${html}</body></html>`;
      document.body.appendChild(fr);
    });
  }

  function csv(filename, rows){
    const cell = v => { const s = v == null ? '' : String(v); return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const text = '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = filename;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }
  function save(filename, text, type){
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = filename;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }
  ELF.printkit = { esc, header, print, csv, save };
})();
