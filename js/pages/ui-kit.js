// UI kit: every ready-made piece in one place (super administrator). Each block shows the piece working and where it is meant to be used.
(function(){
  const { el, icon } = ELF.utils, uk = ELF.uk;
  const put = (n, ...k) => n.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const sec = (title, use, ...body) => el('section', { class: 'card kit-sec' }, el('div', { class: 'kit-h' }, el('h3', {}, title), el('p', {}, 'Use: ' + use)), el('div', { class: 'kit-b' }, ...body));
  const wait = ms => new Promise(r => setTimeout(r, ms));

  ELF.pages['ui-kit'] = { render(root){
    let n = 3; const pager = el('span', { class: 'kit-pg' }, 'Page 3 of 9');
    const pg = d => { n = Math.max(1, Math.min(9, n + d)); pager.textContent = 'Page ' + n + ' of 9'; };
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d, i) => ({ num: 14 + i, name: d, active: i === 1 }));
    const drop = uk.fileDrop({ accept: '.csv', title: 'Browse file to upload!', onFile: f => ELF.ui.toast(f ? f.name + ' chosen' : 'File removed') });
    put(root, ELF.shell.pageHead({ title: 'UI kit', sub: 'Every button, card and loader we picked, working. Nothing here changes any data.' }),
      el('div', { class: 'kit-grid' },
        sec('Search bar', 'every list page (students, payments, logs).', uk.searchBar({ placeholder: 'Search…', onFilter: () => ELF.ui.toast('Filter pressed') })),
        sec('Refresh', 'next to any list that can be reloaded.', uk.refreshButton({ label: 'Refresh', onClick: () => wait(1200) }), uk.refreshButton({ label: 'Reload', small: true, onClick: () => wait(800) })),
        sec('Download with fill', 'report cards (print all), backup, any large export.', uk.downloadFill({ onStart: () => wait(500), onOpen: () => ELF.ui.toast('Opened') })),
        sec('Download, one file', 'a single receipt, statement or card.', uk.downloadButton({ label: 'Download', onClick: () => wait(600) }), uk.downloadButton({ label: 'Download', small: true, onClick: () => wait(600) })),
        sec('Send, Save, Submit', 'saving marks, sending announcements, submitting requests.', uk.sendButton({ label: 'Save marks', sentLabel: 'Saved', onClick: () => wait(300) }), uk.sendButton({ label: 'Send message', small: true, onClick: () => wait(300) })),
        sec('Next and Back', 'page changes on students, payments, logs.', el('div', { class: 'kit-row' }, uk.nextButton({ label: 'BACK', back: true, onClick: () => pg(-1) }), pager, uk.nextButton({ onClick: () => pg(1) }))),
        sec('Neon checkbox', 'select a row, select all, ticking learners.', uk.neonCheckbox({ checked: true, label: 'Present' }), uk.neonCheckbox({ label: 'Select all' })),
        sec('Power switch', 'Interface control and Users & roles: switch a page or a role on or off.', uk.powerSwitch({ checked: true, onChange: v => ELF.ui.toast(v ? 'On' : 'Off') }), uk.powerSwitch({ small: true, label: 'Small switch' })),
        sec('File upload', 'bulk import and backup restore.', drop),
        sec('Expanding card', 'a figure that opens to show its detail.', uk.expandCard({ icon: 'user-check', value: '96%', sub: 'Attendance this week', tone: 'ok', stats: [{ icon: 'user', label: 'Present', value: '412' }, { icon: 'user-xmark', label: 'Absent', value: '17' }], status: 'On track' })),
        sec('Published card', 'show what is published: report cards, results, announcements.', uk.publishedCard({ title: 'Term 1 · End of term', sub: 'Primary 5', ribbon: 'Published', tone: 'green', facts: ['32 learners', 'Locked'] }), uk.publishedCard({ title: 'Term 1 · Midterm', sub: 'Nursery 2', ribbon: 'Draft', facts: ['Not yet confirmed'] })),
        sec('Upcoming days', 'attendance pages and the timetable.', uk.dayStrip({ title: 'Upcoming attendance', month: 'December', info: 'Choose the day to take the register', days })),
        sec('Dashboard cards', 'dashboards: one theme per kind of figure.', el('div', { class: 'kit-cards' },
          uk.kpiCard({ theme: 'sapphire', icon: 'users', value: 412, label: 'Active learners', trend: { dir: 'up', text: '+12 this term' }, progress: { value: 82, left: 'Enrolled', right: '82%' } }),
          uk.kpiCard({ theme: 'emerald', icon: 'coins', value: 12.4, decimals: 1, suffix: 'M', label: 'Collected (RWF)', trend: { dir: 'up', text: '+8%' } }),
          uk.kpiCard({ theme: 'ruby', icon: 'triangle-exclamation', value: 9, label: 'Need attention', trend: { dir: 'down', text: '-3 vs last week' } }),
          uk.miniStat({ theme: 'gold', icon: 'circle-check', value: 96, label: 'Attendance', note: '%' }),
          uk.moduleCard({ theme: 'purple', icon: 'book-open', title: 'Class register', sub: 'Open' }))),
        sec('3D loader', 'the sign-in loading screen.', el('div', { class: 'kit-center' }, uk.loader3d({ scale: .5 }))),
        sec('Page loaders', 'one per kind of page, so no two waits look the same.', el('div', { class: 'kit-lds' }, uk.loaderTypes.map(t => el('figure', {}, uk.loader(t), el('figcaption', {}, t))))))); } };
})();
