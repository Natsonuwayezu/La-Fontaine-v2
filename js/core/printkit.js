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

  // ── Save a list as a PDF file (not the print window) ──
  // The list is drawn with the same header and CSS used for printing, photographed, and cut into A4 pages at row boundaries.
  const H2C_URL = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
  function loadScript(key, src, test){
    loadScript.m = loadScript.m || {};
    if (test()) return Promise.resolve(true);
    if (loadScript.m[key]) return loadScript.m[key];
    return (loadScript.m[key] = new Promise(res => {
      const sc = document.createElement('script'); sc.src = src; sc.async = true;
      sc.onload = () => res(test()); sc.onerror = () => { delete loadScript.m[key]; res(false); };
      document.head.appendChild(sc);
    }));
  }
  const fileSafe = t => String(t || 'List').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

  async function pdf(html, extraCss, landscape, fileName, title){
    const okPdf = await loadScript('pdflib', 'js/vendor/pdf-lib.min.js', () => !!window.PDFLib);
    if (!okPdf) throw new Error('The PDF tool could not be loaded. Check that js/vendor/pdf-lib.min.js is uploaded.');
    const okH2c = await loadScript('h2c', H2C_URL, () => typeof window.html2canvas === 'function');
    if (!okH2c) throw new Error('The picture tool could not be loaded. Check the internet connection, or use Print and choose Save as PDF.');
    const PX_W = Math.ceil((landscape ? 297 : 210) * 96 / 25.4), PX_H = Math.ceil((landscape ? 210 : 297) * 96 / 25.4);
    const PT_W = landscape ? 841.89 : 595.28, PT_H = landscape ? 595.28 : 841.89;
    const M = Math.round(12 * 96 / 25.4);                       // page margin in px (12 mm)
    const fr = document.createElement('iframe');
    fr.setAttribute('aria-hidden', 'true');
    fr.style.cssText = 'position:fixed;left:-10000px;top:0;border:0;width:' + PX_W + 'px;height:' + PX_H + 'px;background:#fff';
    try {
      const css = BASE.replace(/@page\{[^}]*\}/, '') + (extraCss || '') + 'html,body{background:#fff}body{width:' + PX_W + 'px;padding:' + M + 'px;margin:0}';
      await new Promise((resolve, reject) => { fr.onload = resolve; fr.onerror = reject; fr.srcdoc = '<!doctype html><html><head><meta charset="utf-8"><style>' + css + '</style></head><body>' + html + '</body></html>'; document.body.appendChild(fr); });
      const doc = fr.contentDocument, body = doc.body;
      await Promise.all(Array.from(doc.images).map(im => im.complete ? 1 : new Promise(x => { im.onload = im.onerror = x; })));
      try { if (doc.fonts && doc.fonts.ready) await doc.fonts.ready; } catch (e) { /* fonts are optional */ }
      const total = Math.ceil(body.scrollHeight), SC = 2;
      // Places where a page may end: under the header, under every table row, under every table heading line.
      const cuts = [0];
      Array.from(doc.querySelectorAll('.pk-h, .pk-t, .ex-h, tr, .pk-f')).forEach(n => { const r = n.getBoundingClientRect(); cuts.push(Math.round(r.bottom + (doc.defaultView.scrollY || 0))); });
      cuts.sort((a, b) => a - b);
      const full = await window.html2canvas(body, { scale: SC, useCORS: true, backgroundColor: '#ffffff', logging: false, width: PX_W, height: total, windowWidth: PX_W, windowHeight: total, scrollX: 0, scrollY: 0 });
      const { PDFDocument } = window.PDFLib, out = await PDFDocument.create();
      out.setTitle(title || fileName || 'List'); out.setAuthor('Ecole La Fontaine'); out.setProducer('La Fontaine school system'); out.setCreationDate(new Date());
      const usable = PX_H - M;                                  // page height minus the bottom margin
      let start = 0, pages = 0;
      while (start < total - 2) {
        const room = pages === 0 ? PX_H - M : PX_H - 2 * M;      // later pages get a top margin from the slice offset below
        let end = Math.min(total, start + room);
        if (end < total) { const ok = cuts.filter(c => c > start + room * 0.35 && c <= end); if (ok.length) end = ok[ok.length - 1]; }
        const hpx = Math.max(1, end - start);
        const top = pages === 0 ? 0 : M;
        const pc = document.createElement('canvas'); pc.width = PX_W * SC; pc.height = PX_H * SC;
        const ctx = pc.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, pc.width, pc.height);
        ctx.drawImage(full, 0, start * SC, PX_W * SC, hpx * SC, 0, top * SC, PX_W * SC, hpx * SC);
        const jpg = await new Promise(res => pc.toBlob(res, 'image/jpeg', 0.92));
        const img = await out.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
        out.addPage([PT_W, PT_H]).drawImage(img, { x: 0, y: 0, width: PT_W, height: PT_H });
        pc.width = pc.height = 0; pages++; start = end;
        if (pages > 80) break;
      }
      full.width = full.height = 0;
      const bytes = await out.save();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); a.download = fileSafe(fileName || title) + '.pdf';
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      return { pages, name: a.download };
    } finally { fr.remove(); }
  }
  ELF.printkit = { esc, header, print, pdf, csv, save };
})();
