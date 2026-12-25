// Help centre: short how-to answers for each role, with a search box.
(function(){
  const { el, icon } = ELF.utils, ui = ELF.ui;
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const T = ['teacher'], A = ['admin', 'super_admin'], C = ['accountant'], S = ['super_admin'], ALL = ['teacher', 'admin', 'super_admin', 'accountant'];
  const H = [
    { t: 'Getting started', ic: 'rocket', roles: ALL, items: [
      ['How do I sign in?', 'Choose your role, type your username and password. A super administrator is asked for fingerprint or face confirmation on a registered device.'],
      ['I forgot my password', 'Ask the super administrator to reset it in Users & roles. You will be asked to choose a new one.'],
      ['What does the bell show?', 'New announcements for you and reminders that are due today or overdue. Click it to open your notifications.'],
      ['Phone or computer?', 'Everything works on a phone. On class-wide tables the learner names stay fixed while you scroll sideways.']] },
    { t: 'Marks and assessments', ic: 'pen-to-square', roles: T.concat(S), items: [
      ['How do I create an assessment?', 'Open Assessments, press New assessment, choose the term, class, subject and type, and set the maximum. You can only choose classes and subjects assigned to you.'],
      ['How do I enter marks?', 'Open Marks entry, pick the assessment, type each mark and press Enter to go to the next learner. Marks save by themselves. Press A for absent. Absent is never counted as zero.'],
      ['A mark is locked', 'Locked marks cannot be changed. Ask for a correction: it goes to the super administrator under Approvals, with the old and new value, and is applied only after approval.'],
      ['Which assessments count in the report card?', 'Tests and exams count. The Welcoming Test and quizzes are shown separately. For non-core subjects with no test marks, the exam mark is copied into the test column and marked with a star.']] },
    { t: 'Registers and report cards', ic: 'book-open', roles: A.concat(T), items: [
      ['Where do I see a whole class?', 'Class register shows Welcoming tests, Midterm, End of term or Annual for one class. Choose the kind, the term and the class.'],
      ['How are positions worked out?', 'Learners are ranked by their total percentage. Learners with equal percentages share a position, shown as 1st of 30, or 1er sur 30 for Nursery.'],
      ['Why is a mark red?', 'Each cell turns red on its own: a mark under half of its own maximum is red, whatever the other cells show.'],
      ['How do I print report cards?', 'Open Report cards, choose the kind, term and class, then Print this card or Print all. Download PDF saves the cards as a file; if one looks wrong, use Print and Save as PDF.']] },
    { t: 'Attendance', ic: 'clipboard-user', roles: T.concat(A), items: [
      ['Who takes the register?', 'The class teacher. Everyone starts as present; tap A (absent), L (late) or E (excused) for the exceptions and press Save once.'],
      ['Can I fix an old day?', 'You can change any school day of an open term. A locked term needs a correction request through Approvals.'],
      ['How is the attendance rate worked out?', '(present + late) divided by (present + late + absent). Excused days are left out.']] },
    { t: 'Fees and payments', ic: 'coins', roles: C.concat(A), items: [
      ['How do I record a payment?', 'Open Record payment, find the learner, enter the amount and choose Cash, Mobile Money or Bank Transfer. Mobile Money and Bank need a reference that was not used before. The oldest fee is paid first.'],
      ['I recorded a payment by mistake', 'Receipts are never edited or deleted. Ask for a reversal in Payment reversals with a reason. The super administrator approves it and the balance goes back up.'],
      ['How do I waive a fee?', 'Request it in Fee waivers with a reason. The super administrator decides. Fees that already have payments can only have the unpaid part waived.'],
      ['How do I print a receipt?', 'Receipts shows today first. Open one and press Print. The first print is the original; later prints say DUPLICATE and are logged.'],
      ['Carrying a balance forward', 'The super administrator uses Carry balances forward on the Balances page to move what is unpaid into a new term or year. It can be undone until money is paid on the new line.']] },
    { t: 'Learners and families', ic: 'users', roles: A.concat(C), items: [
      ['How do I add a learner?', 'Students, then Add student. Enter the learner, the class and at least one guardian. A learner with the same name and date of birth is refused as a duplicate.'],
      ['Many learners at once', 'The super administrator can use Import: fill the CSV template, choose the file, and check every row before anything is saved.'],
      ['What is a family?', 'Learners who share guardians are grouped in a family, so their fees and contacts are seen together.']] },
    { t: 'Promotion and second sitting', ic: 'arrow-up-right-dots', roles: A.concat(T), items: [
      ['How does promotion work?', 'Each class has a promotion mark. Learners at or above it can move up. Learners below it are registered automatically for the second sitting in core subjects.'],
      ['How are second-sitting marks entered?', 'Each subject teacher enters her subject as a percentage. When all core subjects have a mark: an average at or above the pass mark means promoted, below means repeat.'],
      ['Who promotes?', 'The super administrator promotes a class. Promote the rest moves learners who were still waiting. Undo reverses the latest batch.']] },
    { t: 'Holiday session', ic: 'umbrella-beach', roles: ALL, items: [
      ['How is it organised?', 'Administrators create holiday classes, add subjects, assign teachers and enrol learners. Teachers enter marks for their subjects. Reports show the average per subject and the position.'],
      ['Who can mark?', 'Only the teacher assigned to a subject, or the super administrator.']] },
    { t: 'Data tools', ic: 'server', roles: A.concat(C), items: [
      ['How do I export data?', 'Open Export, choose the year and term, then the kind of data. A CSV file is saved and opens in Excel. The finance office can export fees, payments and balances.'],
      ['How do I take a backup?', 'Super administrator only: Backup, then Download a backup now. Keep the file off this computer. There is no restore button on purpose.']] },
    { t: 'Administration', ic: 'gear', roles: S, items: [
      ['Switching pages off for a role', 'Interface control shows every page against each role. Switch one off and it disappears from that role at their next sign-in. You can never lock yourself out.'],
      ['Seeing what a role sees', 'Use View menu as, in your user menu, to preview the sidebar of an administrator, teacher or accountant.'],
      ['Where is everything recorded?', 'System logs records every change, sign-in, print, export and backup with who did it and when.'],
      ['Adding another device', 'On a device that is already confirmed, open your name menu, then My devices, then Add another device. It shows a code that works once, for 10 minutes. Type it on the new device after the password.']] }];
  let host = null;

  const WA = 'https://wa.me/250798791859?text=' + encodeURIComponent('Hello NATSON, I would like to request for help about ');
  const QUICK = [['marks-entry', 'Enter marks'], ['class-register', 'Class register'], ['report-cards', 'Report cards'], ['record-payment', 'Record a payment'], ['attendance-entry', 'Take attendance'], ['students', 'Find a learner'], ['approvals', 'Approvals'], ['notifications', 'Notifications']];
  const pageOf = id => { try { const e = ELF.registry.find(id); return e && ELF.perm.canSee(e) ? e : null; } catch (x) { return null; } };
  const recent = () => { try { return JSON.parse(localStorage.getItem('elf.recent.' + (ELF.state.user.id || 'x')) || '[]').map(pageOf).filter(Boolean).slice(0, 4); } catch (x) { return []; } };
  const go = id => { location.hash = '#/' + id; };

  function draw(q){
    const role = ELF.state.user.role; const needle = (q || '').trim().toLowerCase();
    const secs = H.filter(s => s.roles.includes(role)).map(s => ({ ...s, items: s.items.filter(i => !needle || (i[0] + ' ' + i[1]).toLowerCase().includes(needle)) })).filter(s => s.items.length);
    put(box, secs.length ? secs.map(s => el('section', { class: 'card hp-sec' }, el('h3', {}, icon(s.ic), s.t), s.items.map(i => el('details', { class: 'hp-q', open: needle ? '' : null }, el('summary', {}, i[0]), el('p', {}, i[1])))))
      : ui.empty({ icon: 'magnifying-glass', title: 'No answer found', text: 'Try fewer words, or message the school administrator on WhatsApp.' }));
  }
  // pages that match what was typed, shown as buttons above the answers
  function drawPages(q){
    const n = (q || '').trim().toLowerCase(); if (!n) return put(hits);
    const found = ELF.registry.all().filter(p => (p.title + ' ' + p.id.replace(/-/g, ' ')).toLowerCase().includes(n) && pageOf(p.id)).slice(0, 6);
    put(hits, found.length ? el('div', { class: 'hp-hits' }, el('small', {}, 'Open a page'), found.map(p => el('a', { class: 'hp-chip', href: '#/' + p.id }, icon(p.icon || 'file'), p.title))) : null);
  }
  let box = null, hits = null;
  function fab(){
    let a = document.getElementById('hp-wa'); if (a) return;
    a = el('a', { id: 'hp-wa', class: 'hp-wa', href: WA, target: '_blank', rel: 'noopener', 'aria-label': 'Ask for help on WhatsApp' }, el('i', { class: 'fa-brands fa-whatsapp' }), el('span', {}, 'Need help? Chat with us'));
    document.body.appendChild(a);
    const off = () => { if (!/^#\/help-center/.test(location.hash)) { a.remove(); window.removeEventListener('hashchange', off); } };
    window.addEventListener('hashchange', off);
  }
  ELF.pages['help-center'] = { render(root){
    host = root; box = el('div', { class: 'hp-grid' }); hits = el('div', {});
    const bar = ELF.uk.searchBar({ placeholder: 'Search pages, actions and answers', onInput: v => { drawPages(v); draw(v); } });
    const rec = recent(), quick = QUICK.map(([id, label]) => [pageOf(id), label]).filter(x => x[0]).slice(0, 4);
    const dark = ELF.shell.theme() === 'dark';
    put(host, ELF.shell.pageHead({ title: 'Help centre', sub: 'Find a page, do something fast, or read a short answer.' }),
      el('div', { class: 'hp-top' }, bar), hits,
      rec.length ? el('section', { class: 'hp-blk' }, el('h3', {}, 'Recently opened'), el('div', { class: 'hp-cards' }, rec.map(e => el('a', { class: 'hp-card', href: '#/' + e.id }, el('span', { class: 'hp-card__ic' }, icon(e.icon || 'file')), el('b', {}, e.title), el('small', {}, e.group && e.group.title ? e.group.title : 'Open'))))) : null,
      el('section', { class: 'hp-blk' }, el('h3', {}, 'Quick actions'), el('div', { class: 'hp-cards' },
        quick.map(([e, label]) => el('a', { class: 'hp-card hp-card--q', href: '#/' + e.id }, el('span', { class: 'hp-card__ic' }, icon(e.icon || 'bolt')), el('b', {}, label), el('small', {}, e.title))),
        el('button', { class: 'hp-card hp-card--q', type: 'button', onclick: () => { ELF.shell.setTheme(ELF.shell.theme() === 'dark' ? 'light' : 'dark'); ELF.router.reload(); } }, el('span', { class: 'hp-card__ic' }, icon(dark ? 'sun' : 'moon')), el('b', {}, dark ? 'Light mode' : 'Dark mode'), el('small', {}, 'Change the look')))),
      el('section', { class: 'hp-blk' }, el('h3', {}, 'Questions and answers'), box));
    draw(''); fab(); } };
})();
