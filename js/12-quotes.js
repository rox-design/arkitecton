/* arkitecton · Offertvergleich (Devisieren) und vereinfachte Erfassung. Aus dem Entwurf «erfassung», übernommen am 30.11.2026.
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
/* discount and cash discount apply to the work only; expenses (travel, lodging) come on top without discount, billed as effectively spent */
/* contracts created before 08.12.2026 with the cash discount deducted from the price: listed for Rox before any migration */
function wvSkontoAffected(){return D.contracts.filter(w=>w.quote).map(w=>{const q=QT(w.quote),f=q&&(q.firms||[]).find(x=>x.k===w.k);if(!f||!(+f.skonto))return null;const c=qCalc(f);return Math.abs(w.sum-c.totSk)<0.01?{w,q,f,now:w.sum,new:c.totWV}:null;}).filter(Boolean);}
/* cash discount is uncertain and never in the main amount (Entscheid Rox 08.12.2026): tot is the price after discount, without cash discount,
   used for the ranking, the comparison with the cost estimate and the contract; totSk is the price if paid in time, shown below it */
function qCalc(o){const a=+o.amount||0,sp=+o.spesen||0,vr=o.mwst==null||o.mwst===""?8.1:+o.mwst,rab=r05(a*(+o.rabatt||0)/100),sko=r05((a-rab)*(+o.skonto||0)/100),net=r2(a-rab+sp),mw=r05(net*vr/100),netSk=r2(net-sko),mwSk=r05(netSk*vr/100),tot=r2(net+mw);
  return {a,sp,rab,sko,net,mw,tot,netSk,mwSk,totSk:r2(netSk+mwSk),netWV:net,mwWV:mw,totWV:tot};}
const skLine=x=>x&&x.sko?L("mit Skonto ","with cash discount ")+nf2.format(x.totSk):"";
const qGot=f=>f.status==="erhalten"&&f.amount>0;
const qQMIN=()=>{const s=(D&&D.settings)||{};return typeof s.quoteMin==="number"?s.quoteMin:1000;};
/* offers are asked for construction work (BKP 1 to 4); permits, fees and insurance (5) are not tendered this way */
const qWorkBkp=b=>/^[1-4]/.test(String(b));
function qBudget(q){const p=D.projects.find(x=>x.id===q.pid);return p&&(p.budget||[]).find(x=>x.bkp===q.bkp)||null;}
function qAvail(q){const b=qBudget(q);if(!b)return 0;return b.kvr!=null&&b.kvr!==""?+b.kvr:(+b.kv||0);}
const qName=q=>{const b=qBudget(q);return "BKP "+q.bkp+" "+(b?tx(b):"");};
function qRanked(q){const got=q.firms.filter(qGot).map(f=>Object.assign({f},qCalc(f))).sort((a,b)=>a.tot-b.tot),rest=q.firms.filter(f=>!qGot(f)).map(f=>({f}));return got.concat(rest);}
/* where the comparison stands; one sentence and the one next step */
const qSent=f=>f.sent||f.informed||null;
const qOut=f=>f.out==="absage"||f.status==="absage";
function qState(q){
  const n=q.firms.length,got=q.firms.filter(qGot).length,open=q.firms.filter(f=>f.status==="angefragt"&&!qOut(f)).length;
  const pr=(q.prep||[]).length;
  if(pr)return {k:qPrepOf(q,"bh")?"bhprep":"prep",t:pr===1?L(`${L(...QPREPT[q.prep[0].kind])} vorbereitet: senden und bestätigen`,`${L(...QPREPT[q.prep[0].kind])} prepared: send and confirm`):L(`${pr} Mails vorbereitet: senden und bestätigen`,`${pr} emails prepared: send and confirm`),c:"warn"};
  if(q.award){const a=QFIRM(q,q.award);if(!q.wsent)return {k:"wv",t:L(`Zusage an ${qFirmName(a)}: Werkvertrag senden`,`Awarded to ${qFirmName(a)}: send the contract`),c:"warn"};
    const todo=q.firms.filter(f=>f.id!==q.award&&!qSent(f)).length;
    return todo?{k:"abs",t:L(`Werkvertrag gesendet: noch ${todo} ${todo>1?"Absagen":"Absage"} senden`,`Contract sent: ${todo} rejection(s) to send`),c:"warn"}:{k:"done",t:L("Vergeben, alle Firmen informiert","Awarded, all firms informed"),c:"ok"};}
  /* the client decides, the office carries it out: decision first, the contract after it (Entscheid Rox 08.12.2026) */
  if(q.dec){const a=QFIRM(q,q.dec.fid);return {k:"wvopen",t:L(`Zuschlag an ${qFirmName(a)} (Entscheid vom ${fdate(q.dec.d)}), Werkvertrag offen`,`Awarded to ${qFirmName(a)} (decision of ${fdate(q.dec.d)}), contract open`),c:"warn"};}
  if(!n)return {k:"ask",t:L("Offerten einholen","Ask for offers"),c:"warn"};
  const unsent=q.firms.filter(f=>f.status==="angefragt"&&!qOut(f)&&!f.reqSent).length;
  if(unsent)return {k:"req",t:L(`Anfrage an ${unsent} ${unsent>1?"Firmen":"Firma"} senden`,`Send the inquiry to ${unsent} firm(s)`),c:"warn"};
  if(open&&!got)return {k:"wait",t:L(`${open} von ${n} Offerten ausstehend`,`${open} of ${n} offers outstanding`),c:"n"};
  if(!q.sentBH)return {k:"send",t:L(`${got} von ${n} Offerten da: Vergleich an die Bauherrschaft senden`,`${got} of ${n} offers in: send the comparison to the client`),c:"warn"};
  return {k:"decide",t:L(`Entscheid der Bauherrschaft ausstehend, Vergleich gesendet am ${fdate(q.sentBH)}`,`Client's decision pending, comparison sent on ${fdate(q.sentBH)}`),c:"warn"};}
const qFirmName=f=>{if(!f)return "";const k=K(f.k);return k?k.name:(f.name||"");};
/* next steps for the project overview: positions without contract above the threshold, and every open comparison */
function quoteTasks(){if(!ERF||!P())return [];const out=[];
  budgetRows().forEach(r=>{const b=r.b,q=QOF(D.pid,b.bkp);
    if(q){const s=qState(q);if(s.k!=="done")out.push({act:"q-open",ex:`data-id="${q.id}"`,c:s.c==="n"?"n":"warn",title:esc("BKP "+b.bkp+" "+tx(b)),meta:esc(s.t),label:""});return;}
    if(r.none&&qWorkBkp(b.bkp)&&r.kv>=qQMIN())out.push({act:"q-new",ex:`data-id="${esc(b.bkp)}"`,c:"warn",title:esc("BKP "+b.bkp+" "+tx(b)),meta:L("Offerten einholen","Ask for offers"),label:"KV "+chf(r.kv,false)});});
  /* running comparisons first: they wait on the architect, new ones can wait */
  return out.filter(t=>t.act==="q-open").concat(out.filter(t=>t.act!=="q-open"));}

/* ---------- the comparison sheet ---------- */
/* the history of the comparison: what was sent and decided, with dates (folded) */
function qLogHTML(q){const li=(q.log||[]).slice().reverse();if(!li.length&&!q.dec)return "";
  const nm=fid=>esc(qFirmName(QFIRM(q,fid))||"");
  const t=e=>({req:L("Anfrage an ","Inquiry to ")+nm(e.fid)+L(" gesendet"," sent"),abs:L("Absage an ","Rejection to ")+nm(e.fid)+L(" gesendet"," sent"),wv:L("Werkvertrag an ","Contract to ")+nm(e.fid)+L(" gesendet"," sent"),bh:L("Vergleich an die Bauherrschaft gesendet","Comparison sent to the client"),
    dec:L("Entscheid der Bauherrschaft erfasst: Zuschlag an ","Client's decision recorded: award to ")+nm(e.fid)+L(", Entscheid vom ",", decision of ")+fdate(e.dd)+(e.note?" ("+esc(e.note)+")":""),
    decchg:L("Entscheid geändert: Zuschlag an ","Decision changed: award to ")+nm(e.fid)+L(", Entscheid vom ",", decision of ")+fdate(e.dd)+(e.note?" ("+esc(e.note)+")":""),
    wvnew:L("Werkvertrag erstellt für ","Contract created for ")+nm(e.fid)})[e.k]||esc(e.k);
  return `<details class="qlog"><summary>${L("Verlauf","History")}</summary><div class="in"><dl class="kv">${li.map(e=>`<dt>${fdate(e.d)}</dt><dd>${t(e)}</dd>`).join("")}</dl></div></details>`;}
function quoteHTML(){
  const q=QT(S.quote);if(!q)return "";const av=qAvail(q),rk=qRanked(q),best=rk.find(x=>x.tot!=null),st=qState(q),open=!q.award&&!q.dec,decF=q.award||(q.dec&&q.dec.fid);
  /* one card per firm: name and facts left, the one number that decides (total incl. VAT) right; details live in the offer itself */
  const rows=rk.map((x,i)=>{const f=x.f,k=K(f.k)||{},has=x.tot!=null,off=qOut(f),isRec=q.rec===f.id,isAw=decF===f.id,pick=has&&open&&!off,sent=qSent(f);
    const pp=["req","abs","wv"].map(k=>qPrepOf(q,k,f.id)).find(Boolean);
    const st=pp?L(...QPREPT[pp.kind])+L(" vorbereitet am "," prepared on ")+fdate(pp.d)+L(", Versand noch nicht bestätigt",", sending not confirmed yet"):isAw&&q.wsent?L("Werkvertrag gesendet am ","contract sent on ")+fdate(q.wsent):sent&&!isAw?L("Absage gesendet am ","rejection sent on ")+fdate(sent):f.status==="absage"?L("hat abgesagt","declined"):has?L("Offerte vom ","offer of ")+(f.date?fdate(f.date):""):f.reqSent?L("angefragt am ","asked on ")+fdate(f.reqSent)+(f.due?L(" · Offerte bis "," · offer by ")+fdate(f.due):""):L("Anfrage noch nicht gesendet","Inquiry not sent yet");
    const meta=st;
    const dv=has&&av?(x.tot/av-1)*100:null,cmp=dv==null?"":(dv>0?L(`${nf1(dv)} % über KV`,`${nf1(dv)} % over estimate`):L(`${nf1(-dv)} % unter KV`,`${nf1(-dv)} % under estimate`));
    const tag=isAw?`<span class="qtag aw">${L("Zuschlag","Awarded")}</span>`:isRec?`<span class="qtag">${L("Empfehlung","Recommended")}</span>`:"";
    const main=`<span class="qrk" aria-hidden="true">${has&&!off?i+1:""}</span><span class="qm"><span class="qnm">${esc(qFirmName(f))}${tag}</span><small>${esc(meta)}</small></span>`
      +(has?`<span class="qv"><b class="${x.tot>av?"l-crit":""}">${nf2.format(x.tot)}</b>${x.sko?`<small>${esc(skLine(x))}</small>`:""}<small class="${dv>0?"l-crit":""}">${esc(cmp)}</small></span>`:off||!f.reqSent?"":`<span class="qv"><small class="qpend${f.reqSent&&f.due&&f.due<iso(TODAY)?" l-crit":""}">${f.reqSent?(f.due&&f.due<iso(TODAY)?L("überfällig","overdue"):L("ausstehend","outstanding")):L("nicht gesendet","not sent")}</small></span>`);
    const body=pick?`<button type="button" class="qpick" data-act="q-rec" data-id="${q.id}" data-c="${f.id}" aria-pressed="${isRec}" aria-label="${esc(qFirmName(f)+L(" als Empfehlung markieren"," mark as recommended"))}">${main}</button>`:`<div class="qpick">${main}</div>`;
    const b=(act,t,pri)=>`<button type="button" class="btn sm${pri?" primary":""}" data-act="${act}" data-id="${q.id}" data-c="${f.id}">${t}</button>`;
    const upl=()=>`<label class="btn sm">${L("Offerte hochladen","Upload offer")}<input type="file" accept=".pdf,application/pdf,.xlsx,.xls,.csv,image/*" data-imp="qoffer" data-id="${q.id}|${f.id}"></label>`;
    let acts="";
    const reo={req:"q-req",abs:"q-no",wv:"q-wv"};
    if(pp)acts=`<button type="button" class="btn sm primary" data-act="q-sent" data-id="${q.id}" data-c="${f.id}" data-v="${pp.kind}">${L("Ich habe die Mail gesendet","I sent the email")}</button>`+b(reo[pp.kind],L("Mail nochmals öffnen","Open email again"));
    /* an offer often comes without a request from arkitecton (phone, own email): it can be uploaded right away */
    else if(open&&!has&&!off&&!f.reqSent)acts=b("q-req",L("Anfrage senden","Send inquiry"),true)+upl();
    else if(open&&!has&&!off)acts=upl();
    else if(q.award&&isAw&&!q.wsent)acts=b("q-wv",L("Werkvertrag senden","Send contract"),true);
    else if(!open&&!isAw&&!sent)acts=b("q-no",L("Absage senden","Send rejection"));
    return `<li class="qc${isRec||isAw?" on":""}${off||(!open&&!isAw)?" off":""}"><div class="qtop">${body}<button type="button" class="ib qmore" data-act="q-more" data-id="${q.id}" data-c="${f.id}" aria-haspopup="menu" aria-label="${esc(L("Weitere Aktionen für ","More actions for ")+qFirmName(f))}">${ico("more")}</button></div>${acts?`<div class="qacts">${acts}</div>`:""}</li>`;}).join("");
  const nextAbs=q.firms.find(f=>f.id!==q.award&&!qSent(f)),recF=QFIRM(q,q.rec);
  /* the one main action, always at the bottom, saying what it does */
  /* the footer only carries what concerns the whole comparison; what concerns one firm stays on its card (no double buttons) */
  const main={ask:[`q-ask`,L("Firmen anfragen","Ask firms")],
    send:[`q-send`,L("Vergleich an die Bauherrschaft senden","Send comparison to the client")],
    decide:[`q-decide`,L("Entscheid der Bauherrschaft erfassen","Record the client's decision")],
    wvopen:[`q-wvnew`,L("Werkvertrag erstellen","Create contract")],
    bhprep:[`q-sentbh`,L("Ich habe die Mail gesendet","I sent the email")],
    req:null,wait:null,prep:null,
    done:q.w?[`q-contract`,L("Werkvertrag öffnen","Open contract")]:null}[st.k]||(open&&q.firms.some(qGot)?[`q-send`,L("Vergleich an die Bauherrschaft senden","Send comparison to the client")]:null);
  const pdf=st.k==="bhprep"?`<button type="button" class="btn" data-act="q-send" data-id="${q.id}">${L("Mail nochmals öffnen","Open email again")}</button>`:st.k==="send"?`<button type="button" class="btn" data-act="q-decide" data-id="${q.id}">${L("Entscheid der Bauherrschaft erfassen","Record the client's decision")}</button>`:st.k==="decide"?`<button type="button" class="btn" data-act="q-pdf" data-id="${q.id}">${L("Vergleich als PDF","Comparison as PDF")}</button>`:st.k==="wvopen"?`<button type="button" class="btn" data-act="q-decide" data-id="${q.id}">${L("Entscheid ändern","Change decision")}</button>`:q.w&&q.award?`<button type="button" class="btn" data-act="q-wvpdf" data-id="${q.id}">${L("Werkvertrag als PDF","Contract as PDF")}</button>`:"";
  const b=qBudget(q)||{},bud=b.kvr!=null&&b.kvr!==""?L("KV revidiert","revised estimate"):L("Kostenvoranschlag","cost estimate"),diff=best?r2(av-best.tot):null;
  return `<div class="scrim" data-act="close"></div><div class="sheet wide qsheet" role="dialog" aria-modal="true" aria-labelledby="qT">
    <div class="ohead"><div><h2 id="qT">${L("Offertvergleich","Offer comparison")}</h2><div class="sub">${esc(qName(q))}${q.dec?" · "+L("Entscheid der Bauherrschaft vom ","Client's decision of ")+fdate(q.dec.d):""}</div></div><button type="button" class="x" data-act="close" aria-label="${L("Schliessen","Close")}">×</button></div>
    <div class="obody">
      <div class="qstate">${dot(st.c==="ok"?"ok":st.c==="n"?"n":"warn")}<span>${esc(st.t)}</span></div>
      <div class="qkpi"><div><span>${esc(bud)}</span><b>${chf(av,false)}</b></div>${best?`<div><span>${L("Günstigste","Cheapest")}</span><b>${chf(best.tot,false)}</b><small class="${diff>=0?"l-ok":"l-crit"}">${diff>=0?L(`${nf0.format(diff)} unter Budget`,`${nf0.format(diff)} under budget`):L(`${nf0.format(-diff)} über Budget`,`${nf0.format(-diff)} over budget`)}</small></div>`:""}</div>
      ${q.firms.length?`<div class="qhead"><span>${L("Firma","Firm")}</span><span>${L("Total inkl. MWST","Total incl. VAT")}</span></div><ol class="qlist">${rows}</ol>`
      :`<div class="empty"><span>${L("Noch keine Firma angefragt. Üblich sind 3 bis 5 Offerten.","No firm asked yet. 3 to 5 offers are usual.")}</span></div>`}
      ${open&&q.firms.length&&q.firms.filter(f=>f.status!=="absage").length<3?`<p class="qfew">${L(`Erst ${q.firms.filter(f=>f.status!=="absage").length===1?"1 Firma":q.firms.filter(f=>f.status!=="absage").length+" Firmen"} angefragt. Üblich sind 3 bis 5 Offerten.`,`Only ${q.firms.filter(f=>f.status!=="absage").length} firms asked. 3 to 5 offers are usual.`)}</p>`:""}
      ${q.firms.length&&open?`<button type="button" class="ghost qadd" data-act="q-ask" data-id="${q.id}">${L("＋ Firma anfragen","＋ Ask a firm")}</button>`:""}
      ${open&&q.firms.some(qGot)?`<p class="hint">${L("Eine Firma antippen markiert sie als Empfehlung für die Bauherrschaft.","Tapping a firm marks it as recommended to the client.")}</p>`:""}
      ${qLogHTML(q)}
    </div>
    ${pdf||main?`<div class="ofoot qfoot">${pdf}${main?`<button type="button" class="btn primary" data-act="${main[0]}" data-id="${q.id}">${main[1]}</button>`:""}</div>`:""}</div>`;}

/* ---------- search field with suggestions (combobox): instead of long lists of firms ---------- */
/* items: [{v,l,s,top}]; top = shown before typing (e.g. firms that did this trade). Value: ids, or "new:<name>" for a firm typed in */
const CBX={};
function cbx(id,items,cur,o={}){CBX[id]={items,o};const vals=o.multi?(cur||[]):(cur?[cur]:[]);
  return `<div class="cbx${o.multi?" multi":""}" data-for="${id}"><div class="cbsel">${vals.map(v=>cbChip(id,v)).join("")}</div>
    <input type="search" class="cbin" id="${id}_q" role="combobox" aria-expanded="false" aria-controls="${id}_l" aria-autocomplete="list" autocomplete="off" placeholder="${esc(o.ph||L("Name suchen","Search name"))}"${!o.multi&&vals.length?" hidden":""}>
    <div class="cbl" id="${id}_l" role="listbox" hidden></div></div><input type="hidden" id="${id}" value="${esc(vals.join(","))}">`;}
/* the chosen values of a search field; a name typed but not picked counts only when it matches an existing firm exactly (B16).
   Anything else is never created silently: cbAsk asks «Neue Firma … anlegen?» and shows similar names. */
function cbVals(id){const ids=val(id).split(",").filter(Boolean),t=val(id+"_q");if(!t)return ids;
  const hit=D.contractors.find(k=>k.name.trim().toLowerCase()===t.toLowerCase());return hit&&!ids.includes(hit.id)?ids.concat([hit.id]):ids;}
/* place from the project name (B17): «Haus Lindenweg 5, Thalwil» or «Haus Lindenweg 5 Thalwil» → Thalwil; nothing recognised, nothing guessed */
function placeFromName(n){n=String(n||"").trim();const m=n.match(/,\s*([^,]{2,})$/)||n.match(/\b\d+[a-zA-Z]?\s+([A-ZÄÖÜ][^\d,]{1,})$/);return m?m[1].trim():"";}
function cbUnmatched(id){const t=val(id+"_q");return t&&!D.contractors.some(k=>k.name.trim().toLowerCase()===t.toLowerCase())?t:"";}
function similarFirms(t){const w=t.toLowerCase().split(/[^a-zäöüéèà0-9]+/).filter(x=>x.length>=3&&!/^(gmbh|ag|und|co|sa|sagl)$/.test(x));
  return D.contractors.filter(k=>{const n=k.name.toLowerCase();return w.some(x=>n.includes(x))||n.includes(t.toLowerCase());}).slice(0,3);}
function cbAsk(id,t,fail){fail(L(`Neue Firma «${t}» anlegen?`,`Create new firm «${t}»?`),id+"_q");
  const f=document.getElementById(id+"_q"),box=f&&f.closest(".f");if(!box)return;const sim=similarFirms(t);
  const b=(v,l,pri)=>`<button type="button" class="btn sm${pri?" primary":""}" data-act="cb-pick" data-for="${id}" data-v="${esc(v)}">${esc(l)}</button>`;
  const d=document.createElement("div");d.className="cbask";
  d.innerHTML=(sim.length?`<p class="hint">${L("Ähnliche Firmen:","Similar firms:")}</p><div class="chips">${sim.map(k=>b(k.id,k.name)).join("")}</div>`:"")+`<div class="chips">${b("new:"+t,L(`Ja, «${t}» neu anlegen`,`Yes, create «${t}»`),true)}</div>`;
  box.appendChild(d);}
function cbLabel(id,v){if(String(v).startsWith("new:"))return {l:v.slice(4),s:L("neu","new")};const it=(CBX[id]||{items:[]}).items.find(x=>x.v===v);return it||{l:v,s:""};}
function cbChip(id,v){const it=cbLabel(id,v);return `<span class="cbc"><span>${esc(it.l)}${it.s?`<small>${esc(it.s)}</small>`:""}</span><button type="button" class="cbx-rm" data-act="cb-rm" data-for="${id}" data-v="${esc(v)}" aria-label="${esc(it.l)+L(" entfernen"," remove")}">×</button></span>`;}
function cbRender(inp){const box=inp.closest(".cbx"),id=box.dataset.for,c=CBX[id];if(!c)return;const fold=x=>String(x||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
  const q=inp.value.trim(),have=document.getElementById(id).value.split(",").filter(Boolean),free=c.items.filter(x=>!have.includes(x.v));
  const opt=x=>`<button type="button" class="cbo" role="option" data-act="cb-pick" data-for="${id}" data-v="${esc(x.v)}"><span>${esc(x.l)}</span>${x.s?`<small>${esc(x.s)}</small>`:""}</button>`;
  const exact=c.items.some(x=>fold(x.l)===fold(q));let h="";
  if(q)h=free.filter(x=>fold(x.l).includes(fold(q))).slice(0,8).map(opt).join("");
  else if(c.o.grouped){/* one heading per trade: the chosen trade first and open, the others closed below */
    const sel=c.o.sel||"",codes=[...new Set(free.flatMap(x=>x.g))].sort(),order=(sel?[sel]:[]).concat(codes.filter(x=>x!==sel)).concat(free.some(x=>!x.g.length)?[""]:[]);
    c.o.open=c.o.open||{};const op=x=>(x===sel&&c.o.open[x]!==false)||c.o.open[x]===true;
    h=order.map(g=>{const its=free.filter(x=>g?x.g.includes(g):!x.g.length),o=op(g);
      return `<div class="cbg"><button type="button" class="cbgh" data-act="cb-grp" data-for="${id}" data-v="${esc(g)}" aria-expanded="${o}">${esc(tradeHead(g))}<span class="n">${its.length}</span></button>${o?(its.length?its.map(opt).join(""):`<div class="cbh">${L("Noch keine Firma für diese Arbeit. Namen eingeben für eine andere oder neue Firma.","No firm for this work yet. Type a name to choose another or a new firm.")}</div>`):""}</div>`;}).join("");}
  else{const top=free.filter(x=>x.top),rest=free.filter(x=>!x.top);
    if(top.length&&c.o.topLabel)h+=`<div class="cbh">${esc(c.o.topLabel)}</div>`;h+=top.map(opt).join("");
    if(c.o.tradeOnly){if(!top.length)h+=`<div class="cbh">${L("Noch keine Firma für diese Arbeit. Namen eingeben, um eine andere oder neue Firma zu wählen.","No firm for this work yet. Type a name to choose another or a new firm.")}</div>`;else h+=`<div class="cbh">${L("Andere Firmen: Namen eingeben","Other firms: type a name")}</div>`;}
    else{if(rest.length&&top.length)h+=`<div class="cbh">${L("Alle weiteren Firmen","All other firms")}</div>`;h+=rest.map(opt).join("");}}
  if(q.length>=3&&c.o.allowNew&&!exact)h+=`<button type="button" class="cbo new" role="option" data-act="cb-pick" data-for="${id}" data-v="${esc("new:"+q)}"><span>＋ «${esc(q)}» ${L("neu erfassen","as new firm")}</span></button>`;
  if(!h&&q)h=`<div class="cbh">${L("Keine Firma gefunden","No firm found")}</div>`;
  const l=box.querySelector(".cbl"),was=l.hidden;if(c.o.grouped)l.setAttribute("role",q?"listbox":"group");l.innerHTML=h;l.hidden=!h;inp.setAttribute("aria-expanded",String(!!h));if(h&&was)requestAnimationFrame(()=>{const r=l.getBoundingClientRect();if(r.bottom>innerHeight-90)inp.scrollIntoView({block:"start",behavior:"smooth"});});}
function cbSet(id,v,add){const box=document.querySelector(`.cbx[data-for="${id}"]`),hid=document.getElementById(id);if(!box||!hid)return;const c=CBX[id]||{o:{}};
  let vals=hid.value.split(",").filter(Boolean);
  if(add){vals=c.o.multi?vals.concat(vals.includes(v)?[]:[v]):[v];}else vals=vals.filter(x=>x!==v);
  hid.value=vals.join(",");box.querySelector(".cbsel").innerHTML=vals.map(x=>cbChip(id,x)).join("");
  const inp=box.querySelector(".cbin");inp.value="";box.querySelector(".cbl").hidden=true;inp.setAttribute("aria-expanded","false");
  {const f=box.closest(".f");if(f)f.querySelectorAll(".cbask,.ferr").forEach(x=>x.remove());inp.removeAttribute("aria-invalid");}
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
/* only firms that build: whoever only ever invoiced fees or insurance (BKP 5, e.g. the municipality's building office, the insurer) is not asked for offers */
const qBuilder=k=>{const ws=D.contracts.filter(w=>w.k===k.id);return !ws.length||ws.some(w=>!/^5/.test(String(w.bkp)));};
function firmTrades(kid){const g=new Set();D.contracts.forEach(w=>{if(w.k===kid)g.add(String(w.bkp).slice(0,2));});QUOTES().forEach(q=>{if(q.firms.some(f=>f.k===kid&&qGot(f)))g.add(String(q.bkp).slice(0,2));});return g;}
/* firms that only bill fees and insurance (BKP 5, building incidentals: authorities, insurers) never do construction work */
const firmOnlyFees=kid=>{const t=[...firmTrades(kid)];return t.length>0&&t.every(x=>x[0]==="5");};
function firmItems(bkp,except){const g=String(bkp).slice(0,2);
  return D.contractors.filter(k=>!(except||[]).includes(k.id)&&!(firmOnlyFees(k.id)&&g[0]!=="5")).map(k=>{const t=firmTrades(k.id),w=D.contracts.find(x=>x.k===k.id&&String(x.bkp).slice(0,2)===g);
    return {v:k.id,l:k.name,s:[w?"BKP "+w.bkp:t.size?"BKP "+[...t].sort().join(", "):"",].filter(Boolean).join(" · "),top:t.has(g),only:!t.has(g)};}).sort((a,b)=>(b.top?1:0)-(a.top?1:0)||a.l.localeCompare(b.l));}

/* firms grouped by trade (B54): the trade of a firm is what it did for the office, as three-digit BKP item
   (contracts and received offers), e.g. 285; a firm with several trades is in each group */
const bkp3=c=>String(c||"").split(".")[0].slice(0,3);
function firmCodes(kid){const g=new Set();D.contracts.forEach(w=>{if(w.k===kid&&w.bkp)g.add(bkp3(w.bkp));});QUOTES().forEach(q=>{if(q.firms.some(f=>f.k===kid&&qGot(f)))g.add(bkp3(q.bkp));});return [...g].sort();}
/* second line: only what the app knows for sure, the running projects with a contract of this firm */
function firmLine(kid){const ps=[...new Set(D.contracts.filter(w=>w.k===kid).map(w=>w.pid))].map(id=>D.projects.find(p=>p.id===id)).filter(p=>p&&!p.closed);
  return !ps.length?"":ps.length===1?L("Werkvertrag im Projekt ","Contract in project ")+ps[0].name:L(`Werkverträge in ${ps.length} laufenden Projekten`,`Contracts in ${ps.length} running projects`);}
const firmItemsByTrade=()=>D.contractors.map(k=>({v:k.id,l:k.name,s:firmLine(k.id),g:firmCodes(k.id)})).sort((a,b)=>a.l.localeCompare(b.l));
const tradeHead=c=>c?(bkpCat(c)||"")+" · BKP "+c:L("Ohne Fachgebiet","No trade yet");
/* ---------- forms of the comparison, the combined contract form and the simpler entries ---------- */
const pks=(id,opts,cur,o={})=>`<div class="pks${o.multi?" multi":""}${o.sm?" sm":""}${o.pct?" pct":""}${o.chip?" pkchip":""}" role="${o.multi?"group":"radiogroup"}" data-for="${id}">${opts.map(([v,l,s])=>{const on=o.multi?(cur||[]).includes(v):String(cur)===String(v);return `<button type="button" class="pk${on?" on":""}" role="${o.multi?"checkbox":"radio"}" aria-checked="${on}" data-act="pk" data-for="${id}" data-v="${esc(v)}"${o.multi?' data-m="1"':""}><span>${l}</span>${s?`<small>${s}</small>`:""}</button>`;}).join("")}</div><input type="hidden" id="${id}" value="${esc(o.multi?(cur||[]).join(","):cur==null?"":cur)}">`;
/* percent picker: the usual values to tap, «Anderer» opens a field for any other value (10 %, 2.5 %) */
const pctPick=(id,label,vals,cur)=>{const c=+cur||0,known=vals.some(v=>v===c);return pks(id,vals.map(v=>[String(v),v+" %"]).concat([["x",L("Anderer","Other")]]),known?String(c):"x",{sm:true,pct:true})
  +`<div class="pkx" data-when="${id}=x"${known?" hidden":""}><input id="${id}x" inputmode="decimal" autocomplete="off" aria-label="${esc(label)} %" value="${known?"":esc(pf(c))}" placeholder="${L("z. B. 10","e.g. 10")}"><span aria-hidden="true">%</span></div>`;};
const pf=v=>new Intl.NumberFormat("de-CH",{maximumFractionDigits:2}).format(+v||0);
const pctVal=id=>{const v=val(id);const n=v==="x"?num(val(id+"x")):+v;return n>0&&n<100?n:0;};
const pkLab=(t,auto)=>`<span class="l">${t}${auto?` <span class="auto">${auto}</span>`:""}</span>`;
/* data-when="id=a|b": shown while the hidden value of id is a or b */
const whenOn=(w,id,v)=>String(w).slice(id.length+1).split("|").includes(String(v));
const more=(t,body,open)=>`<details class="fmore wide"${open?" open":""}><summary>${t}</summary><div class="fields">${body}</div></details>`;
const fctx=t=>`<p class="fctx wide">${t}</p>`;
function erfFormDef(F){
  const p=P();
  if(F.f==="project"&&!F.id){return {title:L("Neues Projekt","New project"),save:L("Projekt anlegen","Create project"),
    body:fld("fName",L("Projektname","Project name"),"",{wide:true,req:true,ph:L("z. B. MFH Zugerstrasse 5, Zug","e.g. Zugerstrasse 5, Zug")})
      +`<div class="f wide"><label for="fPlace">${L("Ort","Place")} <span class="auto" id="fPlaceAuto" hidden>${L("aus dem Namen erkannt","taken from the name")}</span></label><input id="fPlace" name="fPlace" placeholder="${L("z. B. Thalwil","e.g. Thalwil")}"></div>`
      +more(L("Weitere Angaben: Bauherrschaft, Beschreibung","More: client, description"),fld("fClient",L("Bauherrschaft","Client"),"",{wide:true})+fld("fCStreet",L("Adresse","Address"),"",{wide:true,ph:L("Strasse und Nr.","Street and no.")})+fld("fCZip",L("PLZ","Postcode"),"",{mode:"numeric"})+fld("fCCity",L("Ort","Town"),"")+fld("fCEmail",L("E-Mail Bauherrschaft","Client email"),"",{type:"email",wide:true,hint:L("Für den Offertvergleich und den Kostenstand.","For the offer comparison and the cost status.")})+fld("fDesc",L("Beschreibung","Description"),"",{wide:true,ph:L("z. B. Umbau Einfamilienhaus","e.g. house conversion")}))};}
  if(F.f==="invoice"&&!F.rep){const ws=PC();if(!ws.length)return null;
    const sel=F.id&&CW(F.id)?F.id:ws[0].k,w0=CW(sel),n=D.invoices.filter(i=>i.w===(w0&&w0.id)&&i.type==="akonto"&&live(i)).length+1;
    return {title:L("Rechnung erfassen","Add invoice"),save:L("Rechnung erfassen","Add invoice"),
      body:`<div class="f wide qrfirst"><button type="button" class="btn" data-act="capture">${L("QR-Rechnung hochladen oder scannen","Upload or scan a QR bill")}</button><span class="hint">${L("Firma, Betrag und Referenz liest arkitecton aus dem QR-Code. Ohne QR-Code hier von Hand:","arkitecton reads firm, amount and reference from the QR code. Without a QR code, enter it here:")}</span></div>`
        +`<div class="f wide"><label for="fK_q">${L("Handwerker","Contractor")}</label>${cbx("fK",ws.map(w=>({v:w.k,l:(K(w.k)||{}).name||"",s:"BKP "+w.bkp,top:true})),F.id&&CW(F.id)?F.id:"",{ph:L("Handwerker mit Werkvertrag suchen","Search a contractor with a contract"),topLabel:L("Mit Werkvertrag in diesem Projekt","With a contract in this project")})}</div>`
        +`<div class="f wide">${pkLab(L("Art","Type"),L(`nächste: Akonto ${n}`,`next: progress ${n}`))}${pks("fType",[["akonto","Akonto "+n],["schluss",L("Schlussrechnung","Final invoice")],["regie",L("Regie","Time & materials")]],"akonto")}</div>`
        +fld("fAmt",L("Betrag CHF","Amount CHF"),"",{mode:"decimal",req:true,wide:true,ph:"0.00"})
        
        +more(L(`Datum heute, fällig in ${SET().term} Tagen · Nummer, Referenz`,`Dated today, due in ${SET().term} days · number, reference`),fld("fDate",L("Datum","Date"),iso(TODAY),{type:"date"})+fld("fDue",L("Fällig am","Due"),addDays(iso(TODAY),SET().term),{type:"date"})+fld("fNo",L("Rechnungsnummer","Invoice number"),"")+fld("fRef",L("Referenz","Reference"),"",{wide:true}))};}
  /* nothing preselected (B15): the trade is chosen by tapping, the not yet awarded BKP of the budget come first */
  if(F.f==="e-wkv"){const rows=budgetRows().filter(r=>r.none).sort((a,b)=>(b.kv>0)-(a.kv>0)),pre=F.id||"";
    const k0=F.k||"";
    return {title:L("Werkvertrag erfassen","Add contract"),save:L("Werkvertrag speichern","Save contract"),
      body:`<div class="f wide">${pkLab(L("Arbeitsgattung","Trade"),rows.length?L("noch nicht vergeben","not awarded yet"):"")}${rows.length?pks("fBkp",rows.slice(0,8).map(r=>[r.b.bkp,esc(r.b.bkp+" "+tx(r.b)),r.kv?"KV "+chf(r.kv,false):""]),pre):`<input type="hidden" id="fBkp" value="">`}</div>`
        +`<div class="f wide"><label for="fKid_q">${L("Firma","Firm")}</label>${cbx("fKid",firmItemsByTrade(),k0||"",{allowNew:true,grouped:true,sel:pre?bkp3(pre):"",ph:L("Firma suchen oder neue eingeben","Search a firm or type a new one")})}<span class="hint">${L("Eine neue Firma: Adresse und IBAN übernimmt arkitecton aus ihrer ersten QR-Rechnung.","A new firm: arkitecton takes address and IBAN from its first QR bill.")}</span></div>`
        +fld("fSum",L("Werkvertragssumme CHF","Contract sum CHF"),F.sum||"",{mode:"decimal",req:true,wide:true})
        +`<div class="f wide">${pkLab(L("Rückbehalt","Retention"),L("aus den Einstellungen","from the settings"))}${pks("fRet",[["0","0 %"],["5","5 %"],["10","10 %"]],String(SET().ret||0),{sm:true})}</div>`
        +more(L("Weitere Angaben: andere BKP, Adresse, IBAN, E-Mail, Mitarbeitende","More: other BKP, address, IBAN, email, staff"),`<div class="f wide"><label for="fBkpO">${L("Andere BKP-Position","Other BKP item")}</label><select id="fBkpO"><option value="">${L("wie oben gewählt","as chosen above")}</option>${bkpOptions("")}</select></div>`+fld("fStreet",L("Strasse","Street"),"",{wide:true})+fld("fZip",L("PLZ","ZIP"),"",{mode:"numeric"})+fld("fCity",L("Ort","City"),"")+fld("fIban","IBAN","",{wide:true})+fld("fEmail",L("E-Mail","Email"),"",{type:"email"})+fld("fStaff",L("Anzahl Mitarbeiter","Number of staff"),"",{mode:"numeric"}))};}
  if(F.f==="q-ask"){const q=QT(F.id);if(!q)return null;const n=q.firms.filter(f=>f.status!=="absage").length;
    return {title:L("Firmen anfragen","Ask firms"),save:L("Weiter zur Anfrage","Continue to the inquiry"),
      body:fctx(esc(qName(q)))+`<div class="f wide"><label for="fQK_q">${L("Firmen","Firms")}${n<3?` <span class="auto">${n?L(`noch ${3-n} bis ${5-n}, üblich sind 3 bis 5 Offerten`,`${3-n} to ${5-n} more, 3 to 5 offers are usual`):L("üblich sind 3 bis 5 Offerten","3 to 5 offers are usual")}</span>`:""}</label>${cbx("fQK",firmItems(q.bkp,q.firms.map(f=>f.k)),[],{multi:true,allowNew:true,tradeOnly:true,ph:L("Firma suchen oder neue eingeben","Search a firm or type a new one"),topLabel:L("Firmen für diese Arbeit","Firms for this work")})}</div>`};}
  if(F.f==="q-offer"){const q=QT(F.id),f=QFIRM(q,F.w);if(!f)return null;const k=K(f.k)||{},dr=S.qDraft&&S.qDraft.fid===f.id?S.qDraft:{},src=dr.found||{};
    const v=(key,def)=>dr[key]!=null?dr[key]:f[key]!=null?f[key]:def,tag=key=>src[key]?` <span class="auto">${L("erkannt","recognised")}</span>`:dr.read&&key==="amount"?` <span class="auto warn">${L("bitte prüfen","please check")}</span>`:"";
    const rab=v("rabatt",0),sko=v("skonto",0);
    return {title:L("Offerte · ","Offer · ")+qFirmName(f),save:L("Offerte speichern","Save offer"),
      body:fctx(esc(qName(q))+" · "+L("Budget ","budget ")+chf(qAvail(q),false))+(dr.read?`<div class="notice wide"><span class="ic ${dr.ok?"ok":"warn"}" aria-hidden="true">${dr.ok?"✓":"!"}</span><span>${esc(dr.read)}</span></div>`:"")
        +(f.doc||dr.doc?"":`<div class="f wide"><label class="btn">${L("Offerte hochladen: PDF, Excel oder Foto","Upload offer: PDF, Excel or photo")}<input type="file" accept=".pdf,application/pdf,.xlsx,.xls,.csv,image/*" data-imp="qoffer" data-id="${q.id}|${f.id}"></label></div>`)
        +`<div class="f wide"><label for="fQA">${L("Offertbetrag CHF, ohne MWST","Offer amount CHF, excl. VAT")}${tag("amount")}</label><input id="fQA" inputmode="decimal" autocomplete="off" value="${v("amount","")===""?"":nf2.format(v("amount",""))}" data-q="1"></div>`
        +`<div class="f">${pkLab(L("Rabatt","Discount")+tag("rabatt"))}${pctPick("fQR",L("Rabatt","Discount"),[0,2,3,5,7],rab)}</div>`
        +`<div class="f">${pkLab(L("Skonto","Cash discount")+tag("skonto"))}${pctPick("fQS",L("Skonto","Cash discount"),[0,2,3],sko)}</div>`
        +fld("fQSD",L("Skonto bei Zahlung innert Tagen","Cash discount if paid within days")+tag("skoDays"),v("skoDays","")||"",{mode:"numeric",hint:L("Steht im Werkvertrag als Zahlungsbedingung, nicht abgezogen.","Goes into the contract as a payment term, not deducted.")})
        +fld("fQSp",L("Spesen CHF: Fahrt, Übernachtung","Expenses CHF: travel, lodging")+tag("spesen"),v("spesen","")===""||!+v("spesen",0)?"":nf2.format(v("spesen",0)),{mode:"decimal",wide:true,ph:"0.00",hint:L("Ohne Rabatt, im Werkvertrag nach effektivem Aufwand.","No discount; in the contract as effectively spent.")})
        +`<div class="f wide"><div class="calc" id="qCalc"></div></div>`
        +fld("fQStaff",L("Anzahl Mitarbeitende (ca.)","Number of staff (approx.)")+(src.staff?` <span class="auto">${L("erkannt","recognised")}</span>`:k.staff?` <span class="auto">${L("wie letztes Mal","as last time")}</span>`:""),v("staff",k.staff||""),{mode:"numeric"})
        +more(L("Weitere Angaben: MWST, Datum, Bemerkung, Absage","More: VAT, date, note, declined"),fld("fQM",L("MWST %","VAT %"),v("mwst",8.1),{mode:"decimal"})+fld("fQD",L("Offerteingang","Offer received"),v("date",iso(TODAY)),{type:"date"})+fld("fQN",L("Bemerkung","Note"),v("note",""),{wide:true,ph:L("z. B. mit uns schon gearbeitet","e.g. worked with us before")})+`<label class="chk wide"><input type="checkbox" id="fQX"${f.status==="absage"?" checked":""}> ${L("Firma hat abgesagt","Firm declined")}</label>`)};}
  /* step 1: the client's decision, firm and date; the office's recommendation is marked, not preselected */
  if(F.f==="q-decide"){const q=QT(F.id);if(!q)return null;const fs=qRanked(q).filter(x=>x.tot!=null&&!qOut(x.f)),cur=q.dec||{};
    return {title:L("Entscheid der Bauherrschaft","Client's decision"),save:L("Entscheid speichern","Save decision"),
      body:fctx(esc(qName(q)))+`<div class="f wide">${pkLab(L("Zuschlag an","Award to"))}${pks("fQDF",fs.map(x=>[x.f.id,esc(qFirmName(x.f)),"CHF "+nf2.format(x.tot)+(x.sko?" · "+skLine(x):"")+(q.rec===x.f.id?" · "+L("Empfehlung des Büros","office's recommendation"):"")]),cur.fid||"",{sm:false})}</div>`
        +fld("fQDD",L("Datum des Entscheids","Date of the decision"),cur.d||iso(TODAY),{type:"date"})
        +fld("fQDN",L("Notiz","Note"),cur.note||"",{wide:true,ph:L("z. B. am Telefon, in der Bausitzung","e.g. by phone, at the site meeting")})
        +`<p class="hint wide">${L("Danach erstellen Sie den Werkvertrag. Absagen an die übrigen Firmen gehen erst nach dem Entscheid.","Then you create the contract. Rejections to the other firms go out only after the decision.")}</p>`};}
  /* step 2: the contract, prefilled from the offer; cash discount is a payment term, not deducted */
  if(F.f==="q-award"){const q=QT(F.id);if(!q||!q.dec)return null;const f=QFIRM(q,q.dec.fid);if(!f)return null;const c=qCalc(f);
    return {title:L("Werkvertrag erstellen","Create contract"),save:L("Werkvertrag erstellen","Create contract"),
      body:fctx(esc(qFirmName(f))+" · "+esc(qName(q)))
        +`<div class="f wide"><dl class="kv"><dt>${L("Entscheid der Bauherrschaft","Client's decision")}</dt><dd>${fdate(q.dec.d)}${q.dec.note?" · "+esc(q.dec.note):""}</dd><dt>${L("Werkpreis inkl. MWST","Contract price incl. VAT")}</dt><dd>CHF ${nf2.format(c.totWV)}</dd>${c.rab?`<dt>${L("Rabatt","Discount")}</dt><dd>${pf(f.rabatt)} % ${L("abgezogen","deducted")}</dd>`:""}${c.sko?`<dt>${L("Skonto","Cash discount")}</dt><dd>${pf(f.skonto)} % ${f.skoDays?L("bei Zahlung innert "+f.skoDays+" Tagen","if paid within "+f.skoDays+" days"):L("laut Offerte","per offer")}, ${L("nicht abgezogen","not deducted")}</dd>`:""}${c.sp?`<dt>${L("Spesen","Expenses")}</dt><dd>${L("nach effektivem Aufwand","as effectively spent")}</dd>`:""}</dl></div>`
        +fld("fRet",L("Rückbehalt in %","Retention in %"),SET().ret,{mode:"decimal",hint:L("Aus den Einstellungen.","From the settings.")})
        +`<p class="hint wide">${L("arkitecton erstellt den Werkvertrag nach SIA-Norm 118 mit der Offerte im Anhang und bereitet die Mail an die Firma vor.","arkitecton creates the contract based on SIA 118 with the offer attached and prepares the email to the firm.")}</p>`};}
  if(F.f==="person"&&!F.id){return null;}
  return null;}
function qCalcUpdate(){const el=document.getElementById("qCalc");if(!el)return;const o={amount:num(val("fQA"))||0,spesen:num(val("fQSp"))||0,rabatt:pctVal("fQR"),skonto:pctVal("fQS"),mwst:val("fQM")===""?8.1:num(val("fQM"))};const c=qCalc(o);
  el.innerHTML=`<span>${L("Rabatt","Discount")} ${pf(o.rabatt)} %</span><span class="r">− ${nf2.format(c.rab)}</span><span>${L("Skonto","Cash discount")} ${pf(o.skonto)} %</span><span class="r">− ${nf2.format(c.sko)}</span>${c.sp?`<span>${L("Spesen, ohne Rabatt","Expenses, no discount")}</span><span class="r">+ ${nf2.format(c.sp)}</span>`:""}<span>MWST ${nf1(o.mwst||0)} %</span><span class="r">${nf2.format(c.mw)}</span><span class="tot">${L("Total inkl. MWST","Total incl. VAT")}</span><span class="r tot">CHF ${nf2.format(c.tot)}</span>`;}
function erfSubmit(F,fail,backTo){
  if(F.f==="e-wkv"){
    let bkp=val("fBkpO")||val("fBkp");if(!bkp)return fail(L("Arbeitsgattung antippen (oder unter «Weitere Angaben» eine andere BKP-Position wählen).","Tap the trade (or choose another BKP item under «More»)."));
    const sum=num(val("fSum"));if(!(sum>0))return fail(L("Werkvertragssumme eingeben.","Enter the contract sum."),"fSum");
    let kid=val("fKid");let nn=val("fNewName");if(kid.startsWith("new:")){nn=kid.slice(4);kid="new";}
    if(!kid&&!nn){kid=cbVals("fKid")[0]||"";if(!kid){const t=cbUnmatched("fKid");if(t)return cbAsk("fKid",t,fail);}}
    if((!kid||kid==="new")&&!nn)return fail(L("Firma suchen und wählen oder neue eingeben.","Search and choose a firm or type a new one."),"fKid_q");
    snap();
    if(!kid||kid==="new"){const k={id:newId("k"),name:nn,street:val("fStreet"),zip:val("fZip"),city:val("fCity"),iban:val("fIban"),email:val("fEmail"),phone:""};const st=num(val("fStaff"));if(st>0)k.staff=Math.round(st);D.contractors.push(k);kid=k.id;}
    else{const k=K(kid);[["street","fStreet"],["zip","fZip"],["city","fCity"],["iban","fIban"],["email","fEmail"]].forEach(([a,b])=>{if(val(b))k[a]=val(b);});const st=num(val("fStaff"));if(st>0)k.staff=Math.round(st);}
    ensureBkp(bkp);const w={id:newId("w"),pid:D.pid,k:kid,bkp,sum:r2(sum),ret:+val("fRet")||0};D.contracts.push(w);
    closeAll();S.kid=kid;S.wid=null;S.ktab="konto";go("handwerker");S.kid=kid;saveData();render();return toast(L("Werkvertrag gespeichert","Contract saved"),0,0,1);}
  const q=QT(F.id);if(!q)return;
  if(F.f==="q-ask"){let ids=cbVals("fQK");{const t=cbUnmatched("fQK");if(t)return cbAsk("fQK",t,fail);}if(!ids.length)return fail(L("Mindestens eine Firma suchen und wählen oder eine neue eingeben.","Search and choose at least one firm or type a new one."),"fQK_q");
    snap();ids=ids.map(v=>{if(!v.startsWith("new:"))return v;const k={id:newId("k"),name:v.slice(4),street:"",zip:"",city:"",iban:"",email:"",phone:""};D.contractors.push(k);return k.id;});
    ids.forEach(k=>{if(!q.firms.some(f=>f.k===k))q.firms.push({id:newId("qf"),k,status:"angefragt",asked:iso(TODAY)});});
    S.form=null;S.quote=q.id;saveData();render();const f1=q.firms.find(f=>f.status==="angefragt"&&!f.reqSent);if(f1)mailOpen(mailReq(q,f1));else renderOverlay();
    return toast(ids.length>1?L(`${ids.length} Firmen hinzugefügt: Anfragen senden`,`${ids.length} firms added: send the inquiries`):L("Firma hinzugefügt: Anfrage senden","Firm added: send the inquiry"));}
  if(F.f==="q-offer"){const f=QFIRM(q,F.w);if(!f)return;const declined=(document.getElementById("fQX")||{}).checked,a=num(val("fQA"));
    if(!declined&&!(a>0))return fail(L("Offertbetrag eingeben oder «Firma hat abgesagt» wählen.","Enter the offer amount or choose «Firm declined».")+"","fQA");
    snap();const dr=S.qDraft&&S.qDraft.fid===f.id?S.qDraft:{};
    Object.assign(f,{status:declined?"absage":"erhalten",amount:a>0?r2(a):f.amount,spesen:r2(num(val("fQSp"))||0),rabatt:pctVal("fQR"),skonto:pctVal("fQS"),skoDays:parseInt(val("fQSD"),10)||null,mwst:num(val("fQM"))==null?8.1:num(val("fQM")),date:val("fQD")||iso(TODAY),note:val("fQN")});
    if(dr.doc)f.doc=dr.doc;const st=num(val("fQStaff")),k=K(f.k);if(k&&st>0){k.staff=Math.round(st);f.staff=k.staff;}
    if(declined&&q.rec===f.id)q.rec=null;
    S.qDraft=null;S.form=null;S.quote=q.id;saveData();render();renderOverlay();return toast(declined?L("Absage vermerkt","Declined noted"):L("Offerte gespeichert","Offer saved"));}
  if(F.f==="q-decide"){const fid=val("fQDF"),d=val("fQDD"),note=(val("fQDN")||"").trim();if(!fid)return fail(L("Firma antippen.","Tap a firm."));if(!d)return fail(L("Datum des Entscheids fehlt.","Date of the decision missing."),"fQDD");
    if(q.award)return fail(L("Der Werkvertrag besteht schon.","The contract already exists."));
    snap();const ch=q.dec&&(q.dec.fid!==fid||q.dec.d!==d);q.dec={fid,d,note};(q.log=q.log||[]).push({d:iso(TODAY),k:ch?"decchg":"dec",fid,dd:d,note});saveData();
    S.form=null;S.quote=q.id;render();renderOverlay();return toast(L("Zuschlag an ","Awarded to ")+qFirmName(QFIRM(q,fid))+L(" erfasst · jetzt Werkvertrag erstellen"," recorded · now create the contract"),0,0,1);}
  if(F.f==="q-award"){if(!q.dec)return fail(L("Zuerst den Entscheid der Bauherrschaft erfassen.","First record the client's decision."));const f=QFIRM(q,q.dec.fid);if(!f)return fail(L("Firma fehlt.","Firm missing."));const c=qCalc(f),rt=num(val("fRet"));
    snap();withP(q.pid,()=>ensureBkp(q.bkp));const w={id:newId("w"),pid:q.pid,k:f.k,bkp:q.bkp,sum:c.totWV,ret:rt!=null&&rt>=0?rt:SET().ret,offer:null,quote:q.id,no:wvNext(q.pid)};if(f.doc){const dd=DOCS().find(x=>x.id===f.doc);w.offerPdf={doc:f.doc,sum:r2(c.a),date:f.date||iso(TODAY),name:dd?dd.name:""};}D.contracts.push(w);
    Object.assign(q,{award:f.id,awardDate:q.dec.d,w:w.id});(q.log=q.log||[]).push({d:iso(TODAY),k:"wvnew",fid:f.id});saveData();
    S.form=null;S.quote=q.id;contractPDF(q,{download:false}).catch(()=>{});mailOpen(mailWV(q));render();return toast(L("Werkvertrag für ","Contract for ")+qFirmName(f)+L(" erstellt"," created"),0,0,1);}
}

/* ---------- reading an offer: PDF text, Excel cells, photo kept as document ---------- */
function guessOffer(lines){
  const out={found:{}},txt=lines.join("\n"),pc=re=>{const m=txt.match(re);return m?Number(m[1].replace(",",".")):null;};
  /* «Rabatt 3 %» as well as «3 % Rabatt», «Skonto 2 %» as well as «2 % Skonto innert 10 Tagen» */
  const pc2=w=>{const a=pc(new RegExp(w+"[^\\n%\\d]{0,25}(\\d{1,2}(?:[.,]\\d{1,2})?)\\s*%","i"));return a!=null?a:pc(new RegExp("(\\d{1,2}(?:[.,]\\d{1,2})?)\\s*%\\s*"+w,"i"));};
  const rab=pc2("rabatt"),sko=pc2("skonto"),mw=pc(/(?:mwst|mehrwertsteuer|mwst\.)[^\n%\d]{0,25}(\d{1,2}(?:[.,]\d{1,2})?)\s*%/i);
  if(rab!=null&&rab<30){out.rabatt=rab;out.found.rabatt=1;}if(sko!=null&&sko<10){out.skonto=sko;out.found.skonto=1;const sd=txt.match(/skonto[^\n]{0,40}?innert\s*(\d{1,3})\s*tag/i)||txt.match(/innert\s*(\d{1,3})\s*tag[^\n]{0,30}?skonto/i);if(sd&&+sd[1]<=120){out.skoDays=+sd[1];out.found.skoDays=1;}}if(mw!=null&&mw<20)out.mwst=mw;
  const stf=txt.match(/(\d{1,4})\s*(?:mitarbeitende|mitarbeiter(?:innen)?|angestellte|beschäftigte|fachleute)/i)||txt.match(/(?:mitarbeitende|mitarbeiter|angestellte|beschäftigte)[^\n\d]{0,20}(\d{1,4})/i);
  if(stf){out.staff=+stf[1];out.found.staff=1;}
  /* the offer amount before discount and VAT: a total line that says excl./ohne MWST, else the first total, else the largest amount */
  const amt=t=>[...String(t).matchAll(/(?:CHF|Fr\.?)?\s*(\d{1,3}(?:['’ ]\d{3})+|\d{3,})(?:[.,](\d{1,2}))?(?!\d)/g)].map(m=>Number(m[1].replace(/['’ ]/g,"")+"."+(m[2]||"00"))).filter(n=>n>=100&&n<1e8);
  let a=null;const exI=lines.findIndex(l=>/(total|summe|offertsumme|offertbetrag|zwischentotal|netto)/i.test(l)&&/(exkl|ohne|excl|zzgl|zuzügl)/i.test(l)&&amt(l).length),ex=exI>=0?lines[exI]:null;
  if(ex){a=Math.max(...amt(ex));out.found.amount=1;}
  else{const t=lines.find(l=>/(total|offertsumme|offertbetrag|summe)/i.test(l)&&!/(inkl|incl|mwst|brutto)/i.test(l)&&amt(l).length);if(t){a=Math.max(...amt(t));out.found.amount=1;}
    else{const all=lines.flatMap(amt);if(all.length)a=Math.max(...all);}}
  const spl=lines.filter(l=>/(fahrt|übernachtung|uebernachtung|reise|spesen|hotel)/i.test(l)&&amt(l).length);
  if(spl.length){const sp=spl.map(l=>Math.max(...amt(l))).reduce((x,y)=>x+y,0);if(sp>0&&(!a||sp<a)){out.spesen=r2(sp);out.found.spesen=1;}}
  /* arkitecton calculates from the work before discount: a total excl. VAT already has the discount taken off and the expenses added, so both are reversed here (otherwise they would count twice) */
  if(ex&&a){const before=lines.slice(0,exI);
    const spIn=before.filter(l=>/(fahrt|übernachtung|uebernachtung|reise|spesen|hotel)/i.test(l)&&amt(l).length).map(l=>Math.max(...amt(l))).reduce((x,y)=>x+y,0);
    const rl=before.find(l=>/rabatt/i.test(l)&&amt(l).length),rAmt=rl?Math.max(...amt(rl)):0;
    let w=a-spIn;if(rAmt&&rAmt<w)w+=rAmt;else if(out.rabatt&&before.some(l=>/rabatt/i.test(l)))w=w/(1-out.rabatt/100);
    a=Math.round(w*20)/20;}
  if(a)out.amount=a;return out;}
/* the firm's details from its offer letterhead: only fills what arkitecton does not know yet */
function guessFirm(lines){const txt=lines.join("\n"),o={};
  const em=txt.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);if(em)o.email=em[0];
  const ph=txt.match(/(?:Tel(?:efon)?\.?|T)\s*:?\s*(\+?\d[\d ]{8,16}\d)/i);if(ph)o.phone=ph[1].replace(/\s+/g," ").trim();
  const ib=txt.match(/CH\d{2}(?:\s?[0-9A-Z]{4}){4}\s?[0-9A-Z]{1}/);if(ib)o.iban=ib[0];
  const i=lines.findIndex(l=>/^\s*(?:CH-)?\d{4}\s+[A-ZÄÖÜ][\wäöüéè .-]{1,30}$/.test(l));
  if(i>0){const m=lines[i].trim().replace(/^CH-/,"").match(/^(\d{4})\s+(.+)$/);o.zip=m[1];o.city=m[2].trim();if(/\d/.test(lines[i-1])&&lines[i-1].length<50)o.street=lines[i-1].trim();}
  return o;}
async function readOffer(file,qid,fid){
  const q=QT(qid),f=QFIRM(q,fid);if(!f)return;let lines=null,kind="";
  try{if(isPdf(file)){kind="pdf";lines=await pdfText(file);}
    else if(/\.(xlsx|xls|csv)$/i.test(file.name)){kind="xls";await libXLSX();const wb=XLSX.read(await file.arrayBuffer(),{type:"array"});lines=wb.SheetNames.flatMap(n=>XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:"",raw:false}).map(r=>r.filter(x=>String(x).trim()!=="").join(" ")));}
    else if(/^image\//.test(file.type)){kind="img";}}catch(e){lines=null;}
  const did=newId("f");await FDB.put(did,file);DOCS().push({id:did,scope:"doc",ref:q.pid,pid:q.pid,kid:f.k,kind:"of",name:file.name,type:file.type||"application/octet-stream",size:file.size,date:iso(TODAY)});
  const g=lines&&lines.length?guessOffer(lines):{found:{}},n=Object.keys(g.found).length;
  /* address, phone, email and IBAN of the firm come from the offer: no more typing them in */
  let filled=[];if(lines&&lines.length){const k=K(f.k),gf=guessFirm(lines);if(k)Object.keys(gf).forEach(x=>{if(!k[x]&&gf[x]){k[x]=gf[x];filled.push(x);}});}
  const read=kind==="img"?L("Foto als Dokument abgelegt. Texterkennung von Fotos kommt mit dem Server; bitte den Betrag eintragen.","Photo stored as a document. Reading photos comes with the server; please enter the amount."):
    g.amount?L(`${n} Angaben erkannt. Bitte prüfen und bestätigen.`,`${n} details recognised. Please check and confirm.`):L("Im Dokument wurde kein Betrag gefunden. Bitte eintragen.","No amount found in the document. Please enter it.");
  const fl=filled.length?L(" Firmenangaben übernommen: "," Firm details taken over: ")+filled.map(x=>({street:L("Strasse","street"),zip:L("PLZ","postcode"),city:L("Ort","town"),phone:L("Telefon","phone"),email:"E-Mail",iban:"IBAN"})[x]).join(", ")+".":"";
  S.qDraft=Object.assign({fid,doc:did,read:read+fl,ok:kind!=="img"&&!!g.amount},g);saveData();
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
  y=68;const C=[20,32,128,158,185,212,236,277],H=[L("Rang","Rank"),L("Firma","Firm"),L("Offerte","Offer"),L("Rabatt","Discount"),L("Skonto (möglich)","Cash disc. (possible)"),"MWST",L("Total inkl. MWST","Total incl. VAT"),L("Differenz zum Budget","vs. budget")];
  font(8,true);H.forEach((h,i)=>T(h,C[i],y,i>=2?{align:"right"}:{}));y+=2;doc.setLineWidth(.2);doc.line(20,y,277,y);y+=6;
  rk.forEach((x,i)=>{const f=x.f,k=K(f.k)||{},rec=q.rec===f.id;font(9,rec);
    if(rec){doc.setFillColor(235,245,238);doc.rect(19,y-4.6,259,7,"F");}
    T(x.tot!=null?String(i+1):"·",C[0],y);T(fit(qFirmName(f)+(f.status==="absage"?L(" (abgesagt)"," (declined)"):""),90),C[1],y);
    if(x.tot!=null){T(nf2.format(x.a),C[2],y,{align:"right"});T((+f.rabatt||0)+" % · "+nf2.format(x.rab),C[3],y,{align:"right"});T((+f.skonto||0)+" % · "+nf2.format(x.sko),C[4],y,{align:"right"});T(nf2.format(x.mw),C[5],y,{align:"right"});font(9,true);T(nf2.format(x.tot),C[6],y,{align:"right"});font(9,rec);const d=r2(av-x.tot);if(d<0)doc.setTextColor(180,40,30);T((d>=0?"+ ":"- ")+nf2.format(Math.abs(d)),C[7],y,{align:"right"});gray(0);
      if(x.sko){font(7.5);gray(1);T(skLine(x),C[6],y+3.6,{align:"right"});gray(0);font(9,rec);y+=2.5;}}
    else{gray(1);T(f.status==="absage"||qOut(f)?"":L("ausstehend","outstanding"),C[2],y,{align:"right"});gray(0);}
    y+=7.5;if(x.sp){font(7.5);gray(1);T(L(`davon Spesen CHF ${nf2.format(x.sp)}, ohne Rabatt`,`incl. expenses CHF ${nf2.format(x.sp)}, no discount`),C[1],y-3);gray(0);y+=2;}if(f.note){font(7.5);gray(1);T(fit(f.note,120),C[1],y-3);gray(0);y+=2;}});
  doc.line(20,y-3,277,y-3);y+=4;font(7.5);gray(1);T(L("Rabatt auf die Offerte abgezogen. Skonto nur bei Zahlung innert Frist, darum nicht im Total und nicht in der Rangfolge. MWST auf den Nettobetrag; auf 5 Rappen gerundet. Beträge in CHF.","Discount deducted from the offer. Cash discount only if paid in time, so not in the total nor the ranking. VAT on the net; rounded to 5 Rappen. Amounts in CHF."),20,y);gray(0);y+=10;
  const r=q.rec&&got.find(x=>x.f.id===q.rec);
  if(r){doc.setDrawColor(47,125,79);doc.setLineWidth(.4);doc.roundedRect(20,y-5,257,16,2,2);font(10,true);T(L("Empfehlung zur Vergabe: ","Recommended award: ")+qFirmName(r.f)+", CHF "+nf2.format(r.tot)+L(" inkl. MWST"," incl. VAT"),25,y+1);font(9);
    const why=[r===best?L("günstigste Offerte","cheapest offer"):L("nicht die günstigste Offerte, siehe Bemerkung","not the cheapest offer, see note"),av?L("Reserve zum Budget CHF ","reserve to budget CHF ")+nf2.format(r2(av-r.tot)):""].filter(Boolean).join(" · ");T(why,25,y+7);doc.setDrawColor(0);y+=24;}
  font(9);T(L("Freundliche Grüsse","Kind regards"),20,y);font(9,true);T(F.name||"",20,y+5);
  const g=signer(0);doc.setLineWidth(.2);doc.line(20,y+22,110,y+22);font(8.5,true);T(g.name||L("Architekt","Architect"),20,y+26.5);
  doc.line(170,y+22,277,y+22);font(8.5,true);T(L("Bauherrschaft: Zuspruch an","Client: award to"),170,y+26.5);font(8);gray(1);T(L("Firma, Datum, Unterschrift","Firm, date, signature"),170,y+30.5);gray(0);
  doc.save(L("Offertvergleich","Offer-comparison")+"_BKP-"+q.bkp+"_"+String(p.name||"").replace(/[^\w]+/g,"-")+"_"+iso(TODAY)+".pdf");}
/* every email goes through one sheet: recipient, subject and text are ready and can be changed; it opens in Gmail, Outlook or the
   mail program, whichever the office uses (remembered). With the server, the same sheet sends directly from the office address. */
function mailOpen(m){m.to=realMail(m.to);m.back=m.back||S.quote||null;S.mail=m;renderOverlay();}
const GLOGO='<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 2.9-2.2 5.4-4.7 7.1l7.6 5.9c4.4-4.1 6.9-10.1 6.9-17.5z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>';
function mailHTML(){const m=S.mail;if(!m)return "";const first=String(m.body||"").split("\n").filter(x=>x.trim()&&!/^Guten Tag|^Hello/.test(x))[0]||"";
  return `<div class="scrim" data-act="mail-x"></div><div class="sheet msheet" role="dialog" aria-modal="true" aria-labelledby="mT">
    <div class="ohead"><div><h2 id="mT">${esc(m.title)}</h2><div class="sub">${esc(m.ctx||"")}</div></div><button type="button" class="x" data-act="mail-x" aria-label="${L("Schliessen","Close")}">×</button></div>
    <div class="obody">
      <details class="mtext"><summary><b>${esc(m.subject)}</b><span>${esc(first)}</span><em>${L("Text bearbeiten","Edit text")}</em></summary>
        <div class="f"><label for="mSub">${L("Betreff","Subject")}</label><input id="mSub" value="${esc(m.subject)}"></div>
        <div class="f"><label for="mBody">${L("Text","Text")}</label><textarea id="mBody" rows="9">${esc(m.body)}</textarea></div></details>
      ${m.note?`<p class="hint mnote">${esc(m.note)}</p>`:""}
      ${m.att?`<div class="matt"><span>${esc(m.att.name)}</span><button type="button" class="btn sm" data-act="mail-att">${L("PDF herunterladen","Download PDF")}</button></div><p class="hint">${L("arkitecton lädt das PDF herunter, wenn Sie die Mail vorbereiten. Sie hängen es in Ihrem Mailprogramm an. Später kann arkitecton die Mail selbst senden.","arkitecton downloads the PDF when you prepare the email. You attach it in your mail program. Later arkitecton can send the email itself.")}</p>`:""}
      <div class="msend">
        <button type="button" class="btn mgmail" data-act="mail-go" data-v="google">${GLOGO}<span>${L("Mit Gmail senden","Send with Gmail")}</span></button>
        <div class="mor" aria-hidden="true">${L("oder","or")}</div>
        <div class="f"><label class="vh" for="mTo">${L("E-Mail-Adresse","Email address")}</label><input id="mTo" type="email" inputmode="email" autocomplete="off" value="${esc(m.to||"")}" placeholder="${L("E-Mail-Adresse eingeben","Enter email address")}" aria-describedby="mToErr"><div class="err" id="mToErr" role="alert"></div></div>
        <button type="button" class="btn primary" data-act="mail-go" data-v="app">${L("Mail vorbereiten","Prepare email")}</button>
      </div>
    </div></div>`;}
const MAILRX=/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
/* a mail needs a recipient: without a valid address nothing opens and nothing is marked as sent (with the server the same check runs before sending) */
function mailGo(v){const m=S.mail;if(!m)return;const to=val("mTo").trim(),su=val("mSub"),bo=val("mBody"),e=encodeURIComponent;
  {const inp=document.getElementById("mTo"),box=document.getElementById("mToErr");if(!MAILRX.test(to)||!realMail(to)){if(box)box.textContent=to?L("Diese E-Mail-Adresse ist nicht gültig.","This email address is not valid."):L("Bitte geben Sie die E-Mail-Adresse ein.","Please enter the email address.");if(inp){inp.setAttribute("aria-invalid","true");inp.focus();}return;}}
  if(v==="google")window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${e(to)}&su=${e(su)}&body=${e(bo)}`,"_blank","noopener");
  else{const a=document.createElement("a");a.href="mailto:"+e(to).replace(/%40/g,"@")+"?subject="+e(su)+"&body="+e(bo);document.body.appendChild(a);a.click();a.remove();}
  D.firm=D.firm||{};D.firm.mailMode=v;
  /* an address typed here is kept with the firm, so the next email has it */
  {const q0=m.qid&&QT(m.qid),f0=q0&&QFIRM(q0,m.fid),k0=f0&&K(f0.k);if(k0&&!realMail(k0.email))k0.email=to;
   const p0=q0&&m.kind==="bh"&&D.projects.find(x=>x.id===q0.pid);if(p0&&!realMail(p0.cemail))p0.cemail=to;}
  if(m.att&&!m.attDone)m.att.make();
  /* opening the mail program is not sending: the status changes only when the office confirms it (Grundsatz «vorbereitet statt gesendet») */
  const q=m.qid&&QT(m.qid);if(q)qPrep(q,m,to);
  /* the cost status for the client: same rule, prepared until the office confirms */
  const cp=m.kind==="cost"&&D.projects.find(x=>x.id===m.pid);if(cp){cp.costPrep={to,d:iso(TODAY)};if(!realMail(cp.cemail))cp.cemail=to;}
  saveData();S.mail=null;S.quote=m.back;
  /* back to the cost status, where the office confirms the sending */
  if(cp&&S.view==="budget"){if(isDesk())S.tsel="bud:all";else S.sheet="bud:all";}
  render();renderOverlay();
  const after=q||cp?L(" Danach «Ich habe die Mail gesendet» antippen."," Then tap «I sent the email»."):"";
  toast((m.note?L("Mail vorbereitet: Unterlagen anhängen und senden.","Email prepared: attach the documents and send."):m.att?L("Mail vorbereitet und PDF heruntergeladen: PDF anhängen und senden.","Email prepared and PDF downloaded: attach the PDF and send."):L("Mail vorbereitet: bitte senden.","Email prepared: please send."))+after);}
/* a prepared email per kind and firm; replaced when it is prepared again */
const qPrepOf=(q,kind,fid)=>(q.prep||[]).find(p=>p.kind===kind&&(p.fid||null)===(fid||null));
function qPrep(q,m,to){q.prep=(q.prep||[]).filter(p=>!(p.kind===m.kind&&(p.fid||null)===(m.fid||null)));q.prep.push({kind:m.kind,fid:m.fid||null,to,d:iso(TODAY),due:m.due||null});}
/* the office confirms: only now the email counts as sent (inquiry, contract, rejection, comparison to the client) */
function qConfirm(q,kind,fid){const p=qPrepOf(q,kind,fid);if(!p)return false;
  (q.log=q.log||[]).push({d:iso(TODAY),k:p.kind,to:p.to,fid:p.fid});mailDone(q,p);q.prep=q.prep.filter(x=>x!==p);return true;}
/* cost status for the client: one email with the PDF, the client's address is taken from the project */
function mailCost(p){return {kind:"cost",pid:p.id,title:L("Kostenstand an die Bauherrschaft","Cost status to the client"),ctx:p.name,to:p.cemail||"",
  subject:L("Kostenstand ","Cost status ")+p.name+L(" per "," as of ")+fdate(iso(TODAY)),
  body:L(`Guten Tag\n\nIm Anhang erhalten Sie den aktuellen Kostenstand für ${p.name}, Stand ${fdate(iso(TODAY))}.\n\nFür Fragen stehen wir gerne zur Verfügung.\n\nFreundliche Grüsse\n${sig()}`,`Hello\n\nAttached is the current cost status for ${p.name}, as of ${fdate(iso(TODAY))}.\n\nKind regards\n${sig()}`),
  att:{name:L("Kostenstand ","Cost status ")+p.name+".pdf",make:()=>costPDF()}};}
function costSendBox(p){const c=p.costPrep,d=p.costSent;
  return `<div class="bar-actions costbar">${c?`<p class="hint">${L("Kostenstand vorbereitet am ","Cost status prepared on ")+fdate(c.d)+L(", Versand noch nicht bestätigt.",", sending not confirmed yet.")}</p><button type="button" class="btn primary" data-act="cost-sent">${L("Ich habe die Mail gesendet","I sent the email")}</button><button type="button" class="btn" data-act="cost-send">${L("Mail nochmals öffnen","Open email again")}</button>`
    :`${d?`<p class="hint">${L("Zuletzt gesendet am ","Last sent on ")+fdate(d.d)+(d.to?" · "+esc(d.to):"")}</p>`:""}<button type="button" class="btn primary" data-act="cost-send">${L("Kostenstand an die Bauherrschaft senden","Send cost status to the client")}</button>`}</div>`;}
const QPREPT={req:["Anfrage","Inquiry"],abs:["Absage","Rejection"],wv:["Werkvertrag","Contract"],bh:["Vergleich an die Bauherrschaft","Comparison to the client"]};
function mailDone(q,m){const f=QFIRM(q,m.fid),d=iso(TODAY);
  if(m.kind==="bh")q.sentBH=d;
  else if(m.kind==="wv"){q.wsent=d;if(f)f.sent=d;}
  else if(m.kind==="req"&&f){f.reqSent=d;f.due=m.due;}
  else if(m.kind==="abs"&&f){f.sent=d;if(!q.award)f.out="absage";}}
const qP=q=>D.projects.find(x=>x.id===q.pid)||{};
const sig=()=>{const F=D.firm||{},g=signer(0);return [g.name,F.name].filter(Boolean).join("\n");};
function mailBH(q){const p=qP(q),r=q.rec&&qRanked(q).find(x=>x.f.id===q.rec);
  return {kind:"bh",qid:q.id,title:L("Vergleich an die Bauherrschaft","Comparison to the client"),ctx:qName(q)+" · "+p.name,to:p.cemail||"",
    subject:L("Offertvergleich ","Offer comparison ")+qName(q)+" · "+p.name,
    body:L(`Guten Tag\n\nIm Anhang erhalten Sie den Offertvergleich für ${qName(q)} im Projekt ${p.name}.\n\n${r?`Wir empfehlen die Vergabe an ${qFirmName(r.f)} für CHF ${nf2.format(r.tot)} inkl. MWST.\n\n`:""}Bitte teilen Sie uns mit, an welche Firma der Zuspruch gehen soll.\n\nFreundliche Grüsse\n${sig()}`,
      `Hello\n\nAttached is the offer comparison for ${qName(q)} in the project ${p.name}.\n\n${r?`We recommend awarding it to ${qFirmName(r.f)} for CHF ${nf2.format(r.tot)} incl. VAT.\n\n`:""}Please let us know which firm should be awarded.\n\nKind regards\n${sig()}`),
    att:{name:L("Offertvergleich","Offer comparison")+" BKP "+q.bkp+".pdf",make:()=>quotePDF(q)}};}
function mailWV(q){const p=qP(q),f=QFIRM(q,q.award),k=K(f.k)||{},c=qCalc(f),back=fdate(addDays(iso(TODAY),10));
  return {kind:"wv",qid:q.id,fid:f.id,title:L("Zusage und Werkvertrag an ","Award and contract to ")+qFirmName(f),ctx:qFirmName(f)+" · "+qName(q),to:k.email||"",
    subject:L("Zusage und Werkvertrag ","Award and contract ")+qName(q)+" · "+p.name,
    body:L(`Guten Tag\n\nVielen Dank für Ihre Offerte${f.date?" vom "+fdate(f.date):""} für ${qName(q)} im Projekt ${p.name}.\n\nIm Auftrag der Bauherrschaft erteilen wir Ihnen den Zuspruch zum Werkpreis von CHF ${nf2.format(c.totWV)} inkl. MWST.\n\nIm Anhang finden Sie den Werkvertrag. Bitte senden Sie uns ein unterschriebenes Exemplar bis ${back} zurück.\n\nFreundliche Grüsse\n${sig()}`,
      `Hello\n\nThank you for your offer for ${qName(q)} in the project ${p.name}.\n\nOn behalf of the client we award you the contract at CHF ${nf2.format(c.totWV)} incl. VAT.\n\nPlease find the contract attached and return a signed copy by ${back}.\n\nKind regards\n${sig()}`),
    att:{name:wvName(q,W(q.w),K(f.k)||{}),make:()=>contractPDF(q)}};}
function mailReq(q,f){const p=qP(q),k=K(f.k)||{},due=addDays(iso(TODAY),14);
  return {kind:"req",qid:q.id,fid:f.id,due,title:L("Offertanfrage an ","Request for offer to ")+qFirmName(f),ctx:qFirmName(f)+" · "+qName(q),to:k.email||"",
    subject:L("Offertanfrage ","Request for offer ")+qName(q)+" · "+p.name,
    body:L(`Guten Tag

Für das Projekt ${p.name}${p.place?" in "+p.place:""} laden wir Sie ein, uns eine Offerte für ${qName(q)} einzureichen. Pläne und Leistungsbeschrieb finden Sie im Anhang.

Bitte senden Sie uns Ihre Offerte bis ${fdate(due)} und geben Sie die Anzahl Mitarbeiter Ihrer Firma an.

Für Fragen stehen wir Ihnen gerne zur Verfügung.

Freundliche Grüsse
${sig()}`,
      `Hello

For the project ${p.name}${p.place?" in "+p.place:""} we invite you to submit an offer for ${qName(q)}. Drawings and specification are attached.

Please send your offer by ${fdate(due)} and state the number of staff of your firm.

Kind regards
${sig()}`),
    note:L("Pläne und Leistungsbeschrieb in der Mail anhängen.","Attach drawings and specification to the email.")};}
/* invitation of a colleague to the office in arkitecton */
function mailInvite(m){const me=(D.office.team||[])[0],first=String(m.name||"").split(" ")[0],url=new URL("../login/",location.href).href,firm=D.firm.name||"";
  return {kind:"invite",title:L("Einladung an ","Invitation to ")+m.name,ctx:firm,to:m.email||"",
    subject:L(`Einladung zu arkitecton${firm?", "+firm:""}`,`Invitation to arkitecton${firm?", "+firm:""}`),
    body:L(`Hallo ${first}\n\n${me&&me!==m?me.name+" lädt dich":"Du bist"} zu arkitecton eingeladen${firm?", der Bauadministration von "+firm:""}. Dort findest du Projekte, Handwerker, Rechnungen und Budget an einem Ort.\n\nAnmelden mit dieser E-Mail-Adresse:\n${url}\n\nFreundliche Grüsse\n${me&&me!==m?me.name:firm}`,
      `Hello ${first}\n\n${me&&me!==m?me.name+" invites you":"You are invited"} to arkitecton${firm?", the construction administration of "+firm:""}. Projects, contractors, invoices and budget in one place.\n\nLog in with this email address:\n${url}\n\nKind regards\n${me&&me!==m?me.name:firm}`)};}
function mailAbs(q,f){const p=qP(q),k=K(f.k)||{};
  return {kind:"abs",qid:q.id,fid:f.id,title:L("Absage an ","Rejection to ")+qFirmName(f),ctx:qFirmName(f)+" · "+qName(q),to:k.email||"",
    subject:L("Ihre Offerte ","Your offer ")+qName(q)+" · "+p.name,
    body:L(`Guten Tag\n\nVielen Dank für Ihre Offerte für ${qName(q)} im Projekt ${p.name}.\n\nLeider können wir Ihre Offerte dieses Mal nicht berücksichtigen. Wir danken Ihnen für Ihren Aufwand und freuen uns auf eine nächste Gelegenheit.\n\nFreundliche Grüsse\n${sig()}`,
      `Hello\n\nThank you for your offer for ${qName(q)} in the project ${p.name}.\n\nUnfortunately we cannot consider your offer this time. Thank you for your effort; we look forward to a next opportunity.\n\nKind regards\n${sig()}`)};}

/* ---------- the contract, based on the SIA standard 118 (general conditions for construction work) ---------- */
/* contracts are numbered per project, as in the office's own filing (WV 21, WV 22, ...) */
const wvNext=pid=>{const ns=D.contracts.filter(w=>w.pid===pid).map(w=>+w.no||0);return Math.max(D.contracts.filter(w=>w.pid===pid).length,...ns,0)+1;};
const wvName=(q,w,k)=>["WV",w&&w.no,"BKP "+q.bkp,(qName(q).replace(/^BKP \S+ /,"")).split(/[,(]/)[0].trim(),k.name||""].filter(Boolean).join(" ").replace(/[\\/:*?"<>|]+/g,"-")+".pdf";
async function contractPDF(q,o={}){
  const p=qP(q),f=QFIRM(q,q.award),k=K(f.k)||{},c=qCalc(f),F=D.firm||{},w=W(q.w)||{},ret=w.ret!=null?w.ret:SET().ret;await libsPDF();
  const {jsPDF}=window.jspdf,doc=new jsPDF({unit:"mm",format:"a4"});
  const T=(x,X,Y,o)=>doc.text(String(x),X,Y,o||{}),font=(sz,b)=>{doc.setFont("helvetica",b?"bold":"normal");doc.setFontSize(sz);},gray=on=>doc.setTextColor(on?110:20);
  let y=18;const need=h=>{if(y+h>280){doc.addPage();y=20;}};
  const para=(t,x,wd,lh)=>{doc.splitTextToSize(String(t),wd).forEach(l=>{need(lh);T(l,x,y);y+=lh;});};
  const sec=(n,t)=>{y+=2.5;need(14);font(10.5,true);T(n+"  "+t,20,y);y+=6;font(9.5);};
  const kv=(a,b)=>{need(6);gray(1);T(a,20,y);gray(0);doc.splitTextToSize(String(b||""),120).forEach((l,i)=>{if(i)y+=4.6;T(l,70,y);});y+=5;};
  font(9,true);T(F.name||"",20,y);font(8.5);gray(1);T([F.street,[F.zip,F.city].filter(Boolean).join(" "),F.phone,F.email].filter(Boolean).join(" · "),20,y+4.5);gray(0);
  y=38;font(20,true);T(L("Werkvertrag","Construction contract"),20,y);y+=7;font(10);gray(1);T(L("nach SIA-Norm 118, Allgemeine Bedingungen für Bauarbeiten","based on SIA standard 118, general conditions for construction work"),20,y);gray(0);y+=4;
  sec("1",L("Vertragsparteien","Parties"));
  kv(L("Bauherrschaft","Client"),[p.client,p.cstreet,[p.czip,p.ccity].filter(Boolean).join(" ")].filter(Boolean).join(", "));
  kv(L("vertreten durch","represented by"),[F.name,[F.street,[F.zip,F.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join(", ")+L(" (Bauleitung)"," (site management)"));
  kv(L("Unternehmer","Contractor"),[k.name,k.street,[k.zip,k.city].filter(Boolean).join(" ")].filter(Boolean).join(", "));
  if(q.awardDate||q.dec)kv(L("Zuschlag","Award"),L("gemäss Entscheid der Bauherrschaft vom ","as decided by the client on ")+fdate((q.dec&&q.dec.d)||q.awardDate));
  sec("2",L("Gegenstand","Subject"));
  kv(L("Bauvorhaben","Project"),[p.name,p.place].filter(Boolean).join(", "));
  kv(L("Arbeitsgattung","Trade"),qName(q));
  kv(L("Leistungen","Scope"),L(`gemäss Offerte${f.date?" vom "+fdate(f.date):""}`,`per offer${f.date?" of "+fdate(f.date):""}`));
  sec("3",L("Vertragsbestandteile","Contract documents"));
  font(9.5);[L("diese Vertragsurkunde","this contract"),L(`die Offerte des Unternehmers${f.date?" vom "+fdate(f.date):""}`,"the contractor's offer"),L("die Pläne und Beschriebe der Bauleitung","the drawings and specifications of the site management"),L("die SIA-Norm 118, Allgemeine Bedingungen für Bauarbeiten","SIA standard 118, general conditions for construction work"),L("die für die Arbeitsgattung geltenden SIA-Normen","the SIA standards for this trade")].forEach((t,i)=>{need(5);T((i+1)+".",22,y);T(t,28,y);y+=5;});
  gray(1);font(8.5);para(L("Bei Widersprüchen gilt diese Reihenfolge.","In case of contradiction, this order applies."),28,160,4.4);gray(0);
  sec("4",L("Werkpreis","Contract price"));
  const row=(a,b,bold)=>{need(6);font(9.5,bold);T(a,20,y);T(b,190,y,{align:"right"});y+=5;};
  row(L("Offertbetrag ohne MWST","Offer amount excl. VAT"),"CHF "+nf2.format(c.a));
  if(c.rab)row(L(`Rabatt ${+f.rabatt||0} %`,`Discount ${+f.rabatt||0} %`),"- "+nf2.format(c.rab));
  if(c.sp)row(L("Spesen: Fahrt und Übernachtung, ohne Rabatt","Expenses: travel and lodging, no discount"),"+ "+nf2.format(c.sp));
  row(L("MWST ","VAT ")+nf1(f.mwst==null||f.mwst===""?8.1:+f.mwst)+" %",nf2.format(c.mwWV));
  doc.setLineWidth(.3);doc.line(20,y-3.4,190,y-3.4);y+=1;row(L("Werkpreis inkl. MWST","Contract price incl. VAT"),"CHF "+nf2.format(c.totWV),true);
  if(c.sko){font(9.5);para(L(`Zahlungsbedingung: ${pf(f.skonto)} % Skonto bei Zahlung innert ${+f.skoDays?f.skoDays+" Tagen":"der Frist gemäss Offerte"}. Der Skonto ist im Werkpreis nicht abgezogen.`,`Payment term: ${pf(f.skonto)} % cash discount if paid within ${+f.skoDays?f.skoDays+" days":"the term in the offer"}. Not deducted from the contract price.`),20,170,4.8);}
  font(8.5);gray(1);para(L("Rabatt und Skonto gelten auf die Arbeit. Abgerechnet wird nach den Preisen der Offerte und dem ausgeführten Ausmass, soweit die Offerte nichts anderes festlegt.","Discount and cash discount apply to the work. Billing per the offer's prices and the work actually done, unless the offer states otherwise.")+(c.sp?L(` Spesen werden nach effektivem Aufwand gegen Beleg abgerechnet, höchstens CHF ${nf2.format(c.sp)} ohne MWST.`,` Expenses are billed as effectively spent against receipts, at most CHF ${nf2.format(c.sp)} excl. VAT.`):""),20,170,4.4);gray(0);
  sec("5",L("Termine","Schedule"));
  [L("Arbeitsbeginn","Start of work"),L("Vollendung","Completion")].forEach(t=>{need(8);gray(1);T(t,20,y);gray(0);doc.setLineWidth(.2);doc.line(70,y+.8,140,y+.8);y+=7;});
  sec("6",L("Zahlungen","Payments"));
  para(L(`Abschlagszahlungen nach Baufortschritt auf Rechnung des Unternehmers, geprüft durch die Bauleitung. Zahlungsfrist ${SET().term} Tage nach Eingang der geprüften Rechnung. ${ret?`Rückbehalt ${ret} % bis zur Abnahme des Werks. `:""}Die Schlussabrechnung folgt nach der Abnahme.`,`Progress payments per the contractor's invoices, checked by the site management. Payment within ${SET().term} days. ${ret?`Retention ${ret} % until acceptance. `:""}Final account after acceptance.`),20,170,4.6);
  sec("7",L("Abnahme und Mängelhaftung","Acceptance and defects"));
  para(L("Abnahme, Rügefrist von zwei Jahren ab Abnahme, Verjährung der Mängelrechte nach fünf Jahren sowie die Sicherheitsleistung für die Rügefrist richten sich nach der SIA-Norm 118.","Acceptance, a two-year notice period from acceptance, five-year limitation and the security for the notice period follow SIA standard 118."),20,170,4.6);
  need(64);sec("8",L("Weitere Bestimmungen","Other provisions"));
  para(L("Der Unternehmer hält die Vorschriften zu Arbeitssicherheit, Arbeitsbedingungen und Umweltschutz ein. Änderungen dieses Vertrags bedürfen der Schriftform. Gerichtsstand ist der Ort des Bauwerks. Es gilt schweizerisches Recht.","The contractor complies with the rules on safety, working conditions and environment. Changes require written form. Place of jurisdiction is the location of the building. Swiss law applies."),20,170,4.6);
  y+=6;need(40);font(9.5);T(L("Ort, Datum","Place, date"),20,y);doc.setLineWidth(.2);doc.line(48,y+.8,120,y+.8);y+=15;
  const g=signer(0);[[20,L("Bauherrschaft","Client"),p.client||""],[80,L("Architekt","Architect"),[g.name,F.name].filter(Boolean).join(", ")],[140,L("Unternehmer","Contractor"),k.name||""]].forEach(([x,a,b])=>{doc.line(x,y,x+52,y);font(9,true);T(a,x,y+4.5);font(8);gray(1);doc.splitTextToSize(b,52).slice(0,2).forEach((l,i)=>T(l,x,y+8.5+i*4));gray(0);});
  const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);font(7.5);gray(1);T(L("Werkvertrag ","Contract ")+qName(q)+" · "+(p.name||"")+" · "+L("Seite ","page ")+i+"/"+n,20,290);gray(0);}
  /* the firm's offer is part of the contract: it is attached behind the contract in the same PDF */
  const name=wvName(q,w,k);let out=new Blob([doc.output("arraybuffer")],{type:"application/pdf"});
  const ob=f.doc&&await FDB.get(f.doc);
  if(ob&&/pdf/i.test(ob.type||"")){try{await loadScript("vendor/pdf-lib.min.js");const {PDFDocument}=window.PDFLib,a=await PDFDocument.load(await out.arrayBuffer()),b=await PDFDocument.load(await ob.arrayBuffer(),{ignoreEncryption:true});
    (await a.copyPages(b,b.getPageIndices())).forEach(pg=>a.addPage(pg));out=new Blob([await a.save()],{type:"application/pdf"});}catch(e){}}
  const w0=W(q.w);if(w0){const old=w0.wvDoc&&DOCS().find(x=>x.id===w0.wvDoc),id=old?old.id:newId("f");await FDB.put(id,out);
    const d={id,scope:"doc",ref:q.pid,pid:q.pid,kid:f.k,kind:"wv",name,type:"application/pdf",size:out.size,date:iso(TODAY)};if(old)Object.assign(old,d);else DOCS().push(d);w0.wvDoc=id;saveData();}
  if(o.download!==false)saveBlob(name,out);}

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
/* example offers as real PDF documents, so the contract shows the offer attached behind it; one with travel expenses */
async function seedQuotes5(){if(!D.example)return;const q=QUOTES().find(x=>x.pid==="p1"&&x.bkp==="421");if(!q)return;
  const m=q.firms.find(f=>/Natur und Garten Meier/.test(qFirmName(f)));if(m&&m.spesen==null){m.spesen=480;}
  await libsPDF();const {jsPDF}=window.jspdf;
  for(const f of q.firms.filter(qGot)){if(f.doc)continue;const k=K(f.k)||{},c=qCalc(f),d=new jsPDF({unit:"mm",format:"a4"});
    d.setFont("helvetica","bold");d.setFontSize(14);d.text(k.name||"",20,22);d.setFont("helvetica","normal");d.setFontSize(9);
    [k.street||"Industriestrasse 4",(k.zip||"8820")+" "+(k.city||"Wädenswil"),"Tel. 044 780 12 34",k.email||""].forEach((l,i)=>d.text(l,20,28+i*4.5));
    d.setFont("helvetica","bold");d.setFontSize(13);d.text("Offerte "+qName(q),20,62);d.setFont("helvetica","normal");d.setFontSize(10);
    [["Arbeiten gemäss Leistungsverzeichnis",nf2.format(c.a)],["Rabatt "+(+f.rabatt||0)+" % auf die Arbeit","- "+nf2.format(c.rab)]].concat(c.sp?[["Fahrt und Übernachtung",nf2.format(c.sp)]]:[]).concat([["Total exkl. MWST",nf2.format(r2(c.a-c.rab+c.sp))],["MWST 8.1 %",nf2.format(r05((c.a-c.rab+c.sp)*.081))]])
      .forEach(([a,b],i)=>{d.text(a,20,76+i*7);d.text(b,190,76+i*7,{align:"right"});});
    d.text("Zahlbar 30 Tage netto"+(+f.skonto?", "+f.skonto+" % Skonto innert 10 Tagen":"")+".",20,120);d.text("Unser Betrieb beschäftigt "+(k.staff||"")+" Mitarbeiter.",20,127);
    const did=newId("f"),b=new Blob([d.output("arraybuffer")],{type:"application/pdf"}),nm="Offerte "+(k.name||"")+".pdf";await FDB.put(did,b);DOCS().push({id:did,scope:"doc",ref:q.pid,pid:q.pid,kid:f.k,kind:"of",name:nm,type:"application/pdf",size:b.size,date:f.date||iso(TODAY)});f.doc=did;}
  saveData();}
/* offers of the comparison belong to the project and to the firm, as offers */
function seedQuotes6(){QUOTES().forEach(q=>q.firms.forEach(f=>{const d=f.doc&&DOCS().find(x=>x.id===f.doc);if(d&&d.scope==="project"){Object.assign(d,{scope:"doc",pid:q.pid,kid:f.k,kind:"of"});}}));}
function seedQuotes4(){if(!D.example)return;const q=QUOTES().find(x=>x.pid==="p1"&&x.bkp==="112");if(!q)return;q.firms=q.firms.filter(f=>!(/Meier Malerei/.test(qFirmName(f))&&!f.reqSent&&!qGot(f)));}
function seedQuotes3(){QUOTES().forEach(q=>q.firms.forEach(f=>{if(f.status==="angefragt"&&!f.reqSent&&f.asked&&f.asked<iso(TODAY)){f.reqSent=f.asked;f.due=addDays(f.asked,14);}}));}
function seedQuotes2(){if(!D.example)return;const q=QUOTES().find(x=>x.pid==="p1"&&x.bkp==="112");if(!q||q.award||q.firms.length>=4)return;
  const d=n=>addDays(iso(TODAY),-n),add=(name,staff,slug,o)=>{let k=D.contractors.find(x=>x.name===name);if(!k){k={id:newId("k"),name,street:"",zip:"",city:"",iban:"",email:k_mail(slug),phone:"",staff};D.contractors.push(k);}
    if(!q.firms.some(f=>f.k===k.id))q.firms.push(Object.assign({id:newId("qf"),k:k.id,asked:d(20)},o));};
  add("Demontage Keller GmbH",6,"demontage-keller",{status:"erhalten",date:d(4),amount:17900,rabatt:2,skonto:2,mwst:8.1});
  add("Brunner Rückbau AG",15,"brunner-rueckbau",{status:"erhalten",date:d(3),amount:18800,rabatt:0,skonto:3,mwst:8.1});}
/* example data: one comparison waiting for the client's decision (BKP 112) and one decided with the contract still open (BKP 285) */
function seedQuotesDec(){const d=n=>addDays(iso(TODAY),-n);
  const a=QUOTES().find(x=>x.pid==="p1"&&x.bkp==="112");if(a&&!a.sentBH&&!a.dec&&!a.award&&a.firms.some(qGot)){a.sentBH=d(2);(a.log=a.log||[]).push({d:d(2),k:"bh"});}
  if(QUOTES().some(x=>x.pid==="p1"&&x.bkp==="285"))return;
  const add=(name,staff,slug)=>{let k=D.contractors.find(x=>x.name===name);if(!k){k={id:newId("k"),name,street:"",zip:"",city:"",iban:"",email:k_mail(slug),phone:"",staff};D.contractors.push(k);}return k;};
  const f1=add("Malerei Bühler AG",12,"malerei-buehler"),f2=add("Farbwerk Steiner GmbH",5,"farbwerk-steiner"),f3=add("Maler Frei & Co.",8,"maler-frei");
  const F=[{id:newId("qf"),k:f1.id,status:"erhalten",asked:d(28),reqSent:d(28),date:d(14),amount:41200,rabatt:3,skonto:2,skoDays:10,mwst:8.1},
    {id:newId("qf"),k:f2.id,status:"erhalten",asked:d(28),reqSent:d(28),date:d(12),amount:39800,rabatt:0,skonto:0,mwst:8.1},
    {id:newId("qf"),k:f3.id,status:"erhalten",asked:d(28),reqSent:d(28),date:d(11),amount:44100,rabatt:5,skonto:3,skoDays:10,mwst:8.1}];
  const q={id:newId("q"),pid:"p1",bkp:"285",rec:F[0].id,sentBH:d(6),award:null,firms:F,log:F.map(f=>({d:d(28),k:"req",fid:f.id})).concat([{d:d(6),k:"bh"},{d:d(1),k:"dec",fid:F[0].id,dd:d(1),note:L("am Telefon","by phone")}]),dec:{fid:F[0].id,d:d(1),note:L("am Telefon","by phone")}};
  QUOTES().push(q);}
const k_mail=s=>"offerten@"+s+".example";
