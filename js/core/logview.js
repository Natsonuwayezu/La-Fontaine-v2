// The activity log viewer used by "Audit log" (administrators) and "System logs" (super administrator).
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.filter(x => x != null && x !== false));
  const ENT = { _students: 'a learner', _families: 'a family', _guardians: 'a guardian', _student_guardians: 'a guardian link', _enrollments: 'an enrolment', _marks: 'a mark', _assessments: 'an assessment', _attendance: 'an attendance entry',
    _fees: 'a fee line', _payments: 'a payment', _payment_allocations: 'a payment share', _payment_reversals: 'a payment reversal', _fee_requests: 'a fee request', _fee_prices: 'a fee price', _fee_types: 'a fee type', _users: 'a user', _classes: 'a class', _class_years: 'a class for the year',
    _subjects: 'a subject', _terms: 'a term', _years: 'a school year', _timetable: 'a timetable lesson', _teaching: 'a teaching assignment', _promotion_rules: 'a promotion rule', _promotion_batches: 'a promotion', _second_sittings: 'a second sitting', _second_sitting_marks: 'a second-sitting mark',
    _announcements: 'an announcement', _hs_classes: 'a holiday class', _hs_subjects: 'a holiday subject', _hs_enrollments: 'a holiday enrolment', _hs_assessments: 'a holiday assessment', _hs_marks: 'a holiday mark', _hs_teaching: 'a holiday teacher', _settings: 'a setting', _feature_flags: 'an interface switch', _edit_requests: 'a change request' };
  const ACT = { insert: 'Added', update: 'Changed', delete: 'Deleted', login: 'Signed in', print: 'Printed', export: 'Exported', import: 'Imported', backup: 'Took a backup of', password_reset: 'Reset a password', user_created: 'Created a user', user_updated: 'Updated a user',
    device_removed: 'Removed a device', device_code_created: 'Made a device code', edit_requested: 'Asked to change locked data', edit_approved: 'Approved a change to locked data', mark_corrected: 'Corrected a locked mark', year_activated: 'Made a school year current',
    report_cards_printed: 'Printed report cards', interface_changed: 'Changed the interface' };
  const TONE = { delete: 'bad', password_reset: 'warn', edit_approved: 'warn', mark_corrected: 'warn', interface_changed: 'warn', backup: 'info', export: 'info', import: 'info', login: 'info', print: 'info' };
  const sentence = r => { const a = ACT[r.action] || (r.action || '').replace(/_/g, ' '); const e = ENT[r.entity] || (r.entity ? r.entity.replace(/^_/, '').replace(/_/g, ' ') : ''); return ['insert', 'update', 'delete'].includes(r.action) ? `${a} ${e}` : (e && !['login'].includes(r.action) ? `${a} · ${e}` : a); };
  const when = s => new Date(s).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const brief = d => { if (!d || typeof d !== 'object') return ''; const parts = []; for (const [k, v] of Object.entries(d)) { if (v == null || typeof v === 'object') continue; parts.push(`${k.replace(/_/g, ' ')}: ${String(v).slice(0, 40)}`); if (parts.length >= 4) break; } return parts.join(' · '); };

  function render(root, title, sub){
    const F = { from: '', to: '', user: '', action: '', entity: '', q: '', offset: 0 }; const LIM = 40; let meta = null;
    const list = el('div', {}), bar = el('div', { class: 'lg-bar' });
    async function load(){
      put(list, D.skeleton());
      try {
        const r = await rpc('_logs_list', { p_from: F.from || null, p_to: F.to || null, p_user: F.user ? Number(F.user) : null, p_action: F.action || null, p_entity: F.entity || null, p_q: F.q || null, p_limit: LIM, p_offset: F.offset });
        if (!meta) { meta = r; filters(); }
        const pages = Math.max(1, Math.ceil(r.total / LIM)), cur = Math.floor(F.offset / LIM) + 1;
        put(list, el('div', { class: 'lg-count' }, `${r.total.toLocaleString('en-GB')} entries`),
          r.rows.length ? el('div', { class: 'card md-wrap' }, el('table', { class: 'md-table lg-table' }, el('thead', {}, el('tr', {}, el('th', {}, 'When'), el('th', {}, 'Who'), el('th', {}, 'What'), el('th', {}, 'Details'))),
            el('tbody', {}, r.rows.map(x => el('tr', {}, el('td', { class: 'lg-at' }, when(x.at)), el('td', {}, x.user || '—', x.role ? el('small', { class: 'lg-role' }, ' ' + x.role.replace('_', ' ')) : null),
              el('td', {}, ui.badge(sentence(x), TONE[x.action] || 'info')), el('td', { class: 'lg-d' }, [x.entity_id ? '#' + x.entity_id : '', brief(x.detail)].filter(Boolean).join(' · ') || '—'))))))
            : ui.empty({ icon: 'clock-rotate-left', title: 'Nothing found', text: 'Try a wider date range or clear the filters.' }),
          pages > 1 ? el('div', { class: 'lg-pager' }, el('button', { class: 'btn btn--ghost btn--sm', disabled: cur === 1, onclick: () => { F.offset = Math.max(0, F.offset - LIM); load(); } }, icon('chevron-left'), 'Newer'), el('small', {}, `Page ${cur} of ${pages}`),
            el('button', { class: 'btn btn--ghost btn--sm', disabled: cur === pages, onclick: () => { F.offset += LIM; load(); } }, 'Older', icon('chevron-right'))) : null);
      } catch (e) { put(list, D.failed(e, load)); }
    }
    function filters(){
      const f = (label, key, type, options) => { const x = ui.field({ label, type, value: F[key], options }); x.input.onchange = () => { F[key] = x.value(); F.offset = 0; load(); }; return x.wrap; };
      const q = ui.field({ label: 'Search', type: 'text', value: F.q, placeholder: 'name, code, number…' }); let t = null; q.input.oninput = () => { clearTimeout(t); t = setTimeout(() => { F.q = q.value(); F.offset = 0; load(); }, 350); };
      put(bar, f('From', 'from', 'date'), f('To', 'to', 'date'),
        f('Person', 'user', 'select', [{ value: '', label: 'Everyone' }, ...meta.users.map(u => ({ value: String(u.id), label: u.name }))]),
        f('Action', 'action', 'select', [{ value: '', label: 'All actions' }, ...meta.actions.map(a => ({ value: a, label: ACT[a] || a.replace(/_/g, ' ') }))]),
        f('About', 'entity', 'select', [{ value: '', label: 'Everything' }, ...meta.entities.map(a => ({ value: a, label: (ENT[a] || a.replace(/^_/, '').replace(/_/g, ' ')).replace(/^an? /, '') }))]), q.wrap);
    }
    put(root, ELF.shell.pageHead({ title, sub }), bar, list); load();
  }
  ELF.logview = { render };
})();
