const assert=require('node:assert/strict'),M=require('../website/demo-model.js');
let s=M.seed();assert.equal(M.statement(s)-M.bankBalance(s),M.pending(s).reduce((n,b)=>n+b.amount,0));
const sales=M.report(s).sales;M.reconcile(s,'B1');assert.equal(s.invoices[1].status,'Paid');assert.equal(M.report(s).sales,sales);assert.equal(M.reconcile(s,'B1'),false);
M.reconcile(s,'B2');M.reconcile(s,'B3');M.reconcile(s,'B4');assert.equal(M.bankBalance(s),M.statement(s));assert.equal(M.report(s).expenses,830000+7500+30000+20000);
const i=M.addInvoice(s,'Test','Thing',101);assert.equal(i.tax,15);assert.equal(M.report(s).sales,sales);M.approve(s,i.id);assert.equal(M.report(s).sales,sales+101);M.approve(s,i.id);assert.equal(M.report(s).sales,sales+101);const bank=M.bankBalance(s);M.pay(s,i.id);M.pay(s,i.id);assert.equal(M.bankBalance(s),bank+116);assert.equal(M.report(s).sales,sales+101);
s.deals[0].stage='Won';const first=M.dealInvoice(s,'D1');assert.equal(M.dealInvoice(s,'D1'),first);assert.equal(s.invoices.filter(i=>i.id===first.id).length,1);
assert.equal(M.move(s,'J-31',4),true);assert.equal(M.move(s,'J-31',5),false);assert.equal(s.jobs[0].stage,4);
assert.throws(()=>M.addInvoice(s,'','Thing',100));assert.throws(()=>M.addInvoice(s,'Customer','Thing',NaN));assert.equal(M.seed().invoices.length,3);
console.log('PASS: balance reconciliation, duplicate protection, invoice tax, drafts, approval, payment, CRM conversion, job stages and reset.');
