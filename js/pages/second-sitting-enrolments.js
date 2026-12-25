// Second sitting enrolments: who sits the resit this year. Learners below the promotion mark are added by the system; staff may add or remove others.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const num = v => v == null ? '–' : String(v).replace(/\.0+$/, '');
  const S = { year: null }; let host = null, data = null, body = null;

  async function load(){
    try {
      put(host, D.skeleton());
      data = await rpc('_ss_enrolments', { p_year: S.year });
      S.year = data.year.id;
      const years = (ELF.state.data.years || []).slice().sort((a, b) => String(b.start_date).localeCompare(String(a.start_date)));
      const ys = ui.field({ label: 'Year', type: 'select', value: String(S.year), options: years.map(y => ({ value: String(y.id), label: y.name + (y.is_active ? ' (current)' : '') })) });
      ys.input.onchange = () => { S.year = Number(ys.input.value); load(); };
      const total = data.classes.reduce((n, c) => n + c.learners.length, 0);
      body = el('div', { class: 'se-body' });
      put(host, ELF.shell.pageHead({ title: 'Second sitting enrolments', sub: `${total} learner${total === 1 ? '' : 's'} sit the second sitting in ${data.year.name}. Core subjects only.` }),
        el('div', { class: 'ss-top' }, ys.wrap), body);
      draw();
    } catch (e) { put(host, D.failed(e, load)); }
  }

  function resultBadge(r){ return r === 'pass' ? ui.badge('Passed', 'ok') : r === 'fail' ? ui.badge('Failed: repeats', 'bad') : ui.badge('Waiting for marks', 'info'); }

  function draw(){
    if (!data.classes.length) { put(body, ui.empty({ icon: 'rotate', title: 'No classes', text: 'There are no classes in this year.' })); return; }
    put(body, data.classes.map(c => {
      const head = el('div', { class: 'se-head' }, el('div', {}, el('h3', { class: 'se-name' }, c.name),
        el('span', { class: 'faint small' }, `Promotion mark ${num(c.pass_pct)}% · second-sitting pass ${num(c.resit_pass_pct)}%`)),
        el('div', { class: 'se-tools' }, c.ready ? ui.badge('Report cards confirmed', 'ok') : ui.badge('Waiting for report confirmation', 'warn'),
          data.can_manage ? el('button', { class: 'btn btn--primary btn--sm', type: 'button', onclick: () => add(c) }, icon('plus'), ' Add a learner') : null));
      const rows = c.learners.length ? el('div', { class: 'card md-wrap' }, el('table', { class: 'md-table se-table' },
        el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Learner'), el('th', {}, 'Annual'), el('th', {}, 'Marks in'), el('th', {}, 'Average'), el('th', {}, 'Result'), data.can_manage ? el('th', {}, '') : null)),
        el('tbody', {}, c.learners.map(l => el('tr', {}, el('td', { class: 'md-sticky' }, el('div', { class: 'md-name' }, el('b', {}, l.name), el('span', { class: 'faint small' }, l.code + (l.manual ? ' · added by staff' : ''))),),
          el('td', { class: 'pm-low' }, num(l.annual_pct) + '%'), el('td', {}, `${l.n_entered}/${l.n_core}`), el('td', { class: 'md-avg' }, l.avg == null ? '–' : num(l.avg) + '%'), el('td', {}, resultBadge(l.result)),
          data.can_manage ? el('td', {}, el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => remove(l) }, 'Remove')) : null))))) :
        el('p', { class: 'faint se-none' }, 'Nobody sits in this class.');
      return el('section', { class: 'se-class' }, head, rows);
    }));
  }

  async function add(c){
    let pool; try { pool = await rpc('_ss_pool', { p_year: S.year, p_class: c.id }); } catch (e) { ui.toast(ui.errText(e), 'bad'); return; }
    if (!pool.length) { ui.toast('Everyone in this class already sits, or nobody is left to add.', 'info'); return; }
    const who = ui.field({ label: 'Learner', type: 'select', value: String(pool[0].id), options: pool.map(p => ({ value: String(p.id), label: p.name + ' (' + p.code + ')' })) });
    const why = ui.field({ label: 'Why does this learner sit?', type: 'text', value: '' });
    ui.modal({ title: 'Add to the second sitting: ' + c.name, body: el('div', { class: 'stack' }, who.wrap, why.wrap, el('p', { class: 'faint small' }, 'The subject teachers and administrators are told.')),
      actions: [{ label: 'Cancel', kind: 'ghost', close: true }, { label: 'Add', kind: 'primary', onclick: async e => {
        const res = await ui.act(e.currentTarget, () => rpc('_ss_enrol', { p_year: S.year, p_class: c.id, p_student: Number(who.input.value), p_reason: why.value() }), 'Learner added');
        if (!res) return false; load(); } }] });
  }

  function remove(l){
    const why = ui.field({ label: 'Why is this learner removed?', type: 'text', value: '' });
    ui.modal({ title: 'Remove ' + l.name, body: el('div', { class: 'stack' }, el('p', {}, 'A learner who already has second-sitting marks, or who is below the promotion mark, cannot be removed.'), why.wrap),
      actions: [{ label: 'Cancel', kind: 'ghost', close: true }, { label: 'Remove', kind: 'danger', onclick: async e => {
        const res = await ui.act(e.currentTarget, () => rpc('_ss_unenrol', { p_sitting: l.sitting_id, p_reason: why.value() }), 'Learner removed');
        if (!res) return false; load(); } }] });
  }

  ELF.pages['second-sitting-enrolments'] = { render(root){ host = root; load(); } };
})();
