// Audit log: the same record for the administrator, to review who changed what.
(function(){ ELF.pages['audit-log'] = { render(root){ ELF.logview.render(root, 'Audit log', 'Who changed what, and when. Nothing here can be edited.'); } }; })();
