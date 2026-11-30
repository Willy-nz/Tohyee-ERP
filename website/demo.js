/* Guided screenshots of a fictional demo business. No API calls, credentials or live actions. */
(() => {
  "use strict";
  const tours = {
    accounting: [
      { title:"Start with the bank", description:"Tohyee brings bank statement lines and suggested matches together. This example uses fictional transactions.", image:"desk-reconcile.webp", alt:"Bank reconciliation showing fictional payments", action:"Review bank lines" },
      { title:"Match and reconcile", description:"Open a bank line to inspect a suggested match, or create the transaction. The real application keeps people in control of posting.", image:"desk-reconcile.webp", alt:"Reconciliation list and matching workflow", action:"Inspect a match" },
      { title:"See where the money went", description:"Move from day-to-day coding to a profit and loss report. The report's figures can be opened for further detail.", image:"desk-report.webp", alt:"Profit and loss statement for Kōwhai Dairies", action:"View the report" },
      { title:"Prepare your GST return", description:"See a GST return assembled from the fictional organisation's transactions. Review the underlying figures before filing.", image:"desk-gst.webp", alt:"New Zealand GST return in Tohyee", action:"Finish accounting tour" }
    ],
    analytics: [
      { title:"See the bigger picture", description:"Bring accounting and operational data into a visual reporting page.", image:"desk-analytics.webp", alt:"Tohyee analytics dashboard with charts", action:"Explore the dashboard" },
      { title:"Find the source", description:"Numbers and charts are there to investigate, not just admire. Open the underlying report to review its figures.", image:"desk-report.webp", alt:"Profit and loss report for a fictional business", action:"Open source report" },
      { title:"Keep your books connected", description:"See how reconciled financial transactions contribute to the information you report.", image:"desk-reconcile.webp", alt:"Reconciled bank transactions", action:"Check the data" },
      { title:"From transactions to insights", description:"Return to the dashboard, where your team can see the bigger picture and identify trends.", image:"desk-analytics.webp", alt:"Analytics dashboard from fictional business data", action:"Finish analytics tour" }
    ],
    farming: [
      { title:"Start with today's jobs", description:"A mobile-friendly overview keeps farm jobs and information close at hand.", image:"phone-today.webp", alt:"Tohyee Farm Today mobile screen", action:"Look at today's jobs", phone:true },
      { title:"Explore paddocks on a map", description:"See paddocks and farm information in context using a mapped view.", image:"phone-map.webp", alt:"Map of fictional farm paddocks", action:"Open paddock map", phone:true },
      { title:"Record a job in the field", description:"Tractor mode gives you larger controls while working around the farm.", image:"phone-tractor.webp", alt:"Tohyee tractor mode mobile screen", action:"Explore tractor mode", phone:true },
      { title:"Keep a field record", description:"Record farm activities such as effluent work, and keep an auditable history.", image:"phone-effluent.webp", alt:"Tohyee effluent log mobile screen", action:"Finish farm tour", phone:true }
    ]
  };
  const choices = [...document.querySelectorAll(".demo-choice")];
  const elements = {
    title:document.getElementById("demo-title"), count:document.getElementById("demo-count"),
    description:document.getElementById("demo-description"),
    image:document.getElementById("demo-image"), hotspot:document.getElementById("demo-hotspot"),
    hotspotLabel:document.getElementById("demo-hotspot-label"),
    progress:document.getElementById("demo-progress-bar"),
    stage:document.getElementById("demo-stage"), next:document.getElementById("demo-next"),
    back:document.getElementById("demo-back"), reset:document.getElementById("demo-reset"),
    status:document.getElementById("demo-status")
  };
  if (!elements.stage || !choices.length) return;
  let tour="accounting", step=0;
  const tourFromUrl = new URLSearchParams(location.search).get("tour");
  if (Object.hasOwn(tours,tourFromUrl)) tour=tourFromUrl;
  function render() {
    const steps=tours[tour], current=steps[step], finished=step===steps.length-1;
    choices.forEach((choice) => {
      const active=choice.dataset.tour===tour;
      choice.classList.toggle("is-active",active);
      choice.setAttribute("aria-pressed",String(active));
    });
    elements.title.textContent=current.title;
    elements.count.textContent=`Step ${step+1} of ${steps.length}`;
    elements.description.textContent=current.description;
    elements.image.src="img/"+current.image;
    elements.image.alt=current.alt;
    elements.hotspotLabel.textContent=current.action;
    elements.hotspot.disabled=false;
    elements.stage.classList.toggle("is-phone",Boolean(current.phone));
    elements.progress.style.width=`${100*(step+1)/steps.length}%`;
    elements.back.disabled=step===0;
    elements.status.textContent=`${step+1} / ${steps.length}`;
    elements.next.textContent=finished?"Start again ↺":"Next step →";
    elements.hotspot.title=current.action;
    if (history.replaceState) {
      const url=new URL(location.href);
      url.searchParams.set("tour",tour);
      history.replaceState(null,"",url);
    }
  }
  function advance(){
    if(step===tours[tour].length-1) step=0;
    else step++;
    render();
  }
  choices.forEach((choice)=>choice.addEventListener("click",()=>{
    if (!Object.hasOwn(tours,choice.dataset.tour)) return;
    tour=choice.dataset.tour;step=0;render();
  }));
  elements.hotspot.addEventListener("click",advance);
  elements.next.addEventListener("click",advance);
  elements.back.addEventListener("click",()=>{if(step>0){step--;render();}});
  elements.reset.addEventListener("click",()=>{step=0;render();});
  // Keep keyboard actions predictable, without hijacking navigation or editable fields.
  document.addEventListener("keydown",(event)=>{
    if(event.altKey||event.ctrlKey||event.metaKey||["INPUT","TEXTAREA","SELECT"].includes(event.target?.tagName))return;
    if(event.key==="ArrowRight" && document.activeElement===elements.hotspot){event.preventDefault();advance();}
    if(event.key==="ArrowLeft" && document.activeElement===elements.hotspot && step>0){event.preventDefault();step--;render();}
  });
  render();
})();
