// The hero's words: a greeting that fits the day, today's date, and one useful sentence about what is going on.
// ELF.greet.hello(user) -> { text, name, occasion }   ELF.greet.date() -> "Thursday 24th December 2026"   ELF.greet.pick(list) -> first usable line
(function(){
  const G = ELF.greet = {};
  const tz = () => (ELF.config && ELF.config.tz) || 'Africa/Kigali';
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const nth = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));

  // the clock as it reads in Kigali, whatever the device says
  G.now = (d = new Date()) => {
    const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: tz(), year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hour12: false, weekday: 'short' }).formatToParts(d).forEach(x => { p[x.type] = x.value; });
    return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
  };
  G.date = () => { const n = G.now(); return `${DAYS[n.wd]} ${nth(n.d)} ${MONTHS[n.m - 1]} ${n.y}`; };
  G.isWeekend = () => { const w = G.now().wd; return w === 0 || w === 6; };

  // how long since this person last opened the app on this device (days), then remembers now
  G.touch = () => {
    try { const k = 'elf.lastseen.' + ((ELF.state.user || {}).id || 'x'), prev = +localStorage.getItem(k) || 0; localStorage.setItem(k, String(Date.now()));
      if (!G._gap) G._gap = prev ? (Date.now() - prev) / 86400000 : 0; } catch (e) { G._gap = 0; }
    return G._gap || 0;
  };

  G.hello = (u = ELF.state.user || {}) => {
    const n = G.now(), name = ELF.utils.firstName(u.name), md = n.m * 100 + n.d, gap = G.touch();
    let text = null, occasion = null;
    if (u.birthday && +String(u.birthday).slice(5, 7) * 100 + +String(u.birthday).slice(8, 10) === md) { text = 'Happy birthday'; occasion = 'birthday'; }
    else if (md === 1225 || md === 1224) { text = 'Merry Christmas'; occasion = 'christmas'; }
    else if (md === 101 || md === 1231) { text = 'Happy New Year'; occasion = 'newyear'; }
    else if (md === 815) { text = 'Happy Assumption Day'; occasion = 'assumption'; }
    else if (md === 1005) { text = "Happy Teachers' Day"; occasion = 'teachers'; }
    else if (gap >= 4) { text = 'Welcome back'; occasion = 'back'; }
    else if (ELF.state.inHoliday && ELF.state.inHoliday()) { text = 'Happy holidays'; occasion = 'holidays'; }
    else if (n.wd === 0 || n.wd === 6) { text = 'Enjoy your weekend'; occasion = 'weekend'; }
    else text = n.h >= 22 || n.h < 5 ? 'Good night' : n.h < 12 ? 'Good morning' : n.h < 18 ? 'Good afternoon' : 'Good evening';
    return { text, name, occasion };
  };

  // generic sentences about the term; every dashboard adds its own before these
  G.termLines = (term, holiday) => {
    const out = [], n = G.now();
    if (!term) return out;
    if (term.end && new Date(term.end + 'T23:59:59') < new Date()) out.push(`${term.name} has ended and all its marks are now locked.`);
    else if (term.start && term.start === `${n.y}-${String(n.m).padStart(2, '0')}-${String(n.d).padStart(2, '0')}`) out.push('Welcome back from the holidays. Classes begin today.');
    else if (term.days_left != null && term.days_left >= 0 && term.days_left <= 7) out.push(term.days_left === 0 ? `${term.name} finishes today.` : `${term.name} finishes in ${term.days_left} day${term.days_left === 1 ? '' : 's'}.`);
    return out;
  };
  G.fallback = () => `Let's see what's going on at ${ELF.state.schoolName ? ELF.state.schoolName() : 'the school'}.`;
  G.pick = list => (list || []).filter(Boolean)[0] || G.fallback();
})();
