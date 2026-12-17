/* Fictional demo only. Integer cents keep its connected figures consistent. */
(function (root) {
  'use strict';
  function seed() {
    return {
      openingBank: 2845000, baseSales: 3420000, baseCosts: 1280000, baseExpenses: 830000,
      invoices: [
        {id:'INV-104',customer:'Coastal Design',description:'Display installation',net:150000,tax:22500,status:'Paid',date:'2026-12-04',due:'2026-12-18',seed:true},
        {id:'INV-105',customer:'Northline Interiors',description:'Custom display stand',net:200000,tax:30000,status:'Awaiting payment',date:'2026-12-10',due:'2026-12-24',seed:true},
        {id:'INV-106',customer:'Kauri & Co',description:'Oak sample boxes',net:80000,tax:12000,status:'Draft',date:'2026-12-17',due:'2026-12-31',seed:false}
      ],
      bank: [
        {id:'B1',name:'Northline Interiors',amount:230000,date:'2026-12-17',account:'Customer payment',invoice:'INV-105',done:false},
        {id:'B2',name:'Courier Express',amount:-8625,date:'2026-12-16',account:'Freight',done:false},
        {id:'B3',name:'Studio Supplies',amount:-34500,date:'2026-12-15',account:'Materials',done:false},
        {id:'B4',name:'Power account',amount:-23000,date:'2026-12-14',account:'Utilities',done:false}
      ],
      payments: [],
      jobs:[
        {id:'J-31',title:'Custom display stand',customer:'Northline Interiors',stage:0,due:'2026-12-19',priority:'Normal',cost:65000,notes:'Confirm the finished dimensions before dispatch.',invoice:'INV-105',photos:[]},
        {id:'J-32',title:'Brass nameplates',customer:'Coastal Design',stage:1,due:'2026-12-16',priority:'Rush',cost:18500,notes:'Polished brass. Check the spelling with the customer.',photos:[]},
        {id:'J-33',title:'Oak sample box',customer:'Kauri & Co',stage:1,due:'2026-12-23',priority:'Normal',cost:12000,notes:'Natural finish.',invoice:'INV-106',photos:[]},
        {id:'J-34',title:'Pendant commission',customer:'Studio Retail',stage:2,due:'2026-12-18',priority:'Normal',cost:9500,notes:'Ready for final polish and quality check.',photos:[]},
        {id:'J-35',title:'Display fittings',customer:'Coastal Design',stage:3,due:'2026-12-20',priority:'Normal',cost:8000,notes:'Pack as one set.',photos:[]}
      ],
      deals:[
        {id:'D1',customer:'Northline Interiors',title:'Display installation',value:420000,stage:'Proposal',note:'Follow up on the revised drawing.'},
        {id:'D2',customer:'Kauri & Co',title:'Retail fit-out',value:680000,stage:'Qualified',note:'Arrange a site visit.'},
        {id:'D3',customer:'Studio Retail',title:'Seasonal collection',value:240000,stage:'New',note:'Confirm quantities and timing.'}
      ],
      people:[{name:'Alex Morgan',hours:40,rate:3200},{name:'Jamie Lee',hours:32,rate:2900}],
      payrun:false, activity:[], completed:[], nextInvoice:107, nextJob:36, nextDeal:4
    };
  }
  const total=i=>i.net+i.tax;
  const pending=s=>s.bank.filter(b=>!b.done);
  const outstanding=s=>s.invoices.filter(i=>i.status==='Awaiting payment').reduce((n,i)=>n+total(i),0);
  const bankBalance=s=>s.openingBank+s.bank.filter(b=>b.done).reduce((n,b)=>n+b.amount,0)+s.payments.reduce((n,p)=>n+p.amount,0);
  const statement=s=>s.openingBank+s.bank.reduce((n,b)=>n+b.amount,0)+s.payments.reduce((n,p)=>n+p.amount,0);
  function report(s) {
    const sales=s.baseSales+s.invoices.filter(i=>!i.seed&&i.status!=='Draft').reduce((n,i)=>n+i.net,0);
    const expenses=s.baseExpenses+s.bank.filter(b=>b.done&&b.amount<0).reduce((n,b)=>n+Math.round(-b.amount/1.15),0);
    return {sales,costs:s.baseCosts,expenses,profit:sales-s.baseCosts-expenses};
  }
  function record(s,message,key){s.activity.unshift(message);if(key&&!s.completed.includes(key))s.completed.push(key);}
  function addInvoice(s,customer,description,net){
    if(!customer.trim()||!description.trim()||!Number.isSafeInteger(net)||net<=0||net>100000000)throw Error('Enter a customer, description and an amount between $0.01 and $1,000,000.');
    const i={id:'INV-'+s.nextInvoice++,customer:customer.trim(),description:description.trim(),net,tax:Math.round(net*15/100),status:'Draft',date:'2026-12-17',due:'2026-12-31',seed:false};
    s.invoices.push(i);record(s,'Created '+i.id+' for '+i.customer,'invoice-created');return i;
  }
  function approve(s,id){const i=s.invoices.find(i=>i.id===id);if(!i||i.status!=='Draft')return false;i.status='Awaiting payment';record(s,'Approved '+id,'invoice-approved');return true;}
  function reconcile(s,id,account){
    const b=s.bank.find(b=>b.id===id);if(!b||b.done)return false;
    if(b.invoice){const i=s.invoices.find(i=>i.id===b.invoice);if(!i||i.status!=='Awaiting payment'||total(i)!==b.amount)throw Error('This invoice is no longer available to match.');i.status='Paid';}
    b.account=account||b.account;b.done=true;record(s,'Reconciled '+b.name,'bank-reconciled');return true;
  }
  function pay(s,id){
    const i=s.invoices.find(i=>i.id===id);if(!i||i.status!=='Awaiting payment')return false;
    const line=s.bank.find(b=>!b.done&&b.invoice===id);if(line)return reconcile(s,line.id);
    i.status='Paid';s.payments.push({invoice:id,amount:total(i)});record(s,'Recorded payment for '+id,'invoice-paid');return true;
  }
  function move(s,id,stage){const j=s.jobs.find(j=>j.id===id);if(!j||!Number.isInteger(stage)||stage<0||stage>4)return false;j.stage=stage;record(s,'Moved '+id+' to '+['To do','In progress','Finishing','Ready','Dispatched'][stage],'job-moved');return true;}
  function dealInvoice(s,id){const d=s.deals.find(d=>d.id===id);if(!d||d.stage!=='Won')throw Error('Move the opportunity to Won first.');if(d.invoice)return s.invoices.find(i=>i.id===d.invoice);const i=addInvoice(s,d.customer,d.title,d.value);d.invoice=i.id;return i;}
  const api={seed,total,pending,outstanding,bankBalance,statement,report,record,addInvoice,approve,reconcile,pay,move,dealInvoice};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.TohyeeDemo=api;
})(typeof window!=='undefined'?window:globalThis);
