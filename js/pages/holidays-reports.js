// Holiday session: results of a class (average per subject, overall %, position). Print it or save as CSV.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui, K = ELF.printkit;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const S = { year: null, cls: null }; let host = null, opts = null, body = null, data = null;
  const red = v => v != null && v < 50;

  async function load(){
    try { put(host, D.skeleton()); opts = await rpc('_hs_options', { p_year: S.year }); S.year = opts.year.id;
      if (!opts.classes.some(c => c.id === S.cls)) S.cls = opts.classes.length ? opts.classes[0].id : null; draw(); fetch1(); } catch (e) { put(host, D.failed(e, load)); }
  }
  function draw(){
    const ys = ui.field({ label: 'Year', type: 'select', value: String(S.year), options: opts.years.map(y => ({ value: String(y.id), label: y.name + (y.active ? ' (current)' : '') })) });
    ys.input.onchange = () => { S.year = Number(ys.input.value); S.cls = null; load(); };
    body = el('div', {});
    put(host, ELF.shell.pageHead({ title: 'Holiday session · Reports', sub: opts.year.name, actions: [el('button', { class: 'btn btn--soft', id: 'hr-csv', onclick: csv }, icon('file-csv'), 'CSV'), el('button', { class: 'btn btn--primary', id: 'hr-print', onclick: printIt }, icon('print'), 'Print')] }),
      el('div', { class: 'hs-top' }, ys.wrap), el('div', { class: 'stu-chips tt-pick' }, opts.classes.map(c => el('button', { type: 'button', class: 'chip' + (c.id === S.cls ? ' is-on' : ''), onclick: () => { S.cls = c.id; draw(); fetch1(); } }, c.name))), body);
  }
  async function fetch1(){
    if (!S.cls) { put(body, ui.empty({ icon: 'sun', title: 'No class to show', text: 'Holiday-session classes appear here.' })); return; }
    put(body, D.skeleton());
    try { data = await rpc('_hs_report', { p_class: S.cls }); table(); } catch (e) { put(body, D.failed(e, fetch1)); }
  }
  function table(){
    const d = data;
    if (!d.rows.length) { put(body, ui.empty({ icon: 'users', title: 'No learners', text: 'Enrol learners first.' })); return; }
    put(body, el('div', { class: 'hm-sum' }, el('span', {}, 'Learners ', el('b', {}, d.size)), el('span', {}, 'With marks ', el('b', {}, d.ranked)), el('span', {}, 'Class average ', el('b', {}, d.average == null ? '–' : d.average + '%'))),
      el('div', { class: 'card md-wrap' }, el('table', { class: 'md-table' }, el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Learner'), ...d.subjects.map(s => el('th', { class: 'md-col' }, s.name)), el('th', { class: 'md-col' }, 'Overall %'), el('th', { class: 'md-col' }, 'Position'))),
        el('tbody', {}, d.rows.map(r => el('tr', {}, el('td', { class: 'md-sticky md-name' }, r.name), ...d.subjects.map(s => { const v = r.subjects[String(s.id)]; return el('td', { class: 'md-col' + (red(v) ? ' is-low' : '') }, v == null ? '–' : v + '%'); }),
          el('td', { class: 'md-col md-avg' + (red(r.pct) ? ' is-low' : '') }, r.pct == null ? '–' : r.pct + '%'), el('td', { class: 'md-col' }, r.pos == null ? '–' : ELF.reportCard ? ELF.reportCard.position(r.pos, d.ranked, 'en') : r.pos)))))));
  }
  const fn = ext => `Holiday session - ${data.class}.${ext}`.replace(/[\\/:*?"<>|]/g, '');
  function csv(){ if (!data) return; K.csv(fn('csv'), [['Learner', ...data.subjects.map(s => s.name), 'Overall %', 'Position'], ...data.rows.map(r => [r.name, ...data.subjects.map(s => r.subjects[String(s.id)] ?? ''), r.pct ?? '', r.pos ?? ''])]); }
  function printIt(){
    if (!data) return; const d = data;
    const html = K.header('Holiday session results', `${d.class} · ${opts.year.name}`) + `<table><thead><tr><th>#</th><th>Learner</th>${d.subjects.map(s => `<th class="n">${K.esc(s.name)}</th>`).join('')}<th class="n">Overall</th></tr></thead><tbody>` +
      d.rows.map(r => `<tr><td>${r.pos ?? '–'}</td><td>${K.esc(r.name)}</td>${d.subjects.map(s => { const v = r.subjects[String(s.id)]; return `<td class="n${red(v) ? ' bad' : ''}">${v == null ? '–' : v + '%'}</td>`; }).join('')}<td class="n${red(r.pct) ? ' bad' : ''}"><b>${r.pct == null ? '–' : r.pct + '%'}</b></td></tr>`).join('') +
      `</tbody></table><div class="pk-f">Class average ${d.average == null ? '–' : d.average + '%'} · ${d.ranked} of ${d.size} learners have marks · absent is never counted as zero</div><div class="pk-sig"><div>Coordinator</div><div>Headteacher</div></div>`;
    K.print(html, '', d.subjects.length > 6);
  }
  ELF.pages['holidays-reports'] = { render(root){ host = root; load(); } };
})();
