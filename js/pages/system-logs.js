// System logs: everything that happened in the system, newest first (super administrator).
(function(){ ELF.pages['system-logs'] = { render(root){ ELF.logview.render(root, 'System logs', 'Every change, sign-in, print, export and backup, with who did it and when.'); } }; })();
