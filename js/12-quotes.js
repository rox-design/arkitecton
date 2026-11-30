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
  const q=QT(S.quote);if(!q)return "";const av=qAvail(q),rk=qRanked(q),best=rk.find(x=>x.tot!=null),st=qState(q);
  const pct=v=>(v>0?"+ ":"")+nf1(v)+" %";
  const rows=rk.map((x,i)=>{const f=x.f,k=K(f.k)||{},has=x.tot!=null,isRec=q.rec===f.id,isAw=q.award===f.id,diff=has?r2(av-x.tot):null;
    const stTxt=f.status==="absage"?L("abgesagt","declined"):has?L("Offerte ","Offer ")+(f.date?fdate(f.date):""):L("angefragt ","asked ")+(f.asked?fdate(f.asked):"");
    return `<div class="qr${isRec?" rec":""}${f.status==="absage"?" off":""}" role="row">
      <span class="qrk" role="cell">${has?i+1:"·"}</span>
      <button type="button" class="qfn" role="cell" data-act="q-offer" data-id="${q.id}" data-c="${f.id}"><b>${esc(qFirmName(f))}</b>${isAw?`<span class="qtag aw">${L("Zuspruch","Awarded")}</span>`:isRec?`<span class="qtag">${L("empfohlen","recommended")}</span>`:""}<small>${esc(stTxt)}${k.staff?" · "+k.staff+" "+L("Mitarbeiter","staff"):""}${f.doc?" · PDF":""}</small></button>
      <span class="qn" role="cell" data-l="${L("Offerte","Offer")}">${has?nf2.format(x.a):"–"}</span>
      <span class="qn" role="cell" data-l="${L("Rabatt","Discount")}">${has?(+f.rabatt||0)+" %"+(x.rab?" · "+nf2.format(x.rab):""):"–"}</span>
      <span class="qn" role="cell" data-l="${L("Skonto","Cash disc.")}">${has?(+f.skonto||0)+" %"+(x.sko?" · "+nf2.format(x.sko):""):"–"}</span>
      <span class="qn" role="cell" data-l="MWST">${has?nf2.format(x.mw):"–"}</span>
      <span class="qn qt" role="cell" data-l="Netto">${has?nf2.format(x.tot):"–"}</span>
      <span class="qn" role="cell" data-l="${L("zur günstigsten","vs. cheapest")}">${has?(best&&x.f===best.f?L("günstigste","cheapest"):pct((x.tot/best.tot-1)*100)):"–"}</span>
      <span class="qn ${diff==null?"":diff>=0?"l-ok":"l-crit"}" role="cell" data-l="${L("zum Budget","vs. budget")}">${diff==null?"–":(diff>=0?"+ ":"− ")+nf2.format(Math.abs(diff))}</span>
      <span class="qa" role="cell">${has&&!q.award&&f.status!=="absage"?`<button type="button" class="btn sm${isRec?" primary":""}" data-act="q-rec" data-id="${q.id}" data-c="${f.id}" aria-pressed="${isRec}">${isRec?L("Empfohlen","Recommended"):L("Empfehlen","Recommend")}</button>`:!has&&f.status!=="absage"?`<label class="btn sm">${L("Offerte hochladen","Upload offer")}<input type="file" accept=".pdf,application/pdf,.xlsx,.xls,.csv,image/*" data-imp="qoffer" data-id="${q.id}|${f.id}"></label>`:""}</span></div>`;}).join("");
  /* the one main action, following the state (paved path) */
  const main={ask:`<button type="button" class="btn primary" data-act="q-ask" data-id="${q.id}">${L("Firmen anfragen","Ask firms")}</button>`,
    wait:`<button type="button" class="btn primary" data-act="q-ask" data-id="${q.id}">${L("Weitere Firma anfragen","Ask another firm")}</button>`,
    rec:`<span class="hint">${L("Firma mit «Empfehlen» wählen, dann geht der Vergleich an die Bauherrschaft.","Pick a firm with «Recommend», then the comparison goes to the client.")}</span>`,
    send:`<button type="button" class="btn primary" data-act="q-send" data-id="${q.id}">${L("Vergleich an die Bauherrschaft (PDF und E-Mail)","Comparison to the client (PDF and email)")}</button>`,
    award:`<button type="button" class="btn primary" data-act="q-award" data-id="${q.id}">${L("Zuspruch eintragen","Record the award")}</button>`,
    inform:`<button type="button" class="btn primary" data-act="q-inform" data-id="${q.id}">${L("Firmen informieren","Inform the firms")}</button>`,
    done:q.w?`<button type="button" class="btn primary" data-act="q-contract" data-id="${q.id}">${L("Werkvertrag öffnen","Open contract")}</button>`:""}[st.k];
  const side=st.k==="send"||st.k==="award"||st.k==="inform"||st.k==="done"?`<button type="button" class="btn" data-act="q-pdf" data-id="${q.id}">${L("PDF","PDF")}</button>`:"";
  const b=qBudget(q)||{},avTxt=b.kvr!=null&&b.kvr!==""?L(`KV revidiert, ursprünglich CHF ${nf0.format(b.kv||0)}`,`revised estimate, originally CHF ${nf0.format(b.kv||0)}`):L("Kostenvoranschlag","cost estimate");
  return `<div class="scrim" data-act="close"></div><div class="sheet wide qsheet" role="dialog" aria-modal="true" aria-labelledby="qT">
    <div class="ohead"><div><h2 id="qT" style="font-size:1.125rem;font-weight:500">${L("Offertvergleich","Offer comparison")} · ${esc(qName(q))}</h2><div class="sub">${dot(st.c==="ok"?"ok":st.c==="n"?"n":"warn")} ${esc(st.t)}</div></div><button type="button" class="x" data-act="close" aria-label="${L("Schliessen","Close")}">×</button></div>
    <div class="obody"><div class="qav"><span>${L("Verfügbar","Available")}</span><b>${chf(av)}</b><small>${esc(avTxt)}${q.sentBH?" · "+L("an Bauherrschaft am ","sent to client on ")+fdate(q.sentBH):""}</small></div>
      ${q.firms.length?`<div class="qtab" role="table"><div class="qr qh" role="row"><span role="columnheader">${L("Rang","Rank")}</span><span role="columnheader">${L("Firma","Firm")}</span><span role="columnheader">${L("Offerte","Offer")}</span><span role="columnheader">${L("Rabatt","Discount")}</span><span role="columnheader">${L("Skonto","Cash disc.")}</span><span role="columnheader">MWST</span><span role="columnheader">Netto</span><span role="columnheader">${L("zur günstigsten","vs. cheapest")}</span><span role="columnheader">${L("zum Budget","vs. budget")}</span><span></span></div>${rows}</div>`
      :`<div class="empty"><span>${L("Noch keine Firma angefragt. Üblich sind 3 bis 5 Offerten; die Firmen aus Ihrem Büro mit dieser Arbeitsgattung stehen zur Auswahl.","No firm asked yet. 3 to 5 offers are usual; the firms in your office with this trade are suggested.")}</span></div>`}
      ${q.firms.length&&!q.award?`<button type="button" class="ghost qadd" data-act="q-ask" data-id="${q.id}">${L("＋ Firma anfragen","＋ Ask a firm")}</button>`:""}
      <p class="hint">${L("Netto inkl. MWST, Rabatt und Skonto auf 5 Rappen gerundet. Eine Zeile antippen, um die Offerte einzutragen oder zu ändern.","Net incl. VAT, discount and cash discount rounded to 5 Rappen. Tap a row to enter or change the offer.")}</p></div>
    <div class="ofoot">${side}${main||""}</div></div>`;}

/* ---------- forms of the comparison, the combined contract form and the simpler entries ---------- */
const pks=(id,opts,cur,o={})=>`<div class="pks${o.multi?" multi":""}" role="${o.multi?"group":"radiogroup"}" data-for="${id}">${opts.map(([v,l,s])=>{const on=o.multi?(cur||[]).includes(v):String(cur)===String(v);return `<button type="button" class="pk${on?" on":""}" role="${o.multi?"checkbox":"radio"}" aria-checked="${on}" data-act="pk" data-for="${id}" data-v="${esc(v)}"${o.multi?' data-m="1"':""}><span>${l}</span>${s?`<small>${s}</small>`:""}</button>`;}).join("")}</div><input type="hidden" id="${id}" value="${esc(o.multi?(cur||[]).join(","):cur==null?"":cur)}">`;
const pkLab=(t,auto)=>`<span class="l">${t}${auto?` <span class="auto">${auto}</span>`:""}</span>`;
const more=(t,body,open)=>`<details class="fmore wide"${open?" open":""}><summary>${t}</summary><div class="fields">${body}</div></details>`;
/* firms from the office, those that already did this trade first */
function firmsFor(bkp,except){const did=new Set(D.contracts.filter(w=>String(w.bkp).slice(0,2)===String(bkp).slice(0,2)).map(w=>w.k));
  return D.contractors.filter(k=>!(except||[]).includes(k.id)).sort((a,b)=>(did.has(b.id)?1:0)-(did.has(a.id)?1:0)||a.name.localeCompare(b.name));}
function erfFormDef(F){
  const p=P();
  if(F.f==="project"&&!F.id){return {title:L("Neues Projekt","New project"),save:L("Projekt anlegen","Create project"),
    body:fld("fName",L("Projektname","Project name"),"",{wide:true,req:true,ph:L("z. B. MFH Zugerstrasse 5, Zug","e.g. Zugerstrasse 5, Zug")})
      +`<div class="f wide"><label for="fPlace">${L("Ort","Place")} <span class="auto" id="fPlaceAuto" hidden>${L("aus dem Namen erkannt","taken from the name")}</span></label><input id="fPlace" name="fPlace" placeholder="${L("aus dem Namen erkannt","taken from the name")}"></div>`
      +more(L("Weitere Angaben: Bauherrschaft, Beschreibung","More: client, description"),fld("fClient",L("Bauherrschaft","Client"),"",{wide:true})+fld("fCStreet",L("Adresse","Address"),"",{wide:true,ph:L("Strasse und Nr.","Street and no.")})+fld("fCZip",L("PLZ","Postcode"),"",{mode:"numeric"})+fld("fCCity",L("Ort","Town"),"")+fld("fCEmail",L("E-Mail Bauherrschaft","Client email"),"",{type:"email",wide:true,hint:L("Für den Offertvergleich und den Kostenstand.","For the offer comparison and the cost status.")})+fld("fDesc",L("Beschreibung","Description"),"",{wide:true,ph:L("z. B. Umbau Einfamilienhaus","e.g. house conversion")}))};}
  if(F.f==="invoice"&&!F.rep){const ws=PC();if(!ws.length)return null;
    const sel=F.id&&CW(F.id)?F.id:ws[0].k,w0=CW(sel),n=D.invoices.filter(i=>i.w===(w0&&w0.id)&&i.type==="akonto"&&live(i)).length+1;
    return {title:L("Rechnung erfassen","Add invoice"),save:L("Rechnung erfassen","Add invoice"),
      body:`<div class="f wide">${pkLab(L("Handwerker","Contractor"),L("mit Werkvertrag in diesem Projekt","with a contract in this project"))}${pks("fK",ws.map(w=>[w.k,esc((K(w.k)||{}).name||""),"BKP "+esc(w.bkp)]),sel)}</div>`
        +`<div class="f wide">${pkLab(L("Art","Type"),L(`nächste: Akonto ${n}`,`next: progress ${n}`))}${pks("fType",[["akonto","Akonto "+n],["schluss",L("Schlussrechnung","Final invoice")],["regie",L("Regie","Time & materials")]],"akonto")}</div>`
        +fld("fAmt",L("Betrag CHF","Amount CHF"),"",{mode:"decimal",req:true,wide:true})
        +`<div class="f wide fsum"><span>${L("Heute, ","Today, ")+fdate(iso(TODAY))} · ${L("zahlbar in ","payable in ")+SET().term+L(" Tagen"," days")}</span></div>`
        +more(L("Weitere Angaben: Datum, Frist, Rechnungsnummer, Referenz","More: date, due date, number, reference"),fld("fDate",L("Datum","Date"),iso(TODAY),{type:"date"})+fld("fDue",L("Fällig am","Due"),addDays(iso(TODAY),SET().term),{type:"date"})+fld("fNo",L("Rechnungsnummer","Invoice number"),"")+fld("fRef",L("Referenz","Reference"),"",{wide:true}))};}
  if(F.f==="e-wkv"){const rows=budgetRows().filter(r=>r.none),pre=F.id||((rows.find(r=>r.kv>0)||rows[0]||{}).b||{}).bkp||"";
    const fs=firmsFor(pre).slice(0,6),k0=F.k||"";
    return {title:L("Werkvertrag erfassen","Add contract"),save:L("Werkvertrag speichern","Save contract"),
      body:`<div class="f wide">${pkLab(L("Arbeitsgattung","Trade"),rows.length?L("noch nicht vergeben","not awarded yet"):"")}${rows.length?pks("fBkp",rows.slice(0,8).map(r=>[r.b.bkp,esc(r.b.bkp+" "+tx(r.b)),r.kv?"KV "+chf(r.kv,false):""]),pre):`<input type="hidden" id="fBkp" value="">`}</div>`
        +`<div class="f wide">${pkLab(L("Firma","Firm"),L("aus Ihrem Büro","from your office"))}${pks("fKid",fs.map(k=>[k.id,esc(k.name),k.staff?k.staff+" "+L("Mitarbeiter","staff"):""]).concat([["new",L("＋ Neue Firma","＋ New firm")]]),k0||(fs[0]?"":"new"))}</div>`
        +fld("fNewName",L("Name der neuen Firma","Name of the new firm"),"",{wide:true,hint:L("Adresse und IBAN übernimmt arkitecton aus der ersten QR-Rechnung dieser Firma.","arkitecton takes address and IBAN from this firm's first QR bill.")})
        +fld("fSum",L("Werkvertragssumme CHF","Contract sum CHF"),F.sum||"",{mode:"decimal",req:true,wide:true})
        +`<div class="f wide">${pkLab(L("Rückbehalt","Retention"))}${pks("fRet",[["0","0 %"],["5","5 %"],["10","10 %"]],String(SET().ret||0))}</div>`
        +more(L("Weitere Angaben: andere BKP, Adresse, IBAN, E-Mail, Mitarbeiter","More: other BKP, address, IBAN, email, staff"),`<div class="f wide"><label for="fBkpO">${L("Andere BKP-Position","Other BKP item")}</label><select id="fBkpO"><option value="">${L("wie oben gewählt","as chosen above")}</option>${bkpOptions("")}</select></div>`+fld("fStreet",L("Strasse","Street"),"",{wide:true})+fld("fZip",L("PLZ","ZIP"),"",{mode:"numeric"})+fld("fCity",L("Ort","City"),"")+fld("fIban","IBAN","",{wide:true})+fld("fEmail",L("E-Mail","Email"),"",{type:"email"})+fld("fStaff",L("Anzahl Mitarbeiter","Number of staff"),"",{mode:"numeric"}))};}
  if(F.f==="q-ask"){const q=QT(F.id);if(!q)return null;const fs=firmsFor(q.bkp,q.firms.map(f=>f.k)).slice(0,10);
    return {title:L("Firmen anfragen · ","Ask firms · ")+qName(q),save:L("Anfragen","Ask"),
      body:`<div class="f wide">${pkLab(L("Firmen","Firms"),L("aus Ihrem Büro, mehrere wählbar","from your office, several possible"))}${fs.length?pks("fQK",fs.map(k=>[k.id,esc(k.name),k.staff?k.staff+" "+L("Mitarbeiter","staff"):""]),[],{multi:true}):`<input type="hidden" id="fQK" value="">`}</div>`
        +fld("fQNew",L("Neue Firma (Name)","New firm (name)"),"",{wide:true,hint:L("Üblich sind 3 bis 5 Offerten. Die Firmen erscheinen als «angefragt»; ihre Offerten laden Sie hoch, sobald sie da sind.","3 to 5 offers are usual. The firms show as «asked»; upload their offers once they arrive.")})};}
  if(F.f==="q-offer"){const q=QT(F.id),f=QFIRM(q,F.w);if(!f)return null;const k=K(f.k)||{},dr=S.qDraft&&S.qDraft.fid===f.id?S.qDraft:{},src=dr.found||{};
    const v=(key,def)=>dr[key]!=null?dr[key]:f[key]!=null?f[key]:def,tag=key=>src[key]?` <span class="auto">${L("erkannt","recognised")}</span>`:dr.read&&key==="amount"?` <span class="auto warn">${L("bitte prüfen","please check")}</span>`:"";
    const rab=v("rabatt",0),sko=v("skonto",0);
    return {title:L("Offerte · ","Offer · ")+qFirmName(f),save:L("Offerte speichern","Save offer"),
      body:(dr.read?`<div class="notice wide"><span class="ic ${dr.ok?"ok":"warn"}" aria-hidden="true">${dr.ok?"✓":"!"}</span><span>${esc(dr.read)}</span></div>`:"")
        +(f.doc||dr.doc?"":`<div class="f wide"><label class="btn">${L("Offerte hochladen: PDF, Excel oder Foto","Upload offer: PDF, Excel or photo")}<input type="file" accept=".pdf,application/pdf,.xlsx,.xls,.csv,image/*" data-imp="qoffer" data-id="${q.id}|${f.id}"></label></div>`)
        +`<div class="f wide"><label for="fQA">${L("Offertbetrag CHF, ohne MWST","Offer amount CHF, excl. VAT")}${tag("amount")}</label><input id="fQA" inputmode="decimal" autocomplete="off" value="${v("amount","")===""?"":nf2.format(v("amount",""))}" data-q="1"></div>`
        +`<div class="f">${pkLab(L("Rabatt","Discount")+tag("rabatt"))}${pks("fQR",[["0","0 %"],["2","2 %"],["3","3 %"],["5","5 %"],["7","7 %"]],String(rab))}</div>`
        +`<div class="f">${pkLab(L("Skonto","Cash discount")+tag("skonto"))}${pks("fQS",[["0","0 %"],["2","2 %"],["3","3 %"]],String(sko))}</div>`
        +`<div class="f wide"><div class="calc" id="qCalc"></div></div>`
        +fld("fQStaff",L("Anzahl Mitarbeiter der Firma","Firm's number of staff")+(src.staff?` <span class="auto">${L("erkannt","recognised")}</span>`:k.staff?` <span class="auto">${L("wie letztes Mal","as last time")}</span>`:""),v("staff",k.staff||""),{mode:"numeric"})
        +more(L("Weitere Angaben: MWST, Datum, Bemerkung, Absage","More: VAT, date, note, declined"),fld("fQM",L("MWST %","VAT %"),v("mwst",8.1),{mode:"decimal"})+fld("fQD",L("Offerteingang","Offer received"),v("date",iso(TODAY)),{type:"date"})+fld("fQN",L("Bemerkung","Note"),v("note",""),{wide:true,ph:L("z. B. mit uns schon gearbeitet","e.g. worked with us before")})+`<label class="chk wide"><input type="checkbox" id="fQX"${f.status==="absage"?" checked":""}> ${L("Firma hat abgesagt","Firm declined")}</label>`)};}
  if(F.f==="q-award"){const q=QT(F.id);if(!q)return null;const got=qRanked(q).filter(x=>x.tot!=null);
    return {title:L("Zuspruch · ","Award · ")+qName(q),save:L("Zuspruch speichern und Werkvertrag anlegen","Save award and create contract"),
      body:`<div class="f wide">${pkLab(L("Die Bauherrschaft vergibt an","The client awards to"),q.rec?L("Ihre Empfehlung ist vorgewählt","your recommendation is preselected"):"")}${pks("fQW",got.map(x=>[x.f.id,esc(qFirmName(x.f)),"CHF "+nf2.format(x.tot)]),q.rec||(got[0]&&got[0].f.id))}</div>`
        +fld("fQAD",L("Datum des Entscheids","Date of the decision"),iso(TODAY),{type:"date"})
        +`<p class="hint wide">${L("arkitecton legt den Werkvertrag mit dem Netto-Betrag inkl. MWST an. Danach informieren Sie alle Firmen per E-Mail.","arkitecton creates the contract with the net amount incl. VAT. Then you inform all firms by email.")}</p>`};}
  if(F.f==="q-inform"){const q=QT(F.id);if(!q)return null;
    return {title:L("Firmen informieren · ","Inform firms · ")+qName(q),noSubmit:true,
      body:`<p class="hint wide">${L("Jede Mail ist fertig geschrieben und öffnet sich in Ihrem Mailprogramm. Mit dem Server gehen sie direkt ab der Adresse Ihres Büros.","Each email is written and opens in your mail program. With the server they go out directly from your office address.")}</p><div class="rows wide">`
        +q.firms.map(f=>{const yes=f.id===q.award,k=K(f.k)||{};return `<div class="row qinf">${dot(f.informed?"ok":"n")}<span class="rt">${esc(qFirmName(f))}</span><span class="rm">${yes?L("Zusage","Award"):L("Absage","Not chosen")}${k.email?" · "+esc(k.email):" · "+L("E-Mail fehlt","email missing")}</span><span class="ra">${f.informed?L("informiert ","informed ")+fdate(f.informed):`<button type="button" class="btn sm${yes?" primary":""}" data-act="q-mail" data-id="${q.id}" data-c="${f.id}">${L("Mail öffnen","Open email")}</button>`}</span></div>`;}).join("")+`</div>`};}
  if(F.f==="person"&&!F.id){return null;}
  return null;}
function qCalcUpdate(){const el=document.getElementById("qCalc");if(!el)return;const o={amount:num(val("fQA"))||0,rabatt:+val("fQR")||0,skonto:+val("fQS")||0,mwst:val("fQM")===""?8.1:num(val("fQM"))};const c=qCalc(o);
  el.innerHTML=`<span>${L("Rabatt","Discount")} ${o.rabatt} %</span><span class="r">− ${nf2.format(c.rab)}</span><span>${L("Skonto","Cash discount")} ${o.skonto} %</span><span class="r">− ${nf2.format(c.sko)}</span><span>MWST ${nf1(o.mwst||0)} %</span><span class="r">${nf2.format(c.mw)}</span><span class="tot">${L("Netto inkl. MWST","Net incl. VAT")}</span><span class="r tot">CHF ${nf2.format(c.tot)}</span>`;}
function erfSubmit(F,fail,backTo){
  if(F.f==="e-wkv"){
    let bkp=val("fBkpO")||val("fBkp");if(!bkp)return fail(L("Arbeitsgattung wählen.","Choose the trade."));
    const sum=num(val("fSum"));if(!(sum>0))return fail(L("Werkvertragssumme eingeben.","Enter the contract sum."),"fSum");
    let kid=val("fKid");const nn=val("fNewName");
    if((!kid||kid==="new")&&!nn)return fail(L("Firma wählen oder Namen der neuen Firma eingeben.","Choose a firm or enter the new firm's name."),"fNewName");
    snap();
    if(!kid||kid==="new"){const k={id:newId("k"),name:nn,street:val("fStreet"),zip:val("fZip"),city:val("fCity"),iban:val("fIban"),email:val("fEmail"),phone:""};const st=num(val("fStaff"));if(st>0)k.staff=Math.round(st);D.contractors.push(k);kid=k.id;}
    else{const k=K(kid);[["street","fStreet"],["zip","fZip"],["city","fCity"],["iban","fIban"],["email","fEmail"]].forEach(([a,b])=>{if(val(b))k[a]=val(b);});const st=num(val("fStaff"));if(st>0)k.staff=Math.round(st);}
    ensureBkp(bkp);const w={id:newId("w"),pid:D.pid,k:kid,bkp,sum:r2(sum),ret:+val("fRet")||0};D.contracts.push(w);
    closeAll();S.kid=kid;S.wid=null;S.ktab="konto";go("handwerker");S.kid=kid;saveData();render();return toast(L("Werkvertrag gespeichert","Contract saved"),0,0,1);}
  const q=QT(F.id);if(!q)return;
  if(F.f==="q-ask"){const ids=val("fQK").split(",").filter(Boolean),nn=val("fQNew");if(!ids.length&&!nn)return fail(L("Mindestens eine Firma wählen oder eine neue eintragen.","Choose at least one firm or enter a new one."));
    snap();if(nn){const k={id:newId("k"),name:nn,street:"",zip:"",city:"",iban:"",email:"",phone:""};D.contractors.push(k);ids.push(k.id);}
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
  y=68;const C=[20,32,104,128,158,185,212,236,277],H=[L("Rang","Rank"),L("Firma","Firm"),L("Mitarbeiter","Staff"),L("Offerte","Offer"),L("Rabatt","Discount"),L("Skonto","Cash disc."),"MWST",L("Netto inkl. MWST","Net incl. VAT"),L("Differenz zum Budget","vs. budget")];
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
    {id:newId("qf"),k:s.id,status:"angefragt",asked:d(20)}]});}
const k_mail=s=>"offerten@"+s+".example";
