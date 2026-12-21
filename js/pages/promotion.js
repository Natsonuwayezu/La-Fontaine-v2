// Promotion: a promotion mark for each class. Below the mark = second sitting (core subjects, in %). Pass = promoted, fail = repeats.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const num = v => v == null ? '—' : String(v).replace(/\.0$/, '');
  const LAB = { promote: ['Moves up', 'ok'], promote_resit: ['Moves up (second sitting)', 'ok'], second_sitting: ['Second sitting', 'warn'], repeat: ['Repeats', 'bad'], waiting_marks: ['Waiting for marks', 'info'] };
  const S = { year: null, to: null }; let host = null, data = null, open = {}; let legacy = [];

  async function load(){
    try { put(host, D.skeleton()); data = await rpc('_promo_overview', { p_year: S.year }); S.year = data.year.id; try { legacy = await rpc('_promo_history_legacy', {}); } catch (e) { legacy = []; } if (!S.to || !data.to_years.some(t => t.id === S.to)) S.to = data.to_years.length ? data.to_years[0].id : null; draw(); }
    catch (e) { put(host, D.failed(e, load)); }
  }
  function head(){
    const ys = ui.field({ label: 'Promote from', type: 'select', value: String(data.year.id), options: data.years.map(y => ({ value: String(y.id), label: y.name + (y.active ? ' (current)' : '') })) });
    ys.input.onchange = () => { S.year = Number(ys.input.value); S.to = null; open = {}; load(); };
    let to;
    if (data.to_years.length) { to = ui.field({ label: 'Into year', type: 'select', value: String(S.to), options: data.to_years.map(y => ({ value: String(y.id), label: y.name })) }); to.input.onchange = () => { S.to = Number(to.input.value); }; }
    return el('div', { class: 'pm-controls' }, ys.wrap, to ? to.wrap : el('p', { class: 'pm-note' }, icon('circle-info'), ' There is no later year yet. Create the next year in Years & terms and add its classes before promoting.'));
  }
  const sum = k => data.rows.reduce((a, r) => a + Number(r[k] || 0), 0);

  function ruleBox(r){
    const lock = !data.can_edit || r.batch;
    const pass = ui.field({ label: 'Promotion mark (annual %)', type: 'text', value: num(r.pass_pct) }); const resit = ui.field({ label: 'Second sitting pass mark (%)', type: 'text', value: num(r.resit_pass_pct) });
    const nx = ui.field({ label: 'Moves up to', type: 'select', value: String(r.next_class_id || ''), options: data.classes.filter(c => c.id !== r.id).map(c => ({ value: String(c.id), label: c.name })) });
    const fin = el('input', { type: 'checkbox', checked: r.is_final }); const finL = el('label', { class: 'pm-final' }, fin, ' Last class (learners graduate)');
    [pass.input, resit.input, nx.input, fin].forEach(i => { i.disabled = lock; });
    nx.wrap.style.display = r.is_final ? 'none' : ''; fin.onchange = () => { nx.wrap.style.display = fin.checked ? 'none' : ''; };
    const save = el('button', { class: 'btn btn--soft btn--sm', onclick: async e => { const ok = await ui.act(e.currentTarget, () => rpc('_promo_rule_save', { p_year: data.year.id, p_class: r.id, p: { pass_pct: pass.value(), resit_pass_pct: resit.value(), next_class_id: fin.checked ? null : nx.value(), is_final: fin.checked } }), 'Rules saved.'); if (ok) load(); } }, 'Save rules');
    return el('div', { class: 'pm-rules' }, el('div', { class: 'pm-two' }, pass.wrap, resit.wrap), finL, nx.wrap, lock ? null : save);
  }
  function card(r){
    const done = r.batch, notReady = !r.ready;
    const state = done ? ui.badge('Done: ' + done.to_year, 'ok') : notReady ? ui.badge('Waiting for last-term marks', 'info') : r.resit_waiting ? ui.badge('Second sitting running', 'warn') : ui.badge('Ready', 'ok');
    const chips = el('div', { class: 'pm-chips' }, el('span', {}, el('b', {}, r.promote), ' move up'), el('span', {}, el('b', {}, r.resit_waiting), ' second sitting'), el('span', {}, el('b', {}, r.repeat), ' repeat'), r.overrides ? el('span', {}, el('b', {}, r.overrides), ' manual') : null);
    const go = data.can_edit && r.ready && S.to && r.ready_to_move > 0 ? el('button', { class: 'btn btn--primary btn--sm', onclick: () => apply(r) }, icon('arrow-up-right-dots'), done ? 'Promote the rest' : 'Promote this class') : null;
    const undo = data.can_edit && done ? el('button', { class: 'btn btn--ghost btn--sm', onclick: () => undoBatch(r) }, icon('rotate-left'), 'Undo') : null;
    const box = el('div', { class: 'pm-learners' }); if (open[r.id]) loadLearners(r, box);
    return el('article', { class: 'card pm-card' + (open[r.id] ? ' is-open' : '') }, el('div', { class: 'card__body' },
      el('div', { class: 'pm-top' }, el('div', {}, el('b', {}, r.name), el('small', {}, `${r.size} learner${r.size === 1 ? '' : 's'} · to ${r.is_final ? 'graduation' : r.next_name || '—'}`)), state), chips,
      done ? el('p', { class: 'pm-note' }, `${done.promoted} moved up, ${done.repeated} repeating, ${done.graduated} graduated, ${done.skipped} skipped.`) : null,
      ruleBox(r), el('div', { class: 'pm-actions' }, el('button', { class: 'btn btn--ghost btn--sm', onclick: () => { open[r.id] = !open[r.id]; draw(); } }, icon(open[r.id] ? 'chevron-up' : 'chevron-down'), open[r.id] ? 'Hide learners' : 'Show learners'), go, undo), box));
  }
  async function loadLearners(r, box){
    put(box, D.skeleton());
    try {
      const d = await rpc('_promo_class', { p_year: data.year.id, p_class: r.id });
      const rows = d.learners.map(l => { const [t, k] = LAB[l.decision] || [l.decision, '']; return el('tr', {},
        el('td', { class: 'md-sticky' }, el('div', { class: 'md-name' }, el('b', {}, l.name), el('span', { class: 'faint small' }, l.code))),
        el('td', { class: l.annual_pct < r.pass_pct ? 'pm-low' : '' }, num(l.annual_pct) + '%'),
        el('td', {}, l.resit_avg == null ? '—' : num(l.resit_avg) + '%'),
        el('td', {}, ui.badge(t, k), l.overridden ? el('small', { class: 'faint', title: l.override_reason }, ' manual') : null),
        data.can_edit && !l.applied && !r.batch ? el('td', {}, el('button', { class: 'btn btn--ghost btn--sm', onclick: () => override(r, l) }, 'Change')) : el('td', {}, l.applied ? icon('lock') : null)); });
      put(box, d.learners.length ? el('div', { class: 'card md-wrap' }, el('table', { class: 'md-table' }, el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Learner'), el('th', {}, 'Annual'), el('th', {}, 'Second sitting'), el('th', {}, 'Decision'), el('th', {}, ''))), el('tbody', {}, ...rows))) : ui.empty({ icon: 'user-graduate', title: 'No learners with marks', text: 'Learners appear here once the class has marks.' }));
    } catch (e) { put(box, D.failed(e, () => loadLearners(r, box))); }
  }
  function override(r, l){
    const dec = ui.field({ label: 'Decision', type: 'select', value: l.overridden ? l.decision : '', options: [{ value: '', label: 'Follow the marks (remove manual decision)' }, { value: 'promote', label: 'Move up' }, { value: 'repeat', label: 'Repeat the class' }] });
    const why = ui.field({ label: 'Reason', type: 'textarea', value: l.override_reason || '', hint: 'Required for a manual decision. It is recorded.' });
    ui.modal({ title: l.name, body: el('div', { class: 'stack' }, dec.wrap, why.wrap), actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Save', kind: 'primary', close: false, onclick: async (e, api) => {
      const ok = await ui.act(e.currentTarget, () => rpc('_promo_override_save', { p_year: data.year.id, p_student: l.student_id, p_decision: dec.value() || null, p_reason: why.value() }), 'Saved.'); if (ok) { api.close(); load(); } return false; } }] });
  }
  async function apply(r){
    const to = data.to_years.find(t => t.id === S.to);
    const wait = r.resit_waiting + r.waiting_marks;
    const msg = `${r.ready_to_move} learner${r.ready_to_move === 1 ? '' : 's'} (${r.is_final ? 'graduating' : 'moving up to ' + r.next_name} or repeating ${r.name}) will be enrolled in ${to.name}` + (wait ? `. ${wait} are not decided yet; promote them later, after the second sitting` : '') + '.';
    if (!(await ui.confirm({ title: 'Promote ' + r.name + '?', message: msg, confirmLabel: 'Promote' }))) return;
    const res = await ui.act(null, () => rpc('_promo_apply', { p_year: data.year.id, p_class: r.id, p_to_year: S.to }), null);
    if (res) { ui.toast(`Done: ${res.promoted} moved up, ${res.repeated} repeating, ${res.graduated} graduated.`, 'ok'); load(); }
  }
  async function undoBatch(r){
    if (!(await ui.confirm({ title: 'Undo this promotion?', message: 'The new-year enrolments of this class are removed. It is refused if fees already exist for them.', confirmLabel: 'Undo', danger: true }))) return;
    const res = await ui.act(null, () => rpc('_promo_rollback', { p_batch: r.batch.id }), 'Promotion undone.'); if (res) load();
  }
  function draw(){
    put(host, ELF.shell.pageHead({ title: 'Promotion', sub: 'Each class has its own promotion mark. Learners below it go to the second sitting on core subjects; a fail there means repeating.' }), head(),
      el('div', { class: 'dgrid dgrid--4' }, D.kpi({ label: 'Learners', value: sum('size'), ic: 'users', note: data.year.name }), D.kpi({ label: 'Moving up', value: sum('promote'), ic: 'arrow-up-right-dots', tone: 'good' }),
        D.kpi({ label: 'Second sitting', value: sum('resit_waiting'), ic: 'rotate', tone: sum('resit_waiting') ? 'warn' : 'good', note: 'waiting for marks' }), D.kpi({ label: 'Repeating', value: sum('repeat'), ic: 'rotate-left', tone: sum('repeat') ? 'bad' : 'good' })),
      el('div', { class: 'pm-grid' }, data.rows.map(card)), legacyCard());
  }
  // Promotions done before this system: read-only history, copied once from the old database.
  function legacyCard(){
    if (!legacy || !legacy.length) return null;
    const when = d => { const x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
    return el('div', { class: 'card pm-legacy' }, el('div', { class: 'card__head' }, el('div', {}, el('h3', { class: 'card__title' }, 'Earlier promotions'), el('div', { class: 'muted small' }, 'Done before this system. Read only, and they cannot be undone here.'))),
      el('div', { class: 'card__body stack' }, ...legacy.map(b => el('details', { class: 'pm-leg' }, el('summary', {}, el('b', {}, b.name), ' · ', when(b.date), ' · ', b.promoted + ' moved up', b.graduated ? ', ' + b.graduated + ' graduated' : '', b.rolled_back ? ' · undone' : ''),
        el('div', { class: 'table-wrap' }, el('table', { class: 'table' }, el('thead', {}, el('tr', {}, ...['From', 'To', 'Moved up', 'Graduated'].map(h => el('th', {}, h)))),
          el('tbody', {}, ...b.classes.map(c => el('tr', {}, el('td', {}, c.class), el('td', {}, c.to), el('td', {}, String(c.promoted)), el('td', {}, String(c.graduated)))))))))));
  }
  ELF.pages['promotion'] = { render(root){ host = root; data = null; open = {}; load(); } };
})();
