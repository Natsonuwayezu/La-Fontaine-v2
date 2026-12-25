// Second sitting: core subjects only, marked as a percentage. Each subject's teacher enters the marks.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const num = v => v == null ? '' : String(v).replace(/\.0$/, '');
  const S = { year: null, cls: null }; let host = null, opts = null, sheet = null, body = null;

  async function loadOptions(){
    try { put(host, D.skeleton()); opts = await rpc('_ss_options', { p_year: S.year }); S.year = opts.year.id;
      if (!opts.classes.some(c => c.id === S.cls)) S.cls = (opts.classes.find(c => c.count > 0) || opts.classes[0] || {}).id || null; draw(); if (S.cls) loadSheet(); }
    catch (e) { put(host, D.failed(e, loadOptions)); }
  }
  function draw(){
    const ys = ui.field({ label: 'Year', type: 'select', value: String(opts.year.id), options: opts.years.map(y => ({ value: String(y.id), label: y.name + (y.active ? ' (current)' : '') })) });
    ys.input.onchange = () => { S.year = Number(ys.input.value); S.cls = null; loadOptions(); };
    const chips = el('div', { class: 'ss-chips stu-chips', role: 'group', 'aria-label': 'Class' }, opts.classes.map(c => el('button', { type: 'button', class: 'chip' + (c.id === S.cls ? ' is-on' : ''), onclick: () => { S.cls = c.id; draw(); loadSheet(); } },
      c.name, el('span', { class: 'ss-n' }, c.count ? (c.waiting ? ` ${c.waiting}/${c.count}` : ` ${c.count}`) : ''))));
    body = el('div', { class: 'ss-body' });
    put(host, ELF.shell.pageHead({ title: 'Second sitting marks', sub: 'Learners below their class promotion mark sit core subjects again. Marks are percentages from 0 to 100.' }),
      el('div', { class: 'ss-top' }, ys.wrap), opts.classes.length ? chips : ui.empty({ icon: 'rotate', title: 'No class to show', text: 'Classes assigned to you appear here.' }), body);
  }
  async function loadSheet(){
    put(body, D.skeleton());
    try { sheet = await rpc('_ss_sheet', { p_year: S.year, p_class: S.cls }); drawSheet(); } catch (e) { put(body, D.failed(e, loadSheet)); }
  }
  function chip(res){ return res === 'pass' ? ui.badge('Passed: moves up', 'ok') : res === 'fail' ? ui.badge('Failed: repeats', 'bad') : ui.badge('Waiting for marks', 'info'); }
  function drawSheet(){
    const sh = sheet, P = sh.profiles;
    const info = el('div', { class: 'card ss-info' }, el('div', { class: 'card__body' },
      el('p', {}, icon('circle-info'), ` ${sh.class.name} · ${sh.year}. Promotion mark ${num(sh.pass_pct)}%. A learner who reaches ${num(sh.resit_pass_pct)}% on average in the core subjects moves up; below that, the learner repeats.`),
      !sh.ready ? el('p', { class: 'ss-warn' }, icon('hourglass-half'), ' Learners are registered here automatically once the End of term report cards of the last term are confirmed.') : null,
      P.length === 0 ? el('p', { class: 'ss-warn' }, 'This class has no core subjects in its report profile.') : null));
    if (!sh.learners.length) { put(body, info, ui.empty({ icon: 'face-smile', title: 'Nobody is registered', text: 'Every learner reached the promotion mark, or the last term has no marks yet.' })); return; }
    const rows = sh.learners.map(l => {
      const avg = el('td', { class: 'md-avg' }, l.avg == null ? '—' : num(l.avg) + '%'); const res = el('td', {}, chip(l.result));
      const upd = r => { avg.textContent = r.avg == null ? '—' : num(r.avg) + '%'; res.replaceChildren(chip(r.result)); };
      return el('tr', {}, el('td', { class: 'md-sticky' }, el('div', { class: 'md-name' }, el('b', {}, l.name), el('span', { class: 'faint small' }, l.code))),
        el('td', { class: 'pm-low' }, num(l.annual_pct) + '%'),
        ...P.map(p => cell(l, p, upd)), avg, res); });
    put(body, info, el('div', { class: 'card md-wrap' }, el('table', { class: 'md-table' }, el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Learner'), el('th', {}, 'Annual'),
      ...P.map(p => el('th', { class: 'md-col' }, p.name, p.can_edit ? null : el('small', { class: 'faint ss-ro' }, 'not yours'))), el('th', {}, 'Average'), el('th', {}, 'Result'))), el('tbody', {}, ...rows))));
  }
  function cell(l, p, upd){
    const v = l.marks[String(p.id)];
    if (!p.can_edit || l.applied) return el('td', { class: 'ss-ro' }, v == null ? '—' : num(v));
    const inp = el('input', { type: 'text', inputmode: 'decimal', class: 'input ss-in', value: num(v), 'aria-label': `${l.name}, ${p.name}`, placeholder: '—' });
    let last = inp.value;
    const save = async () => {
      if (inp.value.trim() === last) return;
      try { const r = await rpc('_ss_mark_save', { p_sitting: l.sitting_id, p_profile: p.id, p_percent: inp.value }); last = inp.value.trim(); inp.classList.remove('is-bad'); inp.classList.add('is-ok'); setTimeout(() => inp.classList.remove('is-ok'), 900); upd(r); }
      catch (e) { inp.classList.add('is-bad'); ui.toast(ui.errText(e), 'bad'); }
    };
    inp.onblur = save; inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); save().then(() => { const all = [...body.querySelectorAll('.ss-in')]; const i = all.indexOf(inp); const col = sheet.profiles.filter(x => x.can_edit).length; (all[i + col] || all[i + 1] || inp).focus(); }); } };
    return el('td', {}, inp);
  }
  ELF.pages['second-sitting'] = { render(root){ host = root; opts = null; sheet = null; loadOptions(); } };
})();
