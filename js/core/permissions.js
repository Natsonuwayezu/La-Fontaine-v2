// Who can open what. The registry gives the default; the super admin overrides it in _feature_flags.
(function(){
  const P = ELF.perm = {};
  P.flag = (key, role) => { const f = (ELF.state.data.flags || []).find(x => x.key === key && x.role === role); return f ? !!f.enabled : undefined; };
  P.role = () => ELF.state.user && ELF.state.user.role;
  P.isSuper = () => P.role() === 'super_admin';
  P.isAdmin = () => ['super_admin', 'admin'].includes(P.role());

  // true if this person may open the page (status is handled separately by the menu)
  P.canSee = function(entry, role = P.role()){
    if (role === 'super_admin') return true;
    if (!entry.roles.includes(role)) return false;
    return P.flag(entry.id, role) !== false;
  };
  // a feature inside a page (for example 'marks.delete')
  P.can = (key, role = P.role()) => role === 'super_admin' ? true : P.flag(key, role) === true;
})();
