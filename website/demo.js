/* Screen-accurate fixed-click product tour. Captured, fictional screenshots; no ERP access. */
(() => {
  "use strict";
  // Coordinates are percentage positions measured against the actual marketing screenshots.
  // Every hotspot highlights a visible control or datum; clicking simulates the next tour step.
  const tours = {
    accounting: [
      {title:"Review a bank transaction",description:"These are nine unmatched lines in the fictional business account. Select Review on a transaction to inspect how it might be coded or matched.",image:"desk-reconcile.webp",alt:"Business bank reconciliation with nine fictional unmatched lines and Review actions",action:"Review this payment",x:91.5,y:78.5},
      {title:"Check the suggested match",description:"Tohyee proposes a supplier-payment match. The OK action is visible on the transaction; the real app would require a person to approve it.",image:"desk-reconcile.webp",alt:"Suggested supplier payment match and its OK action",action:"Inspect suggested match",x:55.5,y:81.5},
      {title:"Understand your profit",description:"The profit and loss report shows where the business earned and spent its money. Explore the trading-income figure.",image:"desk-report.webp",alt:"Profit and loss statement showing a total trading-income row",action:"Explore trading income",x:73.5,y:70.7},
      {title:"Review GST box by box",description:"The GST return sets out the figures and supporting transactions. This example is already filed; it is a preview, not a filing action.",image:"desk-gst.webp",alt:"GST return with fictional box 5, box 6 and box 7 figures",action:"Review box 5",x:7,y:66.8}
    ],
    analytics: [
      {title:"Look at farm performance",description:"The dashboard combines fictional milk solids, milk price and operating costs. Start with the milk solids total.",image:"desk-analytics.webp",alt:"Farm performance dashboard with milk solids KPI",action:"Explore milk solids",x:18.5,y:25.4},
      {title:"Review the source report",description:"For financial reporting, Tohyee also provides a profit and loss view with detailed figures.",image:"desk-report.webp",alt:"Profit and loss report with milk-income row",action:"Examine milk income",x:15,y:62.5},
      {title:"Trace figures to transactions",description:"Transactions can be reviewed in the banking module, so dashboard figures are not just disconnected numbers.",image:"desk-reconcile.webp",alt:"Bank reconciliation with Review button on a transaction",action:"Review supporting line",x:91.5,y:78.5},
      {title:"Return to the dashboard",description:"Here you can compare milk solids by month and spot trends. Choose a visible bar to finish this walkthrough.",image:"desk-analytics.webp",alt:"Monthly milk-solids bar chart",action:"Explore monthly trend",x:60,y:78}
    ],
    farming: [
      {title:"Start with today's farm jobs",description:"On the phone, the Today page shows upcoming jobs for the fictional home farm. Open a job entry.",image:"phone-today.webp",alt:"Farm Today page with farm jobs listed",action:"Explore a job",x:53,y:48,phone:true},
      {title:"Check paddocks on a map",description:"Paddocks are coloured by days since grazing. Choose a paddock to look more closely.",image:"phone-map.webp",alt:"Paddock map coloured by days since grazing",action:"Explore paddock 8",x:30,y:45,phone:true},
      {title:"See recorded field coverage",description:"The tractor view displays estimated coverage and overlap. Inspect the recorded path on the map.",image:"phone-tractor.webp",alt:"Tractor mode view of tracks and overlap",action:"Explore covered area",x:48,y:31,phone:true},
      {title:"Keep effluent records together",description:"Irrigation, incidents and pond levels can be recorded from the Effluent page. This tour never changes real farm records.",image:"phone-effluent.webp",alt:"Effluent page with irrigation, incident and pond-level actions",action:"Explore irrigation",x:51,y:31,phone:true}
    ]
  };
  const choices=[...document.querySelectorAll(".demo-choice")];
  const el={
    title:document.getElementById("demo-title"),
    count:document.getElementById("demo-count"),
    description:document.getElementById("demo-description"),
    image:document.getElementById("demo-image"),
    hotspot:document.getElementById("demo-hotspot"),
    hotspotLabel:document.getElementById("demo-hotspot-label"),
    progress:document.getElementById("demo-progress-bar"),
    stage:document.getElementById("demo-stage"),
    next:document.getElementById("demo-next"),
    back:document.getElementById("demo-back"),
    reset:document.getElementById("demo-reset"),
    status:document.getElementById("demo-status"),
    stepLinks:document.getElementById("demo-steps"),
    share:document.getElementById("demo-share")
  };
  if(!el.stage||!el.image||!choices.length)return;
  const params=new URLSearchParams(location.search);
  const allowedTours=choices.map(choice=>choice.dataset.tour);
  let tour=allowedTours.includes(params.get("tour"))?params.get("tour"):allowedTours[0];
  const requestedStep=Number(params.get("step"));
  let step=Number.isInteger(requestedStep)&&requestedStep>=1&&requestedStep<=tours[tour].length?requestedStep-1:0;

  function shareUrl(){
    const url=new URL(location.href);
    url.searchParams.set("tour",tour);
    url.searchParams.set("step",String(step+1));
    return url.href;
  }
  function render(){
    const steps=tours[tour],current=steps[step],finished=step===steps.length-1;
    choices.forEach((choice)=>{
      const active=choice.dataset.tour===tour;
      choice.classList.toggle("is-active",active);
      choice.setAttribute("aria-pressed",String(active));
    });
    el.title.textContent=current.title;
    el.count.textContent=`Step ${step+1} of ${steps.length}`;
    el.description.textContent=current.description;
    el.image.src="img/"+current.image;
    el.image.alt=current.alt;
    el.hotspotLabel.textContent=current.action;
    el.hotspot.style.left=current.x+"%";
    el.hotspot.style.top=current.y+"%";
    el.hotspot.classList.toggle("is-right",current.x>65);
    el.hotspot.classList.toggle("is-low",current.y>65);
    el.hotspot.setAttribute("aria-label",`Explore ${current.action.toLowerCase()} (simulated demo step)`);
    el.stage.classList.toggle("is-phone",Boolean(current.phone));
    el.progress.style.width=`${100*(step+1)/steps.length}%`;
    el.progress.parentElement.setAttribute("aria-valuenow",String(step+1));
    el.progress.parentElement.setAttribute("aria-valuemax",String(steps.length));
    el.back.disabled=step===0;
    el.status.textContent=`${step+1} / ${steps.length}`;
    el.next.textContent=finished?"Restart this tour ↺":"Next step →";
    el.stepLinks.replaceChildren(...steps.map((item,index)=>{
      const button=document.createElement("button");
      button.type="button";
      button.className="demo-step-link";
      button.textContent=`${index+1}. ${item.title}`;
      if(index===step){
        button.classList.add("is-current");
        button.setAttribute("aria-current","step");
      }
      button.addEventListener("click",()=>{step=index;render();});
      return button;
    }));
    if(history.replaceState)history.replaceState(null,"",shareUrl());
  }
  function advance(){step=(step+1)%tours[tour].length;render();}
  choices.forEach(choice=>choice.addEventListener("click",()=>{
    if(!Object.hasOwn(tours,choice.dataset.tour))return;
    tour=choice.dataset.tour;step=0;render();
  }));
  el.hotspot.addEventListener("click",advance);
  el.next.addEventListener("click",advance);
  el.back.addEventListener("click",()=>{if(step>0){step--;render();}});
  el.reset.addEventListener("click",()=>{step=0;render();});
  el.share.addEventListener("click",async()=>{
    const url=shareUrl();
    try{
      if(!navigator.clipboard?.writeText)throw Error("Clipboard unavailable");
      await navigator.clipboard.writeText(url);
      el.share.textContent="Link copied ✓";
    }catch{
      // Always provide a usable fallback without relying on clipboard permission.
      window.prompt("Copy this demo link:",url);
    }
  });
  // User controls navigation; screen images are never interpreted as live software.
  render();
})();
