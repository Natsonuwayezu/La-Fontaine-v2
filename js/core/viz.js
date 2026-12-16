// Small chart kit: sparklines, areas, columns, bars, donuts and rings drawn as inline SVG/HTML.
// No outside library, so it works offline, prints cleanly and follows the light and dark themes through CSS variables.
// Colours come from --viz-1 … --viz-6 (see css/components/viz.css). Every mark can carry a tooltip through data-tip.
(function(){
  const NS = 'http://www.w3.org/2000/svg';
  const { el } = ELF.utils;
  const V = ELF.viz = {};
  const svg = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]); kids.flat(3).forEach(c => { if (c == null || c === false) return; n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); }); return n; };
  const reduce = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  V.color = i => `var(--viz-${(i % 6) + 1})`;

  // Play the entrance animation once the chart is in the page.
  V.play = node => { if (reduce()) { node.classList.add('in'); return node; } requestAnimationFrame(() => requestAnimationFrame(() => node.classList.add('in'))); return node; };

  // ── tooltip: any element with data-tip shows it (pointer or keyboard) ──
  let tip;
  const showTip = (target, x, y) => {
    if (!tip) { tip = el('div', { class: 'viz-tip', role: 'tooltip' }); document.body.appendChild(tip); }
    tip.innerHTML = ''; String(target.getAttribute('data-tip')).split('\n').forEach((l, i) => tip.appendChild(el(i ? 'span' : 'b', {}, l, i ? '' : '')) );
    tip.classList.add('on');
    const r = tip.getBoundingClientRect(); const nx = clamp(x + 14, 8, innerWidth - r.width - 8), ny = y - r.height - 14 < 8 ? y + 18 : y - r.height - 14;
    tip.style.transform = `translate(${nx}px, ${ny}px)`;
  };
  const hideTip = () => tip && tip.classList.remove('on');
  document.addEventListener('pointermove', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) showTip(t, e.clientX, e.clientY); else hideTip(); });
  document.addEventListener('focusin', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) { const r = t.getBoundingClientRect(); showTip(t, r.left + r.width / 2, r.top); } });
  document.addEventListener('focusout', hideTip); document.addEventListener('scroll', hideTip, true); document.addEventListener('pointerleave', hideTip);

  // ── number helpers ──
  V.fmt = (n, d = 0) => n == null || isNaN(n) ? '—' : new Intl.NumberFormat('en-GB', { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(n);
  V.rwf = (n, compact = false) => {
    if (n == null || isNaN(n)) return '—'; n = Number(n);
    if (!compact) return 'RWF ' + V.fmt(Math.round(n));
    const a = Math.abs(n);
    return a >= 1e9 ? (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B' : a >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : a >= 1e4 ? Math.round(n / 1e3) + 'k' : V.fmt(n);
  };
  V.pct = (n, d = 0) => n == null || isNaN(n) ? '—' : V.fmt(n, d) + '%';
  // good / middling / poor, used for marks and rates
  V.tone = (pct, good = 70, ok = 50) => pct == null ? 'none' : pct >= good ? 'good' : pct >= ok ? 'mid' : 'bad';

  // ── sparkline: a tiny trend for a KPI card ──
  V.spark = (values, { w = 220, h = 36, color = 'var(--d-accent)', fill = true } = {}) => {
    const v = (values || []).map(x => (x == null ? null : Number(x)));
    const real = v.filter(x => x != null);
    if (real.length < 2) return el('span', { class: 'spark spark--empty' });
    const lo = Math.min(...real), hi = Math.max(...real), span = hi - lo || 1, pad = 3;
    const pts = v.map((x, i) => x == null ? null : [pad + (i * (w - pad * 2)) / (v.length - 1), h - pad - ((x - lo) / span) * (h - pad * 2)]).filter(Boolean);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const area = line + ` L${pts[pts.length - 1][0].toFixed(1)} ${h} L${pts[0][0].toFixed(1)} ${h} Z`;
    const last = pts[pts.length - 1];
    const s = svg('svg', { class: 'spark', viewBox: `0 0 ${w} ${h}`, width: w, height: h, 'aria-hidden': 'true', style: `--c:${color}` },
      fill && svg('path', { d: area, class: 'spark__fill' }), svg('path', { d: line, class: 'spark__line', pathLength: 1 }), svg('circle', { cx: last[0], cy: last[1], r: 2.6, class: 'spark__dot' }));
    return V.play(s);
  };

  // ── area / line chart over time ──
  // points: [{ label, value, tip? }]
  V.area = (points, { h = 220, min = 0, max, fmt = V.fmt, unit = '', color = 'var(--d-accent)', yTicks = 4, goal } = {}) => {
    const W = 640, padL = 42, padR = 14, padT = 14, padB = 28, H = h;
    const vals = points.map(p => p.value).filter(x => x != null);
    if (!vals.length) return el('div', { class: 'viz-empty' }, 'No figures yet');
    let hi = max != null ? max : Math.max(...vals), lo = min;
    if (hi === lo) hi = lo + 1;
    const x = i => padL + (points.length === 1 ? (W - padL - padR) / 2 : (i * (W - padL - padR)) / (points.length - 1));
    const y = v => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
    const segs = []; let cur = [];
    points.forEach((p, i) => { if (p.value == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([x(i), y(p.value)]); }); if (cur.length) segs.push(cur);
    const smooth = pts => pts.map((p, i) => { if (!i) return `M${p[0]} ${p[1]}`; const q = pts[i - 1], cx = (q[0] + p[0]) / 2; return `C${cx} ${q[1]} ${cx} ${p[1]} ${p[0]} ${p[1]}`; }).join(' ');
    const grid = []; for (let i = 0; i <= yTicks; i++) { const v = lo + ((hi - lo) * i) / yTicks, yy = y(v); grid.push(svg('line', { x1: padL, x2: W - padR, y1: yy, y2: yy, class: 'viz-grid' }), svg('text', { x: padL - 8, y: yy + 4, class: 'viz-axis', 'text-anchor': 'end' }, fmt(v) + unit)); }
    const step = Math.ceil(points.length / 7);
    const xl = points.map((p, i) => i % step === 0 || i === points.length - 1 ? svg('text', { x: x(i), y: H - 8, class: 'viz-axis', 'text-anchor': 'middle' }, p.label) : null);
    const paths = segs.map(sg => [svg('path', { d: smooth(sg) + ` L${sg[sg.length - 1][0]} ${H - padB} L${sg[0][0]} ${H - padB} Z`, class: 'area__fill' }), svg('path', { d: smooth(sg), class: 'area__line', pathLength: 1 })]);
    const dots = points.map((p, i) => p.value == null ? null : svg('g', { class: 'area__pt', tabindex: 0, 'data-tip': p.tip || `${p.label}\n${fmt(p.value)}${unit}` }, svg('circle', { cx: x(i), cy: y(p.value), r: 11, class: 'area__hit' }), svg('circle', { cx: x(i), cy: y(p.value), r: 3.4, class: 'area__dot' })));
    const goalLine = goal != null ? [svg('line', { x1: padL, x2: W - padR, y1: y(goal), y2: y(goal), class: 'viz-goal' }), svg('text', { x: W - padR, y: y(goal) - 5, class: 'viz-axis', 'text-anchor': 'end' }, 'goal ' + fmt(goal) + unit)] : [];
    return V.play(svg('svg', { class: 'viz area', viewBox: `0 0 ${W} ${H}`, role: 'img', style: `--c:${color}` }, grid, goalLine, paths, xl, dots));
  };

  // ── vertical columns (months, grades) ──
  // items: [{ label, value, color?, tip?, sub? }]
  V.columns = (items, { h = 200, w = 640, fmt = V.fmt, max, showValues = true, colorFor } = {}) => {
    const W = w, padL = 8, padR = 8, padT = 22, padB = 30, H = h;
    const hi = max != null ? max : Math.max(1, ...items.map(i => i.value || 0));
    const bw = (W - padL - padR) / items.length, bar = Math.min(54, bw * 0.62);
    const g = items.map((it, i) => {
      const bh = Math.max(((it.value || 0) / hi) * (H - padT - padB), it.value ? 2 : 0), cx = padL + bw * i + bw / 2;
      const c = it.color || (colorFor ? colorFor(it, i) : V.color(0));
      return svg('g', { class: 'col', tabindex: 0, 'data-tip': it.tip || `${it.label}\n${fmt(it.value)}` },
        svg('rect', { x: cx - bw / 2, y: 0, width: bw, height: H - padB, class: 'col__hit' }),
        svg('rect', { x: cx - bar / 2, y: H - padB - bh, width: bar, height: bh, rx: 6, class: 'col__bar', style: `fill:${c};--i:${i}` }),
        showValues && svg('text', { x: cx, y: H - padB - bh - 7, class: 'col__val', 'text-anchor': 'middle' }, fmt(it.value)),
        svg('text', { x: cx, y: H - 10, class: 'viz-axis', 'text-anchor': 'middle' }, it.label));
    });
    return V.play(svg('svg', { class: 'viz cols', viewBox: `0 0 ${W} ${H}`, role: 'img' }, svg('line', { x1: padL, x2: W - padR, y1: H - padB, y2: H - padB, class: 'viz-grid' }), g));
  };

  // ── horizontal bars (HTML, so long names wrap and it stays crisp) ──
  // rows: [{ label, value, max?, display?, sub?, tone?, color?, tip?, href? }]
  V.hbars = (rows, { max, fmt = v => V.fmt(v, 1) + '%', thresholds } = {}) => {
    const hi = max != null ? max : Math.max(1, ...rows.map(r => r.value || 0));
    const list = el('div', { class: 'hbars' }, ...rows.map((r, i) => {
      const pct = r.value == null ? 0 : clamp((r.value / (r.max || hi)) * 100, 0, 100);
      const tone = r.tone || (thresholds ? V.tone(r.value, thresholds[0], thresholds[1]) : 'brand');
      return el('div', { class: 'hbar', 'data-tip': r.tip || null, tabindex: r.tip ? 0 : null },
        el('span', { class: 'hbar__label' }, r.label, r.sub ? el('small', {}, r.sub) : null),
        el('span', { class: 'hbar__track' }, el('i', { class: 'hbar__fill tone-' + tone, style: `--w:${pct}%;--i:${i}` + (r.color ? `;background:${r.color}` : '') })),
        el('span', { class: 'hbar__val' }, r.display != null ? r.display : (r.value == null ? '—' : fmt(r.value))));
    }));
    return V.play(list);
  };

  // two-part bars: paid against outstanding, done against to do
  // rows: [{ label, a, b, aLabel?, bLabel?, display?, sub? }]  (a = the filled part, b = the rest; total = a + b)
  V.stack = (rows, { aTone = 'ok', fmt = v => V.rwf(v, true) } = {}) => V.play(el('div', { class: 'hbars hbars--stack' }, ...rows.map((r, i) => {
    const tot = (r.a || 0) + (r.b || 0), pa = tot ? ((r.a || 0) / tot) * 100 : 0;
    return el('div', { class: 'hbar', tabindex: 0, 'data-tip': r.tip || `${r.label}\n${r.aLabel || 'Done'}: ${fmt(r.a)}\n${r.bLabel || 'Left'}: ${fmt(r.b)}` },
      el('span', { class: 'hbar__label' }, r.label, r.sub ? el('small', {}, r.sub) : null),
      el('span', { class: 'hbar__track' }, el('i', { class: 'hbar__fill tone-' + aTone, style: `--w:${pa}%;--i:${i}` })),
      el('span', { class: 'hbar__val' }, r.display != null ? r.display : V.pct(pa)));
  })));

  // ── donut ──
  // parts: [{ label, value, color? }]   center: { big, small }
  V.donut = (parts, { size = 168, thick = 20, center } = {}) => {
    const total = parts.reduce((s, p) => s + (p.value || 0), 0), r = (size - thick) / 2, C = 2 * Math.PI * r, cx = size / 2;
    const segs = []; let acc = 0;
    if (total > 0) parts.forEach((p, i) => {
      if (!p.value) return; const len = (p.value / total) * C, gap = parts.filter(q => q.value).length > 1 ? 2.5 : 0;
      segs.push(svg('circle', { class: 'donut__seg', cx, cy: cx, r, fill: 'none', 'stroke-width': thick, stroke: p.color || V.color(i), 'stroke-dasharray': `${Math.max(len - gap, 0.1)} ${C}`, 'stroke-dashoffset': -acc, 'stroke-linecap': 'butt', transform: `rotate(-90 ${cx} ${cx})`, style: `--i:${i}`, tabindex: 0, 'data-tip': `${p.label}\n${V.fmt(p.value)} · ${V.fmt((p.value / total) * 100, 1)}%` }));
      acc += len;
    });
    const s = svg('svg', { class: 'viz donut', viewBox: `0 0 ${size} ${size}`, width: size, height: size, role: 'img' }, svg('circle', { cx, cy: cx, r, fill: 'none', 'stroke-width': thick, class: 'donut__track' }), segs,
      center && svg('text', { x: cx, y: cx + 2, class: 'donut__big', 'text-anchor': 'middle' }, center.big), center && center.small && svg('text', { x: cx, y: cx + 20, class: 'donut__small', 'text-anchor': 'middle' }, center.small));
    return V.play(s);
  };

  // legend that goes with a donut or a stack
  V.legend = (parts, { fmt = v => V.fmt(v) } = {}) => el('ul', { class: 'legend' }, ...parts.map((p, i) => el('li', {}, el('i', { style: `background:${p.color || V.color(i)}` }), el('span', {}, p.label), el('b', {}, p.display != null ? p.display : fmt(p.value)))));

  // ── progress ring ──
  V.ring = (pct, { size = 96, thick = 10, color = 'var(--d-accent)', label, sub } = {}) => {
    const r = (size - thick) / 2, C = 2 * Math.PI * r, cx = size / 2, p = clamp(pct || 0, 0, 100);
    return V.play(svg('svg', { class: 'viz ring', viewBox: `0 0 ${size} ${size}`, width: size, height: size, role: 'img', style: `--c:${color};--C:${C};--p:${p}` },
      svg('circle', { cx, cy: cx, r, fill: 'none', 'stroke-width': thick, class: 'donut__track' }),
      svg('circle', { cx, cy: cx, r, fill: 'none', 'stroke-width': thick, class: 'ring__arc', 'stroke-linecap': 'round', 'stroke-dasharray': `${C} ${C}`, transform: `rotate(-90 ${cx} ${cx})` }),
      svg('text', { x: cx, y: cx + 5, class: 'ring__txt', 'text-anchor': 'middle' }, label != null ? label : V.pct(pct)),
      sub && svg('text', { x: cx, y: cx + 20, class: 'donut__small', 'text-anchor': 'middle' }, sub)));
  };

  // count a number up to its value (skipped when the person prefers reduced motion)
  V.countUp = (node, target, { d = 0, ms = 900, fmt } = {}) => {
    const f = fmt || (v => V.fmt(v, d));
    if (target == null || isNaN(target)) { node.textContent = '—'; return; }
    if (reduce() || target === 0) { node.textContent = f(target); return; }
    const t0 = performance.now();
    const tick = now => { const k = Math.min((now - t0) / ms, 1), e = 1 - Math.pow(1 - k, 3); node.textContent = f(target * e); if (k < 1 && node.isConnected) requestAnimationFrame(tick); else node.textContent = f(target); };
    requestAnimationFrame(tick);
  };
})();
