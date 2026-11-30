/* arkitecton · Offertvergleich (Devisieren) und vereinfachte Erfassung. Entwurf «erfassung» (?entwurf=erfassung).
   Offertvergleich: pro BKP-Position mehrere Firmen anfragen, Offerten hochladen oder eintragen, arkitecton rechnet
   Rabatt, Skonto, MWST (gerundet auf 5 Rappen) und reiht sie; PDF für die Bauherrschaft, Zuspruch legt den Werkvertrag an,
   Zusage und Absage per E-Mail. Daten: D.quotes, bereit für die Synchronisierung über den Server. */
"use strict";

/* ---------- data ---------- */
const QUOTES=()=>D.quotes||(D.quotes=[]);
const QT=id=>QUOTES().find(q=>q.id===id)||null;
const QOF=(pid,bkp)=>QUOTES().find(q=>q.pid===pid&&q.bkp===bkp)||null;
const QFIRM=(q,fid)=>(q&&q.firms||[]).find(f=>f.id===fid)||null;
/* rounding to 5 Rappen: r05 from the shell */
/* the way architects calculate it in their Excel: discount on the offer, cash discount on what is left, VAT on the net, each rounded to 5 Rappen */
function qCalc(o){const a=+o.amount||0,rab=r05(a*(+o.rabatt||0)/100),sko=r05((a-rab)*(+o.skonto||0)/100),net=r2(a-rab-sko),mw=r05(net*(o.mwst==null||o.mwst===""?8.1:+o.mwst)/100);return {a,rab,sko,net,mw,tot:r2(net+mw)};}
const qGot=f=>f.status==="erhalten"&&f.amount>0;
const qQMIN=()=>{const s=(D&&D.settings)||{};return typeof s.quoteMin==="number"?s.quoteMin:1000;};
/* offers are asked for construction work (BKP 1 to 4); permits, fees and insurance (5) are not tendered this way */
const qWorkBkp=b=>/^[1-4]/.test(String(b));
function qBudget(q){const p=D.projects.find(x=>x.id===q.pid);return p&&(p.budget||[]).find(x=>x.bkp===q.bkp)||null;}
function qAvail(q){const b=qBudget(q);if(!b)return 0;return b.kvr!=null&&b.kvr!==""?+b.kvr:(+b.kv||0);}
const qName=q=>{const b=qBudget(q);return "BKP "+q.bkp+" "+(b?tx(b):"");};
function qRanked(q){const got=q.firms.filter(qGot).map(f=>Object.assign({f},qCalc(f))).sort((a,b)=>a.tot-b.tot),rest=q.firms.filter(f=>!qGot(f)).map(f=>({f}));return got.concat(rest);}
/* where the comparison stands; one sentence and the one next step */
function qState(q){
  const n=q.firms.length,got=q.firms.filter(qGot).length,open=q.firms.filter(f=>f.status==="angefragt").length;
  if(q.award){const todo=q.firms.filter(f=>!f.informed).length;return todo?{k:"inform",t:L(`Zuspruch an ${qFirmName(QFIRM(q,q.award))}: ${todo} Firmen informieren`,`Awarded to ${qFirmName(QFIRM(q,q.award))}: inform ${todo} firms`),c:"warn"}:{k:"done",t:L("Vergeben und alle informiert","Awarded and everyone informed"),c:"ok"};}
  if(!n)return {k:"ask",t:L("Offerten einholen","Ask for offers"),c:"warn"};
  if(open&&!got)return {k:"wait",t:L(`${open} von ${n} Offerten ausstehend`,`${open} of ${n} offers outstanding`),c:"n"};
  if(!q.rec)return {k:"rec",t:L(`${got} von ${n} Offerten da: Empfehlung wählen`,`${got} of ${n} offers in: choose a recommendation`),c:"warn"};
  if(!q.sentBH)return {k:"send",t:L("Vergleich an die Bauherrschaft senden","Send the comparison to the client"),c:"warn"};
  return {k:"award",t:L("Zuspruch der Bauherrschaft eintragen","Record the client's decision"),c:"warn"};}
const qFirmName=f=>{if(!f)return "";const k=K(f.k);return k?k.name:(f.name||"");};
/* next steps for the project overview: positions without contract above the threshold, and every open comparison */
function quoteTasks(){if(!ERF||!P())return [];const out=[];
  budgetRows().forEach(r=>{const b=r.b,q=QOF(D.pid,b.bkp);
    if(q){const s=qState(q);if(s.k!=="done")out.push({act:"q-open",ex:`data-id="${q.id}"`,c:s.c==="n"?"n":"warn",title:esc("BKP "+b.bkp+" "+tx(b)),meta:esc(s.t),label:""});return;}
    if(r.none&&qWorkBkp(b.bkp)&&r.kv>=qQMIN())out.push({act:"q-new",ex:`data-id="${esc(b.bkp)}"`,c:"warn",title:esc("BKP "+b.bkp+" "+tx(b)),meta:L("Offerten einholen","Ask for offers"),label:"KV "+chf(r.kv,false)});});
  return out;}

/* ---------- the comparison sheet ---------- */
function quoteHTML(){
  const q=QT(S.quote);if(!q)return "";const av=qAvail(q),rk=qRanked(q),best=rk.find(x=>x.tot!=null),st=qState(q),open=!q.award;
  /* one card per firm: name and facts left, the one number that decides (total incl. VAT) right; details live in the offer itself */
  const rows=rk.map((x,i)=>{const f=x.f,k=K(f.k)||{},has=x.tot!=null,off=f.status==="absage",isRec=q.rec===f.id,isAw=q.award===f.id,pick=has&&open&&!off;
    const meta=[k.staff?k.staff+" "+L("Mitarbeiter","staff"):"",off?L("abgesagt","declined"):has?L("Offerte vom ","offer of ")+(f.date?fdate(f.date):""):L("angefragt am ","asked on ")+(f.asked?fdate(f.asked):"")].filter(Boolean).join(" · ");
    const cmp=!has?"":best&&x.f===best.f?L("günstigste","cheapest"):"+ "+nf1((x.tot/best.tot-1)*100)+" %";
    const tag=isAw?`<span class="qtag aw">${L("Zuspruch","Awarded")}</span>`:isRec?`<span class="qtag">${L("Empfehlung","Recommended")}</span>`:"";
    const main=`<span class="qrk" aria-hidden="true">${has&&!off?i+1:""}</span><span class="qm"><span class="qnm">${esc(qFirmName(f))}${tag}</span><small>${esc(meta)}</small></span>`
      +(has?`<span class="qv"><b class="${x.tot>av?"l-crit":""}">${nf2.format(x.tot)}</b><small>${esc(cmp)}</small></span>`:"");
    const body=pick?`<button type="button" class="qpick" data-act="q-rec" data-id="${q.id}" data-c="${f.id}" aria-pressed="${isRec}">${main}</button>`:`<div class="qpick">${main}</div>`;
    const act=!has&&!off&&open?`<label class="btn sm qup">${L("Offerte hochladen","Upload offer")}<input type="file" accept=".pdf,application/pdf,.xlsx,.xls,.csv,image/*" data-imp="qoffer" data-id="${q.id}|${f.id}"></label>`:"";
    return `<li class="qc${isRec||isAw?" on":""}${off?" off":""}">${body}${act}<button type="button" class="ib qmore" data-act="q-offer" data-id="${q.id}" data-c="${f.id}" aria-label="${esc(L("Offerte von ","Offer of ")+qFirmName(f))}">${ico("more")}</button></li>`;}).join("");
  const recF=QFIRM(q,q.rec),bestF=best&&best.f,amt=f=>{const t=qCalc(f).tot;return " · CHF "+nf2.format(t);};
  /* the one main action, always at the bottom, saying what it does */
  const main={ask:[`q-ask`,L("Firmen anfragen","Ask firms")],
    wait:[`q-ask`,L("Weitere Firma anfragen","Ask another firm")],
    rec:bestF?[`q-rec" data-c="${bestF.id}`,esc(qFirmName(bestF))+L(" empfehlen"," recommend")+amt(bestF)]:null,
    send:[`q-send`,L("Vergleich an die Bauherrschaft senden","Send comparison to the client")],
    award:[`q-award`,L("Zuspruch eintragen","Record the award")],
    inform:[`q-inform`,L("Firmen informieren","Inform the firms")],
    done:q.w?[`q-contract`,L("Werkvertrag öffnen","Open contract")]:null}[st.k];
  const pdf=["send","award","inform","done"].includes(st.k)?`<button type="button" class="btn" data-act="q-pdf" data-id="${q.id}">PDF</button>`:"";
  const b=qBudget(q)||{},bud=b.kvr!=null&&b.kvr!==""?L("KV revidiert","revised estimate"):L("Kostenvoranschlag","cost estimate"),diff=best?r2(av-best.tot):null;
  return `<div class="scrim" data-act="close"></div><div class="sheet wide qsheet" role="dialog" aria-modal="true" aria-labelledby="qT">
    <div class="ohead"><div><h2 id="qT">${L("Offertvergleich","Offer comparison")}</h2><div class="sub">${esc(qName(q))}</div></div><button type="button" class="x" data-act="close" aria-label="${L("Schliessen","Close")}">×</button></div>
    <div class="obody">
      <div class="qstate">${dot(st.c==="ok"?"ok":st.c==="n"?"n":"warn")}<span>${esc(st.t)}</span></div>
      <div class="qkpi"><div><span>${esc(bud)}</span><b>${chf(av,false)}</b></div>${best?`<div><span>${L("Günstigste","Cheapest")}</span><b>${chf(best.tot,false)}</b><small class="${diff>=0?"l-ok":"l-crit"}">${diff>=0?L(`${nf0.format(diff)} unter Budget`,`${nf0.format(diff)} under budget`):L(`${nf0.format(-diff)} über Budget`,`${nf0.format(-diff)} over budget`)}</small></div>`:""}</div>
      ${q.firms.length?`<div class="qhead"><span>${L("Firma","Firm")}</span><span>${L("Total inkl. MWST","Total incl. VAT")}</span></div><ol class="qlist">${rows}</ol>`
      :`<div class="empty"><span>${L("Noch keine Firma angefragt. Üblich sind 3 bis 5 Offerten.","No firm asked yet. 3 to 5 offers are usual.")}</span></div>`}
      ${open&&q.firms.length&&q.firms.filter(f=>f.status!=="absage").length<3?`<p class="qfew">${L(`Erst ${q.firms.filter(f=>f.status!=="absage").length} Firmen angefragt. Üblich sind 3 bis 5 Offerten.`,`Only ${q.firms.filter(f=>f.status!=="absage").length} firms asked. 3 to 5 offers are usual.`)}</p>`:""}
      ${q.firms.length&&open?`<button type="button" class="ghost qadd" data-act="q-ask" data-id="${q.id}">${L("＋ Firma anfragen","＋ Ask a firm")}</button>`:""}
      ${st.k==="rec"?`<p class="hint">${L("Eine andere Firma antippen, um sie zu empfehlen.","Tap another firm to recommend it.")}</p>`:""}
    </div>
    <div class="ofoot qfoot">${pdf}${main?`<button type="button" class="btn primary" data-act="${main[0]}" data-id="${q.id}">${main[1]}</button>`:""}</div></div>`;}

/* ---------- search field with suggestions (combobox): instead of long lists of firms ---------- */
/* items: [{v,l,s,top}]; top = shown before typing (e.g. firms that did this trade). Value: ids, or "new:<name>" for a firm typed in */
const CBX={};
function cbx(id,items,cur,o={}){CBX[id]={items,o};const vals=o.multi?(cur||[]):(cur?[cur]:[]);
  return `<div class="cbx${o.multi?" multi":""}" data-for="${id}"><div class="cbsel">${vals.map(v=>cbChip(id,v)).join("")}</div>
    <input type="search" class="cbin" id="${id}_q" role="combobox" aria-expanded="false" aria-controls="${id}_l" aria-autocomplete="list" autocomplete="off" placeholder="${esc(o.ph||L("Name suchen","Search name"))}"${!o.multi&&vals.length?" hidden":""}>
    <div class="cbl" id="${id}_l" role="listbox" hidden></div></div><input type="hidden" id="${id}" value="${esc(vals.join(","))}">`;}
function cbLabel(id,v){if(String(v).startsWith("new:"))return {l:v.slice(4),s:L("neu","new")};const it=(CBX[id]||{items:[]}).items.find(x=>x.v===v);return it||{l:v,s:""};}
function cbChip(id,v){const it=cbLabel(id,v);return `<span class="cbc"><span>${esc(it.l)}${it.s?`<small>${esc(it.s)}</small>`:""}</span><button type="button" class="cbx-rm" data-act="cb-rm" data-for="${id}" data-v="${esc(v)}" aria-label="${esc(it.l)+L(" entfernen"," remove")}">×</button></span>`;}
function cbRender(inp){const box=inp.closest(".cbx"),id=box.dataset.for,c=CBX[id];if(!c)return;const fold=x=>String(x||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
  const q=inp.value.trim(),have=document.getElementById(id).value.split(",").filter(Boolean),free=c.items.filter(x=>!have.includes(x.v));
  const opt=x=>`<button type="button" class="cbo" role="option" data-act="cb-pick" data-for="${id}" data-v="${esc(x.v)}"><span>${esc(x.l)}</span>${x.s?`<small>${esc(x.s)}</small>`:""}</button>`;
  const exact=c.items.some(x=>fold(x.l)===fold(q));let h="";
  if(q)h=free.filter(x=>fold(x.l).includes(fold(q))).slice(0,8).map(opt).join("");
  else{const top=free.filter(x=>x.top),rest=free.filter(x=>!x.top);
    if(top.length&&c.o.topLabel)h+=`<div class="cbh">${esc(c.o.topLabel)}</div>`;h+=top.map(opt).join("");
    if(rest.length&&top.length)h+=`<div class="cbh">${L("Alle weiteren Firmen","All other firms")}</div>`;h+=rest.map(opt).join("");}
  if(q.length>=3&&c.o.allowNew&&!exact)h+=`<button type="button" class="cbo new" role="option" data-act="cb-pick" data-for="${id}" data-v="${esc("new:"+q)}"><span>＋ «${esc(q)}» ${L("neu erfassen","as new firm")}</span></button>`;
  if(!h&&q)h=`<div class="cbh">${L("Keine Firma gefunden","No firm found")}</div>`;
  const l=box.querySelector(".cbl"),was=l.hidden;l.innerHTML=h;l.hidden=!h;inp.setAttribute("aria-expanded",String(!!h));if(h&&was)requestAnimationFrame(()=>{const r=l.getBoundingClientRect();if(r.bottom>innerHeight-90)inp.scrollIntoView({block:"start",behavior:"smooth"});});}
function cbSet(id,v,add){const box=document.querySelector(`.cbx[data-for="${id}"]`),hid=document.getElementById(id);if(!box||!hid)return;const c=CBX[id]||{o:{}};
  let vals=hid.value.split(",").filter(Boolean);
  if(add){vals=c.o.multi?vals.concat(vals.includes(v)?[]:[v]):[v];}else vals=vals.filter(x=>x!==v);
  hid.value=vals.join(",");box.querySelector(".cbsel").innerHTML=vals.map(x=>cbChip(id,x)).join("");
  const inp=box.querySelector(".cbin");inp.value="";box.querySelector(".cbl").hidden=true;inp.setAttribute("aria-expanded","false");
  inp.hidden=!c.o.multi&&vals.length>0;if(!inp.hidden&&!add)inp.focus();else if(!inp.hidden&&c.o.multi)inp.focus();
  hid.dispatchEvent(new Event("change",{bubbles:true}));}
document.addEventListener("input",e=>{if(e.target.classList&&e.target.classList.contains("cbin"))cbRender(e.target);});
document.addEventListener("focusin",e=>{if(e.target.classList&&e.target.classList.contains("cbin"))cbRender(e.target);});
document.addEventListener("click",e=>{document.querySelectorAll(".cbx").forEach(b=>{if(!b.contains(e.target)){const l=b.querySelector(".cbl");if(l&&!l.hidden){l.hidden=true;b.querySelector(".cbin").setAttribute("aria-expanded","false");}}});});
document.addEventListener("keydown",e=>{const t=e.target;if(!(t.classList&&t.classList.contains("cbin")))return;
  if(e.key==="Enter"){e.preventDefault();const o=t.closest(".cbx").querySelector(".cbo");if(o)o.click();}
  else if(e.key==="Escape"){const l=t.closest(".cbx").querySelector(".cbl");if(!l.hidden){e.stopPropagation();l.hidden=true;}}
  else if(e.key==="ArrowDown"){const o=t.closest(".cbx").querySelector(".cbo");if(o){e.preventDefault();o.focus();}}},true);
document.addEventListener("keydown",e=>{const t=e.target;if(!(t.classList&&t.classList.contains("cbo")))return;
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();const n=e.key==="ArrowDown"?t.nextElementSibling:t.previousElementSibling;if(n&&n.classList.contains("cbo"))n.focus();else if(e.key==="ArrowUp")t.closest(".cbx").querySelector(".cbin").focus();}});
/* the firms for a search field: those that did this trade (or have a contract here) come first */
function firmItems(bkp,except){const did=new Set(D.contracts.filter(w=>String(w.bkp).slice(0,2)===String(bkp).slice(0,2)).map(w=>w.k));
  return D.contractors.filter(k=>!(except||[]).includes(k.id)).map(k=>{const w=D.contracts.find(x=>x.k===k.id&&String(x.bkp).slice(0,2)===String(bkp).slice(0,2));
    return {v:k.id,l:k.name,s:[w?"BKP "+w.bkp:"",k.staff?k.staff+" "+L("Mitarbeiter","staff"):""].filter(Boolean).join(" · "),top:did.has(k.id)};}).sort((a,b)=>(b.top?1:0)-(a.top?1:0)||a.l.localeCompare(b.l));}

/* ---------- forms of the comparison, the combined contract form and the simpler entries ---------- */
const pks=(id,opts,cur,o={})=>`<div class="pks${o.multi?" multi":""}${o.sm?" sm":""}" role="${o.multi?"group":"radiogroup"}" data-for="${id}">${opts.map(([v,l,s])=>{const on=o.multi?(cur||[]).includes(v):String(cur)===String(v);return `<button type="button" class="pk${on?" on":""}" role="${o.multi?"checkbox":"radio"}" aria-checked="${on}" data-act="pk" data-for="${id}" data-v="${esc(v)}"${o.multi?' data-m="1"':""}><span>${l}</span>${s?`<small>${s}</small>`:""}</button>`;}).join("")}</div><input type="hidden" id="${id}" value="${esc(o.multi?(cur||[]).join(","):cur==null?"":cur)}">`;
const pkLab=(t,auto)=>`<span class="l">${t}${auto?` <span class="auto">${auto}</span>`:""}</span>`;
const more=(t,body,open)=>`<details class="fmore wide"${open?" open":""}><summary>${t}</summary><div class="fields">${body}</div></details>`;
const fctx=t=>`<p class="fctx wide">${t}</p>`;
function erfFormDef(F){
  const p=P();
  if(F.f==="project"&&!F.id){return {title:L("Neues Projekt","New project"),save:L("Projekt anlegen","Create project"),
    body:fld("fName",L("Projektname","Project name"),"",{wide:true,req:true,ph:L("z. B. MFH Zugerstrasse 5, Zug","e.g. Zugerstrasse 5, Zug")})
      +`<div class="f wide"><label for="fPlace">${L("Ort","Place")} <span class="auto" id="fPlaceAuto" hidden>${L("aus dem Namen erkannt","taken from the name")}</span></label><input id="fPlace" name="fPlace" placeholder="${L("aus dem Namen erkannt","taken from the name")}"></div>`
      +more(L("Weitere Angaben: Bauherrschaft, Beschreibung","More: client, description"),fld("fClient",L("Bauherrschaft","Client"),"",{wide:true})+fld("fCStreet",L("Adresse","Address"),"",{wide:true,ph:L("Strasse und Nr.","Street and no.")})+fld("fCZip",L("PLZ","Postcode"),"",{mode:"numeric"})+fld("fCCity",L("Ort","Town"),"")+fld("fCEmail",L("E-Mail Bauherrschaft","Client email"),"",{type:"email",wide:true,hint:L("Für den Offertvergleich und den Kostenstand.","For the offer comparison and the cost status.")})+fld("fDesc",L("Beschreibung","Description"),"",{wide:true,ph:L("z. B. Umbau Einfamilienhaus","e.g. house conversion")}))};}
  if(F.f==="invoice"&&!F.rep){const ws=PC();if(!ws.length)return null;
    const sel=F.id&&CW(F.id)?F.id:ws[0].k,w0=CW(sel),n=D.invoices.filter(i=>i.w===(w0&&w0.id)&&i.type==="akonto"&&live(i)).length+1;
    return {title:L("Rechnung erfassen","Add invoice"),save:L("Rechnung erfassen","Add invoice"),
      body:`<div class="f wide qrfirst"><button type="button" class="btn" data-act="capture">${L("QR-Rechnung hochladen oder scannen","Upload or scan a QR bill")}</button><span class="hint">${L("Firma, Betrag und Referenz liest arkitecton aus dem QR-Code. Ohne QR-Code hier von Hand:","arkitecton reads firm, amount and reference from the QR code. Without a QR code, enter it here:")}</span></div>`
        +`<div class="f wide"><label for="fK_q">${L("Handwerker","Contractor")}</label>${cbx("fK",ws.map(w=>({v:w.k,l:(K(w.k)||{}).name||"",s:"BKP "+w.bkp,top:true})),F.id&&CW(F.id)?F.id:"",{ph:L("Handwerker mit Werkvertrag suchen","Search a contractor with a contract"),topLabel:L("Mit Werkvertrag in diesem Projekt","With a contract in this project")})}</div>`
        +`<div class="f wide">${pkLab(L("Art","Type"),L(`nächste: Akonto ${n}`,`next: progress ${n}`))}${pks("fType",[["akonto","Akonto "+n],["schluss",L("Schlussrechnung","Final invoice")],["regie",L("Regie","Time & materials")]],"akonto")}</div>`
        +fld("fAmt",L("Betrag CHF","Amount CHF"),"",{mode:"decimal",req:true,wide:true,ph:"0.00"})
        
        +more(L(`Datum heute, fällig in ${SET().term} Tagen · Nummer, Referenz`,`Dated today, due in ${SET().term} days · number, reference`),fld("fDate",L("Datum","Date"),iso(TODAY),{type:"date"})+fld("fDue",L("Fällig am","Due"),addDays(iso(TODAY),SET().term),{type:"date"})+fld("fNo",L("Rechnungsnummer","Invoice number"),"")+fld("fRef",L("Referenz","Reference"),"",{wide:true}))};}
  if(F.f==="e-wkv"){const rows=budgetRows().filter(r=>r.none),pre=F.id||((rows.find(r=>r.kv>0)||rows[0]||{}).b||{}).bkp||"";
    const k0=F.k||"";
    return {title:L("Werkvertrag erfassen","Add contract"),save:L("Werkvertrag speichern","Save contract"),
      body:`<div class="f wide">${pkLab(L("Arbeitsgattung","Trade"),rows.length?L("noch nicht vergeben","not awarded yet"):"")}${rows.length?pks("fBkp",rows.slice(0,8).map(r=>[r.b.bkp,esc(r.b.bkp+" "+tx(r.b)),r.kv?"KV "+chf(r.kv,false):""]),pre):`<input type="hidden" id="fBkp" value="">`}</div>`
        +`<div class="f wide"><label for="fKid_q">${L("Firma","Firm")}</label>${cbx("fKid",firmItems(pre),k0||"",{allowNew:true,ph:L("Firma suchen oder neue eingeben","Search a firm or type a new one"),topLabel:L("Haben diese Arbeit schon für Sie gemacht","Did this work for you before")})}<span class="hint">${L("Eine neue Firma: Adresse und IBAN übernimmt arkitecton aus ihrer ersten QR-Rechnung.","A new firm: arkitecton takes address and IBAN from its first QR bill.")}</span></div>`
        +fld("fSum",L("Werkvertragssumme CHF","Contract sum CHF"),F.sum||"",{mode:"decimal",req:true,wide:true})
        +`<div class="f wide">${pkLab(L("Rückbehalt","Retention"))}${pks("fRet",[["0","0 %"],["5","5 %"],["10","10 %"]],String(SET().ret||0),{sm:true})}</div>`
        +more(L("Weitere Angaben: andere BKP, Adresse, IBAN, E-Mail, Mitarbeiter","More: other BKP, address, IBAN, email, staff"),`<div class="f wide"><label for="fBkpO">${L("Andere BKP-Position","Other BKP item")}</label><select id="fBkpO"><option value="">${L("wie oben gewählt","as chosen above")}</option>${bkpOptions("")}</select></div>`+fld("fStreet",L("Strasse","Street"),"",{wide:true})+fld("fZip",L("PLZ","ZIP"),"",{mode:"numeric"})+fld("fCity",L("Ort","City"),"")+fld("fIban","IBAN","",{wide:true})+fld("fEmail",L("E-Mail","Email"),"",{type:"email"})+fld("fStaff",L("Anzahl Mitarbeiter","Number of staff"),"",{mode:"numeric"}))};}
  if(F.f==="q-ask"){const q=QT(F.id);if(!q)return null;const n=q.firms.filter(f=>f.status!=="absage").length;
    return {title:L("Firmen anfragen","Ask firms"),save:L("Anfragen","Ask"),
      body:fctx(esc(qName(q)))+`<div class="f wide"><label for="fQK_q">${L("Firmen","Firms")}${n<3?` <span class="auto">${L(`noch ${3-n} bis ${5-n} für 3 bis 5 Offerten`,`${3-n} to ${5-n} more for 3 to 5 offers`)}</span>`:""}</label>${cbx("fQK",firmItems(q.bkp,q.firms.map(f=>f.k)),[],{multi:true,allowNew:true,ph:L("Firma suchen oder neue eingeben","Search a firm or type a new one"),topLabel:L("Haben diese Arbeit schon für Sie gemacht","Did this work for you before")})}</div>`};}
  if(F.f==="q-offer"){const q=QT(F.id),f=QFIRM(q,F.w);if(!f)return null;const k=K(f.k)||{},dr=S.qDraft&&S.qDraft.fid===f.id?S.qDraft:{},src=dr.found||{};
    const v=(key,def)=>dr[key]!=null?dr[key]:f[key]!=null?f[key]:def,tag=key=>src[key]?` <span class="auto">${L("erkannt","recognised")}</span>`:dr.read&&key==="amount"?` <span class="auto warn">${L("bitte prüfen","please check")}</span>`:"";
    const rab=v("rabatt",0),sko=v("skonto",0);
    return {title:L("Offerte · ","Offer · ")+qFirmName(f),save:L("Offerte speichern","Save offer"),
      body:fctx(esc(qName(q))+" · "+L("Budget ","budget ")+chf(qAvail(q),false))+(dr.read?`<div class="notice wide"><span class="ic ${dr.ok?"ok":"warn"}" aria-hidden="true">${dr.ok?"✓":"!"}</span><span>${esc(dr.read)}</span></div>`:"")
        +(f.doc||dr.doc?"":`<div class="f wide"><label class="btn">${L("Offerte hochladen: PDF, Excel oder Foto","Upload offer: PDF, Excel or photo")}<input type="file" accept=".pdf,application/pdf,.xlsx,.xls,.csv,image/*" data-imp="qoffer" data-id="${q.id}|${f.id}"></label></div>`)
        +`<div class="f wide"><label for="fQA">${L("Offertbetrag CHF, ohne MWST","Offer amount CHF, excl. VAT")}${tag("amount")}</label><input id="fQA" inputmode="decimal" autocomplete="off" value="${v("amount","")===""?"":nf2.format(v("amount",""))}" data-q="1"></div>`
        +`<div class="f">${pkLab(L("Rabatt","Discount")+tag("rabatt"))}${pks("fQR",[["0","0 %"],["2","2 %"],["3","3 %"],["5","5 %"],["7","7 %"]],String(rab),{sm:true})}</div>`
        +`<div class="f">${pkLab(L("Skonto","Cash discount")+tag("skonto"))}${pks("fQS",[["0","0 %"],["2","2 %"],["3","3 %"]],String(sko),{sm:true})}</div>`
        +`<div class="f wide"><div class="calc" id="qCalc"></div></div>`
        +fld("fQStaff",L("Anzahl Mitarbeiter der Firma","Firm's number of staff")+(src.staff?` <span class="auto">${L("erkannt","recognised")}</span>`:k.staff?` <span class="auto">${L("wie letztes Mal","as last time")}</span>`:""),v("staff",k.staff||""),{mode:"numeric"})
        +more(L("Weitere Angaben: MWST, Datum, Bemerkung, Absage","More: VAT, date, note, declined"),fld("fQM",L("MWST %","VAT %"),v("mwst",8.1),{mode:"decimal"})+fld("fQD",L("Offerteingang","Offer received"),v("date",iso(TODAY)),{type:"date"})+fld("fQN",L("Bemerkung","Note"),v("note",""),{wide:true,ph:L("z. B. mit uns schon gearbeitet","e.g. worked with us before")})+`<label class="chk wide"><input type="checkbox" id="fQX"${f.status==="absage"?" checked":""}> ${L("Firma hat abgesagt","Firm declined")}</label>`)};}
  if(F.f==="q-award"){const q=QT(F.id);if(!q)return null;const got=qRanked(q).filter(x=>x.tot!=null);
    return {title:L("Zuspruch","Award"),save:L("Zuspruch speichern und Werkvertrag anlegen","Save award and create contract"),
      body:fctx(esc(qName(q)))+`<div class="f wide">${pkLab(L("Die Bauherrschaft vergibt an","The client awards to"),q.rec?L("Ihre Empfehlung ist vorgewählt","your recommendation is preselected"):"")}${pks("fQW",got.map(x=>[x.f.id,esc(qFirmName(x.f)),"CHF "+nf2.format(x.tot)]),q.rec||(got[0]&&got[0].f.id))}</div>`
        +fld("fQAD",L("Datum des Entscheids","Date of the decision"),iso(TODAY),{type:"date"})
        +`<p class="hint wide">${L("arkitecton legt den Werkvertrag mit dem Total inkl. MWST an. Danach informieren Sie alle Firmen per E-Mail.","arkitecton creates the contract with the net amount incl. VAT. Then you inform all firms by email.")}</p>`};}
  if(F.f==="q-inform"){const q=QT(F.id);if(!q)return null;
    return {title:L("Firmen informieren","Inform the firms"),noSubmit:true,
      body:fctx(esc(qName(q)))+`<p class="hint wide">${L("Jede Mail ist fertig geschrieben und öffnet sich in Ihrem Mailprogramm. Mit dem Server gehen sie direkt ab der Adresse Ihres Büros.","Each email is written and opens in your mail program. With the server they go out directly from your office address.")}</p><div class="rows wide">`
        +q.firms.map(f=>{const yes=f.id===q.award,k=K(f.k)||{};return `<div class="row qinf">${dot(f.informed?"ok":"n")}<span class="rt">${esc(qFirmName(f))}</span><span class="rm">${yes?L("Zusage","Award"):L("Absage","Not chosen")}${k.email?" · "+esc(k.email):" · "+L("E-Mail fehlt","email missing")}</span><span class="ra">${f.informed?L("informiert ","informed ")+fdate(f.informed):`<button type="button" class="btn sm${yes?" primary":""}" data-act="q-mail" data-id="${q.id}" data-c="${f.id}">${L("Mail öffnen","Open email")}</button>`}</span></div>`;}).join("")+`</div>`};}
  if(F.f==="person"&&!F.id){return null;}
  return null;}
function qCalcUpdate(){const el=document.getElementById("qCalc");if(!el)return;const o={amount:num(val("fQA"))||0,rabatt:+val("fQR")||0,skonto:+val("fQS")||0,mwst:val("fQM")===""?8.1:num(val("fQM"))};const c=qCalc(o);
  el.innerHTML=`<span>${L("Rabatt","Discount")} ${o.rabatt} %</span><span class="r">− ${nf2.format(c.rab)}</span><span>${L("Skonto","Cash discount")} ${o.skonto} %</span><span class="r">− ${nf2.format(c.sko)}</span><span>MWST ${nf1(o.mwst||0)} %</span><span class="r">${nf2.format(c.mw)}</span><span class="tot">${L("Total inkl. MWST","Total incl. VAT")}</span><span class="r tot">CHF ${nf2.format(c.tot)}</span>`;}
function erfSubmit(F,fail,backTo){
  if(F.f==="e-wkv"){
    let bkp=val("fBkpO")||val("fBkp");if(!bkp)return fail(L("Arbeitsgattung wählen.","Choose the trade."));
    const sum=num(val("fSum"));if(!(sum>0))return fail(L("Werkvertragssumme eingeben.","Enter the contract sum."),"fSum");
    let kid=val("fKid");let nn=val("fNewName");if(kid.startsWith("new:")){nn=kid.slice(4);kid="new";}
    if((!kid||kid==="new")&&!nn)return fail(L("Firma suchen und wählen oder neue eingeben.","Search and choose a firm or type a new one."),"fKid_q");
    snap();
    if(!kid||kid==="new"){const k={id:newId("k"),name:nn,street:val("fStreet"),zip:val("fZip"),city:val("fCity"),iban:val("fIban"),email:val("fEmail"),phone:""};const st=num(val("fStaff"));if(st>0)k.staff=Math.round(st);D.contractors.push(k);kid=k.id;}
    else{const k=K(kid);[["street","fStreet"],["zip","fZip"],["city","fCity"],["iban","fIban"],["email","fEmail"]].forEach(([a,b])=>{if(val(b))k[a]=val(b);});const st=num(val("fStaff"));if(st>0)k.staff=Math.round(st);}
    ensureBkp(bkp);const w={id:newId("w"),pid:D.pid,k:kid,bkp,sum:r2(sum),ret:+val("fRet")||0};D.contracts.push(w);
    closeAll();S.kid=kid;S.wid=null;S.ktab="konto";go("handwerker");S.kid=kid;saveData();render();return toast(L("Werkvertrag gespeichert","Contract saved"),0,0,1);}
  const q=QT(F.id);if(!q)return;
  if(F.f==="q-ask"){let ids=val("fQK").split(",").filter(Boolean);if(!ids.length)return fail(L("Mindestens eine Firma suchen und wählen oder eine neue eingeben.","Search and choose at least one firm or type a new one."),"fQK_q");
    snap();ids=ids.map(v=>{if(!v.startsWith("new:"))return v;const k={id:newId("k"),name:v.slice(4),street:"",zip:"",city:"",iban:"",email:"",phone:""};D.contractors.push(k);return k.id;});
    ids.forEach(k=>{if(!q.firms.some(f=>f.k===k))q.firms.push({id:newId("qf"),k,status:"angefragt",asked:iso(TODAY)});});
    S.form=null;S.quote=q.id;saveData();render();renderOverlay();return toast(ids.length+L(" Firmen angefragt"," firms asked"));}
  if(F.f==="q-offer"){const f=QFIRM(q,F.w);if(!f)return;const declined=(document.getElementById("fQX")||{}).checked,a=num(val("fQA"));
    if(!declined&&!(a>0))return fail(L("Offertbetrag eingeben oder «Firma hat abgesagt» wählen.","Enter the offer amount or choose «Firm declined».")+"","fQA");
    snap();const dr=S.qDraft&&S.qDraft.fid===f.id?S.qDraft:{};
    Object.assign(f,{status:declined?"absage":"erhalten",amount:a>0?r2(a):f.amount,rabatt:+val("fQR")||0,skonto:+val("fQS")||0,mwst:num(val("fQM"))==null?8.1:num(val("fQM")),date:val("fQD")||iso(TODAY),note:val("fQN")});
    if(dr.doc)f.doc=dr.doc;const st=num(val("fQStaff")),k=K(f.k);if(k&&st>0){k.staff=Math.round(st);f.staff=k.staff;}
    if(declined&&q.rec===f.id)q.rec=null;
    S.qDraft=null;S.form=null;S.quote=q.id;saveData();render();renderOverlay();return toast(declined?L("Absage vermerkt","Declined noted"):L("Offerte gespeichert","Offer saved"));}
  if(F.f==="q-award"){const fid=val("fQW"),f=QFIRM(q,fid);if(!f)return fail(L("Firma wählen.","Choose a firm."));const c=qCalc(f);
    snap();withP(q.pid,()=>ensureBkp(q.bkp));const w={id:newId("w"),pid:q.pid,k:f.k,bkp:q.bkp,sum:c.tot,ret:SET().ret,offer:null,quote:q.id};D.contracts.push(w);
    Object.assign(q,{award:fid,awardDate:val("fQAD")||iso(TODAY),w:w.id});
    S.form=null;S.quote=q.id;saveData();render();renderOverlay();return toast(L("Zuspruch an ","Awarded to ")+qFirmName(f)+L(": Werkvertrag angelegt",": contract created"),0,0,1);}
}

/* ---------- reading an offer: PDF text, Excel cells, photo kept as document ---------- */
function guessOffer(lines){
  const out={found:{}},txt=lines.join("\n"),pc=re=>{const m=txt.match(re);return m?Number(m[1].replace(",",".")):null;};
  const rab=pc(/rabatt[^\n%\d]{0,25}(\d{1,2}(?:[.,]\d{1,2})?)\s*%/i),sko=pc(/skonto[^\n%\d]{0,25}(\d{1,2}(?:[.,]\d{1,2})?)\s*%/i),mw=pc(/(?:mwst|mehrwertsteuer|mwst\.)[^\n%\d]{0,25}(\d{1,2}(?:[.,]\d{1,2})?)\s*%/i);
  if(rab!=null&&rab<30){out.rabatt=rab;out.found.rabatt=1;}if(sko!=null&&sko<10){out.skonto=sko;out.found.skonto=1;}if(mw!=null&&mw<20)out.mwst=mw;
  const stf=txt.match(/(\d{1,4})\s*(?:mitarbeitende|mitarbeiter(?:innen)?|angestellte|beschäftigte|fachleute)/i)||txt.match(/(?:mitarbeitende|mitarbeiter|angestellte|beschäftigte)[^\n\d]{0,20}(\d{1,4})/i);
  if(stf){out.staff=+stf[1];out.found.staff=1;}
  /* the offer amount before discount and VAT: a total line that says excl./ohne MWST, else the first total, else the largest amount */
  const amt=t=>[...String(t).matchAll(/(?:CHF|Fr\.?)?\s*(\d{1,3}(?:['’ ]\d{3})+|\d{3,})(?:[.,](\d{1,2}))?(?!\d)/g)].map(m=>Number(m[1].replace(/['’ ]/g,"")+"."+(m[2]||"00"))).filter(n=>n>=100&&n<1e8);
  let a=null;const ex=lines.find(l=>/(total|summe|offertsumme|offertbetrag|zwischentotal|netto)/i.test(l)&&/(exkl|ohne|excl|zzgl|zuzügl)/i.test(l)&&amt(l).length);
  if(ex){a=Math.max(...amt(ex));out.found.amount=1;}
  else{const t=lines.find(l=>/(total|offertsumme|offertbetrag|summe)/i.test(l)&&!/(inkl|incl|mwst|brutto)/i.test(l)&&amt(l).length);if(t){a=Math.max(...amt(t));out.found.amount=1;}
    else{const all=lines.flatMap(amt);if(all.length)a=Math.max(...all);}}
  if(a)out.amount=a;return out;}
async function readOffer(file,qid,fid){
  const q=QT(qid),f=QFIRM(q,fid);if(!f)return;let lines=null,kind="";
  try{if(isPdf(file)){kind="pdf";lines=await pdfText(file);}
    else if(/\.(xlsx|xls|csv)$/i.test(file.name)){kind="xls";await libXLSX();const wb=XLSX.read(await file.arrayBuffer(),{type:"array"});lines=wb.SheetNames.flatMap(n=>XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:"",raw:false}).map(r=>r.filter(x=>String(x).trim()!=="").join(" ")));}
    else if(/^image\//.test(file.type)){kind="img";}}catch(e){lines=null;}
  const did=newId("f");await FDB.put(did,file);DOCS().push({id:did,scope:"project",ref:q.pid,name:file.name,type:file.type||"application/octet-stream",size:file.size,date:iso(TODAY)});
  const g=lines&&lines.length?guessOffer(lines):{found:{}},n=Object.keys(g.found).length;
  const read=kind==="img"?L("Foto als Dokument abgelegt. Texterkennung von Fotos kommt mit dem Server; bitte den Betrag eintragen.","Photo stored as a document. Reading photos comes with the server; please enter the amount."):
    g.amount?L(`${n} Angaben erkannt. Bitte prüfen und bestätigen.`,`${n} details recognised. Please check and confirm.`):L("Im Dokument wurde kein Betrag gefunden. Bitte eintragen.","No amount found in the document. Please enter it.");
  S.qDraft=Object.assign({fid,doc:did,read,ok:kind!=="img"&&!!g.amount},g);saveData();
  S.form=null;S.quote=qid;openForm("q-offer",qid,fid);}

/* ---------- PDF for the client and the emails ---------- */
async function quotePDF(q){
  const p=D.projects.find(x=>x.id===q.pid);await libsPDF();
  const {jsPDF}=window.jspdf,doc=new jsPDF({unit:"mm",format:"a4",orientation:"landscape"}),F=D.firm,rk=qRanked(q),got=rk.filter(x=>x.tot!=null),av=qAvail(q),best=got[0];
  const T=(x,X,Y,o)=>doc.text(String(x),X,Y,o||{}),font=(sz,b)=>{doc.setFont("helvetica",b?"bold":"normal");doc.setFontSize(sz);},gray=on=>doc.setTextColor(on?110:20);
  const fit=(x,w)=>{x=String(x);if(doc.getTextWidth(x)<=w)return x;while(x.length>3&&doc.getTextWidth(x+"…")>w)x=x.slice(0,-1);return x.trimEnd()+"…";};
  let y=18;font(10,true);T(F.name||"",20,y);font(9);[F.street,[F.zip,F.city].filter(Boolean).join(" "),F.phone,F.email].filter(Boolean).forEach((l,n)=>T(l,20,y+5+n*4.5));
  font(9);[p.client,p.cstreet,[p.czip,p.ccity].filter(Boolean).join(" ")].filter(Boolean).forEach((l,n)=>T(l,200,y+n*4.8));
  y=50;font(15,true);T(L("Offertvergleich ","Offer comparison ")+qName(q),20,y);font(9);gray(1);T(L("Projekt: ","Project: ")+[p.name,p.place].filter(Boolean).join(", ")+L(" · Stand "," · as of ")+fdate(iso(TODAY))+L(" · verfügbar CHF "," · available CHF ")+nf2.format(av),20,y+6);gray(0);
  y=68;const C=[20,32,104,128,158,185,212,236,277],H=[L("Rang","Rank"),L("Firma","Firm"),L("Mitarbeiter","Staff"),L("Offerte","Offer"),L("Rabatt","Discount"),L("Skonto","Cash disc."),"MWST",L("Total inkl. MWST","Total incl. VAT"),L("Differenz zum Budget","vs. budget")];
  font(8,true);H.forEach((h,i)=>T(h,C[i],y,i>=2?{align:"right"}:{}));y+=2;doc.setLineWidth(.2);doc.line(20,y,277,y);y+=6;
  rk.forEach((x,i)=>{const f=x.f,k=K(f.k)||{},rec=q.rec===f.id;font(9,rec);
    if(rec){doc.setFillColor(235,245,238);doc.rect(19,y-4.6,259,7,"F");}
    T(x.tot!=null?String(i+1):"·",C[0],y);T(fit(qFirmName(f)+(f.status==="absage"?L(" (abgesagt)"," (declined)"):""),68),C[1],y);T(k.staff||"–",C[2],y,{align:"right"});
    if(x.tot!=null){T(nf2.format(x.a),C[3],y,{align:"right"});T((+f.rabatt||0)+" % · "+nf2.format(x.rab),C[4],y,{align:"right"});T((+f.skonto||0)+" % · "+nf2.format(x.sko),C[5],y,{align:"right"});T(nf2.format(x.mw),C[6],y,{align:"right"});font(9,true);T(nf2.format(x.tot),C[7],y,{align:"right"});font(9,rec);const d=r2(av-x.tot);if(d<0)doc.setTextColor(180,40,30);T((d>=0?"+ ":"- ")+nf2.format(Math.abs(d)),C[8],y,{align:"right"});gray(0);}
    else{gray(1);T(f.status==="absage"?L("keine Offerte","no offer"):L("Offerte ausstehend","offer outstanding"),C[3],y,{align:"right"});gray(0);}
    y+=7.5;if(f.note){font(7.5);gray(1);T(fit(f.note,120),C[1],y-3);gray(0);y+=2;}});
  doc.line(20,y-3,277,y-3);y+=4;font(7.5);gray(1);T(L("Rabatt auf die Offerte, Skonto auf den Betrag nach Rabatt, MWST auf den Nettobetrag; jeweils auf 5 Rappen gerundet. Beträge in CHF.","Discount on the offer, cash discount on the amount after discount, VAT on the net; each rounded to 5 Rappen. Amounts in CHF."),20,y);gray(0);y+=10;
  const r=q.rec&&got.find(x=>x.f.id===q.rec);
  if(r){doc.setDrawColor(47,125,79);doc.setLineWidth(.4);doc.roundedRect(20,y-5,257,16,2,2);font(10,true);T(L("Empfehlung zur Vergabe: ","Recommended award: ")+qFirmName(r.f)+", CHF "+nf2.format(r.tot)+L(" inkl. MWST"," incl. VAT"),25,y+1);font(9);
    const why=[r===best?L("günstigste Offerte","cheapest offer"):L("nicht die günstigste Offerte, siehe Bemerkung","not the cheapest offer, see note"),av?L("Reserve zum Budget CHF ","reserve to budget CHF ")+nf2.format(r2(av-r.tot)):""].filter(Boolean).join(" · ");T(why,25,y+7);doc.setDrawColor(0);y+=24;}
  font(9);T(L("Freundliche Grüsse","Kind regards"),20,y);font(9,true);T(F.name||"",20,y+5);
  const g=signer(0);doc.setLineWidth(.2);doc.line(20,y+22,110,y+22);font(8.5,true);T(g.name||L("Architekt","Architect"),20,y+26.5);
  doc.line(170,y+22,277,y+22);font(8.5,true);T(L("Bauherrschaft: Zuspruch an","Client: award to"),170,y+26.5);font(8);gray(1);T(L("Firma, Datum, Unterschrift","Firm, date, signature"),170,y+30.5);gray(0);
  doc.save(L("Offertvergleich","Offer-comparison")+"_BKP-"+q.bkp+"_"+String(p.name||"").replace(/[^\w]+/g,"-")+"_"+iso(TODAY)+".pdf");}
function openMail(to,subject,body){const a=document.createElement("a");a.href="mailto:"+encodeURIComponent(to||"").replace(/%40/g,"@")+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);a.rel="noopener";document.body.appendChild(a);a.click();a.remove();}
function qMailBH(q){const p=D.projects.find(x=>x.id===q.pid),r=q.rec&&qRanked(q).find(x=>x.f.id===q.rec),F=D.firm||{};
  const body=L(`Guten Tag\n\nIm Anhang erhalten Sie den Offertvergleich für ${qName(q)} im Projekt ${p.name}.\n\n${r?`Wir empfehlen die Vergabe an ${qFirmName(r.f)} für CHF ${nf2.format(r.tot)} inkl. MWST.\n\n`:""}Bitte teilen Sie uns mit, an welche Firma der Zuspruch gehen soll.\n\nFreundliche Grüsse\n${F.name||""}`,
    `Hello\n\nAttached is the offer comparison for ${qName(q)} in the project ${p.name}.\n\n${r?`We recommend awarding it to ${qFirmName(r.f)} for CHF ${nf2.format(r.tot)} incl. VAT.\n\n`:""}Please let us know which firm should be awarded.\n\nKind regards\n${F.name||""}`);
  openMail(p.cemail||"",L("Offertvergleich ","Offer comparison ")+qName(q)+" · "+p.name,body);}
function qMailFirm(q,f){const p=D.projects.find(x=>x.id===q.pid),k=K(f.k)||{},F=D.firm||{},yes=f.id===q.award;
  const body=yes?L(`Guten Tag\n\nVielen Dank für Ihre Offerte vom ${f.date?fdate(f.date):""} für ${qName(q)} im Projekt ${p.name}.\n\nWir freuen uns, Ihnen im Auftrag der Bauherrschaft den Zuspruch zu erteilen, Betrag CHF ${nf2.format(qCalc(f).tot)} inkl. MWST. Der Werkvertrag folgt.\n\nFreundliche Grüsse\n${F.name||""}`,
      `Hello\n\nThank you for your offer for ${qName(q)} in the project ${p.name}.\n\nOn behalf of the client we are pleased to award you the contract, CHF ${nf2.format(qCalc(f).tot)} incl. VAT. The contract follows.\n\nKind regards\n${F.name||""}`)
    :L(`Guten Tag\n\nVielen Dank für Ihre Offerte für ${qName(q)} im Projekt ${p.name}.\n\nDie Bauherrschaft hat sich für ein anderes Angebot entschieden. Wir danken Ihnen für Ihren Aufwand und freuen uns auf eine nächste Gelegenheit.\n\nFreundliche Grüsse\n${F.name||""}`,
      `Hello\n\nThank you for your offer for ${qName(q)} in the project ${p.name}.\n\nThe client has chosen another offer. Thank you for your effort; we look forward to a next opportunity.\n\nKind regards\n${F.name||""}`);
  openMail(k.email||"",(yes?L("Zuspruch ","Award "):L("Offerte ","Offer "))+qName(q)+" · "+p.name,body);}

/* ---------- project setup: never at zero, always the next step ---------- */
function setupSteps(p){return withP(p.id,()=>{const b=(p.budget||[]).length,ws=PC().length;return [
  {ok:true,t:L("Projekt angelegt","Project created")},
  {ok:b>0,t:L("Kostenvoranschlag hochladen","Upload the cost estimate"),s:L("Excel oder CSV","Excel or CSV"),imp:"kv"},
  {ok:QUOTES().some(q=>q.pid===p.id)||ws>0,t:L("Offerten einholen","Ask for offers"),s:L("ab CHF ","from CHF ")+nf0.format(qQMIN()),act:"nav",ex:'data-v="budget"'},
  {ok:ws>0,t:L("Werkverträge erfassen","Add contracts"),act:"form-e",ex:'data-f="e-wkv"'},
  {ok:PI().length>0,t:L("Erste Rechnung","First invoice"),act:"capture"}];});}
function setupCard(p){if(!ERF)return "";const st=setupSteps(p),n=st.filter(x=>x.ok).length;if(n===st.length)return "";const nx=st.find(x=>!x.ok);
  const btn=nx.imp?`<label class="btn primary">${nx.t}<input type="file" accept=".xlsx,.xls,.csv" data-imp="${nx.imp}" data-id="${p.id}"></label>`:`<button type="button" class="btn primary" data-act="${nx.act}" ${nx.ex||""}>${nx.t}</button>`;
  return `<section class="tnext setup"><div class="sh"><span class="kick">${L("Projekt einrichten","Set up the project")}</span><span class="when">${n} ${L("von","of")} ${st.length}</span></div>
    <div class="sprog" role="progressbar" aria-valuemin="0" aria-valuemax="${st.length}" aria-valuenow="${n}" aria-label="${L("Einrichtung","Setup")}"><i style="width:${n/st.length*100}%"></i></div>
    <ol class="ssteps">${st.map((x,i)=>`<li class="${x.ok?"done":x===nx?"now":""}"><span class="c" aria-hidden="true">${x.ok?"✓":i+1}</span><span>${x.t}</span>${x.s&&!x.ok?`<em>${x.s}</em>`:""}</li>`).join("")}</ol>
    <div class="bar-actions">${btn}</div></section>`;}

/* ---------- example data: two comparisons in the example project ---------- */
function seedQuotes(){if(!D.example||QUOTES().length)return;const p1=D.projects.find(p=>p.id==="p1");if(!p1)return;
  const firm=(name,o)=>{let k=D.contractors.find(x=>x.name===name);if(!k){k=Object.assign({id:newId("k"),name,street:"",zip:"",city:"",iban:"",email:"",phone:""},o||{});D.contractors.push(k);}else Object.assign(k,o||{});return k;};
  const z=firm("Gartenbau Zollinger AG",{staff:14,email:k_mail("gartenbau-zollinger")}),b=firm("Grünraum Baumann GmbH",{staff:8,email:k_mail("gruenraum-baumann")}),m=firm("Natur und Garten Meier",{staff:3,email:k_mail("garten-meier")});
  const h=firm("Abbruch Huber AG",{staff:22,email:k_mail("abbruch-huber")}),s=firm("Rückbau Steiner AG",{staff:11,email:k_mail("rueckbau-steiner")});
  const d=n=>addDays(iso(TODAY),-n);
  QUOTES().push({id:newId("q"),pid:"p1",bkp:"421",rec:null,sentBH:null,award:null,firms:[
    {id:newId("qf"),k:z.id,status:"erhalten",asked:d(30),date:d(12),amount:33850,rabatt:2,skonto:2,mwst:8.1,note:L("mit uns schon gearbeitet","worked with us before")},
    {id:newId("qf"),k:b.id,status:"erhalten",asked:d(30),date:d(9),amount:35200,rabatt:0,skonto:2,mwst:8.1},
    {id:newId("qf"),k:m.id,status:"erhalten",asked:d(30),date:d(15),amount:31900,rabatt:0,skonto:0,mwst:8.1,note:L("kleiner Betrieb, Termin knapp","small firm, tight schedule")}]});
  QUOTES().push({id:newId("q"),pid:"p1",bkp:"112",rec:null,sentBH:null,award:null,firms:[
    {id:newId("qf"),k:h.id,status:"erhalten",asked:d(20),date:d(6),amount:16400,rabatt:3,skonto:0,mwst:8.1},
    {id:newId("qf"),k:s.id,status:"angefragt",asked:d(20)}]});seedQuotes2();}
/* the demolition comparison as it is usually done: four firms asked, three offers in, one outstanding */
function seedQuotes2(){if(!D.example)return;const q=QUOTES().find(x=>x.pid==="p1"&&x.bkp==="112");if(!q||q.award||q.firms.length>=4)return;
  const d=n=>addDays(iso(TODAY),-n),add=(name,staff,slug,o)=>{let k=D.contractors.find(x=>x.name===name);if(!k){k={id:newId("k"),name,street:"",zip:"",city:"",iban:"",email:k_mail(slug),phone:"",staff};D.contractors.push(k);}
    if(!q.firms.some(f=>f.k===k.id))q.firms.push(Object.assign({id:newId("qf"),k:k.id,asked:d(20)},o));};
  add("Demontage Keller GmbH",6,"demontage-keller",{status:"erhalten",date:d(4),amount:17900,rabatt:2,skonto:2,mwst:8.1});
  add("Brunner Rückbau AG",15,"brunner-rueckbau",{status:"erhalten",date:d(3),amount:18800,rabatt:0,skonto:3,mwst:8.1});}
const k_mail=s=>"offerten@"+s+".example";
