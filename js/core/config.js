// Public settings only. Nothing secret ever goes in this file.
window.ELF = window.ELF || {};
ELF.config = {
  env: 'test',                                   // 'test' shows a small TEST DATABASE pill. Use 'live' for the real one.
  supabaseUrl: 'https://ieuhdoklbvofzqekcjnn.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlldWhkb2tsYnZvZnpxZWtjam5uIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwMTkyMjgsImV4cCI6MjExMjU5NTIyOH0.q675OoGDRrcVv2NwftSNKOkJBpbvE-cuWfWbUbOpRbE',
  passkeyUrl: 'https://ieuhdoklbvofzqekcjnn.supabase.co/functions/v1/sms-passkey',
  tokenHeader: 'x-sms-token',
  tz: 'Africa/Kigali',
  logo: 'assets/themes/christmas/logo.webp',    // seasonal logo; if it is missing, assets/logo.png is used. Set to '' when the season ends.
  cacheMinutes: 15,                              // reuse loaded school data for this long after a sign-in
  requestTimeoutMs: 20000,
  defaults: {                                    // used until the settings table answers
    schoolName: 'ECOLE LA FONTAINE',
    motto: 'We Excell',
    tagline: 'Trilingual Nursery & Primary School',
    location: 'Rubavu, Rwanda',
    idleMinutes: 30
  },
  guard: false                                   // DevTools guard, switched off while we test
};
