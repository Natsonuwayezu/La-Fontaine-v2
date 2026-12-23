// Holiday marks database: every assessment of one holiday class, learner by learner. Read only.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui, H = ELF.hol;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const S = { cls: null }; let host = null, lst = null, body = null;

  async function load(){
    try {
      put(host, D.skeleton()); lst = await rpc('_hs_class_list', { p_after: H.after() });
      if (!lst.classes.some(c => c.id === S.cls)) S.cls = lst.classes.length ? lst.classes[0].id : null;
      put(host, ELF.shell.pageHead({ title: 'Holiday marks database', sub: H.sub(lst.period) }), H.banner(lst.period),
        lst.classes.length ? el('div', { class: 'stu-chips tt-pick' }, lst.classes.map(c => el('button', { type: 'button', class: 'chip' + (c.id === S.cls ? ' is-on' : ''), onclick: () => { S.cls = c.id; load(); } }, `${c.name} (${c.learners})`))) : null,
        body = el('div', {}));
      grid();
    } catch (e) { put(host, D.failed(e, load)); }
  }
  async function grid(){
    if (!S.cls) { put(body, ui.empty({ icon: 'sun', title: 'No class to show', text: 'Holiday classes appear here once they exist and you are allowed to see them.' })); return; }
    put(body, D.skeleton());
    try {
      const g = await rpc('_hs_grid', { p_class: S.cls });
      if (!g.rows.length) { put(body, ui.empty({ icon: 'users', title: 'No learners', text: 'Nobody attends this class yet.' })); return; }
      if (!g.assessments.length) { put(body, ui.empty({ icon: 'clipboard-list', title: 'No assessments yet', text: 'Marks appear here after teachers create assessments and enter marks.' })); return; }
      const by = {}; g.assessments.forEach(a => (by[a.subject_id] = by[a.subject_id] || []).push(a));
      const subs = g.subjects.filter(s => by[s.id]);
      const head1 = el('tr', {}, el('th', { class: 'md-sticky', rowspan: 2 }, 'Learner'), subs.map(s => el('th', { class: 'md-col hd-sub', colspan: by[s.id].length }, s.name)));
      const head2 = el('tr', {}, subs.flatMap(s => by[s.id].map(a => el('th', { class: 'md-col hd-as', title: `${a.name} · ${a.kind}` + (a.locked ? ' · locked' : '') }, a.locked ? icon('lock') : null, el('span', {}, a.name), el('small', {}, '/' + a.max)))));
      const rows = g.rows.map(r => el('tr', {}, el('td', { class: 'md-sticky md-name' }, r.name), subs.flatMap(s => by[s.id].map(a => {
        const v = r.marks[String(a.id)]; const absent = v === 'A', low = !absent && v != null && Number(v) / Number(a.max) < 0.5;
        return el('td', { class: 'md-col' + (low ? ' is-low' : '') + (absent ? ' hd-abs' : '') }, v == null ? '' : absent ? 'A' : String(Number(v)));
      }))));
      put(body, el('div', { class: 'card md-wrap hd-wrap' }, el('table', { class: 'md-table hd-table' }, el('thead', {}, head1, head2), el('tbody', {}, rows))),
        el('p', { class: 'hs-hint' }, 'A = absent (never counted as zero). Red = under half of the marks. A padlock means the assessment is locked.'));
    } catch (e) { put(body, D.failed(e, grid)); }
  }
  ELF.pages['holidays-database'] = { render(root){ host = root; load(); } };
})();
