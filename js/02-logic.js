/* arkitecton · Data access and money logic: invoices, retention, budget forecast, flags, tenders. */
"use strict";

/* ---------- accessors ---------- */
const P=()=>D.projects.find(p=>p.id===D.pid)||null;
const K=id=>D.contractors.find(c=>c.id===id);
const W=id=>D.contracts.find(c=>c.id===id);
const INV=id=>D.invoices.find(i=>i.id===id);
const T=id=>D.tenders.find(t=>t.id===id);
const PC=()=>{const p=P();return p?D.contracts.filter(w=>w.pid===p.id):[];};
const PIx=()=>{const ids=PC().map(w=>w.id);return D.invoices.filter(i=>ids.includes(i.w));};
const PI=()=>PIx().filter(live);
const CW=kid=>PC().find(w=>w.k===kid)||null;
const B=bkp=>{const p=P();return p?p.budget.find(b=>b.bkp===bkp):null;};
/* BKP catalogue: the built-in list (codes up to 3 digits) plus the office's own list, e.g. with sub-items like 211.5 (Einstellungen › BKP-Liste) */
let _bkpCache=null,_bkpKey="";
const BKPCAT=()=>{const base=typeof BKP_ALL!=="undefined"?BKP_ALL:[],own=(D&&D.bkpList)||[],key=base.length+":"+own.length+":"+(own[0]||[]).join();if(_bkpCache&&_bkpKey===key)return _bkpCache;
  const m=new Map(base.map(e=>[e[0],e[1]]));own.forEach(([c,n])=>m.set(c,n));_bkpKey=key;_bkpCache=[...m.entries()].sort((a,b)=>a[0].localeCompare(b[0]));return _bkpCache;};
const bkpCat=c=>{const x=BKPCAT().find(e=>e[0]===String(c));return x?x[1]:"";};
const bkpMain=c=>String(c||"").charAt(0);
/* BKP levels: main group 2 › group 21 › item 211 › sub-item 211.1. Names of the levels above the items come from the uploaded
   cost estimate (p.bkpGroups), otherwise from the BKP list */
const bkpChain=c=>{const [m,s]=String(c).split("."),out=[m.charAt(0)];if(m.length>=2)out.push(m.slice(0,2));if(m.length>=3)out.push(m.slice(0,3));if(s!==undefined)out.push(String(c));return [...new Set(out)];};
const bkpGroupName=c=>{const p=typeof P==="function"?P():null;return ((p&&p.bkpGroups)||{})[c]||(c.length===1?bkpMainName(c):bkpCat(c))||"BKP "+c;};
const bkpSortK=(a,b)=>String(a).localeCompare(String(b),"de",{numeric:true});
function bkpTree(rows){const root={kids:new Map(),rows:[]};
  rows.forEach(r=>{let n=root;const ch=bkpChain(r.b.bkp);ch.forEach((c,k)=>{if(k===ch.length-1){n.rows.push(r);return;}if(!n.kids.has(c))n.kids.set(c,{code:c,kids:new Map(),rows:[]});n=n.kids.get(c);});});return root;}
const bkpLeaves=n=>[...n.rows,...[...n.kids.values()].flatMap(bkpLeaves)];
/* the tree as a list in BKP order: {code,name,lv,group,rows}. With depth, levels from depth-1 on are summed up into one line */
function bkpOutline(rows,depth){const out=[];
  const walk=(n,lv)=>{const items=n.rows.map(r=>({code:r.b.bkp,r})).concat([...n.kids.values()].map(g=>({code:g.code,g}))).sort((a,b)=>bkpSortK(a.code,b.code));
    items.forEach(x=>{if(x.r){out.push({code:x.code,name:tx(x.r.b),lv,group:false,rows:[x.r]});return;}
      const rs=bkpLeaves(x.g);if(depth&&lv>=depth-1){out.push({code:x.code,name:bkpGroupName(x.code),lv,group:false,rows:rs});return;}
      out.push({code:x.code,name:bkpGroupName(x.code),lv,group:true,rows:rs});walk(x.g,lv+1);});};
  walk(bkpTree(rows),0);return out;}
const bkpMainName=d=>bkpCat(d)||({0:"Grundstück",1:"Vorbereitung",2:"Gebäude",3:"Betriebseinrichtungen",4:"Umgebung",5:"Baunebenkosten",9:"Ausstattung"})[d]||"";
const bName=bkp=>{const b=B(bkp);if(b)return tx(b);const s=STD_BKP.find(x=>x[0]===bkp);if(s)return S.lang==="de"?s[1]:s[2];return bkpCat(bkp);};
const projTitle=pp=>{const p=pp||P();return p?p.name+(p.place?", "+p.place:""):"";};
const PJ=id=>D.projects.find(p=>p.id===id)||null;
const KC=kid=>D.contracts.filter(w=>w.k===kid);
const counted=i=>i.status==="frei"||i.status==="bezahlt";
/* the most urgent state of open invoices in one short phrase, for tiles */
const openTop=list=>{const n=st=>list.filter(i=>i.status===st).length,q=n("rueckfrage"),c=n("pruefen"),f=n("frei");return c?c+" "+L("zu prüfen","to check"):q?q+" "+L("Rückfrage","queried"):f?f+" "+L("freigegeben","approved"):L("nichts offen","nothing open");};

/* "Offene Rechnungen" (open invoices) means the same everywhere; the client pays them after the architect releases them: every unpaid invoice, as the amount actually paid out */
const unpaid=list=>list.filter(i=>live(i)&&i.status!=="bezahlt");
const toPay=list=>r2(unpaid(list).reduce((a,i)=>a+payout(i),0));
const sumLines=ls=>r2((ls||[]).reduce((a,l)=>a+l.qty*l.price,0));
/* office-wide defaults, editable under Einstellungen */
/* the three old reminder fields counted from the invoice date, the new one counts from the due date: the fee payment term is taken off,
   so the 1st reminder stays on the same day (Rox 29.12.2026); within 10 to 180 days. Runs once in runMigrations, so a later change of the term does not move it */
const remOld=s=>{const v=Array.isArray(s.rem)&&s.rem.length===3?Math.round(+s.rem[0]):0;return v>0?Math.min(180,Math.max(10,v-(s.feeTerm||30))):0;};
const SET=()=>{const s=(D&&D.settings)||{};return {ret:typeof s.ret==="number"?s.ret:0,term:s.term||30,feeTerm:s.feeTerm||30,remEvery:s.remEvery||30};};
const retPct=w=>w&&typeof w.ret==="number"?w.ret:SET().ret;
const net=i=>r2(i.gross-(i.ded&&i.ded.amt?i.ded.amt:0));
const live=i=>i.status!=="ersetzt";
/* retention is frozen per invoice once it is approved: later changes to the contract's % do not rewrite paid invoices.
   A final invoice releases the retention of the akontos approved before it; an akonto approved after the final invoice has none. */
const invPct=i=>typeof i.retPct==="number"?i.retPct:retPct(W(i.w));
const akRet=x=>r2(net(x)*invPct(x)/100);
function retention(i){
  if(i.type==="akonto"){const fin=D.invoices.find(x=>x.w===i.w&&x.type==="schluss"&&counted(x)&&Array.isArray(x.relIds));if(fin&&!fin.relIds.includes(i.id))return 0;return akRet(i);}
  if(i.type==="schluss"){if(counted(i)&&typeof i.retRel==="number")return -i.retRel;return -r2(D.invoices.filter(x=>x.w===i.w&&x.type==="akonto"&&counted(x)).reduce((a,x)=>a+akRet(x),0));}
  return 0;
}
function stampRet(){if(!D||!D.invoices)return;
  D.invoices.forEach(i=>{if(i.type==="akonto"){if(counted(i)){if(typeof i.retPct!=="number")i.retPct=retPct(W(i.w));}else delete i.retPct;}});
  D.invoices.forEach(i=>{if(i.type!=="schluss")return;if(counted(i)){if(typeof i.retRel!=="number"){const ak=D.invoices.filter(x=>x.w===i.w&&x.type==="akonto"&&counted(x));i.relIds=ak.map(x=>x.id);i.retRel=r2(ak.reduce((a,x)=>a+akRet(x),0));}}else{delete i.retRel;delete i.relIds;}});}
const payout=i=>r2(net(i)-retention(i));
/* per contract of a project: retention still held and retention released with a final invoice (amount and date of that invoice) */
function retStatus(pid){return D.contracts.filter(w=>w.pid===pid).map(w=>{const ak=D.invoices.filter(x=>x.w===w.id&&x.type==="akonto"&&counted(x)),fin=D.invoices.find(x=>x.w===w.id&&x.type==="schluss"&&counted(x)&&Array.isArray(x.relIds));
  const rel=fin?r2(ak.filter(x=>fin.relIds.includes(x.id)).reduce((a,x)=>a+akRet(x),0)):0,held=r2(ak.filter(x=>!fin||!fin.relIds.includes(x.id)).reduce((a,x)=>a+akRet(x),0));
  return {w,k:(K(w.k)||{}).name||"",bkp:w.bkp,held:fin?0:held,rel,relDate:fin?fin.date:null};}).filter(x=>x.held>0.5||x.rel>0.5);}
/* Angaben fehlen (Kachel, Blatt, Nächster Schritt): nur Adresse und E-Mail. Die IBAN kommt mit der QR-Rechnung und sperrt nichts (Entscheid Rox 08.12.2026). */
const missingInfo=k=>{const m=[];if(!k.street||!k.zip||!k.city)m.push(L("Adresse","Address"));if(!k.email)m.push(L("E-Mail","Email"));return m;};
const missingOf=k=>{const m=[];if(!k.street||!k.zip||!k.city)m.push(L("Adresse","Address"));if(!k.iban)m.push("IBAN");if(!k.email)m.push(L("E-Mail","Email"));return m;};
const typeLabel=i=>i.type==="akonto"?L("Akonto ","Progress payment ")+i.n:i.type==="regie"?L("Regie","Time & materials"):L("Schlussrechnung","Final invoice");
const stLabel=st=>tx(STATUS[st]);
const billedOn=(wid,except)=>D.invoices.filter(i=>i.w===wid&&i.id!==except&&counted(i)).reduce((a,i)=>a+net(i),0);
const dot=c=>`<i class="dot d-${c}" aria-hidden="true"></i>`;
/* one wording for time everywhere, always written out */
const dayWord=n=>n===1?L("Tag","day"):L("Tagen","days");
const dueText=dd=>dd<0?L("seit "+(-dd)+" "+dayWord(-dd)+" überfällig","overdue by "+(-dd)+" "+(-dd===1?"day":"days")):dd===0?L("heute fällig","due today"):L("fällig in "+dd+" "+dayWord(dd),"due in "+dd+" "+(dd===1?"day":"days"));
const dueTone=dd=>dd<0?"crit":dd<=7?"warn":"n";

const foldRows=(title,html,n)=>n?`<details class="pdone hdone"><summary>${title} <span class="cnt">${n}</span></summary><div class="rows">${html}</div></details>`:"";
const isFlash=id=>!!(id&&S.flash&&Date.now()<S.flash.until&&S.flash.ids.includes(id));
const row=o=>`<button type="button" class="row${isFlash(o.id)?" flash":""}" data-act="${o.act}"${o.id?` data-id="${o.id}"`:""}${o.v?` data-v="${o.v}"`:""}>${dot(o.c)}<span class="rt">${o.title}</span><span class="rm">${o.meta||""}</span><span class="ra">${o.amt||""}</span><span class="rl l-${o.lc||o.c}">${o.label||""}</span></button>`;

function compare(w){
  if(!w||!w.offer) return null;
  const fin=w.final||null, rows=[];
  w.offer.forEach(o=>{
    const f=fin?fin.find(x=>String(x.pos)===String(o.pos)):null;
    const oa=r2(o.qty*o.price), fa=f?r2(f.qty*f.price):(fin?0:null);
    rows.push({pos:o.pos,text:o.text,unit:o.unit,oq:o.qty,fq:f?f.qty:(fin?0:null),oa,fa,diff:fa===null?null:r2(fa-oa),kind:!fin?"offer":!f?"missing":fa>oa?"more":fa<oa?"less":"same"});
  });
  if(fin) fin.filter(f=>!w.offer.some(o=>String(o.pos)===String(f.pos))).forEach(f=>{const fa=r2(f.qty*f.price);rows.push({pos:f.pos,text:f.text,unit:f.unit,oq:null,fq:f.qty,oa:0,fa,diff:fa,kind:"new"});});
  const ot=sumLines(w.offer), ft=fin?sumLines(fin):null;
  return {rows,ot,ft,diff:ft===null?null:r2(ft-ot),hasFinal:!!fin,changed:rows.filter(r=>r.kind!=="same"&&r.kind!=="offer").length,newSum:r2(rows.filter(r=>r.kind==="new").reduce((a,r)=>a+r.fa,0))};
}
function budgetRows(){
  const p=P(); if(!p) return [];
  return p.budget.map(b=>{
    /* a revised estimate replaces the original for forecast and reserve; the original stays for comparison */
    const rev=b.kvr!=null&&b.kvr!=="",kv=rev?+b.kvr:(b.kv||0);
    const ws=PC().filter(w=>w.bkp===b.bkp), ids=ws.map(w=>w.id), inv=D.invoices.filter(i=>ids.includes(i.w));
    const awarded=ws.reduce((a,w)=>a+w.sum,0), billed=inv.filter(counted).reduce((a,i)=>a+net(i),0);
    const paid=inv.filter(i=>i.status==="bezahlt").reduce((a,i)=>a+payout(i),0), approved=inv.filter(i=>i.status==="frei").reduce((a,i)=>a+payout(i),0);
    const open=inv.filter(i=>!counted(i)&&live(i)).reduce((a,i)=>a+net(i),0), ret=inv.filter(counted).reduce((a,i)=>a+retention(i),0);
    /* forecast: the contract, or what is billed under it incl. invoices still to check, whichever is higher;
       time & materials (Regie) is outside the contract and always comes on top */
    const regie=inv.filter(i=>live(i)&&i.type==="regie").reduce((a,i)=>a+net(i),0);
    /* per contract: once a final invoice is in, the billed total is the end cost; before, the contract or what is billed, whichever is higher.
       A position without contract or invoice is expected to cost its estimate (no reserve yet). Regie always comes on top. */
    let final=ws.length>0;const fc=ws.reduce((a,w)=>{const iw=inv.filter(i=>i.w===w.id&&live(i)&&i.type!=="regie"),bw=iw.reduce((x,i)=>x+net(i),0),fin=iw.some(i=>i.type==="schluss");if(!fin)final=false;return a+(fin?bw:Math.max(w.sum||0,bw));},0);
    const none=!ws.length&&!inv.some(live);
    const forecast=none?kv:fc+regie;
    return {b,kv,rev,awarded,billed,paid,approved,open,ret,regie,forecast,final,none,rest:kv-forecast,over:kv>0&&forecast>kv};
  });
}
function totals(rows){const t={kv:0,kv0:0,awarded:0,billed:0,paid:0,approved:0,open:0,ret:0,rest:0};rows.forEach(r=>{for(const k in t)t[k]+=k==="kv0"?(r.b.kv||0):r[k];});t.rev=rows.some(r=>r.rev);return t;}
function flags(){
  const out=[], p=P(); if(!p) return out;
  PI().filter(i=>!counted(i)).forEach(i=>{
    const w=W(i.w),k=K(w.k);
    if(w.sum>0){const over=r2(billedOn(w.id,i.id)+net(i)-w.sum);if(over>0)out.push({c:"warn",t:k.name,m:L("über Werkvertrag","above contract"),chf:over,act:"open-inv",id:i.id});}
    if(i.type==="regie") out.push({c:"warn",t:k.name,m:L("Regie ausserhalb Werkvertrag","time & materials outside contract"),chf:i.gross,act:"open-inv",id:i.id});
  });
  PC().forEach(w=>{const c=compare(w);if(c&&c.hasFinal&&c.newSum>0)out.push({c:"warn",t:K(w.k).name,m:L("nicht offerierte Positionen","items not in the offer"),chf:c.newSum,act:"open-cmp",id:w.id});});
  budgetRows().filter(r=>r.over).forEach(r=>out.push({c:"warn",t:"BKP "+r.b.bkp+" "+tx(r.b),m:L("über Kostenvoranschlag","over cost estimate"),chf:-r.rest,act:"kv-explain",id:r.b.bkp}));
  return out;
}
/* total extra cost without counting the same money twice:
   per contract the larger of "above contract" and "not in offer", each time & materials invoice once,
   and a budget overrun only for the part the contracts above do not already explain */
function flagSum(fl){
  const g={},bud={};
  fl.forEach(f=>{
    if(f.act==="kv-explain"){bud[f.id]=f.chf||0;return;}
    const i=f.act==="open-inv"?INV(f.id):null, w=f.act==="open-cmp"?f.id:(i?i.w:null);
    const key=i&&i.type==="regie"&&/Regie|materials/.test(f.m)?"r:"+i.id:"w:"+w;
    g[key]={v:Math.max((g[key]||{}).v||0,f.chf||0),bkp:(W(w)||{}).bkp};
  });
  let t=Object.values(g).reduce((a,x)=>a+x.v,0);
  Object.keys(bud).forEach(b=>{const known=Object.values(g).filter(x=>x.bkp===b).reduce((a,x)=>a+x.v,0);t+=Math.max(0,bud[b]-known);});
  return r2(t);
}
function missingTasks(){
  if(!P())return [];
  return [...new Set(PC().map(w=>w.k))].map(K).filter(Boolean).map(k=>({k,m:missingInfo(k)})).filter(x=>x.m.length);
  /* IBAN is no task any more: the client pays from the original invoice (Entscheid Rox 08.12.2026); address and email stay */
}

/* ---------- tenders ---------- */
const mio=n=>"CHF "+nfq.format(n)+" Mio.";
const closedT=t=>t.status!=="neu"&&t.status!=="arbeit";
const discName=d=>"BKP "+d+" "+tx(DISC[d]);
/* award criteria (Zuschlagskriterien): weight in %, the office's own assessment, and a hint where points come from */
const ZKT={preis:["Preis / Honorar","Price / fee"],analyse:["Auftragsanalyse und Vorgehen","Task analysis and approach"],team:["Schlüsselpersonen","Key persons"],ref:["Referenzen","References"],andere:["Weiteres","Other"]};
const ZKME={s:[1,"stark","strong"],m:[.6,"mittel","medium"],w:[.25,"schwach","weak"]};
function zkHint(t,z){
  if(z.typ==="ref"){const r=(t.reqs||[]).find(x=>x.k==="refs");const ev=r?evalReq(r):null;const names=ev&&ev.refs&&ev.refs.length?ev.refs.map(x=>tx(x)).join(", "):D.office.refs.filter(x=>!x.running).slice(0,2).map(x=>tx(x)).join(", ");
    return L("Referenzen wählen, die in Art, Grösse und Bauherrschaft möglichst genau passen","Choose references that match type, size and client")+(names?L(". Passend: ",". Matching: ")+names:"")+".";}
  if(z.typ==="team"&&crewOf(t).some(c=>c.m))return L("Die zugewiesenen Personen mit Erfahrung bei ähnlichen Bauten vorstellen und ihre Rolle im Projekt klar beschreiben: ","Present the assigned people with similar experience and their role: ")+crewOf(t).filter(c=>c.m).map(c=>crewName(c)+" ("+crewRole(c)+")").join(", ")+".";
  if(z.typ==="team"){const m=D.office.team.slice(0,2).map(x=>x.name+(x.qual?" ("+x.qual+")":"")).join(", ");return L("Schlüsselpersonen mit Erfahrung bei ähnlichen Bauten nennen und ihre Rolle im Projekt klar beschreiben","Name key persons with similar experience and their role")+(m?L(". Im Team: ",". In the team: ")+m:"")+".";}
  if(z.typ==="analyse")return L("Die Aufgabe in eigenen Worten wiedergeben, Risiken und Vorgehen konkret auf dieses Projekt beziehen, nicht allgemein.","Restate the task, address risks and approach specifically for this project.");
  if(z.typ==="preis")return L("Honorar je Phase nachvollziehbar aufbauen. Die Preisformel steht im Dossier: Wie stark ein tieferer Preis zählt, hängt davon ab.","Build the fee per phase; the price formula in the dossier decides how much a lower price counts.");
  return L("Was hier verlangt wird, steht im Dossier.","See the dossier for what is required.");
}
function zkSum(t,key){const zk=t[key||"zk"]||[],tot=zk.reduce((a,z)=>a+(+z.w||0),0);
  const rated=zk.filter(z=>z.me),pts=rated.reduce((a,z)=>a+(+z.w||0)*ZKME[z.me][0],0),rw=rated.reduce((a,z)=>a+(+z.w||0),0);
  const lever=zk.filter(z=>z.me!=="s").sort((a,b)=>(+b.w||0)-(+a.w||0))[0]||null;
  return {tot,rated:rated.length,pct:rw?Math.round(pts/rw*100):null,lever};}
function evalReq(r,t){
  const O=D.office;
  if(r.k==="refs"){
    /* references per field: the own office for Generalplanung, Architektur and Baumanagement, the assigned partner for an engineering discipline */
    const area=r.area||"arch",own=OWN_AREAS.includes(area),an=r.area?" "+tx(AREA[area]):"";
    if(!own){const pid=((t&&t.partners)||{})[area],pa=pid&&partnerById(pid);
      const m=O.refs.filter(x=>x.by&&(pa?x.by===pa.id:true)&&refAreas(x).includes(area)&&(!r.since||x.year>=r.since)).sort((a,b)=>b.year-a.year);
      const ok=!!pa&&m.length>=r.n;
      return {k:"refs",area,s:ok?"ok":"warn",refs:m.slice(0,r.n),t:r.n+" "+(r.n>1?L("Referenzen","references"):L("Referenz","reference"))+an+L(" (Partner)"," (partner)"),
        res:!pa?L("Zuerst den Partner wählen","Choose the partner first"):ok?m.slice(0,r.n).map(x=>tx(x)).join(", "):L("Vom Partner fehlt eine Referenz","A reference from the partner is missing")};}
    const m=O.refs.filter(x=>!x.by&&refAreas(x).includes(area)&&!x.running&&x.year>=r.since&&x.cost>=r.minCost&&(!r.pub||x.pub)&&(!r.types||r.types.includes(x.type))).sort((a,b)=>b.year-a.year);
    const best=Math.max(0,...O.refs.filter(x=>!x.by&&!x.running).map(x=>x.cost));
    const crit=[L("seit ","since ")+r.since].concat(r.minCost>0?[L("ab ","from ")+mio(r.minCost)]:[],r.pub?[L("öffentlich","public")]:[],r.types?[r.types.map(x=>tx(RTYPE[x])).join(L(" oder "," or "))]:[]).join(" · ");
    const ok=m.length>=r.n;
    return {k:"refs",area,s:ok?"ok":"crit",refs:m.slice(0,r.n),t:r.n+" "+(r.n>1?L("Referenzen","references"):L("Referenz","reference"))+an+" ("+crit+")",res:ok?m.slice(0,r.n).map(x=>tx(x)).join(", "):L("Nur "+m.length+" passend. Grösstes Projekt "+mio(best),"Only "+m.length+" matching. Largest project "+mio(best))};
  }
  if(r.k==="team"){
    const lab={bl:L("Bauleiter mit eidg. Fachausweis","Site manager, federal certificate"),pl:L("Projektleiter, öffentliche Bauten","Project lead, public buildings")}[r.tag];
    const has=O.team.find(x=>mTags(x).includes(r.tag));
    /* the person assigned to this role for this tender decides; without an assignment, anyone suitable in the team counts */
    const as=t&&crewOf(t).find(c=>c.role===r.tag&&c.m),pm=as&&O.team.find(x=>x.id===as.m);
    if(pm){const ok=mTags(pm).includes(r.tag);return {k:"team",s:ok?"ok":"crit",t:lab,res:ok?L("Zugewiesen: ","Assigned: ")+esc(pm.name)+" · "+esc(pm.qual||"")+", "+yrs(roleYears(pm)):L("Zugewiesen: ","Assigned: ")+esc(pm.name)+L(", erfüllt die Anforderung nicht",", does not meet the requirement")+(has&&has!==pm?L(". Passend wäre ",". Suitable: ")+esc(has.name):"")};}
    return {k:"team",s:has?"ok":"crit",t:lab,res:has?esc(has.name)+" · "+esc(has.qual)+", "+yrs(roleYears(has))+(t?L(" · noch nicht zugewiesen"," · not assigned yet"):""):L("Fehlt im Team","Missing in the team")};
  }
  /* a discipline the office does not cover needs a partner; once a partner office is chosen for this tender, the point is done */
  const miss=r.need.filter(d=>!O.disc.includes(d)),tp=(t&&t.partners)||{},cov=miss.filter(d=>tp[d]&&partnerById(tp[d])),open=miss.filter(d=>!cov.includes(d));
  return {k:"disc",s:open.length?"warn":"ok",via:miss.length>0,t:r.need.map(discName).join(", "),
    res:open.length?L("Partner nötig: ","Partner needed: ")+open.map(discName).join(", "):miss.length?L("Mit Partner: ","With partner: ")+cov.map(d=>"BKP "+d+" "+partnerById(tp[d]).name).join(", "):L("Im eigenen Büro","In your own office")};
}
const partnerById=id=>((D.office||{}).partners||[]).find(p=>p.id===id)||null;
/* «only with partner» stays the category while the bid needs a partner, even once the partner is chosen */
function fitOf(t){const ev=t.reqs.map(r=>evalReq(r,t));if(!D.office.refs.length||!D.office.team.length)return {ev,fit:"nodata"};return {ev,fit:ev.some(e=>e.s==="crit")?"no":ev.some(e=>e.s==="warn"||e.via)?"partner":"ok"};}
/* «Partnerbüro Bauingenieurwesen» → BKP 292 */
function partnerDiscOf(n){if(!/partner/i.test(n))return "";const l=n.toLowerCase();return Object.keys(DISC).find(k=>l.includes(tx(DISC[k]).toLowerCase().split(/[ (\/]/)[0]))||"";}
const partnerLine=pa=>[pa.name,[pa.street,[pa.zip,pa.city].filter(Boolean).join(" ")].filter(Boolean).join(", "),pa.staff?pa.staff+L(" Angestellte"," staff"):"",...(pa.people||[]).map(x=>L(...PROLE[x.role]||["",""])+": "+x.n)].filter(Boolean).join(" · ");
function docsOf(t){
  const ev=fitOf(t).ev;
  const fileOf=d=>d.file&&DOCS().find(x=>x.scope==="tender"&&x.ref===t.id&&x.name===d.file);
  /* a participation form (Word) in the dossier becomes a document of its own: arkitecton fills it in */
  const list=t.docs.some(d=>d.auto==="form")||!formDocOf(t)?t.docs:t.docs.concat([{id:"dform",auto:"form"}]);
  return list.map(d=>Object.assign(docItem(d),{file:d.auto==="form"?(formDocOf(t)||{}).out:fileOf(d)}));
  function docItem(d){
    if(d.auto==="refs"){const es=ev.filter(x=>x.k==="refs"),ok=!!es.length&&es.every(e=>e.s==="ok"),names=[...new Set(es.flatMap(e=>e.refs||[]))].map(x=>tx(x));return {id:d.id,auto:true,done:ok,t:L("Referenzblätter","Reference sheets"),sub:ok?names.join(", "):L("Zu wenig passende Referenzen","Not enough matching references")};}
    if(d.auto==="form"){const f=formDocOf(t),out=f&&f.filled;return {id:d.id,auto:true,form:true,done:!!out,t:L("Teilnahmeformular","Participation form"),sub:!f?L("Formular aus dem Dossier ablegen, arkitecton füllt es aus","Add the form from the dossier, arkitecton fills it in"):out?L("Ausgefüllt, ","Filled in, ")+out+((t.formOut||{}).open&&t.formOut.open.length?L(". Noch von Hand: ",". Still by hand: ")+t.formOut.open.slice(0,3).join(", ")+(t.formOut.open.length>3?L(" und "," and ")+(t.formOut.open.length-3)+L(" weitere"," more"):""):""):L("Abgelegt, noch nicht ausgefüllt","Stored, not filled in yet"),
      /* notes of the rule (hidden text, contradictions): shown in full as a warning, not cut off with the rest */
      warn:out&&(t.formOut||{}).notes&&t.formOut.notes.length?t.formOut.notes.join(" "):""};}
    if(d.auto==="team"){const cr=crewOf(t),miss=cr.filter(c=>!c.m);return {id:d.id,auto:true,done:cr.length>0&&!miss.length,t:L("Schlüsselpersonen","Key people"),sub:miss.length?L("Noch offen: ","Still open: ")+miss.map(crewRole).join(", "):cr.map(c=>crewRole(c)+": "+crewName(c)).join(", ")};}
    if(d.auto==="self")return {id:d.id,auto:false,done:!!t.done[d.id],t:L("Selbstdeklaration","Self-declaration"),sub:t.done[d.id]?L("Ohne Dokument: ","Without a document: ")+doneWhy(t.done[d.id]):L("Vorausgefüllt, unterschreiben","Pre-filled, sign it")};
    /* document of a partner office (B27): a draft from the office profile, done only once the office confirms it */
    const pd=partnerDiscOf(tx(d));if(pd){const pa=partnerById((t.partners||{})[pd]),ok=pa&&t.done[d.id]==="partner:"+pa.id;
      return {id:d.id,auto:false,partner:pd,pa,done:!!ok,draft:!!pa&&!ok,t:tx(d),sub:!pa?L("Noch kein Partnerbüro gewählt","No partner office chosen yet"):ok?L("Angaben bestätigt: ","Details confirmed: ")+pa.name:L("Entwurf aus dem Büroprofil, bitte prüfen: ","Draft from the office profile, please check: ")+partnerLine(pa)};}
    const lf=linkedDoc(t,d.id);if(lf){const v=docValid(lf);return {id:d.id,auto:false,linked:lf,done:!v||v.c!=="crit",lc:v?v.c:"ok",t:tx(d),sub:L("Aus Büro-Unterlagen: ","From firm documents: ")+lf.name+(v?" · "+v.t:"")};}
    return {id:d.id,auto:false,done:!!t.done[d.id],t:tx(d),sub:t.done[d.id]?L("Ohne Dokument: ","Without a document: ")+doneWhy(t.done[d.id]):"",sugg:!t.done[d.id]?firmMatch(tx(d)):null};
  }
}
