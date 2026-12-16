// Finance dashboard: collection, outstanding fees, overdue learners and payments, with filters.
(function(){
  ELF.pages['finance-dashboard'] = { async render(root){
    root.replaceChildren(ELF.dash.skeleton());
    try { await ELF.dash.use('js/pages/dash-accountant.js'); ELF.pages._dashFinance(root); }
    catch (e) { root.replaceChildren(ELF.dash.failed(e, () => ELF.pages['finance-dashboard'].render(root))); }
  } };
})();
