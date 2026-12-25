// Confirm reports: review a report card's marks, then lock them so they can never change without a request.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const KINDS = [['welcoming', 'Welcoming test'], ['midterm', 'Mid-term'], ['endterm', 'End of term'], ['annual', 'Annual']];
  let host = null, data = null, body = null;
  const when = s => { try { return new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
  const isSuper = () => ELF.state.user && ELF.state.user.role === 'super_admin';

  async function load(){
    try {
      put(host, D.skeleton());
      data = await rpc('_rl_status', { p_term: ELF.state.view.term || null });
      const t = data.term;
      body = el('div', { class: 'rc-body' });
      put(host, ELF.shell.pageHead({ title: 'Confirm reports', sub: `${t.name} · ${data.year.name}. Confirming a report locks every mark that feeds it.` }),
        el('div', { class: 'card rc-info' }, el('div', { class: 'card__body' },
          el('p', {}, icon('circle-info'), ' Review the marks first. Once a report is confirmed its marks are view-only. A later change needs a request that the super administrator approves, and everyone concerned is told.'),
          t.ended ? el('p', {}, icon('lock'), ` ${t.name} has ended, so all of its marks are already locked by date.`) : null,
          data.year.closed ? el('p', {}, icon('lock'), ' This year is closed.') : null)),
        body);
      grid();
    } catch (e) { put(host, D.failed(e, load)); }
  }

  function cell(c, kind){
    const k = (c.kinds || {})[kind]; const lab = KINDS.find(x => x[0] === kind)[1];
    if (!k || !k.n) return el('td', { class: 'rc-cell is-none' }, '—');
    if (kind === 'annual' && !data.term.last) return el('td', { class: 'rc-cell is-none' }, el('span', { class: 'faint small' }, 'Term 3'));
    if (k.lock) {
      return el('td', { class: 'rc-cell is-locked' }, ui.badge('Confirmed', 'ok'),
        el('span', { class: 'rc-by faint small' }, `${k.lock.by} · ${when(k.lock.at)}`),
        el('div', { class: 'rc-acts' }, el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => review(c, kind) }, 'View'),
          isSuper() ? el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => reopen(c, kind, k.lock, lab) }, 'Reopen') : null));
    }
    return el('td', { class: 'rc-cell' }, el('span', { class: 'faint small' }, `${k.n} assessment${k.n === 1 ? '' : 's'}`),
      el('div', { class: 'rc-acts' }, el('button', { class: 'btn btn--primary btn--sm', type: 'button', onclick: () => review(c, kind) }, 'Review & lock')));
  }

  function grid(){
    if (!data.classes.length) { put(body, ui.empty({ icon: 'clipboard-check', title: 'No classes', text: 'There are no classes in this year yet.' })); return; }
    put(body, el('div', { class: 'card md-wrap rc-wrap' }, el('table', { class: 'md-table rc-table' },
      el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Class'), KINDS.map(k => el('th', { class: 'md-col' }, k[1])))),
      el('tbody', {}, data.classes.map(c => el('tr', {}, el('td', { class: 'md-sticky md-name' }, el('b', {}, c.name), el('span', { class: 'faint small' }, `${c.learners} learners`)),
        KINDS.map(k => cell(c, k[0]))))))));
  }

  async function review(c, kind){
    let r;
    try { r = await rpc('_rl_review', { p_term: data.term.id, p_kind: kind, p_class: c.id }); } catch (e) { ui.toast(ui.errText(e), 'bad'); return; }
    const as = r.assessments || [], missing = as.reduce((n, a) => n + Math.max(0, a.learners - a.entered), 0), needs = r.needs || [];
    const ack = el('input', { type: 'checkbox', id: 'rcAck' });
    const note = ui.field({ label: 'Note (optional)', type: 'text', value: '' });
    const bar = a => { const p = a.learners ? Math.round(100 * a.entered / a.learners) : 0; return el('div', { class: 'rc-bar', title: p + '%' }, el('i', { style: `width:${p}%` })); };
    const list = el('div', { class: 'rc-list' }, as.length ? as.map(a => el('div', { class: 'rc-row' + (a.entered < a.learners ? ' is-short' : '') },
      el('div', { class: 'rc-row__t' }, el('b', {}, a.subject), el('span', { class: 'faint small' }, ` ${a.title}${kind === 'annual' ? ' · ' + a.term : ''}`)),
      el('div', { class: 'rc-row__n' }, `${a.entered}/${a.learners}`), bar(a),
      a.entered < a.learners && a.missing && a.missing.length ? el('div', { class: 'rc-miss faint small' }, 'Missing: ' + a.missing.join(', ') + (a.learners - a.entered > a.missing.length ? '…' : '')) : null,
      a.locked ? el('span', { class: 'rc-lk' }, icon('lock')) : null)) : [el('p', { class: 'faint' }, 'There are no assessments for this report yet.')]);
    const canLock = !r.lock && as.length && !needs.length;
    const body2 = el('div', { class: 'rc-modal' },
      el('p', {}, el('b', {}, r.class), ` · ${r.label} · ${r.term}, ${r.year}`),
      el('p', { class: 'faint small' }, `${r.learners} active learners · ${as.length} assessment${as.length === 1 ? '' : 's'}`),
      needs.length ? el('p', { class: 'ss-warn' }, icon('triangle-exclamation'), ` Confirm the End of term report of ${needs.join(', ')} first.`) : null,
      r.lock ? el('p', {}, icon('lock'), ` Already confirmed by ${r.lock.by} on ${when(r.lock.at)}.`) : null,
      list,
      canLock && missing ? el('label', { class: 'rc-ack' }, ack, ` I understand that ${missing} mark${missing === 1 ? ' is' : 's are'} still missing and will be locked as they are.`) : null,
      canLock ? note.wrap : null);
    ui.modal({ title: r.lock ? 'Confirmed report' : 'Review and confirm', body: body2, wide: true,
      actions: [{ label: 'Close', kind: 'ghost', close: true }].concat(canLock ? [{ label: 'Confirm and lock', kind: 'primary', onclick: async e => {
        const btn = e.currentTarget;
        if (missing && !ack.checked) { ui.toast('Tick the box to confirm that you accept the missing marks.', 'warn'); return false; }
        const res = await ui.act(btn, () => rpc('_rl_confirm', { p_term: data.term.id, p_kind: kind, p_class: c.id, p_note: note.value() || null }), 'Report confirmed and marks locked');
        if (res) { load(); return true; } return false; } }] : []) });
  }

  function reopen(c, kind, lock, lab){
    const why = ui.field({ label: 'Why is it being reopened?', type: 'text', value: '' });
    ui.modal({ title: 'Reopen ' + lab, body: el('div', {}, el('p', {}, `${c.name} · ${lab}. The marks become editable again and the teachers are told.`), why.wrap),
      actions: [{ label: 'Cancel', kind: 'ghost', close: true }, { label: 'Reopen', kind: 'danger', onclick: async e => {
        const btn = e.currentTarget;
        const res = await ui.act(btn, () => rpc('_rl_reopen', { p_id: lock.id, p_reason: why.value() }), 'Report reopened');
        if (res) { load(); return true; } return false; } }] });
  }

  ELF.pages['report-confirmation'] = { render(root){ host = root; load(); } };
})();
