// UI kit: builds every ready-made piece the school picked (styles are in css/components/uikit.css, scoped with uk-).
// Pieces from Uiverse.io (MIT): see the credit above each block in the CSS file. Use: ELF.uk.nextButton({ onClick }) and so on.
// Every builder returns a DOM element. Open the "UI kit" page (super administrator) to see all of them working.
(function(){
  const { el, icon } = ELF.utils;
  const uk = ELF.uk = {};
  const html = s => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstChild; };
  const tick = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const toastErr = e => { try { ELF.ui.toast((e && e.message) || 'That did not work.', 'bad'); } catch (x) { console.error(e); } };

  const SVG = {
    refresh: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M11.534 7h3.932a.25.25 0 0 1 .192.41l-1.966 2.36a.25.25 0 0 1-.384 0l-1.966-2.36a.25.25 0 0 1 .192-.41zm-11 2h3.932a.25.25 0 0 0 .192-.41L2.692 6.23a.25.25 0 0 0-.384 0L.342 8.59A.25.25 0 0 0 .534 9z"></path><path fill-rule="evenodd" d="M8 3c-1.552 0-2.94.707-3.857 1.818a.5.5 0 1 1-.771-.636A6.002 6.002 0 0 1 13.917 7H12.9A5.002 5.002 0 0 0 8 3zM3.1 9a5.002 5.002 0 0 0 8.757 2.182.5.5 0 1 1 .771.636A6.002 6.002 0 0 1 2.083 9H3.1z"></path></svg>',
    dlArrow: '<svg class="uk-dl__ic" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 19V5m0 14-4-4m4 4 4-4"></path></svg>',
    dlCloud: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><path fill="none" d="M0 0h24v24H0z"></path><path fill="currentColor" d="M1 14.5a6.496 6.496 0 0 1 3.064-5.519 8.001 8.001 0 0 1 15.872 0 6.5 6.5 0 0 1-2.936 12L7 21c-3.356-.274-6-3.078-6-6.5zm15.848 4.487a4.5 4.5 0 0 0 2.03-8.309l-.807-.503-.12-.942a6.001 6.001 0 0 0-11.903 0l-.12.942-.805.503a4.5 4.5 0 0 0 2.029 8.309l.173.013h9.35l.173-.013zM13 12h3l-4 5-4-5h3V8h2v4z"></path></svg>',
    next: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 66 43"><polygon points="39.58,4.46 44.11,0 66,21.5 44.11,43 39.58,38.54 56.94,21.5"></polygon><polygon points="19.79,4.46 24.32,0 46.21,21.5 24.32,43 19.79,38.54 37.15,21.5"></polygon><polygon points="0,4.46 4.53,0 26.42,21.5 4.53,43 0,38.54 17.36,21.5"></polygon></svg>',
    cloudUp: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M7 10V9C7 6.23858 9.23858 4 12 4C14.7614 4 17 6.23858 17 9V10C19.2091 10 21 11.7909 21 14C21 15.4806 20.1956 16.8084 19 17.5M7 10C4.79086 10 3 11.7909 3 14C3 15.4806 3.8044 16.8084 5 17.5M7 10C7.43285 10 7.84965 10.0688 8.24006 10.1959M12 12V21M12 12L15 15M12 12L9 15" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path></svg>',
    file: '<svg fill="currentColor" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><path d="M15.331 6H8.5v20h15V14.154h-8.169z"></path><path d="M18.153 6h-.009v5.342H23.5v-.002z"></path></svg>',
    bin: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M5.16565 10.1534C5.07629 8.99181 5.99473 8 7.15975 8H16.8402C18.0053 8 18.9237 8.9918 18.8344 10.1534L18.142 19.1534C18.0619 20.1954 17.193 21 16.1479 21H7.85206C6.80699 21 5.93811 20.1954 5.85795 19.1534L5.16565 10.1534Z" stroke="currentColor" stroke-width="2"></path><path d="M19.5 5H4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path><path d="M10 3C10 2.44772 10.4477 2 11 2H13C13.5523 2 14 2.44772 14 3V5H10V3Z" stroke="currentColor" stroke-width="2"></path></svg>',
    plane: '<svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><g style="filter:url(#uk-sd-shadow)"><path d="M14.2199 21.63C13.0399 21.63 11.3699 20.8 10.0499 16.83L9.32988 14.67L7.16988 13.95C3.20988 12.63 2.37988 10.96 2.37988 9.78001C2.37988 8.61001 3.20988 6.93001 7.16988 5.60001L15.6599 2.77001C17.7799 2.06001 19.5499 2.27001 20.6399 3.35001C21.7299 4.43001 21.9399 6.21001 21.2299 8.33001L18.3999 16.82C17.0699 20.8 15.3999 21.63 14.2199 21.63ZM7.63988 7.03001C4.85988 7.96001 3.86988 9.06001 3.86988 9.78001C3.86988 10.5 4.85988 11.6 7.63988 12.52L10.1599 13.36C10.3799 13.43 10.5599 13.61 10.6299 13.83L11.4699 16.35C12.3899 19.13 13.4999 20.12 14.2199 20.12C14.9399 20.12 16.0399 19.13 16.9699 16.35L19.7999 7.86001C20.3099 6.32001 20.2199 5.06001 19.5699 4.41001C18.9199 3.76001 17.6599 3.68001 16.1299 4.19001L7.63988 7.03001Z" fill="currentColor"></path><path d="M10.11 14.4C9.92005 14.4 9.73005 14.33 9.58005 14.18C9.29005 13.89 9.29005 13.41 9.58005 13.12L13.16 9.53C13.45 9.24 13.93 9.24 14.22 9.53C14.51 9.82 14.51 10.3 14.22 10.59L10.64 14.18C10.5 14.33 10.3 14.4 10.11 14.4Z" fill="currentColor"></path></g><defs><filter id="uk-sd-shadow"><fedropshadow dx="0" dy="1" stdDeviation="0.6" flood-opacity="0.5"></fedropshadow></filter></defs></svg>',
    sentOk: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" height="1em" width="1em" stroke-width="0.5px" stroke="black"><g style="filter:url(#uk-sd-shadow)"><path fill="currentColor" d="M12 22.75C6.07 22.75 1.25 17.93 1.25 12C1.25 6.07 6.07 1.25 12 1.25C17.93 1.25 22.75 6.07 22.75 12C22.75 17.93 17.93 22.75 12 22.75ZM12 2.75C6.9 2.75 2.75 6.9 2.75 12C2.75 17.1 6.9 21.25 12 21.25C17.1 21.25 21.25 17.1 21.25 12C21.25 6.9 17.1 2.75 12 2.75Z"></path><path fill="currentColor" d="M10.5795 15.5801C10.3795 15.5801 10.1895 15.5001 10.0495 15.3601L7.21945 12.5301C6.92945 12.2401 6.92945 11.7601 7.21945 11.4701C7.50945 11.1801 7.98945 11.1801 8.27945 11.4701L10.5795 13.7701L15.7195 8.6301C16.0095 8.3401 16.4895 8.3401 16.7795 8.6301C17.0695 8.9201 17.0695 9.4001 16.7795 9.6901L11.1095 15.3601C10.9695 15.5001 10.7795 15.5801 10.5795 15.5801Z"></path></g></svg>',
    power: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M288 32c0-17.7-14.3-32-32-32s-32 14.3-32 32V256c0 17.7 14.3 32 32 32s32-14.3 32-32V32zM143.5 120.6c13.6-11.3 15.4-31.5 4.1-45.1s-31.5-15.4-45.1-4.1C49.7 115.4 16 181.8 16 256c0 132.5 107.5 240 240 240s240-107.5 240-240c0-74.2-33.8-140.6-86.6-184.6c-13.6-11.3-33.8-9.4-45.1 4.1s-9.4 33.8 4.1 45.1c38.9 32.3 63.5 81 63.5 135.4c0 97.2-78.8 176-176 176s-176-78.8-176-176c0-54.4 24.7-103.1 63.5-135.4z"></path></svg>',
    search: '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" fill="none"><circle stroke="url(#uk-sb-a)" r="8" cy="11" cx="11"></circle><line stroke="url(#uk-sb-b)" y2="16.65" y1="22" x2="16.65" x1="22"></line><defs><linearGradient gradientTransform="rotate(50)" id="uk-sb-a"><stop stop-color="#f8e7f8" offset="0%"></stop><stop stop-color="#b6a9b7" offset="50%"></stop></linearGradient><linearGradient id="uk-sb-b"><stop stop-color="#b6a9b7" offset="0%"></stop><stop stop-color="#837484" offset="50%"></stop></linearGradient></defs></svg>',
    filter: '<svg preserveAspectRatio="none" height="22" width="22" viewBox="4.8 4.56 14.832 15.408" fill="none"><path d="M8.16 6.65002H15.83C16.47 6.65002 16.99 7.17002 16.99 7.81002V9.09002C16.99 9.56002 16.7 10.14 16.41 10.43L13.91 12.64C13.56 12.93 13.33 13.51 13.33 13.98V16.48C13.33 16.83 13.1 17.29 12.81 17.47L12 17.98C11.24 18.45 10.2 17.92 10.2 16.99V13.91C10.2 13.5 9.97 12.98 9.73 12.69L7.52 10.36C7.23 10.08 7 9.55002 7 9.20002V7.87002C7 7.17002 7.52 6.65002 8.16 6.65002Z" stroke="#d6d6e6" stroke-width="1" stroke-miterlimit="10" stroke-linecap="round" stroke-linejoin="round"></path></svg>',
    check: '<svg viewBox="0 0 24 24" class="uk-nc__ck"><path d="M3,12.5l7,7L21,5"></path></svg>'
  };
  uk.svg = SVG;

  /* ── 3D loader: follows the cursor, can be dragged, keeps its momentum ── */
  uk.loader3d = (o = {}) => {
    const root = html('<div class="uk-l3" aria-hidden="true"><div class="uk-l3__k"><div class="uk-l3__f">' + ELF.uk_art.loader3d + '</div></div></div>');
    root.style.setProperty('--s', o.scale || .6);
    const f = root.querySelector('.uk-l3__f'), ac = new AbortController(), sg = { signal: ac.signal };
    let rx = 0, ry = 0, tx = 0, ty = 0, drag = false, busy = false, px = 0, py = 0, vx = 0, vy = 0, seen = false, off = false;
    const cl = v => Math.max(-360, Math.min(360, v));
    const apply = () => { f.style.transform = 'rotateX(' + rx + 'deg) rotateY(' + ry + 'deg)'; };
    const aim = (x, y) => { const r = root.getBoundingClientRect(), h = Math.max(r.width / 2, 150);
      ty = Math.max(-1, Math.min(1, (x - (r.left + r.width / 2)) / h)) * 180; tx = Math.max(-1, Math.min(1, (y - (r.top + r.height / 2)) / h)) * -180; };
    const down = (x, y) => { drag = busy = true; px = x; py = y; vx = vy = 0; };
    const move = (x, y) => { const dx = x - px, dy = y - py; vx = dx * .8; vy = dy * .8; rx = cl(rx + dy * .5); ry = cl(ry + dx * .5); px = x; py = y; apply(); };
    const up = () => { if (!drag) return; drag = false; let mx = vx * .5, my = vy * .5;
      (function decay(){ if (off || (Math.abs(mx) < .05 && Math.abs(my) < .05)) { busy = false; return; } rx = cl(rx + my * .15); ry = cl(ry + mx * .15); apply(); mx *= .96; my *= .96; requestAnimationFrame(decay); })(); };
    if (o.interactive !== false) {
      f.addEventListener('mousedown', e => down(e.clientX, e.clientY), sg);
      document.addEventListener('mousemove', e => drag ? move(e.clientX, e.clientY) : aim(e.clientX, e.clientY), sg);
      document.addEventListener('mouseup', up, sg);
      f.addEventListener('touchstart', e => { const t = e.touches[0]; t && down(t.clientX, t.clientY); }, { passive: true, signal: ac.signal });
      f.addEventListener('touchmove', e => { const t = e.touches[0]; t && drag && move(t.clientX, t.clientY); }, { passive: true, signal: ac.signal });
      f.addEventListener('touchend', up, { passive: true, signal: ac.signal });
      f.addEventListener('mouseleave', () => { if (!drag) { tx = ty = 0; busy = false; } }, sg);
    }
    const stop = () => { off = true; ac.abort(); };
    (function loop(){
      if (off) return;
      if (root.isConnected) seen = true; else if (seen) return stop();
      if (!drag && !busy && (Math.abs(tx - rx) > .01 || Math.abs(ty - ry) > .01)) { rx += (tx - rx) * .06; ry += (ty - ry) * .06; apply(); }
      requestAnimationFrame(loop);
    })();
    root.stop = stop; return root;
  };

  /* ── search bar ── o: { placeholder, value, onInput(value), onEnter(value), onFilter() } ── */
  uk.searchBar = (o = {}) => {
    const root = html('<div class="uk-sb' + (o.onFilter ? ' has-filter' : '') + '"><div class="uk-sb__glow"></div><div class="uk-sb__dark"></div><div class="uk-sb__white"></div><div class="uk-sb__border"></div><div class="uk-sb__main"><input class="uk-sb__in" type="search" autocomplete="off" spellcheck="false"><div class="uk-sb__pink"></div><div class="uk-sb__ico">' + SVG.search + '</div></div></div>');
    const inp = root.querySelector('input'); inp.placeholder = o.placeholder || 'Search…'; inp.setAttribute('aria-label', o.placeholder || 'Search'); if (o.value) inp.value = o.value;
    if (o.onFilter) { const m = root.querySelector('.uk-sb__main'); m.appendChild(html('<div class="uk-sb__fb"></div>'));
      const b = html('<button type="button" class="uk-sb__fi" aria-label="Filter">' + SVG.filter + '</button>'); b.onclick = o.onFilter; m.appendChild(b); }
    inp.addEventListener('input', () => o.onInput && o.onInput(inp.value));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && o.onEnter) o.onEnter(inp.value); });
    root.input = inp; return root;
  };

  /* ── refresh button: spins while the work runs ── */
  uk.refreshButton = (o = {}) => {
    const b = html('<button type="button" class="uk-rf' + (o.small ? ' uk-rf--sm' : '') + '">' + SVG.refresh + '</button>'); b.append(o.label || 'Refresh');
    b.onclick = async () => { if (b.disabled) return; b.disabled = true; b.classList.add('is-busy');
      try { await (o.onClick && o.onClick()); } catch (e) { toastErr(e); } finally { b.disabled = false; b.classList.remove('is-busy'); } };
    return b;
  };

  /* ── download with fill: o: { label, doneLabel, width, onStart(): Promise, onOpen() } ──
     The fill plays for about 4 seconds; if onStart fails it resets and shows the error. Click again at "Open" to open the result. */
  uk.downloadFill = (o = {}) => {
    const root = html('<div class="uk-dl"><label class="uk-dl__l"><input type="checkbox" class="uk-dl__i"><span class="uk-dl__c">' + SVG.dlArrow + '<div class="uk-dl__sq"></div></span><p class="uk-dl__t"></p><p class="uk-dl__t"></p></label></div>');
    const lab = root.querySelector('label'), inp = root.querySelector('input'), t = root.querySelectorAll('.uk-dl__t');
    t[0].textContent = o.label || 'Download'; t[1].textContent = o.doneLabel || 'Open';
    if (o.width) { lab.style.setProperty('--uk-dl-w', o.width + 'px'); }
    const reset = () => { inp.checked = false; delete root.dataset.state; };
    inp.addEventListener('change', async () => { if (!inp.checked) return; root.dataset.state = 'run';
      try { await (o.onStart && o.onStart()); } catch (e) { reset(); toastErr(e); } });
    lab.addEventListener('animationend', e => { if (e.animationName === 'uk-dl-installed') root.dataset.state = 'done'; });
    lab.addEventListener('click', e => { if (root.dataset.state === 'done') { e.preventDefault(); try { o.onOpen && o.onOpen(); } finally { reset(); } } });
    root.reset = reset; return root;
  };

  /* ── plain download button: one file, no animation ── */
  uk.downloadButton = (o = {}) => {
    const b = html('<button type="button" class="uk-dp' + (o.small ? ' uk-dp--sm' : '') + '">' + SVG.dlCloud + '<span></span></button>'); b.querySelector('span').textContent = o.label || 'Download';
    b.onclick = async () => { if (b.disabled) return; b.disabled = true; try { await (o.onClick && o.onClick()); } catch (e) { toastErr(e); } finally { b.disabled = false; } };
    return b;
  };

  /* ── neon checkbox: o: { checked, label, onChange(checked) } ── */
  uk.neonCheckbox = (o = {}) => {
    const box = html('<label class="uk-nc"><input type="checkbox"><div class="uk-nc__frame"><div class="uk-nc__box"><div class="uk-nc__cc">' + SVG.check + '</div><div class="uk-nc__glow"></div><div class="uk-nc__bd"><span></span><span></span><span></span><span></span></div></div><div><div class="uk-nc__pt">' + '<span></span>'.repeat(12) + '</div><div class="uk-nc__rg"><i></i><i></i><i></i></div><div class="uk-nc__sp"><span></span><span></span><span></span><span></span></div></div></div></label>');
    const inp = box.querySelector('input'); inp.checked = !!o.checked; if (o.label) inp.setAttribute('aria-label', o.label);
    inp.onchange = () => o.onChange && o.onChange(inp.checked); box.input = inp;
    if (!o.label) return box;
    const w = el('label', { class: 'uk-ncl' }, box, el('span', {}, o.label)); w.input = inp; return w;
  };

  /* ── expanding card: o: { icon, value, sub, stats:[{icon,label,value}], status, tone: ok|warn|bad, height } ── */
  uk.expandCard = (o = {}) => {
    const root = el('div', { class: 'uk-xc', tabindex: 0, role: 'button', 'aria-expanded': 'false' });
    if (o.height) root.style.setProperty('--uk-xc-h', o.height + 'px');
    const main = el('div', { class: 'uk-xc__main' }, el('div', { class: 'uk-xc__ico' }, icon(o.icon || 'chart-line')), el('div', {}, el('div', { class: 'uk-xc__big' }, o.value || ''), el('div', { class: 'uk-xc__sub' }, o.sub || '')));
    const more = el('div', { class: 'uk-xc__more' }, el('div', { class: 'uk-xc__st' }, (o.stats || []).map(s => el('div', {}, icon(s.icon || 'circle'), el('span', {}, s.label, el('b', {}, s.value))))),
      o.status ? el('div', { class: 'uk-xc__bar', 'data-tone': o.tone === 'ok' ? '' : (o.tone || '') }, o.status) : null);
    root.append(main, more);
    const flip = () => { const on = root.classList.toggle('is-open'); root.setAttribute('aria-expanded', on); };
    root.addEventListener('click', flip); root.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
    return root;
  };

  /* ── next / back button for pagination: o: { label, back, large, disabled, onClick } ── */
  uk.nextButton = (o = {}) => {
    const b = html('<button type="button" class="uk-nx' + (o.back ? ' uk-nx--back' : '') + (o.large ? ' uk-nx--lg' : '') + (o.small ? ' uk-nx--sm' : '') + '"><span></span>' + SVG.next + '</button>');
    b.querySelector('span').textContent = o.label || (o.back ? 'BACK' : 'NEXT'); b.disabled = !!o.disabled;
    if (o.color) { b.style.setProperty('--color-background', o.color); b.style.setProperty('--color-background-hover', o.colorHover || o.color); }
    b.onclick = e => { if (!b.disabled && o.onClick) o.onClick(e); }; return b;
  };

  /* ── file upload: o: { accept, title, onFile(file|null) } ── root.file holds the chosen file ── */
  uk.fileDrop = (o = {}) => {
    const root = html('<div class="uk-fd"><div class="uk-fd__h">' + SVG.cloudUp + '<p></p></div><label class="uk-fd__f">' + SVG.file + '<p>Not selected file</p><button type="button" class="uk-fd__x" aria-label="Remove file">' + SVG.bin + '</button></label><input type="file"></div>');
    const inp = root.querySelector('input'), name = root.querySelector('.uk-fd__f p'), head = root.querySelector('.uk-fd__h'), x = root.querySelector('.uk-fd__x');
    root.querySelector('.uk-fd__h p').textContent = o.title || 'Browse file to upload!'; if (o.accept) inp.accept = o.accept;
    const lab = root.querySelector('label'); inp.id = 'uk-fd-' + Math.random().toString(36).slice(2, 8); lab.htmlFor = inp.id;
    const set = f => { root.file = f || null; name.textContent = f ? f.name : 'Not selected file'; o.onFile && o.onFile(root.file); };
    inp.onchange = () => set(inp.files[0]);
    x.onclick = e => { e.preventDefault(); e.stopPropagation(); inp.value = ''; set(null); };
    ['dragenter', 'dragover'].forEach(n => head.addEventListener(n, e => { e.preventDefault(); root.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach(n => head.addEventListener(n, e => { e.preventDefault(); root.classList.remove('is-over'); }));
    head.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) { const dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files; set(f); } });
    head.addEventListener('click', () => inp.click()); root.file = null; return root;
  };

  /* ── published card: o: { title, sub, ribbon, tone: 'green'|'', facts:[text], onClick } ── */
  uk.publishedCard = (o = {}) => {
    const c = el('div', { class: 'uk-pub', 'data-tone': o.tone || '', tabindex: o.onClick ? 0 : null, role: o.onClick ? 'button' : null, onclick: o.onClick || null },
      el('span', { class: 'uk-pub__r', 'data-ribbon': o.ribbon || 'Published' }), el('h4', {}, o.title || ''), o.sub ? el('small', {}, o.sub) : null,
      el('div', { class: 'uk-pub__f' }, (o.facts || []).map(f => el('span', {}, f))));
    return c;
  };

  /* ── send button, also for Save and Submit: o: { label, sentLabel, small, onClick } ── Runs onClick, plays the flight, resets itself. */
  uk.sendButton = (o = {}) => {
    const letters = (t, off) => [...t].map((c, i) => '<span style="--i:' + (i + off) + '">' + (c === ' ' ? '&nbsp;' : c.replace(/</g, '&lt;')) + '</span>').join('');
    const b = html('<button type="button" class="uk-sd' + (o.small ? ' uk-sd--sm' : '') + '"><div class="uk-sd__o"></div><div class="uk-sd__s uk-sd__def"><div class="uk-sd__i">' + SVG.plane + '</div><p>' + letters(o.label || 'Send message', 0) + '</p></div><div class="uk-sd__s uk-sd__sent"><div class="uk-sd__i">' + SVG.sentOk + '</div><p>' + letters(o.sentLabel || 'Sent', 5) + '</p></div></button>');
    b.addEventListener('click', async () => { b.focus(); try { await (o.onClick && o.onClick()); } catch (e) { b.blur(); toastErr(e); return; } setTimeout(() => b.blur(), o.resetAfter || 2600); });
    return b;
  };

  /* ── power switch: o: { checked, small, label, onChange(checked) } ── */
  uk.powerSwitch = (o = {}) => {
    const w = html('<label class="uk-ps' + (o.small ? ' uk-ps--sm' : '') + '"><input type="checkbox"><span class="uk-ps__b">' + SVG.power + '</span></label>');
    const inp = w.querySelector('input'); inp.checked = !!o.checked; inp.setAttribute('aria-label', o.label || 'Switch');
    inp.onchange = () => o.onChange && o.onChange(inp.checked); w.input = inp; return w;
  };

  /* ── day strip (upcoming things on attendance pages): o: { title, info, month, days:[{num,name,active,disabled,value}], onPick(day), onMonth() } ── */
  uk.dayStrip = (o = {}) => {
    const root = el('div', { class: 'uk-ds' });
    const mb = el('button', { class: 'uk-ds__m', type: 'button', onclick: o.onMonth || null }, el('span', {}, o.month || ''), icon('chevron-down'));
    const nav = el('div', { class: 'uk-ds__nav' }), dots = el('div', { class: 'uk-ds__dots' }, el('div', { class: 'uk-ds__ln' }));
    const draw = () => { nav.replaceChildren(...(o.days || []).map(d => el('button', { type: 'button', class: 'uk-ds__d' + (d.active ? ' is-act' : ''), disabled: d.disabled ? '' : null,
        onclick: () => { (o.days || []).forEach(x => x.active = x === d); draw(); o.onPick && o.onPick(d); } }, el('span', { class: 'uk-ds__n' }, String(d.num)), el('span', { class: 'uk-ds__w' }, d.name))));
      [...dots.querySelectorAll('.uk-ds__dot')].forEach(n => n.remove()); (o.days || []).forEach(d => dots.appendChild(el('i', { class: 'uk-ds__dot' + (d.active ? ' is-act' : '') }))); };
    root.append(el('div', { class: 'uk-ds__h' }, el('div', { class: 'uk-ds__t' }, o.title || ''), o.month ? mb : null), o.info ? el('div', { class: 'uk-ds__i' }, icon(o.infoIcon || 'calendar-check'), el('span', {}, o.info)) : null,
      el('div', {}, nav, dots)); draw(); root.redraw = draw; return root;
  };

  /* ── premium cards (dashboards) ── */
  uk.countUp = (node, to, o = {}) => {
    const dec = o.decimals || 0, dur = o.duration || 1400, t0 = performance.now(), fmt = v => v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    (function step(now){ const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); node.textContent = fmt(to * e); if (k < 1 && node.isConnected !== false) requestAnimationFrame(step); else node.textContent = fmt(to); })(t0);
  };
  const pcBase = (o, cls) => {
    const c = el('div', { class: 'uk-pc uk-pc--' + (o.theme || 'sapphire') + (cls ? ' ' + cls : '') + (o.active ? ' is-act' : ''), tabindex: 0, role: 'button' });
    c.addEventListener('click', e => { const was = c.classList.contains('is-act');
      c.parentElement && c.parentElement.querySelectorAll('.uk-pc.is-act').forEach(n => n.classList.remove('is-act')); if (!was) c.classList.add('is-act');
      const r = c.getBoundingClientRect(), s = Math.min(r.width, r.height) * .6, p = el('div', { class: 'uk-pc__rp' }); p.style.cssText = 'width:' + s + 'px;height:' + s + 'px;left:' + (e.clientX - r.left - s / 2) + 'px;top:' + (e.clientY - r.top - s / 2) + 'px';
      c.appendChild(p); setTimeout(() => p.remove(), 800); o.onClick && o.onClick(e); });
    c.addEventListener('keydown', e => { if (e.key === 'Enter') c.click(); });
    return c;
  };
  uk.kpiCard = (o = {}) => {
    const val = el('span', {}, '0'), c = pcBase(o);
    const fl = el('div', { class: 'uk-pc__fl' });
    c.append(el('div', { class: 'uk-pc__sw' }), el('div', { class: 'uk-pc__in' },
      el('div', {}, el('div', { class: 'uk-pc__ic' }, icon(o.icon || 'chart-line')), el('div', { class: 'uk-pc__v' }, val, o.suffix ? el('small', {}, o.suffix) : null), el('div', { class: 'uk-pc__lb' }, o.label || '')),
      el('div', {}, o.trend ? el('div', { class: 'uk-pc__tr ' + (o.trend.dir || '') }, o.trend.dir ? icon(o.trend.dir === 'down' ? 'arrow-down' : 'arrow-up') : null, o.trend.text) : null,
        o.progress ? el('div', { class: 'uk-pc__pg' }, el('div', { class: 'uk-pc__trk' }, fl), el('div', { class: 'uk-pc__pl' }, el('span', {}, o.progress.left || ''), el('span', {}, o.progress.right || ''))) : null)));
    requestAnimationFrame(() => { uk.countUp(val, +o.value || 0, { decimals: o.decimals }); if (o.progress) fl.style.width = Math.max(0, Math.min(100, o.progress.value)) + '%'; });
    c.addEventListener('mousemove', e => { if (e.pointerType === 'touch') return; const r = c.getBoundingClientRect(); c.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 8 + 'deg'); c.style.setProperty('--rx', (.5 - (e.clientY - r.top) / r.height) * 8 + 'deg'); });
    c.addEventListener('mouseleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
    return c;
  };
  uk.miniStat = (o = {}) => { const val = el('div', { class: 'uk-pc__v' }, '0'), c = pcBase(o, 'uk-ms');
    c.append(el('div', { class: 'uk-pc__ic' }, icon(o.icon || 'circle-check')), el('div', {}, val, el('div', { class: 'uk-pc__lb' }, o.label || '')), o.note ? el('div', { class: 'uk-ms__pc' }, o.note) : null);
    requestAnimationFrame(() => uk.countUp(val, +o.value || 0, { decimals: o.decimals, duration: 1000 })); return c; };
  uk.moduleCard = (o = {}) => { const c = pcBase(o, 'uk-mc');
    c.append(el('div', { class: 'uk-pc__ic' }, icon(o.icon || 'grip')), el('div', {}, el('b', {}, o.title || ''), el('small', {}, o.sub || '')), icon('arrow-right')); return c; };

  /* ── page loaders: one look per kind of page ── */
  const LD = {
    book: () => '<div class="uk-ld uk-ld--book"><div class="p"></div><div class="p"></div><div class="p"></div><div class="p"></div><div class="p"></div><div class="sp"></div></div>',
    coin: () => '<div class="uk-ld uk-ld--coin"><div class="r"></div><div class="r"></div><div class="r"></div><div class="c"><i class="fa-solid fa-coins"></i></div></div>',
    students: () => '<div class="uk-ld uk-ld--students"><div class="s"></div><div class="s"></div><div class="s"></div><div class="s"></div><div class="s"></div></div>',
    check: () => '<div class="uk-ld uk-ld--check"><div class="o"></div><div class="o"></div><div class="o"></div><i class="m fa-solid fa-check"></i></div>',
    doc: () => '<div class="uk-ld uk-ld--doc"><div class="g"></div><div class="g"></div><div class="g"></div><i class="d fa-solid fa-file-lines"></i></div>',
    gear: () => '<div class="uk-ld uk-ld--gear"><i class="fa-solid fa-gear"></i><i class="fa-solid fa-gear"></i><i class="fa-solid fa-gear"></i></div>',
    save: () => '<div class="uk-ld uk-ld--save"><div class="o"></div><div class="o"></div><i class="f fa-solid fa-floppy-disk"></i></div>',
    receipt: () => '<div class="uk-ld uk-ld--receipt"><div class="l"></div><div class="l"></div><div class="l"></div><div class="l"></div><i class="rc fa-solid fa-receipt"></i></div>',
    clock: () => '<div class="uk-ld uk-ld--clock"><div class="fc"></div><div class="h h1"></div><div class="h h2"></div><div class="dt"></div></div>',
    chart: () => '<div class="uk-ld uk-ld--chart"><div class="b"></div><div class="b"></div><div class="b"></div><div class="b"></div><div class="b"></div><div class="b"></div><div class="b"></div></div>',
    ring: () => '<div class="uk-ld uk-ld--ring"><div class="rg"></div></div>',
    pencil: () => '<div class="uk-ld uk-ld--pencil">' + ELF.uk_art.pencil + '</div>'
  };
  uk.loaderTypes = Object.keys(LD);
  uk.loader = (type = 'ring') => html((LD[type] || LD.ring)());
  const MAP = [
    [/^(marks|assessments|class-register|rankings|transcripts|promotion|second-sitting|holidays-(marks|database|register))/, 'book', 'Loading the marks'],
    [/^(record-payment|balances|fee-|payment-reversals|finance-audit|statements|finance-dashboard)/, 'coin', 'Loading the fees'],
    [/^receipts/, 'receipt', 'Loading receipts'],
    [/^(students|families|teachers|users-roles|teacher-assignments|holidays-enrolment|enrolment)/, 'students', 'Loading the people'],
    [/^(attendance|approvals|holidays-approvals|report-confirmation|notifications)/, 'check', 'Checking the records'],
    [/^(report-cards|holidays-reports|bulk-export|announcements|reminders)/, 'doc', 'Preparing the documents'],
    [/^(years-terms|classes-subjects|school-settings|interface-control|system-logs|audit-log|help-center|ui-kit)/, 'gear', 'Loading the settings'],
    [/^(backup|bulk-import)/, 'save', 'Getting ready'],
    [/^timetable/, 'clock', 'Loading the timetable'],
    [/^(dashboard|dash-|statistics)/, 'chart', 'Loading the figures']
  ];
  uk.pageLoader = id => {
    const m = MAP.find(x => x[0].test(id || '')) || [null, 'ring', 'Loading'];
    return el('div', { class: 'uk-pl', role: 'status', 'aria-live': 'polite' }, uk.loader(m[1]), el('div', { class: 'uk-pl__t' }, m[2] + '…'), el('div', { class: 'uk-pl__s' }, 'One moment please'));
  };
})();
