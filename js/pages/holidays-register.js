// Holiday class register: each learner's percentage in every subject, the overall percentage and the position.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui, H = ELF.hol;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const S = { cls: null }; let host = null, lst = null, body = null;

  async function load(){
    try {
      put(host, D.skeleton()); lst = await rpc('_hs_class_list', { p_after: H.after() });
      if (!lst.classes.some(c => c.id === S.cls)) S.cls = lst.classes.length ? lst.classes[0].id : null;
      put(host, ELF.shell.pageHead({ title: 'Holiday class register', sub: H.sub(lst.period) }), H.banner(lst.period),
        lst.classes.length ? el('div', { class: 'stu-chips tt-pick' }, lst.classes.map(c => el('button', { type: 'button', class: 'chip' + (c.id === S.cls ? ' is-on' : ''), onclick: () => { S.cls = c.id; load(); } }, `${c.name} (${c.learners})`))) : null,
        body = el('div', {}));
      table();
    } catch (e) { put(host, D.failed(e, load)); }
  }
  async function table(){
    if (!S.cls) { put(body, ui.empty({ icon: 'sun', title: 'No class to show', text: 'Holiday classes appear here once they exist and you are allowed to see them.' })); return; }
    put(body, D.skeleton());
    try {
      const d = await rpc('_hs_report', { p_class: S.cls });
      if (!d.rows.length) { put(body, ui.empty({ icon: 'users', title: 'No learners', text: 'Nobody attends this class yet.' })); return; }
      const pos = r => r.pos == null ? '–' : H.pos(r.pos, d.ranked);
      put(body, el('div', { class: 'hm-sum' }, el('span', {}, 'Learners ', el('b', {}, d.size)), el('span', {}, 'With marks ', el('b', {}, d.ranked)), el('span', {}, 'Class average ', el('b', {}, d.average == null ? '–' : d.average + '%'))),
        el('div', { class: 'card md-wrap hd-wrap' }, el('table', { class: 'md-table hd-table' },
          el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Learner'), d.subjects.map(s => el('th', { class: 'md-col' }, s.name)), el('th', { class: 'md-col' }, 'Overall'), el('th', { class: 'md-col' }, 'Position'))),
          el('tbody', {}, d.rows.map(r => el('tr', {}, el('td', { class: 'md-sticky md-name' }, r.name),
            d.subjects.map(s => { const v = r.subjects[String(s.id)]; return el('td', { class: 'md-col' + (H.low(v) ? ' is-low' : '') }, v == null ? '–' : v + '%'); }),
            el('td', { class: 'md-col md-avg' + (H.low(r.pct) ? ' is-low' : '') }, r.pct == null ? '–' : r.pct + '%'), el('td', { class: 'md-col' }, pos(r))))))),
        el('p', { class: 'hs-hint' }, 'Positions are among the learners who have marks. Red = under 50%. Absent is never counted as zero.'));
    } catch (e) { put(body, D.failed(e, table)); }
  }
  ELF.pages['holidays-register'] = { render(root){ host = root; load(); } };
})();
