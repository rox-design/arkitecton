/* arkitecton · Tenders around the submission: checklist before submitting, the record of the submission,
   opening minutes, award result and appeal deadline, the firm folder for bid documents, and the selective procedure in two phases. */
"use strict";
const SUBF={simap:["online via simap.ch","online via simap.ch"],online:["online, ausserhalb von simap.ch","online, outside simap.ch"],post:["auf Papier (Post oder Abgabe)","on paper (post or hand-in)"]};
/* appeal period against an award or a selection decision: 20 days (Art. 56 BöB / IVöB); the notice in the decision is binding */
const APPEAL_DAYS=20;
const isSel=t=>t.proc==="sel";
const phaseOf=t=>isSel(t)?(t.pq&&t.pq.sel?2:1):0;
const waitT=t=>t.status==="eingereicht"||t.status==="pq";
const decidedT=t=>t.status==="gewonnen"||t.status==="verloren"||t.status==="nichtausg";
const appealEnd=d=>d?addDays(d,APPEAL_DAYS):null;
const bidName=t=>phaseOf(t)===1?L("Teilnahmeantrag","Request to participate"):L("Angebot","Bid");
const tFiles=(t,flag)=>DOCS().filter(d=>d.scope==="tender"&&d.ref===t.id&&d[flag]);
const pctTxt=v=>(v>0?"+":"")+String(v).replace(".",",")+" %";
function tRes(t){const r=t.res||{},pct=(a,b)=>a&&b?Math.round((a/b-1)*1000)/10:null;return Object.assign({},r,{dLow:pct(r.own,r.low),dWin:t.status==="verloren"?pct(r.own,r.win):null});}

/* firm documents that fit a requested tender document, matched by the usual names */
const FIRMKEYS=[/handelsregister/i,/betreibung/i,/haftpflicht|versicherung/i,/ahv|sozial/i,/referenzliste/i,/porträt|portrait/i,/lebenslauf|curriculum/i];
function firmMatch(label){const fd=docsFor("firm","firm");for(const re of FIRMKEYS){if(re.test(label)){const m=fd.find(x=>re.test(x.name));if(m)return m;}}return null;}
function linkedDoc(t,id){const k=(t.link||{})[id];return k?DOCS().find(x=>x.id===k)||null:null;}

/* signatures: what the tender asks for, and whether the office can deliver it (ZertES; collective signing needs two) */
const SIGREQ={qes:["Qualifizierte elektronische Signatur (QES)","Qualified electronic signature (QES)"],scan:["Scan, von Hand unterschrieben","Scan of a handwritten signature"],papier:["Von Hand auf Papier","Handwritten on paper"]};
const SECO_CSP="https://www.seco.admin.ch/de/csp-elektronische-signatur";
const qesPeople=()=>(((D.office||{}).team)||[]).filter(m=>(m.extra||[]).includes("qes"));
const sigNeed=()=>(D.firm||{}).sigRule==="kollektiv2"?2:1;
function sigCheck(t){if(t.sig!=="qes")return null;const q=qesPeople(),need=sigNeed(),nm=q.map(m=>esc(m.name)).join(L(" und "," and "));
  if(q.length>=need)return {c:"ok",t:L("Unterschreiben können ","Can sign: ")+nm+(need===2?L(" (kollektiv zu zweien)"," (two signatures)"):"")+"."};
  if(!q.length)return {c:"crit",t:L("Niemand im Büro hat eine QES. Die Identifikation beim Anbieter braucht einige Tage Vorlauf.","Nobody in the office has a QES. Getting one takes a few days.")};
  return {c:"warn",t:L("Ihr Büro zeichnet kollektiv zu zweien, aber nur "+nm+" hat eine QES. Es braucht eine zweite Person mit QES.","Your office signs jointly by two, but only "+nm+" has a QES. A second person is needed.")};}
function sigBlock(t,c){
  const head=`<div class="sigrow"><span class="sl2">${L("Verlangte Unterschrift","Required signature")}</span><span>${t.sig?esc(L(...SIGREQ[t.sig])):`<span class="muted">${L("noch nicht erfasst","not entered yet")}</span>`}</span></div>`;
  const k=!c&&sigCheck(t);if(!k)return head;
  if(k.c==="ok")return head+`<div class="notice"><span class="ic ok" aria-hidden="true">✓</span><span>${k.t}</span></div>`;
  return head+`<div class="notice"><span class="ic ${k.c}" aria-hidden="true">!</span><span>${k.c==="crit"?L("Niemand im Büro hat eine QES.","Nobody in the office has a QES."):L("Es braucht eine zweite Person mit QES.","A second person with a QES is needed.")} <button type="button" class="ghost link" data-act="nav" data-v="profil">${L("Im Büroprofil ankreuzen","Tick in the office profile")}</button> · <a class="srclink" href="${SECO_CSP}" target="_blank" rel="noopener">${L("Anbieter","Providers")} ↗</a></span></div>`;}

/* the team for one tender: roles with an assigned person and workload; the eligibility check and the key-people document read it */
const CREWR={gl:["Gesamtleitung Generalplanung","General planning lead"],pl:["Projektleitung","Project lead"],stv:["Stellvertretung Projektleitung","Deputy project lead"],bl:["Bauleitung","Site management"]};
/* a general planning tender asks for an overall lead as well */
const crewOf=t=>t.crew||(t.gp?[{role:"gl",m:null}]:[]).concat([{role:"pl",m:null},{role:"stv",m:null},{role:"bl",m:null}]);
const crewRole=c=>CREWR[c.role]?L(...CREWR[c.role]):(c.t||L("Rolle","Role"));
const crewMember=c=>c.m?(((D.office||{}).team)||[]).find(x=>x.id===c.m)||null:null;
const crewName=c=>{const m=crewMember(c);return m?m.name+(c.pct?" ("+c.pct+" %)":""):L("offen","open");};
/* the same person planned in other open tenders */
/* tenders that can still bind people: in preparation, or submitted with the decision pending */
const TDONE_WHY=[["papier","Auf Papier","On paper"],["partner","Liefert das Partnerbüro","Provided by the partner office"],["unterschrieben","Unterschrieben","Signed"]];
/* the reason a document was ticked without a file; old data (true) shows as «erledigt» */
const doneWhy=v=>typeof v==="string"&&v?v:L("erledigt","done");
const bindsT=x=>x.status==="neu"||x.status==="arbeit"||x.status==="eingereicht"||x.status==="pq";
function crewElsewhere(t,mid){return D.tenders.filter(x=>x!==t&&bindsT(x)&&(x.crew||[]).some(c=>c.m===mid));}
const memberInfo=m=>{const cr=curRole(m),y=cr?roleYears(m,cr):roleYears(m);return [cr?tx(ROLES[cr]):"",y?yrs(y):"",(m.extra||[]).includes("blfa")?L("eidg. Fachausweis","federal certificate"):"",(m.extra||[]).includes("qes")?"QES":""].filter(Boolean).join(" · ");};
/* workload of one person over this and the other open tenders */
function crewLoad(t,mid){const here=crewOf(t).filter(c=>c.m===mid),oth=crewElsewhere(t,mid).map(x=>[x,(x.crew||[]).filter(c=>c.m===mid)]);
  const sum=a=>a.reduce((s,c)=>s+(c.pct||0),0),tot=sum(here)+oth.reduce((s,[,cs])=>s+sum(cs),0);
  const all=here.concat(...oth.map(o=>o[1]));
  return {here:sum(here),hereMiss:here.some(c=>!c.pct),oth,tot,known:all.some(c=>c.pct),miss:all.filter(c=>!c.pct).length};}
/* workload of a person in the other tenders, shown when choosing who takes a role (B25) */
function otherLoad(t,mid){const ld=crewLoad(t,mid),o=ld.tot-ld.here;if(!ld.oth.length)return L("in keiner anderen Ausschreibung","in no other tender");
  return o?(ld.oth.some(([,cs])=>cs.some(c=>!c.pct))?L("mindestens ","at least "):"")+o+L(" % in anderen Ausschreibungen"," % in other tenders"):L("in anderen Ausschreibungen, Pensum fehlt","in other tenders, workload missing");}
function crewBlock(t,c){
  const cr=crewOf(t),set=cr.filter(x=>x.m).length;
  const rows=cr.map((x,i)=>{const m=crewMember(x),oth=m?crewElsewhere(t,m.id):[];
    const ld=m&&oth.length?crewLoad(t,m.id):null,hot=ld&&ld.tot>100;
    return row({act:"form",id:t.id,c:m?(hot?"crit":"ok"):"n",title:esc(crewRole(x)),meta:m?esc(m.name)+" · "+esc(memberInfo(m)):L("noch niemand zugewiesen","nobody assigned yet"),amt:x.pct?x.pct+" %":"",label:ld?(ld.known?(ld.miss?L("mindestens ","at least "):L("geplant ","planned "))+ld.tot+" %":L("auch bei "+oth.length+" anderen","also in "+oth.length+" others")):m?"":L("zuweisen","assign"),lc:hot?"crit":ld?"n":"acc"}).replace('data-act="form"',`data-act="form" data-f="crew" data-w="${i}"${c?" disabled":""}`);}).join("");
  const seen={},over=cr.map(crewMember).filter(m=>m&&!seen[m.id]&&(seen[m.id]=1)).map(m=>[m,crewLoad(t,m.id)]).filter(([,l])=>l.oth.length);
  const hot=over.filter(([,l])=>l.tot>100).length,free=cr.length-set;
  const pc=v=>v?v+" %":L("ohne Pensum","no workload");const wait=x=>waitT(x)?L(" (Entscheid offen)"," (decision pending)"):"";
  /* the workload across tenders is a detail: one tap away, the rows already show the total */
  const load=over.length?tInfo(L("Auslastung in anderen Ausschreibungen","Workload in other tenders"),`<ul class="load">${over.map(([m,l])=>`<li><b>${esc(m.name)}</b>: ${L("hier ","here ")+pc(l.here)}, ${l.oth.map(([x,cs])=>esc(tx(x.title))+wait(x)+" "+pc(cs.reduce((a,c)=>a+(c.pct||0),0))).join(", ")}${l.miss?` · ${l.miss} ${l.miss===1?L("Pensum fehlt","workload missing"):L("Pensen fehlen","workloads missing")}`:""}</li>`).join("")}</ul><p class="zktip">${L("Geplant heisst: falls alle Zuschläge kommen. Laufende Projekte sind nicht eingerechnet.","Planned means: if every award comes. Running projects are not included.")}</p>`):"";
  const head=`<div class="sh"><h2>${L("Team","Team")}</h2><span class="cnt">${set}/${cr.length}</span>${tSum(hot?L("überbucht","overbooked"):free?free+" "+L("offen","open"):L("vollständig","complete"),hot?"crit":free?"warn":"ok")}<span class="right">${c?"":ib("edit",L("Team bearbeiten","Edit team"),`data-act="form" data-f="crew" data-id="${t.id}"`)}</span></div>`;
  return tSec("crew",!!c||(!hot&&!free),"crew",head,`<div class="rows">${rows}</div>${load}`);
}

/* tasks of the office around tenders, shown on the start page */
function tenderTasks(){
  const out=[],gaps=[],add=(t,c,title,label,o={})=>out.push(Object.assign({t,c,title,label},o));
  D.tenders.forEach(t=>{
    const dd=daysTo(t.due),qd=t.qDue?daysTo(t.qDue):-1;
    if((t.status==="neu"||t.status==="arbeit")&&fitOf(t).fit!=="no"){
      if(dd>=0&&dd<=7)add(t,dd<=2?"crit":"warn",bidName(t)+L(" einreichen"," to submit"),dd===0?L("heute","today"):L("in "+dd+" "+dayWord(dd),"in "+dd+" "+(dd===1?"day":"days")));
      if(t.status==="arbeit"&&qd>=0&&qd<=3)add(t,"warn",L("Fragen stellen","Ask questions"),L("bis ","until ")+fdate(t.qDue));
      const k=sigCheck(t);if(k&&k.c!=="ok"&&dd>=0)gaps.push([t,k]);}
    /* the paper copy follows the online submission (e.g. by A-Post the next day); the site visit is a fixed date */
    if(t.paper&&t.paper.due&&!t.paper.done&&!decidedT(t)&&t.status!=="verzichtet"){const pd=daysTo(t.paper.due);if(pd>=0&&pd<=7)add(t,pd<=1?"crit":"warn",L("Auf Papier einreichen","Submit on paper"),pd===0?L("heute","today"):L("bis ","by ")+fdate(t.paper.due));}
    if(t.visit&&t.visit.d&&!t.visit.done&&!decidedT(t)&&t.status!=="verzichtet"){const vd=daysTo(t.visit.d);if(vd>=0&&vd<=7)add(t,t.visit.must?"warn":"n",L("Begehung","Site visit")+(t.visit.must?L(", obligatorisch",", mandatory"):""),fdate(t.visit.d)+(t.visit.t?", "+t.visit.t:""));}
    if(waitT(t)&&!tFiles(t,"submitted").length)add(t,"warn",L("Eingereichte Dateien ablegen","File the submitted documents"),L("simap löscht sie","simap deletes them"));
    if(t.status==="eingereicht"&&!tFiles(t,"prot").length&&!t.protAsked)add(t,"n",L("Offertöffnungsprotokoll verlangen","Request the opening minutes"),L("Preise der anderen","prices of the others"));
    const r=t.res||{},ae=appealEnd(t.status==="nichtausg"?(t.pq||{}).at:r.at);
    if((t.status==="verloren"||t.status==="nichtausg")&&ae&&daysTo(ae)>=0)add(t,"warn",L("Beschwerdefrist läuft","Appeal period running"),L("bis ","until ")+fdate(ae));
    if(t.status==="gewonnen"&&ae&&daysTo(ae)>=0)add(t,"n",L("Zuschlag wird verbindlich, noch keine Arbeit beginnen","Award becomes binding, do not start work yet"),L("am ","on ")+fdate(addDays(ae,1)));
  });
  /* a missing QES is one task for the office, not one per tender */
  if(gaps.length){gaps.sort((a,b)=>toDate(a[0].due)-toDate(b[0].due));const [t,k]=gaps[0],n=gaps.length;
    add(t,k.c,k.c==="crit"?L("QES fehlt im Büro","No QES in the office"):L("Zweite QES fehlt","Second QES missing"),L("bis ","by ")+fdate(t.due),{meta:n===1?tx(t.title):L(n+" Ausschreibungen verlangen eine QES",n+" tenders require a QES")});}
  return out.sort((a,b)=>({crit:0,warn:1,n:2}[a.c]-{crit:0,warn:1,n:2}[b.c]));
}


/* the steps after the submission: what was submitted, the opening minutes, the decision, the appeal deadline, and the comparison */
function tenderAfter(t){
  if(!waitT(t)&&!decidedT(t))return "";
  const p1=t.status==="pq"||t.status==="nichtausg",sub=p1?(t.pq||{}):{sub:t.sub,subAt:t.subAt,form:t.subForm};
  const files=tFiles(t,"submitted").filter(d=>p1?d.phase===1:d.phase!==1),prot=tFiles(t,"prot"),r=tRes(t);
  const fileRow=d=>`<div class="drow"><button type="button" class="dopen" data-act="doc-open" data-id="${d.id}"><span class="dk">${esc(kindOf(d.name))}</span><span class="dn">${esc(d.name)}</span><span class="dm">${docMeta(d)}</span></button>${docMore(d)}</div>`;
  const up=(key,tip)=>`<label class="ib" data-tip="${tip}" aria-label="${tip}">${ico("plus")}<input type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.jpg,.jpeg,.png" data-imp="doc" data-id="${key}|${t.id}"></label>`;
  const step=(c,title,body,right)=>`<li class="astep"><span class="ic ${c}" aria-hidden="true">${{ok:"✓",warn:"!",crit:"✕",n:"·"}[c]}</span><div class="ab"><div class="at"><span>${title}</span>${right?`<span class="ar">${right}</span>`:""}</div>${body}</div></li>`;
  const steps=[];
  /* 1 what was submitted, kept here because simap deletes submissions 365 days after the deadline */
  steps.push(step(files.length?"ok":"warn",(p1?L("Teilnahmeantrag eingereicht","Request submitted"):L("Angebot eingereicht","Bid submitted"))+(sub.sub?` <span class="res">${L("am ","on ")+fdate(sub.sub)+(sub.subAt?", "+esc(sub.subAt)+L(" Uhr",""):"")+(sub.form&&SUBF[sub.form]?" · "+L(...SUBF[sub.form]):"")}</span>`:""),
    (files.length?(files.length>2?tInfo(files.length+" "+L("gesicherte Dateien","saved files"),`<div class="dlist">${files.map(fileRow).join("")}</div>`):`<div class="dlist">${files.map(fileRow).join("")}</div>`):`<p class="res">${L("Eingereichte Dateien und Eingangsbestätigung hier ablegen: simap löscht sie 365 Tage nach der Frist.","File the submitted documents and the receipt here: simap deletes them 365 days after the deadline.")}</p>`),
    up(p1?"tsub1":"tsub",L("Eingereichte Dateien ablegen","File submitted documents"))));
  /* 2 opening minutes: every bidder may see them, at the latest after the award (Art. 37 BöB / IVöB) */
  if(!p1){const law=t.proc==="einl"?L("Im Einladungsverfahren ist die Einsicht nicht geregelt. Fragen lohnt sich trotzdem.","Not regulated in the invitation procedure, but worth asking."):L("Sie haben Anspruch auf Einsicht, spätestens nach dem Zuschlag (Art. 37 BöB / IVöB). Es zeigt die Preise aller Angebote.","You may see it at the latest after the award (Art. 37). It shows the prices of all bids.");
    steps.push(step(prot.length?"ok":t.protAsked?"n":"warn",L("Offertöffnungsprotokoll","Opening minutes")+(t.protAsked&&!prot.length?` <span class="res">${L("verlangt am ","requested on ")+fdate(t.protAsked)}</span>`:""),
      (prot.length?`<div class="dlist">${prot.map(fileRow).join("")}</div>`:tInfo(L("Warum verlangen?","Why ask for it?"),law))+(prot.length?"":`<button type="button" class="btn sm" data-act="t-protmail" data-id="${t.id}">${L("E-Mail an die Vergabestelle","E-mail to the contracting authority")}</button>`),
      up("tprot",L("Protokoll ablegen","File the minutes"))));}
  /* 3 the decision */
  if(p1){const pq=t.pq||{};
    steps.push(t.status==="nichtausg"?step("n",L("Nicht ausgewählt","Not selected")+(pq.at?` <span class="res">${L("Mitteilung vom ","Notice of ")+fdate(pq.at)}</span>`:""),appealLine(t,pq.at,false),"")
      :step("n",L("Auswahl der Teilnehmer","Selection of participants"),tInfo(L("Wie kommt der Entscheid?","How does the decision come?"),L("Die Vergabestelle teilt die Auswahl meist per Verfügung mit, nicht öffentlich.","Usually notified individually, not published.")+(pq.max?" "+L("Eingeladen werden höchstens "+pq.max+" Büros.","At most "+pq.max+" firms are invited."):"")),""));}
  else if(t.status==="eingereicht")steps.push(step("n",L("Zuschlag","Award"),tInfo(L("Wie kommt der Entscheid?","How does the decision come?"),L("Die Zuschlagsverfügung kommt per E-Mail oder Post, am Publikationsdatum auch auf simap.ch.","The award notice comes by e-mail or post, and on simap.ch on the publication date.")),""));
  else{const won=t.status==="gewonnen";
    steps.push(step(won?"ok":"n",(won?L("Zuschlag erhalten","Contract awarded"):L("Kein Zuschlag","Not awarded"))+(r.at?` <span class="res">${L("Verfügung vom ","Decision of ")+fdate(r.at)}${!won&&r.winner?" · "+L("Zuschlag an ","awarded to ")+esc(r.winner):""}</span>`:""),
      appealLine(t,r.at,won),ib("edit",L("Ergebnis bearbeiten","Edit result"),`data-act="t-res" data-id="${t.id}" data-w="edit"`)));
    steps.push(step("n",L("Vergleich","Comparison"),resultTable(t),""));}
  return `<section class="after docs" data-fk="after" data-fd="0"><div class="sh"><h2>${L("Nach der Eingabe","After submitting")}</h2></div><ul class="checks asteps">${steps.join("")}</ul></section>`;
}
function appealLine(t,at,won){const ae=appealEnd(at);if(!ae)return "";const n=daysTo(ae);
  if(won)return `<p class="res">${n>=0?L("Zuschlag wird verbindlich am ","Award becomes binding on ")+fdate(addDays(ae,1))+L(", wenn keine Beschwerde eingeht (Frist bis ",", if no appeal is filed (period until ")+fdate(ae)+L("). Bis dahin noch keine Arbeit beginnen.","). Do not start work before."):L("Zuschlag verbindlich seit ","Award binding since ")+fdate(addDays(ae,1))+L(", sofern keine Beschwerde eingegangen ist.",", unless an appeal was filed.")} ${L("Massgebend ist die Rechtsmittelbelehrung in der Verfügung.","The notice in the decision is binding.")}</p>`;
  return `<p class="res">${L("Beschwerdefrist bis ","Appeal period until ")+fdate(ae)}${n>=0?" ("+(n===0?L("heute","today"):L("noch "+n+" "+dayWord(n),n+" days left"))+")":" ("+L("abgelaufen","over")+")"}. ${L("Massgebend ist die Rechtsmittelbelehrung in der Verfügung.","The notice in the decision is binding.")}</p>`;}
function resultTable(t){const r=tRes(t),f=v=>v?chf(v,false):L("keine Angabe","not given");
  if(!r.own&&!r.win&&!r.low&&!r.n)return `<p class="res">${L("Zahlen aus dem Offertöffnungsprotokoll und der Zuschlagspublikation erfassen. So sehen Sie mit der Zeit, wo Ihr Büro preislich liegt.","Enter the figures from the minutes and the award notice.")}</p><button type="button" class="btn sm" data-act="t-res" data-id="${t.id}" data-w="edit">${L("Zahlen erfassen","Enter figures")}</button>`;
  const rows=[[L("Ihr Preis","Your price"),f(r.own)],[L("Tiefster Preis","Lowest price"),f(r.low)+(r.dLow!=null&&r.dLow!==0?` <span class="l-${r.dLow>0?"warn":"ok"}">${L("Sie ","you ")+pctTxt(r.dLow)}</span>`:"")]]
    .concat(t.status==="verloren"?[[L("Zuschlagspreis","Winning price"),f(r.win)+(r.dWin!=null?` <span class="l-${r.dWin>0?"warn":"ok"}">${L("Sie ","you ")+pctTxt(r.dWin)}</span>`:"")]]:[])
    .concat([[L("Angebote","Bids"),r.n?String(r.n)+(r.rank?L(" · Ihr Rang beim Preis: "," · your price rank: ")+r.rank:""):L("keine Angabe","not given")]]);
  return `<div class="rtab">${rows.map(([a,b])=>`<span>${a}</span><span>${b}</span>`).join("")}</div>`;}

/* the award (or, in phase 1, the selection) at a glance: pending opens the entry, decided leads to the details */
function resultTile(t){
  if(!waitT(t)&&!decidedT(t))return "";
  const p1=t.status==="pq"||t.status==="nichtausg",r=t.res||{},pending=waitT(t);
  const at=p1?(t.pq||{}).at:r.at,ae=appealEnd(at),open=ae&&daysTo(ae)>=0;
  const sl=p1?L("Auswahl","Selection"):L("Zuschlag","Award");
  let sv,c="",ss;
  if(pending){sv=L("ausstehend","pending");ss=L("erfassen","record");}
  else if(t.status==="gewonnen"){sv=L("Erhalten","Awarded");c=" ok";ss=open?L("verbindlich ab ","binding from ")+fdate(addDays(ae,1)):at?fdate(at):"";}
  else{sv=p1?L("Nein","No"):L("Nicht erhalten","Not awarded");ss=open?L("Beschwerde bis ","appeal until ")+fdate(ae):at?fdate(at):"";}
  return `<button type="button" class="stat" data-act="${pending?"form":"t-after"}" data-f="tres" data-id="${t.id}" data-w="pick"><span class="sl">${sl}</span><span class="sv${c}">${sv}</span><span class="ss">${ss}</span></button>`;
}
/* forms: record the submission (with the checklist), the decision, and pick a firm document */
function bidFormDef(F){
  {const x=teamFormDef(F);if(x)return x;}
  const t=D.tenders.find(x=>x.id===F.id);if(!t)return null;
  const opt=(o,cur)=>Object.keys(o).map(k=>`<option value="${k}"${cur===k?" selected":""}>${esc(L(...o[k]))}</option>`).join("");
  if(F.f==="tsub"){const nm=bidName(t),now=new Date(),hm=String(now.getHours()).padStart(2,"0")+":"+String(now.getMinutes()).padStart(2,"0"),p1=phaseOf(t)===1;
    return {title:nm+L(" als eingereicht vermerken"," mark as submitted"),save:L("Als eingereicht speichern","Save as submitted"),body:
      `<div class="f wide"><div class="notice"><span class="ic warn" aria-hidden="true">!</span><span>${L("Auf simap.ch ist "+(p1?"der Teilnahmeantrag":"das Angebot")+" mit «Einreichen» verbindlich. Danach sind keine Änderungen mehr möglich. arkitecton hält fest, was und wann Sie eingereicht haben.","On simap.ch, submitting is binding: no changes afterwards. arkitecton records what and when you submitted.")}</span></div></div>`
      +`<div class="f wide"><label for="fSubF">${L("Form der Einreichung","Form of submission")}</label><select id="fSubF">${opt(SUBF,(p1?(t.pq||{}).form:t.subForm)||"simap")}</select><span class="hint">${L("Welche Form zugelassen ist, steht in den Unterlagen im Kapitel «Einreichung».","The tender documents say which form is allowed.")}</span></div>`
      +fld("fSubD",L("Eingereicht am","Submitted on"),iso(TODAY),{type:"date",req:true})+fld("fSubT",L("Uhrzeit","Time"),hm,{type:"time"})
      +(p1?"":fld("fSubP",L("Ihr Preis in CHF (Honorar inkl. MWST)","Your price in CHF (fee incl. VAT)"),(t.res||{}).own||"",{wide:true,mode:"decimal",hint:L("Für den Vergleich nach dem Zuschlag.","For the comparison after the award.")}))
      +`<div class="f wide"><span class="l">${L("Vor dem Einreichen prüfen","Check before submitting")}</span>
        <label class="chk"><input type="checkbox" id="fC1"> ${L("Die gewählte Form ist laut Unterlagen zugelassen","The chosen form is allowed by the documents")}</label>
        <label class="chk"><input type="checkbox" id="fC2"> ${(t.sig==="qes"?L("Jede zu unterschreibende Datei mit QES signiert und geprüft","Each file to be signed has a checked QES"):t.sig==="scan"?L("Seiten von Hand unterschrieben und eingescannt","Pages signed by hand and scanned"):t.sig==="papier"?L("Von Hand unterschrieben","Signed by hand"):L("Unterschriften gültig: online jede zu unterschreibende Datei mit qualifizierter elektronischer Signatur (QES), auf Papier von Hand","Signatures valid: online each file to be signed with a QES, on paper by hand"))+(sigNeed()===2?L(", von zwei zeichnungsberechtigten Personen (kollektiv zu zweien)",", by two authorised persons"):"")}</label>
        ${t.sig==="scan"||t.sig==="papier"?"":`<a class="srclink" href="https://www.validator.admin.ch" target="_blank" rel="noopener">${L("Signatur prüfen auf validator.admin.ch","Check a signature on validator.admin.ch")} ↗</a>`}</div>`
      +(()=>{const k=sigCheck(t);return k&&k.c!=="ok"?`<div class="f wide"><div class="notice"><span class="ic ${k.c}" aria-hidden="true">!</span><span>${k.t}</span></div></div>`:"";})()};}
  if(F.f==="tres"){const w=F.w||"edit";
    if(w==="pick"){const p1=t.status==="pq",b=(x,lab,pr)=>`<button type="button" class="btn${pr?" primary":""}" data-act="t-res" data-id="${t.id}" data-w="${x}">${lab}</button>`;
      return {title:p1?L("Auswahl erfassen","Record selection"):L("Zuschlag erfassen","Record the award"),noSubmit:true,body:`<div class="f wide"><p class="hint">${p1?L("Was steht in der Mitteilung der Vergabestelle?","What does the notice say?"):L("Was steht in der Verfügung der Vergabestelle?","What does the decision say?")}</p><div class="pickres">${p1?b("nsel",L("Nicht ausgewählt","Not selected"))+b("sel",L("Ausgewählt","Selected"),true):b("lost",L("Kein Zuschlag","Not awarded"))+b("won",L("Zuschlag erhalten","Contract awarded"),true)}</div></div>`};}
    if(w==="sel")return {title:L("Ausgewählt für Phase 2","Selected for phase 2"),save:L("Phase 2 starten","Start phase 2"),body:
      `<div class="f wide"><p class="hint">${L("Mit der Einladung erhalten Sie die Aufforderung zur Angebotsabgabe mit neuen Fristen und den Zuschlagskriterien.","The invitation brings new deadlines and the award criteria.")}</p></div>`
      +fld("fRAt",L("Mitteilung vom","Notice of"),iso(TODAY),{type:"date"})+fld("fRDue",L("Eingabefrist Angebot","Bid deadline"),"",{type:"date",req:true})+fld("fRQ",L("Fragefrist","Question deadline"),"",{type:"date"})};
    if(w==="nsel")return {title:L("Nicht ausgewählt","Not selected"),body:fld("fRAt",L("Mitteilung (Verfügung) vom","Notice (decision) of"),iso(TODAY),{type:"date",req:true,hint:L("Ab diesem Datum läuft die Beschwerdefrist von 20 Tagen.","The 20-day appeal period runs from this date.")})};
    const r=t.res||{},won=w==="won"||(w==="edit"&&t.status==="gewonnen");
    return {title:w==="won"?L("Zuschlag erhalten","Contract awarded"):w==="lost"?L("Kein Zuschlag","Not awarded"):L("Ergebnis","Result"),body:
      fld("fRAt",L("Zuschlagsverfügung vom","Award decision of"),r.at||iso(TODAY),{type:"date",req:true,hint:L("Ab diesem Datum läuft die Beschwerdefrist von 20 Tagen.","The 20-day appeal period runs from this date.")})
      +(won?"":fld("fRWin",L("Zuschlag an (Büro)","Awarded to (firm)"),r.winner||"",{wide:true}))
      +fld("fROwn",L("Ihr Preis CHF","Your price CHF"),r.own||"",{mode:"decimal"})+(won?"":fld("fRWinP",L("Zuschlagspreis CHF","Winning price CHF"),r.win||"",{mode:"decimal"}))
      +fld("fRLow",L("Tiefster Preis CHF","Lowest price CHF"),r.low||"",{mode:"decimal"})+fld("fRN",L("Anzahl Angebote","Number of bids"),r.n||"",{mode:"numeric"})
      +fld("fRRank",L("Ihr Rang beim Preis","Your price rank"),r.rank||"",{mode:"numeric",hint:L("1 = tiefster Preis. Steht im Offertöffnungsprotokoll.","1 = lowest. See the opening minutes.")})};}
  /* the partner office draft (B27): the details from the office profile, confirmed by the office */
  if(F.f==="tpdoc"){const d=docsOf(t).find(x=>x.id===F.w),pa=d&&d.pa;if(!pa)return null;const ppl=r=>((pa.people||[]).find(x=>x.role===r)||{}).n||"";
    const li=(k,v)=>v?`<dt>${k}</dt><dd>${esc(String(v))}</dd>`:"";
    return {title:d.t,save:d.done?L("Schliessen","Close"):L("Angaben stimmen","Details are correct"),
      body:`<div class="f wide"><p class="hint">${L("Entwurf aus dem Büroprofil «Partnerbüros». Bitte prüfen, ob die Angaben für diese Bewerbung stimmen.","Draft from the office profile «Partner offices». Please check that the details are right for this application.")}</p><dl class="kv">${li(L("Büro","Office"),pa.name)}${li(L("Adresse","Address"),[pa.street,[pa.zip,pa.city].filter(Boolean).join(" ")].filter(Boolean).join(", "))}${li(L("Angestellte","Staff"),pa.staff)}${li(L("Projektleitung","Project lead"),ppl("pl"))}${li(L("Fachbauleitung","Specialist site management"),ppl("fbl"))}${li(L("E-Mail","Email"),pa.email)}</dl><button type="button" class="ghost link" data-act="form" data-f="partner" data-id="${pa.id}">${L("Im Büroprofil ändern","Change in the office profile")}</button></div>`};}
  /* a document ticked without a file (B24): only with a short reason, tapped not typed */
  if(F.f==="tdone"){const d=docsOf(t).find(x=>x.id===F.w);return {title:d?d.t:L("Unterlage","Document"),save:L("Als erledigt vermerken","Mark as done"),
    body:`<div class="f wide">${pkLab(L("Warum ohne Dokument?","Why without a document?"))}${pks("fWhy",TDONE_WHY.map(x=>[x[0],L(x[1],x[2])]),"")}</div>`+fld("fWhyT",L("Anderer Grund","Other reason"),"",{wide:true})};}
  /* the paper copy: tapping the step only opens this sheet; it counts as sent once the office confirms (Grundsatz «vorbereitet statt gesendet») */
  if(F.f==="paper"){const pp=t.paper||{};return {title:L("Auf Papier einreichen","Submit on paper"),save:L("Papiereingabe ist versendet","Paper copy is sent"),body:`<div class="f wide"><p>${L("Zusätzlich zur Eingabe online verlangt die Vergabestelle das Angebot auf Papier","In addition to the online submission, the contracting authority wants the bid on paper")}${pp.due?L(", bis "," by ")+fdate(pp.due):""}${pp.how?" ("+esc(pp.how)+")":""}.</p><p class="hint">${L("Erst bestätigen, wenn der Umschlag wirklich unterwegs ist. Ohne Bestätigung bleibt der Schritt offen.","Confirm only once the envelope is really on its way. Without confirmation the step stays open.")}</p></div>`};}
  if(F.f==="crew"){if(!F.lines)F.lines=crewOf(t).map(x=>({...x}));const tm=(((D.office||{}).team)||[]);
    const rows=F.lines.map((x,i)=>`<div class="crewline"><label class="fc"><span>${L("Rolle","Role")}</span><select id="cr${i}">${Object.keys(CREWR).map(k=>`<option value="${k}"${x.role===k?" selected":""}>${esc(L(...CREWR[k]))}</option>`).join("")}<option value="x"${!CREWR[x.role]?" selected":""}>${L("Andere Rolle …","Other role …")}</option></select></label>
      <label class="fc ctx"><span>${L("Bezeichnung der Rolle","Role name")}</span><input id="ct${i}" autocomplete="off" value="${esc(x.t||"")}" placeholder="${L("z. B. Kostenplanung","e.g. cost planning")}"></label>
      <label class="fc"><span>${L("Person","Person")}</span><select id="cm${i}"><option value="">${L("noch offen","not yet")}</option>${tm.map(m=>`<option value="${m.id}"${x.m===m.id?" selected":""}>${esc(m.name)}${memberInfo(m)?" · "+esc(memberInfo(m)):""} · ${esc(otherLoad(t,m.id))}</option>`).join("")}</select></label>
      <label class="fc"><span>${L("Pensum %","Workload %")}</span><input id="cp${i}" inputmode="numeric" autocomplete="off" value="${x.pct||""}"></label>
      <button type="button" class="ib sm" aria-label="${L("Rolle entfernen","Remove role")}" data-act="crew-del" data-c="${i}">${ico("trash")}</button></div>`).join("");
    return {title:L("Team für diese Ausschreibung","Team for this tender"),body:`<div class="f wide">${rows}<button type="button" class="ghost" data-act="crew-add">${L("+ Rolle","+ Role")}</button><span class="hint">${L("Personen kommen aus dem Büroprofil. Die Eignungsprüfung nimmt die zugewiesene Person.","People come from the office profile. The eligibility check uses the assigned person.")}</span></div>`};}
  if(F.f==="tlink"){const fd=docsFor("firm","firm"),cur=(t.link||{})[F.w];
    return {title:L("Aus Büro-Unterlagen","From firm documents"),save:L("Übernehmen","Use"),body:fd.length?`<div class="f wide"><span class="l">${L("Welches Dokument gehört zu dieser Unterlage?","Which document fits?")}</span>${fd.map(d=>{const v=docValid(d);return `<label class="chk"><input type="radio" name="fLk" value="${d.id}"${cur===d.id?" checked":""}> ${esc(d.name)}${v?` <span class="l-${v.c}">· ${v.t}</span>`:""}</label>`;}).join("")}</div>`
      :`<div class="f wide"><p class="hint">${L("Noch keine Büro-Unterlagen. Auf der Startseite unter «Unterlagen des Büros» ablegen.","No firm documents yet. Add them on the start page.")}</p></div>`};}
  return null;
}
function bidSubmit(F,fail){
  if(teamSubmit(F,fail))return true;
  const t=D.tenders.find(x=>x.id===F.id);if(!t||!["tsub","tres","tlink","crew","paper","tdone","tpdoc"].includes(F.f))return false;
  const ck=id=>!!(document.getElementById(id)||{}).checked,n=id=>num(val(id));
  if(F.f==="tsub"){if(!ck("fC1")||!ck("fC2")){fail(L("Bitte beide Punkte prüfen und abhaken.","Please check and tick both points."));return true;}
    if(!val("fSubD")){fail(L("Datum fehlt.","Date missing."),"fSubD");return true;}
    snap();const d=val("fSubD"),tm=val("fSubT"),fm=val("fSubF");
    if(phaseOf(t)===1){t.pq=Object.assign(t.pq||{},{sub:d,subAt:tm,form:fm});t.status="pq";}
    else{t.sub=d;t.subAt=tm;t.subForm=fm;const p=n("fSubP");t.res=Object.assign(t.res||{},p?{own:p}:{});t.status="eingereicht";}
    closeAll();render();toast(t.status==="pq"?L("Teilnahmeantrag als eingereicht gespeichert","Request saved as submitted"):L("Angebot als eingereicht gespeichert","Bid saved as submitted"),0,false,true);return true;}
  if(F.f==="tres"){const w=F.w||"edit";
    if(!val("fRAt")){fail(L("Datum fehlt.","Date missing."),"fRAt");return true;}
    if(w==="sel"){if(!val("fRDue")){fail(L("Eingabefrist fehlt.","Deadline missing."),"fRDue");return true;}
      snap();t.pq=Object.assign(t.pq||{},{sel:true,at:val("fRAt"),due:t.due,qDue:t.qDue});t.due=val("fRDue");t.qDue=val("fRQ")||null;t.status="arbeit";
      closeAll();render();toast(L("Phase 2: Angebot ausarbeiten","Phase 2: prepare the bid"),0,false,true);return true;}
    if(w==="nsel"){snap();t.pq=Object.assign(t.pq||{},{sel:false,at:val("fRAt")});t.status="nichtausg";closeAll();render();toast(L("Gespeichert","Saved"),0,false,true);return true;}
    snap();const won=w==="won"||(w==="edit"&&t.status==="gewonnen"),own=n("fROwn");
    t.res=Object.assign(t.res||{},{at:val("fRAt"),own:own||null,low:n("fRLow")||null,n:n("fRN")||null,rank:n("fRRank")||null,winner:won?((D.firm||{}).name||""):val("fRWin"),win:won?own||null:n("fRWinP")||null});
    if(w!=="edit")t.status=won?"gewonnen":"verloren";
    closeAll();render();toast(w==="edit"?L("Gespeichert","Saved"):tx(TST[t.status]),0,false,true);return true;}
  if(F.f==="tpdoc"){const d=docsOf(t).find(x=>x.id===F.w);if(d&&d.pa&&!d.done){snap();t.done[F.w]="partner:"+d.pa.id;saveData();}closeAll();render();if(d&&d.pa&&!d.done)toast(L("Angaben des Partnerbüros bestätigt","Partner office details confirmed"),0,false,true);return true;}
  if(F.f==="tdone"){const w=val("fWhy"),o=val("fWhyT");if(!w&&!o)return fail(L("Grund antippen.","Tap a reason."));
    snap();t.done[F.w]=o||L(...TDONE_WHY.find(x=>x[0]===w).slice(1));saveData();closeAll();render();return true;}
  if(F.f==="paper"){snap();t.paper=Object.assign(t.paper||{},{done:iso(TODAY)});saveData();closeAll();render();toast(L("Papiereingabe als versendet vermerkt","Paper copy marked as sent"),0,false,true);return true;}
  if(F.f==="crew"){readCrew();t.crew=F.lines.filter(x=>CREWR[x.role]||(x.t||"").trim()).map(x=>({role:x.role,t:CREWR[x.role]?undefined:x.t.trim(),m:x.m||null,pct:x.pct||null}));closeAll();render();toast(L("Team gespeichert","Team saved"));return true;}
  if(F.f==="tlink"){const r=document.querySelector('input[name="fLk"]:checked');if(!r){fail(L("Bitte ein Dokument wählen.","Please pick a document."));return true;}
    t.link=t.link||{};t.link[F.w]=r.value;closeAll();render();toast(L("Übernommen","Linked"));return true;}
  return false;
}
function readCrew(){const F=S.form;if(!F||!F.lines)return;const v=(id,d)=>{const e=document.getElementById(id);return e?e.value:d;};
  F.lines=F.lines.map((x,i)=>{const r=v("cr"+i,CREWR[x.role]?x.role:"x"),o={role:r,m:v("cm"+i,x.m)||null,pct:parseInt(v("cp"+i,x.pct),10)||null};if(r==="x")o.t=v("ct"+i,x.t||"");return o;});}
/* mail to the contracting authority asking for the opening minutes */
function protMail(t){const F=D.firm||{},s=L("Einsicht Offertöffnungsprotokoll: ","Opening minutes: ")+tx(t.title);
  const b=L("Guten Tag\n\nWir haben für das Verfahren «"+tx(t.title)+"» am "+fdate(t.sub||iso(TODAY))+" ein Angebot eingereicht. Gestützt auf Art. 37 BöB / IVöB bitten wir um Einsicht in das Offertöffnungsprotokoll, gerne als PDF per E-Mail.\n\nBesten Dank und freundliche Grüsse\n"+(F.name||""),
    "Hello\n\nWe submitted a bid for «"+tx(t.title)+"». Under Art. 37 we kindly ask for the opening minutes, as a PDF by e-mail.\n\nKind regards\n"+(F.name||""));
  return "mailto:"+realMail(t.mail)+"?subject="+encodeURIComponent(s)+"&body="+encodeURIComponent(b);}

/* example data: a bid waiting for the decision, one lost with figures, one won, a selective procedure in phase 2, and bid documents from the firm folder */
function seedCrews(){const tm=((D.office||{}).team)||[],id=n=>(tm[n]||{}).id||null;
  const C={t2:[["pl",0,40],["stv",2,30],["bl",1,null]],t6:[["pl",0,60],["stv",2,40],["bl",1,50]],t1:[["pl",0,null],["stv",null,null],["bl",null,null]],t5:[["pl",0,60],["stv",2,null],["bl",1,null]]};
  (D.tenders||[]).forEach(t=>{if(!t.crew&&C[t.id])t.crew=C[t.id].map(([role,n,pct])=>({role,m:n==null?null:id(n),pct}));});}
async function seedBids(){
  const ad=n=>addDays(iso(TODAY),n),T=D.tenders,F=(D.firm||{}).name||"Beispiel Architekten GmbH";
  const pdf=async(ref,name,lines,date,flag)=>{const b=samplePdf(lines.concat(["","Beispieldokument, fiktive Daten."]));const id=newId("f");await FDB.put(id,b);DOCS().push(Object.assign({id,scope:"tender",ref,name,type:"application/pdf",size:b.size,date},flag));};
  const base={phases:"31 bis 53",reqs:[{k:"refs",n:1,since:2016,minCost:1,pub:true,types:null},{k:"team",tag:"pl"},{k:"disc",need:["291"]}],docs:[{id:"d1",auto:"refs"},{id:"d2",auto:"team"},{id:"d3",auto:"self"}],done:{d3:true},src:{url:"https://www.simap.ch",id:L("Beispiel","Example")}};
  if(!T.some(t=>t.id==="t7")){T.push(Object.assign({},base,{id:"t7",title:{de:"Erweiterung Feuerwehrgebäude",en:"Fire station extension"},client:"Gemeinde Thalwil",proc:"offen",cost:2.6,sig:"qes",qDue:ad(-92),due:ad(-70),sub:ad(-71),subAt:"16:10",subForm:"simap",status:"verloren",
      res:{at:ad(-12),winner:"Atelier Brändli Architekten AG",win:286400,own:311900,low:279800,n:7,rank:3},zk:[{typ:"preis",t:L(...ZKT.preis),w:40,me:"m"},{typ:"analyse",t:L(...ZKT.analyse),w:35,me:"m"},{typ:"ref",t:L(...ZKT.ref),w:25,me:"s"}]}));
    await pdf("t7","Angebot Feuerwehrgebäude komplett.pdf",["Angebot","Erweiterung Feuerwehrgebaeude",F,"Honorar CHF 311'900 inkl. MWST"],ad(-71),{submitted:true});
    await pdf("t7","Eingangsbestätigung simap.pdf",["Eingangsbestaetigung","Eingegangen "+fdate(ad(-71))+", 16:10 Uhr"],ad(-71),{submitted:true});
    await pdf("t7","Offertöffnungsprotokoll.pdf",["Offertoeffnungsprotokoll","Erweiterung Feuerwehrgebaeude, Gemeinde Thalwil","7 Angebote, Gesamtpreise inkl. MWST:","1. CHF 279'800  2. CHF 286'400  3. CHF 311'900 ("+F+")","4. CHF 318'000  5. CHF 325'700  6. CHF 341'200  7. CHF 362'900"],ad(-60),{prot:true});}
  if(!T.some(t=>t.id==="t8")){T.push(Object.assign({},base,{id:"t8",title:{de:"Sanierung Werkhof",en:"Depot refurbishment"},client:"Gemeinde Horgen",proc:"einl",cost:1.4,sig:"papier",qDue:ad(-150),due:ad(-130),sub:ad(-131),subAt:"11:45",subForm:"post",status:"gewonnen",
      res:{at:ad(-95),winner:F,win:184300,own:184300,low:176900,n:5,rank:2}}));
    await pdf("t8","Angebot Werkhof (Scan).pdf",["Angebot","Sanierung Werkhof",F],ad(-131),{submitted:true});}
  if(!T.some(t=>t.id==="t6")){T.push(Object.assign({},base,{id:"t6",title:{de:"Neubau Alterszentrum",en:"New retirement centre"},client:"Stadt Adliswil",proc:"sel",cost:18.5,qDue:ad(2),due:ad(6),status:"arbeit",sig:"qes",
      pq:{sub:ad(-40),subAt:"10:05",form:"simap",sel:true,at:ad(-9),due:ad(-38),qDue:ad(-50),max:5},
      reqs:[{k:"refs",n:2,since:2014,minCost:2.5,pub:true,types:null},{k:"team",tag:"pl"},{k:"disc",need:["291"]}],
      docs:[{id:"d1",auto:"refs"},{id:"d2",auto:"team"},{id:"d3",auto:"self"},{id:"d8",de:"Handelsregisterauszug",en:"Commercial register extract"},{id:"d11",de:"Nachweis Berufshaftpflichtversicherung",en:"Professional liability insurance"},{id:"d6",de:"Honorarofferte (Honorarparameter SIA 102)",en:"Fee offer (SIA 102 parameters)"}],done:{d3:true},
      gek:[{typ:"ref",t:L(...ZKT.ref),w:50,me:"s"},{typ:"team",t:L(...ZKT.team),w:30,me:"s"},{typ:"analyse",t:L("Auftragsverständnis (1 A4)","Understanding of the task (1 A4)"),w:20,me:"m"}],
      zk:[{typ:"preis",t:L(...ZKT.preis),w:30,me:"m"},{typ:"analyse",t:L(...ZKT.analyse),w:40,me:""},{typ:"team",t:L(...ZKT.team),w:30,me:"s"}]}));
    await pdf("t6","Teilnahmeantrag Alterszentrum.pdf",["Teilnahmeantrag","Neubau Alterszentrum",F],ad(-40),{submitted:true,phase:1});}
  /* t2 is a selective procedure still in phase 1: weighted qualification criteria and documents from the firm folder */
  const t2=T.find(t=>t.id==="t2");if(t2){t2.pq=t2.pq||{max:5};if(!t2.gek)t2.gek=[{typ:"ref",t:L(...ZKT.ref),w:50,me:"s"},{typ:"team",t:L(...ZKT.team),w:30,me:"m"},{typ:"analyse",t:L("Auftragsverständnis (1 A4)","Understanding of the task (1 A4)"),w:20,me:"w"}];
    [["d8","Handelsregisterauszug","Commercial register extract"],["d11","Nachweis Berufshaftpflichtversicherung","Professional liability insurance"],["d10","Betreibungsregisterauszug (max. 3 Monate alt)","Debt enforcement extract (max. 3 months)"]].forEach(([id,de,en])=>{if(!t2.docs.some(d=>d.id===id))t2.docs.push({id,de,en});});}
  /* t5 waits for the award: its files were the submission */
  seedCrews();
  const t5=T.find(t=>t.id==="t5");if(t5){t5.subAt=t5.subAt||"14:32";t5.subForm=t5.subForm||"simap";t5.res=t5.res||{own:399437.22};DOCS().forEach(d=>{if(d.scope==="tender"&&d.ref==="t5"&&!d.dossier)d.submitted=true;});}
  if(!docsFor("firm","firm").some(d=>/betreibung/i.test(d.name))){const b=samplePdf(["Betreibungsregisterauszug",F,"Keine Betreibungen","","Beispieldokument, fiktive Daten."]);const id=newId("f");await FDB.put(id,b);
    DOCS().push({id,scope:"firm",ref:"firm",name:"Betreibungsregisterauszug.pdf",type:"application/pdf",size:b.size,date:ad(-80),until:ad(10)});}
  saveData();
}

/* ---------- partner offices, references per field, the form of the contracting authority ---------- */
/* the disciplines of a tender that the own office does not cover: each needs a partner office */
const partnerNeeds=t=>{const r=(t.reqs||[]).find(x=>x.k==="disc");return r?r.need.filter(d=>!(D.office.disc||[]).includes(d)):[];};
const partnersFor=d=>((D.office||{}).partners||[]).filter(p=>(p.disc||[]).includes(d));
const partnerAdr=p=>[p.street,[p.zip,p.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
const PROLE={pl:["Projektleitung","Project lead"],fbl:["Fachbauleitung","Specialist site management"]};
function teamFormDef(F){
  if(F.f==="partner"){const p=((D.office||{}).partners||[]).find(x=>x.id===F.id)||{},w=String(F.w||""),pre=p.disc||(w.split("|")[1]?[w.split("|")[1]]:[]);
    const ppl=r=>((p.people||[]).find(x=>x.role===r)||{}).n||"";
    return {title:F.id?L("Partnerbüro bearbeiten","Edit partner office"):L("Neues Partnerbüro","New partner office"),body:
      fld("fPName",L("Name des Büros","Office name"),p.name||"",{wide:true,req:true,ph:L("z. B. Brunner Bauingenieure AG","e.g. Brunner Engineers Ltd")})
      +`<div class="f wide">${pkLab(L("Fachbereich","Discipline"))}${pks("fPDisc",Object.keys(DISC).filter(d=>d!=="291").map(d=>[d,"BKP "+d,tx(DISC[d])]),pre,{multi:true})}</div>`
      +fld("fPStreet",L("Strasse","Street"),p.street||"",{wide:true})+fld("fPZip",L("PLZ","Postcode"),p.zip||"",{mode:"numeric"})+fld("fPCity",L("Ort","Town"),p.city||"")
      +fld("fPStaff",L("Anzahl Angestellte","Number of employees"),p.staff||"",{mode:"numeric",hint:L("Steht im Teilnahmeformular bei der Bürogrösse.","Goes into the participation form.")})
      +fld("fPPl",L("Projektleitung","Project lead"),ppl("pl"),{ph:L("Vor- und Nachname","First and last name")})+fld("fPFbl",L("Fachbauleitung","Specialist site management"),ppl("fbl"),{ph:L("Vor- und Nachname","First and last name")})
      +more(L("Weitere Angaben: E-Mail, Telefon","More: email, phone"),fld("fPMail",L("E-Mail","Email"),p.email||"",{type:"email",wide:true})+fld("fPTel",L("Telefon","Phone"),p.phone||"",{wide:true})),del:!!F.id};}
  if(F.f==="tpart"){const t=T(F.id);if(!t)return null;const need=partnerNeeds(t),cur=t.partners||{};
    return {title:L("Partnerbüros für diese Bewerbung","Partner offices for this bid"),body:need.map(d=>{const ps=partnersFor(d);
      return `<div class="f wide"><label for="fTP${d}">${esc(discName(d))}</label><select id="fTP${d}"><option value="">${L("noch offen","not yet")}</option>${ps.map(p=>`<option value="${p.id}"${cur[d]===p.id?" selected":""}>${esc(p.name)}${p.city?" · "+esc(p.city):""}</option>`).join("")}</select>${ps.length?"":`<span class="hint">${L("Noch kein Partnerbüro für diesen Fachbereich.","No partner office for this discipline yet.")}</span>`}<button type="button" class="ghost link" data-act="form" data-f="partner" data-w="${t.id}|${d}">${L("＋ Partnerbüro erfassen","＋ Add partner office")}</button></div>`;}).join("")
      ||`<p class="hint wide">${L("Ihr Büro deckt alle verlangten Fachbereiche selbst ab.","Your office covers all required disciplines.")}</p>`};}
  if(F.f==="trefnote"){const t=T(F.id),r=(D.office.refs||[]).find(x=>x.id===F.w);if(!t||!r)return null;
    return {title:L("Bezug zur Aufgabe","Relation to the task"),body:fctx(esc(tx(r)))+`<div class="f wide"><label for="fRN">${L("Weshalb ist das Referenzprojekt vergleichbar?","Why is the reference comparable?")}</label><textarea id="fRN" rows="5" maxlength="600" placeholder="${L("z. B. Instandsetzung einer Schulanlage im Betrieb, in Etappen, mit Provisorien","e.g. refurbishment of a school in operation, in stages")}">${esc((t.refNotes||{})[r.id]||"")}</textarea><span class="hint">${L("Kurz, höchstens 5 Zeilen. Steht so im Teilnahmeformular.","Short, at most 5 lines. Goes into the participation form.")}</span></div>`};}
  return null;}
function teamSubmit(F,fail){
  if(F.f==="partner"){const name=val("fPName").trim();if(!name){fail(L("Name fehlt.","Name missing."),"fPName");return true;}
    const O=D.office;O.partners=O.partners||[];const disc=val("fPDisc").split(",").filter(Boolean);if(!disc.length){fail(L("Bitte den Fachbereich antippen.","Please tap the discipline."));return true;}
    const people=[["pl",val("fPPl").trim()],["fbl",val("fPFbl").trim()]].filter(x=>x[1]).map(([role,n])=>({role,n}));
    const rec={name,disc,street:val("fPStreet").trim(),zip:val("fPZip").trim(),city:val("fPCity").trim(),staff:parseInt(val("fPStaff"),10)||null,email:val("fPMail").trim(),phone:val("fPTel").trim(),people};
    let p=O.partners.find(x=>x.id===F.id);if(p)Object.assign(p,rec);else{p=Object.assign({id:newId("pa")},rec);O.partners.push(p);}
    const [tid,d]=String(F.w||"").split("|"),t=tid&&T(tid);
    if(t&&d&&disc.includes(d)){t.partners=Object.assign({},t.partners,{[d]:p.id});closeAll();render();toast(L("Partnerbüro gespeichert und gewählt","Partner office saved and chosen"));return true;}
    backTo();render();toast(L("Partnerbüro gespeichert","Partner office saved"));return true;}
  if(F.f==="tpart"){const t=T(F.id);if(!t)return false;const tp=Object.assign({},t.partners);partnerNeeds(t).forEach(d=>{const v=val("fTP"+d);if(v)tp[d]=v;else delete tp[d];});
    t.partners=tp;closeAll();render();toast(L("Partnerbüros gespeichert","Partner offices saved"));return true;}
  if(F.f==="trefnote"){const t=T(F.id);if(!t)return false;t.refNotes=Object.assign({},t.refNotes,{[F.w]:val("fRN").trim()});if(!t.refNotes[F.w])delete t.refNotes[F.w];closeAll();render();toast(L("Gespeichert","Saved"));return true;}
  return false;}
/* the references this bid uses, per field, in the order of the requirements */
function bidRefs(t){const ev=fitOf(t).ev.filter(e=>e.k==="refs");return ev.map(e=>({area:e.area||"arch",refs:OWN_AREAS.includes(e.area||"arch")||((t.partners||{})[e.area]&&partnerById(t.partners[e.area]))?(e.refs||[]):[]}));}
/* the section «Partnerbüros»: one row per discipline the own office does not cover */
function partnerBlock(t,c){const need=partnerNeeds(t);if(!need.length)return "";const tp=t.partners||{},open=need.filter(d=>!tp[d]||!partnerById(tp[d]));
  const rows=need.map(d=>{const p=tp[d]&&partnerById(tp[d]);const pl=p&&(p.people||[]).map(x=>x.n).filter(Boolean).join(", ");
    return `<button type="button" class="row" data-act="t-part" data-id="${t.id}">${dot(p?"ok":"warn")}<span class="rt">${esc(discName(d))}</span><span class="rm">${p?esc([p.name,p.staff?p.staff+" "+L("Angestellte","employees"):"",pl].filter(Boolean).join(" · ")):L("Partnerbüro wählen","Choose a partner office")}</span><span class="ra"></span><span class="rl${p?"":" l-warn"}">${p?"":L("offen","open")}</span></button>`;}).join("");
  const head=`<div class="sh"><h2>${L("Partnerbüros","Partner offices")}</h2><span class="cnt">${need.length-open.length}/${need.length}</span>${tSum(open.length?open.length+" "+L("offen","open"):L("vollständig","complete"),open.length?"warn":"ok")}${c?"":`<span class="right">${ib("edit",L("Partnerbüros wählen","Choose partner offices"),`data-act="t-part" data-id="${t.id}"`)}</span>`}</div>`;
  return tSec("part",!!c||!open.length,"",head,`<div class="rows">${rows}</div>`);}
/* «Bezug zur Aufgabe» for each reference used: the form asks for it per reference */
function refNoteRows(t,c){const seen=new Set(),rows=[];bidRefs(t).forEach(g=>g.refs.forEach(r=>{if(seen.has(r.id))return;seen.add(r.id);const n=(t.refNotes||{})[r.id];
  rows.push(`<button type="button" class="row" data-act="t-refnote" data-id="${t.id}" data-r="${r.id}"${c?" disabled":""}>${dot(n?"ok":"n")}<span class="rt">${esc(tx(r))}</span><span class="rm">${n?esc(n.slice(0,90))+(n.length>90?"…":""):L("Bezug zur Aufgabe ergänzen","Add the relation to the task")}</span><span class="ra"></span><span class="rl">${esc(tx(AREA[g.area]||{de:""}))}</span></button>`);}));
  return rows.length?`<div class="subh2">${L("Referenzen für diese Bewerbung","References for this bid")}</div><div class="rows">${rows.join("")}</div>`:"";}

/* the participation form of the contracting authority (Word): arkitecton fills in what it knows and keeps the original untouched */
const isFormDoc=d=>/\.docx$/i.test(d.name||"")&&/(teilnahme|formular|anmeld|bewerbung|angebotsformular|selbstdeklaration)/i.test(d.name||"");
function formDocOf(t){const d=docsFor("tender",t.id).find(x=>isFormDoc(x)&&!x.filledFrom);if(!d)return null;const out=t.formOut&&DOCS().find(x=>x.id===t.formOut.doc);
  return {doc:d,out:out||null,filled:out?fdate(t.formOut.date)+" · "+t.formOut.n+" "+L("Felder","fields"):""};}
async function libZip(){if(window.JSZip)return window.JSZip;await loadScript("vendor/jszip.min.js");return window.JSZip;}
async function fillTenderForm(tid){const t=T(tid);if(!t)return;const f=formDocOf(t);if(!f){toast(L("Zuerst das Teilnahmeformular aus dem Dossier ablegen (Word).","First add the participation form from the dossier (Word)."));return;}
  try{const Z=await libZip(),blob=await FDB.get(f.doc.id);if(!blob)throw new Error("file");const zip=await Z.loadAsync(await blob.arrayBuffer());
    const xml=await zip.file("word/document.xml").async("string"),r=fillFormXml(xml,t);zip.file("word/document.xml",r.xml);
    const out=await zip.generateAsync({type:"blob",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
    snap();if(t.formOut&&t.formOut.doc){const old=DOCS().find(x=>x.id===t.formOut.doc);if(old){await FDB.del(old.id).catch(()=>{});DOCS().splice(DOCS().indexOf(old),1);}}
    const id=newId("f"),name=f.doc.name.replace(/\.docx$/i,"")+" ausgefüllt.docx";await FDB.put(id,out);
    DOCS().push({id,scope:"tender",ref:t.id,name,type:out.type,size:out.size,date:iso(TODAY),filledFrom:f.doc.id});
    t.formOut={doc:id,date:iso(TODAY),n:r.n,open:r.open,notes:r.notes};saveData();render();saveBlob(name,out);
    toast(L(`${r.n} Felder ausgefüllt. Bitte prüfen, die Ja/Nein-Fragen beantworten und unterschreiben.`,`${r.n} fields filled in. Please check, answer the yes/no questions and sign.`)+(r.notes.length?" "+r.notes[0]+(r.notes.length>1?L(` Und ${r.notes.length-1} weitere Hinweise.`,` And ${r.notes.length-1} more notes.`):""):""),0,false,true);
  }catch(e){console.warn("fill",e);toast(L("Das Formular konnte nicht gelesen werden. Ist es eine Word-Datei (.docx)?","The form could not be read. Is it a Word file (.docx)?"));}}
/* legal form from the company name, also the Italian and French abbreviations (Sagl, Sàrl, SA) */
const legalKind=name=>{const n=String(name||"");return /\b(AG|SA)\b/.test(n)?"ag":/\b(GmbH|Sagl|Sàrl|Sarl)\b/i.test(n)?"gmbh":"";};
const LEGAL={ag:{de:"Aktiengesellschaft",en:"Company limited by shares"},gmbh:{de:"Gesellschaft mit beschränkter Haftung",en:"Limited liability company"}};
/* simple contradictions in the office data, without AI: UID against VAT number, number of staff against the team */
function firmChecks(F,team){F=F||{};team=team||[];const n=[],dig=s=>String(s||"").replace(/\D/g,"");
  if(dig(F.uid)&&dig(F.vatNo)&&dig(F.uid)!==dig(F.vatNo))n.push(L(`UID (${F.uid}) und MWST-Nummer (${F.vatNo}) stimmen nicht überein. Bitte prüfen.`,`UID (${F.uid}) and VAT number (${F.vatNo}) do not match. Please check.`));
  const app=team.filter(m=>m.role==="lernend").length,staff=team.length-app;
  if(F.staff!=null&&F.staff!==""&&team.length&&+F.staff!==staff)n.push(L(`Anzahl Mitarbeitende im Büroprofil (${F.staff}) passt nicht zum Team (${staff} Personen ohne Lernende). Bitte prüfen.`,`Number of staff in the office profile (${F.staff}) does not match the team (${staff} people without apprentices). Please check.`));
  if(F.apprentices!=null&&F.apprentices!==""&&team.length&&+F.apprentices!==app)n.push(L(`Anzahl Lernende im Büroprofil (${F.apprentices}) passt nicht zum Team (${app}). Bitte prüfen.`,`Number of apprentices in the office profile (${F.apprentices}) does not match the team (${app}). Please check.`));
  return n;}
/* an e-mail address that is missing, or held back on purpose (the example addresses .example never go into a form) */
const mailWhy=x=>String(x||"").trim()&&!realMail(x)?L("E-Mail: Beispieladresse, nicht ins Formular übernommen","e-mail: example address, not put into the form"):L("E-Mail fehlt","e-mail missing");
const STAFF_NOTE=()=>L("Anzahl Mitarbeitende aus der Teamgrösse abgeleitet, bitte prüfen.","Number of staff derived from the team size, please check.");
/* text a reader of the printed form does not see: hidden formatting, white text on a white background, very small text (2 pt or less).
   Only reports it; whether it is an instruction is for the office to judge. Direct formatting only (not character styles). */
function formHiddenText(doc){const W="http://schemas.openxmlformats.org/wordprocessingml/2006/main",q=(el,n)=>Array.from(el.getElementsByTagNameNS(W,n));
  const kid=(el,n)=>el&&Array.from(el.children).find(c=>c.localName===n),on=x=>!!x&&!/^(0|false|off)$/i.test(x.getAttributeNS(W,"val")||"");
  const white=v=>/^(ffffff|white)$/i.test(v||""),bgOf=el=>{const pr=kid(el,el.localName==="tc"?"tcPr":"pPr"),sh=kid(pr,"shd"),f=sh&&sh.getAttributeNS(W,"fill");return f&&!/^(auto|ffffff)$/i.test(f)?f:"";};
  const up=(el,n)=>{for(let x=el.parentNode;x&&x.nodeType===1;x=x.parentNode)if(x.localName===n)return x;return null;};
  const found=[];
  q(doc,"r").forEach(r=>{const tt=q(r,"t").map(x=>x.textContent).join("");if(!tt.trim())return;const pr=kid(r,"rPr");if(!pr)return;
    let why="";
    if(on(kid(pr,"vanish"))||on(kid(pr,"specVanish"))||on(kid(pr,"webHidden")))why="hidden";
    else{const c=kid(pr,"color"),sz=kid(pr,"sz"),hl=kid(pr,"highlight"),sh=kid(pr,"shd");
      const runBg=(hl&&!/^none$/i.test(hl.getAttributeNS(W,"val")||""))||(sh&&!/^(auto|ffffff)$/i.test(sh.getAttributeNS(W,"fill")||"auto"));
      if(c&&white(c.getAttributeNS(W,"val"))&&!runBg&&!bgOf(up(r,"p")||r)&&!(up(r,"tc")&&bgOf(up(r,"tc"))))why="white";
      else if(sz&&+sz.getAttributeNS(W,"val")>0&&+sz.getAttributeNS(W,"val")<=4)why="tiny";}
    if(!why)return;const p=up(r,"p"),last=found[found.length-1];
    if(last&&last.p===p&&last.why===why)last.text+=tt;else found.push({p,why,text:tt});});
  /* the same text in several places is one note with the number of places */
  const out=[];found.forEach(({why,text})=>{text=text.replace(/\s+/g," ").trim();const o=out.find(x=>x.why===why&&x.text===text);if(o)o.n++;else out.push({why,text,n:1});});return out;}
const HIDDEN_WHY={hidden:{de:"ausgeblendet",en:"hidden formatting"},white:{de:"weisse Schrift",en:"white text"},tiny:{de:"sehr kleine Schrift",en:"very small text"}};
const hiddenNote=h=>L("Formular enthält versteckten Text, bitte prüfen: «","The form contains hidden text, please check: «")+(h.text.length>120?h.text.slice(0,117)+"…":h.text)+"» ("+tx(HIDDEN_WHY[h.why])+(h.n>1?L(`, ${h.n} Stellen`,`, ${h.n} places`):"")+").";
/* fills legacy Word form fields (FORMTEXT) by the label in front of them; only empty fields, nothing else changes.
   Returns the filled XML, the number of fields filled, what is still to be done by hand (open: labels, openAt: position of the field
   among all form fields of the document) and notes (hidden text, contradictions in the office data). */
function fillFormXml(xml,t){const W="http://schemas.openxmlformats.org/wordprocessingml/2006/main",doc=new DOMParser().parseFromString(xml,"application/xml");
  const q=(el,n)=>Array.from(el.getElementsByTagNameNS(W,n)),txt=el=>q(el,"t").map(x=>x.textContent).join("");
  /* every form field has a position: its number among all field starts of the document (openAt) */
  const ordOf=new Map();q(doc,"fldChar").filter(x=>x.getAttributeNS(W,"fldCharType")==="begin").forEach((x,i)=>ordOf.set(x,i));
  /* the form fields of a cell, in order, each with the text nodes of its shown value */
  const fieldsOf=el=>{const out=[];let cur=null,state=0;q(el,"r").forEach(r=>{const fc=q(r,"fldChar")[0];
      if(fc){const ty=fc.getAttributeNS(W,"fldCharType");if(ty==="begin"){const ti=q(fc,"textInput")[0];cur=ti?{run:r,ord:ordOf.get(fc),res:[],sep:null,def:((q(ti,"default")[0]||{}).getAttributeNS?q(ti,"default")[0].getAttributeNS(W,"val"):"")||""}:null;state=1;}
        else if(ty==="separate"){if(cur)cur.sep=r;state=2;}else if(ty==="end"){if(cur)out.push(cur);cur=null;state=0;}return;}
      if(state===2&&cur)q(r,"t").forEach(x=>cur.res.push(x));});return out;};
  const labelOf=el=>{let s="",state=0;q(el,"r").forEach(r=>{const fc=q(r,"fldChar")[0];if(fc){const ty=fc.getAttributeNS(W,"fldCharType");state=ty==="begin"?1:ty==="separate"?2:0;return;}if(state===0)q(r,"t").forEach(x=>s+=x.textContent);});return s.replace(/\s+/g," ").trim();};
  let n=0;const open=[],openAt=[],notes=[];
  const filled=f=>{const cur=f.res.map(x=>x.textContent).join("").trim();return !!cur&&cur!==f.def.trim();};
  /* still by hand: the label for the list, the field for its position */
  const miss=(label,f)=>{open.push(label);if(f&&f.ord!=null)openAt.push(f.ord);};
  /* fill if known; if the field stays empty, it is still to be done by hand */
  const need=(f,v,label)=>{if(!f)return;set(f,v);if(!filled(f))miss(label,f);};
  /* the number of staff comes from the team when the office profile has none: say so once */
  const staffFromTeam=()=>{if(F.staff==null||F.staff==="")notes.push(STAFF_NOTE());};
  const set=(f,v)=>{if(!f||v==null||v==="")return;if(filled(f))return;
    if(f.res.length){f.res[0].textContent=String(v);f.res[0].setAttribute("xml:space","preserve");f.res.slice(1).forEach(x=>x.textContent="");}
    else if(f.sep){const r=doc.createElementNS(W,"w:r"),tt=doc.createElementNS(W,"w:t");tt.setAttribute("xml:space","preserve");tt.textContent=String(v);r.appendChild(tt);f.sep.parentNode.insertBefore(r,f.sep.nextSibling);}
    n++;};
  const F=D.firm||{},O=D.office||{},crew=crewOf(t),me=(O.team||[])[0]||{},adr=x=>[x.name,x.street,[x.zip,x.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const AREAX=[["gp",/generalplan/i],["bm",/baumanagement|bauleitung/i],["arch",/architektur/i],["292",/bauingenieur/i],["293",/elektro/i],["294",/heizung|lüftung|klima|hlk/i],["295",/sanit/i],["296",/geometer|vermess/i]];
  const areaOf=s=>{const m=AREAX.find(([,re])=>re.test(s));return m?m[0]:null;};
  const officeOf=a=>OWN_AREAS.includes(a)?{name:F.name,street:F.street,zip:F.zip,city:F.city,staff:(O.team||[]).length||null}:partnerById((t.partners||{})[a]);
  const crewName_=role=>{const c=crew.find(x=>x.role===role&&x.m),m=c&&(O.team||[]).find(x=>x.id===c.m);return m?m.name:"";};
  const refsBy={};bidRefs(t).forEach(g=>{refsBy[g.area]=(refsBy[g.area]||[]).concat(g.refs);});
  const chf=v=>v?"Fr. "+nf0.format(Math.round(v*1e6)):"";
  let sec=null,ref=null,refArea=null,refRow=0,inSelf=false;
  q(doc,"tbl").forEach(tb=>{q(tb,"tr").filter(tr=>tr.parentNode===tb).forEach(tr=>{const cells=q(tr,"tc").filter(tc=>tc.parentNode===tr),lab=cells.length?labelOf(cells[0]):"",fs=fieldsOf(tr),low=lab.toLowerCase();
    if(!fs.length&&cells.length&&lab&&areaOf(lab)&&lab.length<60){sec=areaOf(lab);return;}
    const rm=lab.match(/^Referenzprojekt\s+(.+?)\s+(\d+)/i);
    if(rm){refArea=areaOf(rm[1]);const list=refArea&&refsBy[refArea]||[];ref=list[+rm[2]-1]||null;refRow=0;if(!ref&&refArea)miss(lab,fs[fs.length-1]);
      const by=ref&&ref.by?partnerById(ref.by):null;if(ref)set(fs[fs.length-1],by?by.name:F.name);return;}
    if(/^uid/i.test(lab))inSelf=true;
    /* the team: office and size per field */
    if(fs.length>=2&&/name büro/i.test(fs[0].def)){const a=areaOf(lab),o=a&&officeOf(a);if(o){need(fs[0],adr(o),lab);need(fs[1],o.staff||"",lab+": "+L("Anzahl Angestellte","number of staff"));if(OWN_AREAS.includes(a)&&fs[1]&&filled(fs[1]))staffFromTeam();}else if(a)miss(lab,fs[0]);return;}
    /* the people per field */
    if(fs.length>=1&&/vor-\/nachname/i.test(fs[0].def)&&/(leiter|gesamtleit)/i.test(low)&&!ref){
      const own=OWN_AREAS.includes(sec||"");let nm="",off="";
      if(/gesamtleit/i.test(low)){nm=crewName_("gl")||crewName_("pl");off=F.name;}
      else if(own){nm=/bauleit/i.test(low)?crewName_("bl"):crewName_("pl");off=F.name;}
      else{const p=officeOf(sec);if(p){nm=((p.people||[]).find(x=>x.role===(/fachbau/i.test(low)?"fbl":"pl"))||{}).n||"";off=p.name;}}
      if(nm){set(fs[0],nm);set(fs[1],off);}else miss((sec?tx(AREA[sec]||{de:sec})+": ":"")+lab,fs[0]);return;}
    /* a reference block */
    if(ref&&!inSelf){refRow++;const ct=ref.contact||{};
      if(/bezeichnung/i.test(low))set(fs[0],tx(ref));
      else if(/bautyp/i.test(low)){const nm=tx(ref),k=ref.kind||(/neubau/i.test(nm)?"Neubau":/erweiterung/i.test(nm)?L("Erweiterung","Extension"):/umbau/i.test(nm)?"Umbau":/(instandsetzung|sanierung|renovation)/i.test(nm)?"Instandsetzung":"");set(fs[0],[k,ref.type&&RTYPE[ref.type]?tx(RTYPE[ref.type]):""].filter(Boolean).join(", "));}
      else if(/bauzeit/i.test(low))set(fs[0],ref.start?ref.start+L(" bis "," to ")+(ref.running?L("heute","today"):ref.year):ref.running?L("seit ","since ")+ref.year:String(ref.year||""));
      else if(/(bausumme|installationssumme)/i.test(low))set(fs[0],chf(ref.cost));
      else if(/auftraggeber|bauherrschaft/i.test(low)&&!/auskunft/i.test(low))set(fs[0],ref.client||"");
      else if(/auskunft/i.test(low)){set(fs[0],ct.n);set(fs[1],ct.tel);if(!ct.n)miss(tx(ref)+": "+L("Auskunftsperson","contact"),fs[0]);}
      else if(!lab&&fs.length===2&&/funktion/i.test(fs[0].def)){set(fs[0],ct.fn);set(fs[1],ct.mail);}
      else if(/projektphasen|phasen/i.test(low))set(fs[0],ref.phases?L("Teilphasen ","Phases ")+ref.phases:"");
      else if(/bearbeitungsstand/i.test(low))set(fs[0],ref.stand||(ref.running?L("in Ausführung","under construction"):L("abgeschlossen ","completed ")+ref.year));
      else if(/bezug zur aufgabe/i.test(low)){const nt=(t.refNotes||{})[ref.id];set(fs[0],nt);if(!nt)miss(tx(ref)+": "+L("Bezug zur Aufgabe","relation to the task"),fs[0]);}
      return;}
    /* the company and the self-declaration */
    const lb=lab.replace(/:$/,"");
    if(/uid/i.test(low))need(fs[0],(F.uid||String(F.vatNo||"").replace(/\s*MWST$/i,"").trim()),lb);
    else if(/firmenbezeichnung/i.test(low))need(fs[0],F.name,lb);
    else if(/^strasse/i.test(low))need(fs[0],F.street,lb);
    else if(/^plz/i.test(low))need(fs[0],[F.zip,F.city].filter(Boolean).join(" "),lb);
    /* phone and e-mail in one field: what is known goes in, what is missing or held back is still by hand, with the honest reason */
    else if(/telefonnr.*e-mail/i.test(low)){const ph=F.phone,em=realMail(F.email);set(fs[0],[ph,em].filter(Boolean).join(" · "));
      const why=[!ph?L("Telefonnummer fehlt","phone number missing"):"",em?"":mailWhy(F.email)].filter(Boolean);
      if(fs[0]&&(why.length||!filled(fs[0])))miss(lb+(why.length?" ("+why.join(", ")+")":""),fs[0]);}
    else if(/kontaktperson/i.test(low))need(fs[0],me.name,lb);
    else if(!lab&&fs.length===2&&/telefon/i.test(fs[0].def)){need(fs[0],me.phone||F.phone,L("Kontaktperson: Telefon","Contact person: phone"));const em=realMail(me.email)||realMail(F.email);set(fs[1],em);if(fs[1]&&!filled(fs[1]))miss(L("Kontaktperson","Contact person")+" ("+mailWhy(me.email||F.email)+")",fs[1]);}
    else if(/^rechtsform/i.test(low)){const k=legalKind(F.name);need(fs[0],k?tx(LEGAL[k]):"",lb);}
    else if(/^sitz/i.test(low))need(fs[0],F.city,lb);
    else if(/beschäftigte gesamthaft/i.test(low)){need(fs[0],(O.team||[]).length||"",lb);if(fs[0]&&filled(fs[0]))staffFromTeam();}
    else if(/ort und datum/i.test(low)){}
  });});
  /* place and date under the signature */
  q(doc,"tbl").forEach(tb=>{const rows=q(tb,"tr");rows.forEach((tr,i)=>{if(/ort und datum/i.test(labelOf(tr))&&rows[i+1]){const fs=fieldsOf(rows[i+1]);set(fs[0],(F.city?F.city+", ":"")+fdate(iso(TODAY)));}});});
  formHiddenText(doc).forEach(h=>notes.push(hiddenNote(h)));firmChecks(F,O.team).forEach(x=>notes.push(x));
  return {xml:new XMLSerializer().serializeToString(doc),n,open:[...new Set(open)],openAt:[...new Set(openAt)],notes:[...new Set(notes)]};}

/* ---------- example: a general planning tender with partner offices and the authority's Word form ---------- */
async function exampleFormDocx(){const Z=await libZip(),z=new Z();
  const e=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;");
  const run=s=>`<w:r><w:t xml:space="preserve">${e(s)}</w:t></w:r>`,par=s=>`<w:p>${s?run(s):""}</w:p>`,head=s=>`<w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${e(s)}</w:t></w:r></w:p>`;
  const fld=d=>`<w:r><w:fldChar w:fldCharType="begin"><w:ffData><w:name w:val=""/><w:enabled/><w:calcOnExit w:val="0"/><w:textInput>${d?`<w:default w:val="${e(d)}"/>`:""}</w:textInput></w:ffData></w:fldChar></w:r><w:r><w:instrText xml:space="preserve"> FORMTEXT </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t xml:space="preserve">${e(d||"     ")}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const cell=(...xs)=>`<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p>${xs.join("")}</w:p></w:tc>`,row=(...cs)=>`<w:tr>${cs.join("")}</w:tr>`;
  const tbl=rows=>`<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:insideH w:val="single" w:sz="4" w:color="999999"/></w:tblBorders></w:tblPr>${rows.join("")}</w:tbl>`;
  const D_=[["Generalplanung (BKP 298.1)"],["Architektur (BKP 291)"],["Baumanagement (BKP 291)"],["Bauingenieurwesen (BKP 292)"],["Elektroingenieurwesen (BKP 293)"],["Heizungs-, Lüftungs-, Klima-Ingenieurwesen (BKP 294)"],["Sanitäringenieurwesen (BKP 295)"]];
  const people=[["Generalplanung",["Gesamtleiter"]],["Architektur",["Projektleiter"]],["Baumanagement",["Bauleiter"]],["Bauingenieurwesen",["Projektleiter","Fachbauleiter"]],["Elektroingenieurwesen",["Projektleiter","Fachbauleiter"]],["Heizungs-, Lüftungs-, Klima-Ingenieurwesen",["Projektleiter","Fachbauleiter"]],["Sanitäringenieurwesen",["Projektleiter","Fachbauleiter"]]];
  const refT=(nm,inst)=>tbl([row(cell(run("Referenzprojekt "+nm)),cell(run("Ausgeführt von ")),cell(fld("Büro"))),row(cell(run("Bezeichnung / Ort")),cell(fld())),row(cell(run("Bautyp (Neubau, Umbau, Instandsetzung)")),cell(fld())),row(cell(run("Bauzeit: Jahr Baubeginn bis Jahr Bauende")),cell(fld())),
    row(cell(run(inst?"Installationssumme in Fr. exkl. MWST":"Bausumme in Fr. exkl. MWST (BKP 1 bis 9)")),cell(fld())),row(cell(run("Auftraggeber / Bauherrschaft")),cell(fld())),row(cell(run("Auskunftsperson Auftraggeber")),cell(fld("Vor-/Nachname")),cell(fld("Telefonnummer"))),row(cell(),cell(fld("Funktion im Projekt")),cell(fld("E-Mail"))),
    row(cell(run("Beauftragte Projektphasen nach SIA")),cell(fld())),row(cell(run("Aktueller Bearbeitungsstand")),cell(fld())),row(cell(run("Bezug zur Aufgabe")),cell(fld("Weshalb ist das Referenzprojekt vergleichbar? Kurze Beschreibung, max. 5 Zeilen")))]);
  const body=[head("Antrag auf Teilnahme (Bewerbung) 1. Phase (Präqualifikation)"),par("Beispielformular in arkitecton, aufgebaut wie die Formulare öffentlicher Bauherrschaften."),
    head("Für das Projekt vorgesehene Organisation"),tbl(D_.map(([l])=>row(cell(run(l)),cell(fld("Name Büro, vollständige Adresse"),run(" Anzahl Angestellte: "),fld())))),
    head("Für das Projekt vorgesehene Mitarbeitende"),tbl(people.flatMap(([a,rs])=>[row(cell(run(a)),cell())].concat(rs.map(r=>row(cell(run(r+"*in")),cell(fld("Vor-/Nachname")),cell(fld("Büro"))))))),
    head("Angaben zu den Referenzprojekten"),refT("Generalplanung 1"),par(""),refT("Architektur 1"),par(""),refT("Architektur 2"),par(""),refT("Baumanagement 1"),par(""),refT("Bauingenieurwesen 1",true),par(""),refT("Elektroingenieurwesen 1",true),par(""),refT("HLK-Ingenieurwesen 1",true),par(""),refT("Sanitäringenieurwesen 1",true),
    head("Angaben zur Unternehmung / Selbstdeklaration"),tbl([["UID-Nummer:"],["Genaue Firmenbezeichnung mit Rechtsform:"],["Strasse, Nummer:"],["PLZ Ort:"],["Allgemeine Telefonnr./E-Mail der Unternehmung:"],["Verantwortliche Kontaktperson:"],["Rechtsform:"],["Sitz:"],["Anzahl Beschäftigte gesamthaft:"]].map(([l])=>row(cell(run(l)),cell(fld(/Kontaktperson/.test(l)?"Vor-/Nachname":""))))),
    tbl([row(cell(run("Ort und Datum:")),cell(run("Die Unternehmung:"))),row(cell(fld()),cell(run("Stempel und rechtsgültige Unterschrift(en)")))])].join("");
  z.file("[Content_Types].xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  z.file("_rels/.rels",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  z.file("word/document.xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return z.generateAsync({type:"blob",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});}
function seedTender2(){if(!D.example||!D.office)return null;const O=D.office,ad=n=>addDays(iso(TODAY),n),Y=YNOW();
  O.partners=O.partners||[];if(O.partners.length)return null;
  const pa=(name,disc,street,zip,city,staff,pl,fbl,mail)=>{const p={id:newId("pa"),name,disc:[disc],street,zip,city,staff,email:mail,phone:"",people:[{role:"pl",n:pl},{role:"fbl",n:fbl}]};O.partners.push(p);return p;};
  const p2=pa("Brunner Bauingenieure AG","292","Seestrasse 120","8810","Horgen",24,"Reto Brunner","Sandra Imhof",""),
    p3=pa("Elektroplan Keller GmbH","293","Dorfstrasse 8","8802","Kilchberg",11,"Martin Keller","Jonas Frei",""),
    p4=pa("Klimatech Partner AG","294","Industriestrasse 22","8820","Wädenswil",18,"Claudia Meier","Luca Steiner",""),
    p5=pa("Sanitärplan Huber AG","295","Bahnhofstrasse 5","8800","Thalwil",9,"Peter Huber","Nina Roth","");
  const pref=(p,d,de,client,cost,start,year,cn,cf,ct)=>O.refs.push({id:newId("r"),de,en:de,client,pub:true,type:"schule",cost,year,start,running:false,phases:"31 bis 53",areas:[d],by:p.id,stand:"abgeschlossen "+year,contact:{n:cn,fn:cf,tel:ct,mail:""}});
  pref(p2,"292","Instandsetzung Schulhaus Rotweg, Horgen","Gemeinde Horgen",1.9,2019,2022,"Urs Fehr","Leiter Liegenschaften","044 728 41 11");
  pref(p3,"293","Erweiterung Primarschule Dorf, Kilchberg","Gemeinde Kilchberg",0.8,2020,2023,"Karin Bühler","Projektleiterin Bauherrschaft","044 716 31 00");
  pref(p4,"294","Sanierung Schulanlage Ort, Wädenswil","Stadt Wädenswil",1.4,2018,2021,"Thomas Graf","Leiter Hochbau","044 789 72 00");
  pref(p5,"295","Neubau Turnhalle Feld, Thalwil","Gemeinde Thalwil",0.6,2019,2021,"Andrea Vogt","Projektleiterin Liegenschaften","044 723 22 11");
  /* the own references get what forms ask for: start, contact person, status and the fields */
  const own={r1:{areas:["gp","arch"],start:2021,contact:{n:"Beat Senn",fn:"Leiter Liegenschaften Schulgemeinde",tel:"044 728 15 00",mail:""}},r2:{areas:["arch","bm"],start:2019,contact:{n:"Monika Ritter",fn:"Geschäftsführerin Genossenschaft",tel:"044 720 33 40",mail:""}},
    r3:{areas:["arch","bm"],start:2019,contact:{n:"Daniel Kunz",fn:"Projektleiter Bauherrschaft",tel:"044 711 72 00",mail:""}},r4:{areas:["arch","bm"],start:2017,contact:{n:"Susanne Lehmann",fn:"Gemeindeschreiberin",tel:"044 724 76 00",mail:""}}};
  O.refs.forEach(r=>{const x=own[r.id];if(x&&!r.areas){Object.assign(r,x);r.stand=r.running?"in Ausführung":"abgeschlossen "+r.year;}});
  const t={id:"t9",title:{de:"Instandsetzung Schulanlage Buchholz",en:"Refurbishment of Buchholz school"},client:"Stadt Zürich, Amt für Hochbauten",proc:"sel",phases:"31 bis 53",cost:37,qDue:null,due:ad(37),dueT:"23:59",status:"neu",gp:true,
    via:{plat:"konkurado",url:"https://konkurado.ch/de/beispiel-buchholz",name:null},paper:{due:ad(38),how:"A-Post an die Projektleitung"},visit:{d:ad(135),t:"14:00",where:"Haupteingang Schulhaus",must:true},
    reqs:[{k:"refs",area:"gp",n:1,since:Y-12,minCost:0,pub:false,types:null},{k:"refs",n:2,since:Y-12,minCost:0,pub:false,types:null},{k:"refs",area:"bm",n:1,since:Y-12,minCost:0,pub:false,types:null},
      {k:"refs",area:"292",n:1,since:Y-12},{k:"refs",area:"293",n:1,since:Y-12},{k:"refs",area:"294",n:1,since:Y-12},{k:"refs",area:"295",n:1,since:Y-12},{k:"team",tag:"bl"},{k:"disc",need:["291","292","293","294","295"]}],
    docs:[{id:"d1",auto:"refs"},{id:"d2",auto:"team"},{id:"d3",auto:"self"}],done:{},partners:{"292":p2.id,"293":p3.id,"294":p4.id},refNotes:{},pq:{max:5},sig:"papier",src:{url:"https://www.simap.ch/de/project-detail/beispiel",id:"48703"},zk:[],
    gek:[{typ:"ref",t:"Projektierungs- und Bauausführungskompetenz",w:70,me:"m"},{typ:"team",t:"Organisatorische Eignung, Projektmanagement",w:30,me:"s"}]};
  const r1=O.refs.find(r=>r.id==="r1");if(r1)t.refNotes[r1.id]="Schulanlage im Betrieb, in Etappen instand gesetzt, mit Provisorien für den Unterricht.";
  const tm=O.team||[];if(tm.length)t.crew=[{role:"gl",m:tm[0].id,pct:20},{role:"pl",m:(tm[2]||tm[0]).id,pct:60},{role:"bl",m:(tm[1]||tm[0]).id,pct:40}];
  D.tenders.push(t);return t;}
async function seedTender2Files(){const t=(D.tenders||[]).find(x=>x.id==="t9");if(!t||docsFor("tender",t.id).some(isFormDoc))return;
  const b=await exampleFormDocx(),id=newId("f");await FDB.put(id,b);DOCS().push({id,scope:"tender",ref:t.id,dossier:true,name:"Teilnahmeformular.docx",type:b.type,size:b.size,date:addDays(iso(TODAY),-3)});saveData();}
