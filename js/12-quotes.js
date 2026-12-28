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
function wvSkontoAffected(){return D.contracts.filter(w=>w.quote).map(w=>{const q=QT(w.quote),f=q&&(q.firms||[]).find(x=>x.k===w.k);if(!f||!qSkoOn(f))return null;const c=qCalc(f);return Math.abs(w.sum-c.totSk)<0.01?{w,q,f,now:w.sum,new:c.totWV}:null;}).filter(Boolean);}
/* the order of the deductions as in the offices' award proposals (checked to the Rappen against real ones, Entscheid Rox 09.12.2026):
   discount (% or Fr.) on the offer, cash discount on what is left, general deduction in Fr., VAT on the net, each rounded to 5 Rappen.
   totSk «netto nach Skonto» ranks the offers and is compared with the cheapest offer and the cost estimate, as in practice.
   The contract and the invoice checks stay without cash discount until the test office answers question 11: tot / totWV. */
/* the chain as the office sees it in the window «Offerte» (Rox 21.12.2026), every row from the one before:
   Brutto − Rabatt = Netto − Skonto − allgemeiner Abzug = Total exkl. MWST + MWST = Total inkl. MWST.
   Skonto from the payment terms stands at its place, before the VAT; the VAT is then the VAT after cash discount.
   Comparison, ranking and award proposal: Total inkl. MWST nach Skonto. Contract and invoice check: before cash discount. */
function qChainCalc(o){const rate=o.mwst==null||o.mwst===""?8.1:+o.mwst,B=+o.amount||0,rab=r2(+o.rabattFr||0),sko=r2(+o.skontoFr||0),abz=r2(+o.abzug||0),sp=r2(+o.spesen||0),
    N=+o.netto>0?r2(+o.netto):r2(B-rab),X=r2(+o.netEx||0),M=r2(+o.mwB||0),T=r2(+o.totIn||0);
  const r={a:B>0?B:null,sp,rab,sko,abz,N,rate,netSk:X,mwSk:M,totSk:T,offer:1,chain:1,skoCond:o.skoInTot===0&&sko>0};
  if(sko>0){r.netWV=r2(X+sko);r.mwWV=r05(r.netWV*rate/100);r.totWV=r2(r.netWV+r.mwWV);}else{r.netWV=X;r.mwWV=M;r.totWV=T;}
  r.net=r.netWV;r.mw=r.mwWV;r.tot=r.totWV;return r;}
function qCalc(o){if(o&&o.chain===1)return qChainCalc(o);const a=+o.amount||0,sp=+o.spesen||0,vr=o.mwst==null||o.mwst===""?8.1:+o.mwst,rab=+o.rabattFr>0?r05(+o.rabattFr):r05(a*(+o.rabatt||0)/100),sko=+o.skontoFr>0?r05(+o.skontoFr):r05((a-rab)*(+o.skonto||0)/100),abz=+o.abzugPct>0?r05((a-rab-sko)*(+o.abzugPct)/100):r05(Math.abs(+o.abzug||0)),
    net=r2(a-rab-abz+sp),mw=r05(net*vr/100),tot=r2(net+mw),netSk=r2(a-rab-sko-abz+sp),mwSk=r05(netSk*vr/100),totSk=r2(netSk+mwSk);
  const r={a,sp,rab,sko,abz,net,mw,tot,netSk,mwSk,totSk,netWV:net,mwWV:mw,totWV:tot};
  /* the three amounts as the offer shows them (Rox 20.12.2026): total excl. VAT after discount and cash discount, VAT, total incl. VAT.
     The ranking uses the total incl. VAT, the amount that is paid. arkitecton's own calculation stays as a control only:
     more than 10 Rappen apart gives a hint (kdiff). Without the amount before discount there is no control. */
  if(+o.totIn>0){const own=a>0?totSk:null,ex=+o.netEx>0?r2(+o.netEx):r2(+o.totIn-(+o.mwB||0)),mb=o.mwB!=null&&+o.mwB>=0?r2(+o.mwB):r2(+o.totIn-ex),rate=+(o.mwst==null||o.mwst===""?8.1:o.mwst);
    r.offer=1;if(!(a>0))r.a=null;
    /* Skonto is always deducted for comparison, ranking and award proposal (Rox 20.12.2026). */
    const skP=+o.skonto||0;
    if(o.skoInTot===0&&skP>0){r.skoSelf=r05(ex*skP/100);r.netSk=r2(ex-r.skoSelf);r.mwSk=r05(r.netSk*rate/100);r.totSk=r2(r.netSk+r.mwSk);
      r.net=r.netWV=ex;r.mw=r.mwWV=mb;r.tot=r.totWV=r2(+o.totIn);r.sko=r.skoSelf;}
    else{r.netSk=ex;r.mwSk=mb;r.totSk=r2(+o.totIn);
      /* contract and invoice check: after discount, before cash discount; from the two amounts the offer shows, never from percentages */
      if(o.skoInTot===1){if(+o.skoFr>0){r.netWV=r.net=r2(ex+(+o.skoFr));r.mwWV=r.mw=r05(r.netWV*rate/100);r.totWV=r.tot=r2(r.netWV+r.mwWV);r.sko=r2(+o.skoFr);}
        else if(+o.wvSum>0){r.totWV=r.tot=r2(+o.wvSum);r.netWV=r.net=r2(r.totWV/(1+rate/100));r.mwWV=r.mw=r2(r.totWV-r.netWV);}
        else{r.netWV=r.mwWV=r.totWV=null;r.net=ex;r.mw=mb;r.tot=r.totSk;r.wvOpen=1;}}
      else{r.net=r.netWV=ex;r.mw=r.mwWV=mb;r.tot=r.totWV=r2(+o.totIn);}}
    /* the discount as the chain shows it: amount before discount minus Netto, so contract and PDF add up to the offer */
    if(a>0&&r.netWV!=null&&!(r.abz>0)&&!(r.sp>0))r.rab=r2(a-r.netWV);
    r.kdiff=own!=null&&Math.abs(own-r.totSk)>0.10+1e-9?r2(own-r.totSk):null;}
  return r;}
/* the amount without cash discount, shown small below «netto nach Skonto» */
const skLine=x=>x&&x.sko?L("ohne Skonto ","without cash discount ")+nf2.format(x.tot):"";
/* cash discount and general deduction also in the other unit (test with the architect, 12.12.2026): Skonto in CHF, general deduction in %
   of the amount after discount and cash discount (the order stays: discount, cash discount, general deduction, VAT); old offers keep their values */
const qSkoOn=f=>+f.skontoFr>0||+f.skonto>0;
const skoTxt=f=>+f.skontoFr>0?L("Skonto CHF ","Cash discount CHF ")+nf2.format(+f.skontoFr):L(`Skonto ${pf(f.skonto)} %`,`Cash discount ${pf(f.skonto)} %`);
const abzTxt=(f,c)=>+f.abzugPct>0?L(`Allgemeiner Abzug ${pf(f.abzugPct)} %`,`General deduction ${pf(f.abzugPct)} %`):L("Allgemeiner Abzug CHF","General deduction CHF");
const rabTxt=f=>+f.rabattFr>0?L("Rabatt CHF ","Discount CHF ")+nf2.format(+f.rabattFr):L(`Rabatt ${pf(f.rabatt)} %`,`Discount ${pf(f.rabatt)} %`);
/* remark on the offer, as in the award proposals; old offers without one count as complete */
const QBEM={k:["komplett","complete"],nk:["nicht komplett","not complete"],nb:["nicht bereinigt","not adjusted"]};
const qBem=f=>f&&QBEM[f.bem]?L(...QBEM[f.bem]):"";
const qGot=f=>f.status==="erhalten"&&f.amount>0;
const qQMIN=()=>{const s=(D&&D.settings)||{};return typeof s.quoteMin==="number"?s.quoteMin:1000;};
/* offers are asked for construction work (BKP 1 to 4); permits, fees and insurance (5) are not tendered this way */
const qWorkBkp=b=>/^[1-4]/.test(String(b));
function qBudget(q){const p=D.projects.find(x=>x.id===q.pid);return p&&(p.budget||[]).find(x=>x.bkp===q.bkp)||null;}
function qAvail(q){const b=qBudget(q);if(!b)return 0;return b.kvr!=null&&b.kvr!==""?+b.kvr:(+b.kv||0);}
const qName=q=>{const b=qBudget(q);return "BKP "+q.bkp+" "+(b?tx(b):"");};
/* ranking as in the award proposals: netto nach Skonto ascending, offers «nicht komplett» at the end; then the firms without an offer:
   still outstanding, «nicht eingereicht», «abgemeldet» */
function qRanked(q){const got=q.firms.filter(qGot).map(f=>Object.assign({f},qCalc(f))).sort((a,b)=>((a.f.bem==="nk")-(b.f.bem==="nk"))||a.totSk-b.totSk),
    ord=f=>f.status==="nein"?1:f.status==="absage"?2:0,rest=q.firms.filter(f=>!qGot(f)).map(f=>({f})).sort((a,b)=>ord(a.f)-ord(b.f));return got.concat(rest);}
/* the reference for «Abweichung»: the cheapest complete offer (Rox 18.12.2026: an offer covering only part of the work
   made the best offer show «+1'319 %»). Offers «nicht komplett» stay in the list, they are only no reference.
   If every offer is «nicht komplett», the cheapest of them stays the reference, as before. */
const qRefComplete=q=>q.firms.some(f=>qGot(f)&&f.bem!=="nk");
const qCheapest=q=>{const c=qRefComplete(q);return q.firms.filter(f=>qGot(f)&&(!c||f.bem!=="nk")).map(qCalc).reduce((m,x)=>m==null||x.totSk<m?x.totSk:m,null);};
/* wording of the reference: «zur günstigsten kompletten Offerte», or as before when no offer is complete */
const qRefLab=q=>qRefComplete(q)?L("zur günstigsten kompletten Offerte","to the cheapest complete offer"):L("zur günstigsten Offerte","to the cheapest offer");
/* comparisons from before 09.12.2026 were ranked without cash discount: if the order changed, say so once (nothing changes silently) */
function qRankOld(q){return q.firms.filter(qGot).map(f=>({f,t:qCalc(Object.assign({},f,{skonto:0,abzug:0})).tot})).sort((a,b)=>a.t-b.t).map(x=>x.f.id);}
function qRankChanged(q){if(!q.rk0||q.rk0ok)return false;const now=qRanked(q).filter(x=>x.tot!=null).map(x=>x.f.id).filter(id=>q.rk0.includes(id)),old=q.rk0.filter(id=>now.includes(id));return now.join()!==old.join();}
/* where the comparison stands; one sentence and the one next step */
const qSent=f=>f.sent||f.informed||null;
const qOut=f=>f.out==="absage"||f.status==="absage"||f.status==="nein";
function qState(q){
  const n=q.firms.length,got=q.firms.filter(qGot).length,open=q.firms.filter(f=>f.status==="angefragt"&&!qOut(f)).length;
  const pr=(q.prep||[]).length;
  if(pr)return {k:qPrepOf(q,"va")?"vaprep":qPrepOf(q,"bh")?"bhprep":"prep",t:pr===1?L(`${L(...QPREPT[q.prep[0].kind])} vorbereitet: senden und bestätigen`,`${L(...QPREPT[q.prep[0].kind])} prepared: send and confirm`):L(`${pr} Mails vorbereitet: senden und bestätigen`,`${pr} emails prepared: send and confirm`),c:"warn"};
  if(q.award){const a=QFIRM(q,q.award);if(!q.wsent)return {k:"wv",t:L(`Zuschlag an ${qFirmName(a)}: Werkvertrag senden`,`Awarded to ${qFirmName(a)}: send the contract`),c:"warn"};
    const todo=q.firms.filter(f=>f.id!==q.award&&!qSent(f)).length;
    return todo?{k:"abs",t:L(`Werkvertrag gesendet: noch ${todo} ${todo>1?"Absagen":"Absage"} senden`,`Contract sent: ${todo} rejection(s) to send`),c:"warn"}:{k:"done",t:L("Vergeben, alle Handwerker informiert","Awarded, all firms informed"),c:"ok"};}
  /* the client decides, the office carries it out: decision first, the contract after it (Entscheid Rox 08.12.2026) */
  if(q.dec){const a=QFIRM(q,q.dec.fid);return {k:"wvopen",t:L(`Zuschlag an ${qFirmName(a)} (Entscheid vom ${fdate(q.dec.d)}), Werkvertrag offen`,`Awarded to ${qFirmName(a)} (decision of ${fdate(q.dec.d)}), contract open`),c:"warn"};}
  if(!n)return {k:"ask",t:L("Offertanfrage","Request for offer"),c:"warn"};
  const unsent=q.firms.filter(f=>f.status==="angefragt"&&!qOut(f)&&!f.reqSent).length;
  if(unsent)return {k:"req",t:L(`Offertanfrage an ${unsent} Handwerker senden`,`Send the request to ${unsent} contractor(s)`),c:"warn"};
  if(open&&!got)return {k:"wait",t:L(`${open} von ${n} Offerten ausstehend`,`${open} of ${n} offers outstanding`),c:"n"};
  /* the award proposal replaces the comparison PDF (Entscheid Rox 09.12.2026); comparisons sent before keep «Vergleich gesendet am …» */
  if(!q.sentBH)return q.va?{k:"vasend",t:L(`Vergabeantrag erstellt am ${fdate(q.va.d)}: an die Bauherrschaft senden`,`Award proposal created on ${fdate(q.va.d)}: send it to the client`),c:"warn"}
    :{k:"send",t:L(`${got} von ${n} Offerten da: Vergabeantrag erstellen`,`${got} of ${n} offers in: create the award proposal`),c:"warn"};
  if(q.vaSent)return {k:"decide",t:L(`Vergabeantrag zur Unterschrift, gesendet am ${fdate(q.vaSent)}`,`Award proposal out for signature, sent on ${fdate(q.vaSent)}`),c:"warn"};
  return {k:"decide",t:L(`Entscheid der Bauherrschaft ausstehend, Vergleich gesendet am ${fdate(q.sentBH)}`,`Client's decision pending, comparison sent on ${fdate(q.sentBH)}`),c:"warn"};}
/* reasons for the proposal, as in the offices' award proposals; several can be chosen, plus «Anderer» with a text */
/* the reasons to tap stay for the office; the proposal sent to the client always states the same sentence (Rox 12.12.2026) */
const VA_PDF_WHY=["Beste Erfüllung der Zuschlagskriterien / Verhandelt und bereinigt","Best fulfilment of the award criteria / negotiated and adjusted"];
const VA_WHY=[["best",["Bestes Angebot","Best offer"]],["all",["Alles angeboten","Everything offered"]],["fix",["Festpreis bis Bauvollendung","Fixed price until completion"]],["exp",["Gute Erfahrungen","Good experience"]]];
const vaWhy=va=>!va?[]:(va.why||[]).map(k=>{const w=VA_WHY.find(x=>x[0]===k);return w?L(...w[1]):"";}).filter(Boolean).concat(va.other?[va.other]:[]);
/* how the client's decision came in (Entscheid Rox 09.12.2026) */
const DEC_SRC={signed:["Unterschriebener Antrag","Signed proposal"],mail:["Zusage per Mail","Confirmation by email"],oral:["Mündlich","Verbally"]};
const decSrc=d=>d&&DEC_SRC[d.src]?L(...DEC_SRC[d.src]):"";
const qFirmName=f=>{if(!f)return "";const k=K(f.k);return k?k.name:(f.name||"");};
/* next steps for the project overview: positions without contract above the threshold, and every open comparison */
function quoteTasks(){if(!ERF||!P())return [];const out=[];
  budgetRows().forEach(r=>{const b=r.b,q=QOF(D.pid,b.bkp);
    if(q){const s=qState(q);if(s.k!=="done")out.push({act:"q-open",ex:`data-id="${q.id}"`,c:s.c==="n"?"n":"warn",title:esc("BKP "+b.bkp+" "+tx(b)),meta:esc(s.t),label:""});return;}
    if(r.none&&qWorkBkp(b.bkp)&&r.kv>=qQMIN())out.push({act:"q-new",ex:`data-id="${esc(b.bkp)}"`,c:"warn",title:esc("BKP "+b.bkp+" "+tx(b)),meta:L("Offertanfrage","Request for offer"),label:"KV "+chf(r.kv,false)});});
  /* running comparisons first: they wait on the architect, new ones can wait */
  return out.filter(t=>t.act==="q-open").concat(out.filter(t=>t.act!=="q-open"));}

/* ---------- the comparison sheet ---------- */
/* the history of the comparison: what was sent and decided, with dates (folded) */
function qLogHTML(q){const li=(q.log||[]).slice().reverse();if(!li.length&&!q.dec)return "";
  const nm=fid=>esc(qFirmName(QFIRM(q,fid))||"");
  const t=e=>({req:(e.n?L("Offertanfrage an ","Request for offer to "):L("Anfrage an ","Inquiry to "))+nm(e.fid)+L(" gesendet"," sent"),abs:L("Absage an ","Rejection to ")+nm(e.fid)+L(" gesendet"," sent"),wv:L("Werkvertrag an ","Contract to ")+nm(e.fid)+L(" gesendet"," sent"),bh:L("Vergleich an die Bauherrschaft gesendet","Comparison sent to the client"),va:L("Vergabeantrag an die Bauherrschaft gesendet","Award proposal sent to the client")+(q.va&&vaWhy(q.va).length?" · "+L("Begründung: ","Reasons: ")+esc(vaWhy(q.va).join(", ")):""),
    vanew:L("Vergabeantrag erstellt: Antrag an ","Award proposal created: proposed ")+nm(e.fid)+(e.why&&vaWhy(e).length?" · "+L("Begründung: ","Reasons: ")+esc(vaWhy(e).join(", ")):""),
    dec:L("Entscheid der Bauherrschaft erfasst: Zuschlag an ","Client's decision recorded: award to ")+nm(e.fid)+L(", Entscheid vom ",", decision of ")+fdate(e.dd)+(e.src?" · "+esc(decSrc(e))+(e.doc?L(", Scan angehängt",", scan attached"):""):"")+(e.note?" ("+esc(e.note)+")":""),
    decchg:L("Entscheid geändert: Zuschlag an ","Decision changed: award to ")+nm(e.fid)+L(", Entscheid vom ",", decision of ")+fdate(e.dd)+(e.src?" · "+esc(decSrc(e))+(e.doc?L(", Scan angehängt",", scan attached"):""):"")+(e.note?" ("+esc(e.note)+")":""),
    wvnew:L("Werkvertrag erstellt für ","Contract created for ")+nm(e.fid),rank:L("Rangfolge neu berechnet (mit Skonto), zur Kenntnis genommen","Ranking recalculated (with cash discount), acknowledged")})[e.k]||esc(e.k);
  return `<details class="qlog"><summary>${L("Verlauf","History")}</summary><div class="in"><dl class="kv">${li.map(e=>`<dt>${fdate(e.d)}</dt><dd>${t(e)}</dd>`).join("")}</dl></div></details>`;}
function quoteHTML(){
  const q=QT(S.quote);if(!q)return "";const av=qAvail(q),rk=qRanked(q),best=rk.find(x=>x.tot!=null),low=qCheapest(q),st=qState(q),open=!q.award&&!q.dec,decF=q.award||(q.dec&&q.dec.fid);
  /* one card per firm: name and facts left, the one number that decides (total incl. VAT) right; details live in the offer itself */
  const rows=rk.map((x,i)=>{const f=x.f,k=K(f.k)||{},has=x.tot!=null,off=qOut(f),isRec=q.rec===f.id,isAw=decF===f.id,pick=has&&open&&!off,sent=qSent(f);
    const pp=["req","abs","wv"].map(k=>qPrepOf(q,k,f.id)).find(Boolean);
    const st=pp?L(...QPREPT[pp.kind])+L(" vorbereitet am "," prepared on ")+fdate(pp.d)+L(", Versand noch nicht bestätigt",", sending not confirmed yet"):isAw&&q.wsent?L("Werkvertrag gesendet am ","contract sent on ")+fdate(q.wsent):sent&&!isAw?L("Absage gesendet am ","rejection sent on ")+fdate(sent):f.status==="absage"?L("abgemeldet","withdrew"):f.status==="nein"?L("nicht eingereicht","not submitted"):has?[f.date?L("Offerte vom ","offer of ")+fdate(f.date):L("Datum der Offerte fehlt","date of the offer missing"),f.contact?f.contact:"",qBem(f)].filter(Boolean).join(" · "):f.reqSent?L("angefragt am ","asked on ")+fdate(f.reqSent)+(f.due?L(" · Offerte bis "," · offer by ")+fdate(f.due):""):L("Offertanfrage noch nicht gesendet","Request not sent yet");
    const meta=st;
    /* two deviations: to the cheapest offer (as in the award proposals) and to the cost estimate (as in the offices' Excel) */
    const dv=has&&av?(x.totSk/av-1)*100:null,cmp=dv==null?"":(dv>0?L(`${nf1(dv)} % über KV`,`${nf1(dv)} % over estimate`):L(`${nf1(-dv)} % unter KV`,`${nf1(-dv)} % under estimate`));
    const dl=has&&low?x.totSk-low:null,cmpL=dl==null?"":Math.abs(dl)<0.005?(qRefComplete(q)?L("günstigste komplette Offerte","cheapest complete offer"):L("günstigste Offerte","cheapest offer")):`${dl>0?"+":"-"} ${nf1(Math.abs(dl)/low*100)} % (${nf2.format(Math.abs(dl))}) `+qRefLab(q);
    const tag=isAw?`<span class="qtag aw">${L("Zuschlag","Awarded")}</span>`:isRec?`<span class="qtag">${L("Empfehlung","Recommended")}</span>`:"";
    const main=`<span class="qrk" aria-hidden="true">${has&&!off?i+1:""}</span><span class="qm"><span class="qnm">${esc(qFirmName(f))}${tag}</span><small>${esc(meta)}</small></span>`
      +(has?`<span class="qv"><b class="${x.totSk>av?"l-crit":""}">${nf2.format(x.totSk)}</b>${x.sko?`<small>${esc(skLine(x))}</small>`:""}<small>${esc(cmpL)}</small><small class="${dv>0?"l-crit":""}">${esc(cmp)}</small>${x.skoSelf||x.skoCond?`<small>${esc(L(`${pf(f.skonto)} % Skonto laut Zahlungskondition abgezogen`,`${pf(f.skonto)} % cash discount deducted as per payment terms`))}</small>`:""}${x.kdiff!=null?`<small class="l-crit">${esc(L("Eigene Rechnung weicht ab um ","Own calculation differs by ")+(x.kdiff>0?"+ ":"- ")+nf2.format(Math.abs(x.kdiff)))}</small>`:""}</span>`:off||!f.reqSent?"":`<span class="qv"><small class="qpend${f.reqSent&&f.due&&f.due<iso(TODAY)?" l-crit":""}">${f.reqSent?(f.due&&f.due<iso(TODAY)?L("überfällig","overdue"):L("ausstehend","outstanding")):L("nicht gesendet","not sent")}</small></span>`);
    const body=pick?`<button type="button" class="qpick" data-act="q-rec" data-id="${q.id}" data-c="${f.id}" aria-pressed="${isRec}" aria-label="${esc(qFirmName(f)+L(" als Empfehlung markieren"," mark as recommended"))}">${main}</button>`:`<div class="qpick">${main}</div>`;
    const b=(act,t,pri)=>`<button type="button" class="btn sm${pri?" primary":""}" data-act="${act}" data-id="${q.id}" data-c="${f.id}">${t}</button>`;
    const upl=()=>`<label class="btn sm">${L("Offerte hochladen","Upload offer")}<input type="file" accept=".pdf,application/pdf,.xlsx,.xls,.csv,image/*" data-imp="qoffer" data-id="${q.id}|${f.id}"></label>`;
    let acts="";
    const reo={req:"q-req",abs:"q-no",wv:"q-wv"};
    if(pp)acts=`<button type="button" class="btn sm primary" data-act="q-sent" data-id="${q.id}" data-c="${f.id}" data-v="${pp.kind}">${L("Ich habe die Mail gesendet","I sent the email")}</button>`+b(reo[pp.kind],L("Mail nochmals öffnen","Open email again"));
    /* an offer often comes without a request from arkitecton (phone, own email): it can be uploaded right away */
    /* every firm without an offer shows «Offerte hochladen» (Rox 21.12.2026), also when marked as not submitted or withdrawn */
    else if(open&&!has&&!off&&!f.reqSent)acts=b("q-req",L("Offertanfrage senden","Send request"),true)+upl();
    else if(open&&!has)acts=upl();
    else if(q.award&&isAw&&!q.wsent)acts=b("q-wv",L("Werkvertrag senden","Send contract"),true);
    else if(!open&&!isAw&&!sent&&has)acts=b("q-no",L("Absage senden","Send rejection"));
    return `<li class="qc${isRec||isAw?" on":""}${off||(!open&&!isAw)?" off":""}"><div class="qtop">${body}<button type="button" class="ib qmore" data-act="q-more" data-id="${q.id}" data-c="${f.id}" aria-haspopup="menu" aria-label="${esc(L("Weitere Aktionen für ","More actions for ")+qFirmName(f))}">${ico("more")}</button></div>${acts?`<div class="qacts">${acts}</div>`:""}</li>`;}).join("");
  const nextAbs=q.firms.find(f=>f.id!==q.award&&!qSent(f)),recF=QFIRM(q,q.rec);
  /* the one main action, always at the bottom, saying what it does */
  /* the footer only carries what concerns the whole comparison; what concerns one firm stays on its card (no double buttons) */
  const main={ask:[`q-ask`,L("Handwerker anfragen","Ask firms")],
    send:[`q-va`,L("Vergabeantrag erstellen","Create award proposal")],
    vasend:[`q-vasend`,L("Vergabeantrag senden","Send award proposal")],
    vaprep:[`q-sentva`,L("Ich habe den Vergabeantrag gesendet","I sent the award proposal")],
    decide:[`q-decide`,L("Entscheid der Bauherrschaft erfassen","Record the client's decision")],
    wvopen:[`q-wvnew`,L("Werkvertrag erstellen","Create contract")],
    bhprep:[`q-sentbh`,L("Ich habe die Mail gesendet","I sent the email")],
    req:null,wait:null,prep:null,
    done:q.w?[`q-contract`,L("Werkvertrag öffnen","Open contract")]:null}[st.k]||(open&&q.firms.some(qGot)&&!q.sentBH?[`q-va`,L("Vergabeantrag erstellen","Create award proposal")]:null);
  const pdf=st.k==="vaprep"?`<button type="button" class="btn" data-act="q-vasend" data-id="${q.id}">${L("Mail nochmals öffnen","Open email again")}</button>`:st.k==="vasend"?`<button type="button" class="btn" data-act="q-decide" data-id="${q.id}">${L("Entscheid der Bauherrschaft erfassen","Record the client's decision")}</button>`:st.k==="bhprep"?`<button type="button" class="btn" data-act="q-send" data-id="${q.id}">${L("Mail nochmals öffnen","Open email again")}</button>`:st.k==="send"?`<button type="button" class="btn" data-act="q-decide" data-id="${q.id}">${L("Entscheid der Bauherrschaft erfassen","Record the client's decision")}</button>`:st.k==="decide"?`<button type="button" class="btn" data-act="q-pdf" data-id="${q.id}">${L("Vergabeantrag als PDF","Award proposal as PDF")}</button>`:st.k==="wvopen"?`<button type="button" class="btn" data-act="q-decide" data-id="${q.id}">${L("Entscheid ändern","Change decision")}</button>`:q.w&&q.award?`<button type="button" class="btn" data-act="q-wvpdf" data-id="${q.id}">${L("Werkvertrag als PDF","Contract as PDF")}</button>`:"";
  const b=qBudget(q)||{},bud=b.kvr!=null&&b.kvr!==""?L("Kostenvoranschlag revidiert","revised estimate"):L("Kostenvoranschlag","cost estimate"),diff=best?r2(av-best.totSk):null;
  const old=qRankChanged(q)?q.rk0.map(id=>QFIRM(q,id)).filter(f=>f&&qGot(f)):null;
  return `<div class="scrim" data-act="close"></div><div class="sheet wide qsheet" role="dialog" aria-modal="true" aria-labelledby="qT">
    <div class="ohead"><div><h2 id="qT">${L("Offertvergleich","Offer comparison")}</h2><div class="sub">${esc(qName(q))}${q.dec?" · "+L("Entscheid der Bauherrschaft vom ","Client's decision of ")+fdate(q.dec.d)+(q.dec.src?" · "+esc(decSrc(q.dec)):""):""}</div></div><button type="button" class="x" data-act="close" aria-label="${L("Schliessen","Close")}">×</button></div>
    <div class="obody">
      <div class="qstate">${dot(st.c==="ok"?"ok":st.c==="n"?"n":"warn")}<span>${esc(st.t)}</span></div>
      ${q.va?(()=>{const a=QFIRM(q,q.va.fid),w=vaWhy(q.va);return `<div class="qva"><div><b>${L("Vergabeantrag vom ","Award proposal of ")+fdate(q.va.d)}</b><span>${L("Antrag an ","Proposed: ")+esc(qFirmName(a))}${w.length?" · "+esc(w.join(", ")):""}</span></div><div class="qva-b">${!q.dec&&!q.award?`<button type="button" class="btn sm" data-act="q-va" data-id="${q.id}">${L("Bearbeiten","Edit")}</button>`:""}<button type="button" class="btn sm" data-act="q-pdf" data-id="${q.id}">PDF</button></div></div>`;})():""}
      <div class="qkpi"><div><span>${esc(bud)}</span><b>${chf(av,false)}</b></div>${best?`<div><span>${best.totSk>low+0.005?L("Rang 1","Rank 1"):q.firms.some(f=>qGot(f)&&f.bem==="nk")&&qRefComplete(q)?L("Günstigste komplette","Cheapest complete"):L("Günstigste","Cheapest")}</span><b>${chf(best.totSk,false)}</b><small class="${diff>=0?"l-ok":"l-crit"}">${diff>=0?L(`${nf0.format(diff)} unter Kostenvoranschlag`,`${nf0.format(diff)} under estimate`):L(`${nf0.format(-diff)} über Kostenvoranschlag`,`${nf0.format(-diff)} over estimate`)}</small></div>`:""}</div>
      ${old?`<div class="notice qrank" role="status"><span class="ic warn" aria-hidden="true">!</span><span><b>${L("Rangfolge neu berechnet (mit Skonto)","Ranking recalculated (with cash discount)")}</b><br>${L("Neu zählt das Total inkl. MWST nach Skonto, wie im Vergabeantrag üblich. Bisher, ohne Skonto: ","Now the amount net after cash discount counts, as usual in award proposals. Before, without cash discount: ")}${(t=>t+(/\.$/.test(t)?"":"."))(old.map((f,i)=>(i+1)+". "+esc(qFirmName(f))).join(", "))}</span><button type="button" class="btn sm" data-act="q-rankok" data-id="${q.id}">${L("Verstanden","Understood")}</button></div>`:""}
      ${q.firms.length?`<div class="qhead"><span>${L("Handwerker","Contractor")}</span><span>${L("Total inkl. MWST nach Skonto","Total incl. VAT after cash discount")}</span></div><ol class="qlist">${rows}</ol>`
      :`<div class="empty"><span>${L("Noch kein Handwerker angefragt. Üblich sind 3 bis 5 Offerten.","No firm asked yet. 3 to 5 offers are usual.")}</span></div>`}
      ${open&&q.firms.length&&q.firms.filter(f=>f.status!=="absage").length<3?`<p class="qfew">${L(`Erst ${q.firms.filter(f=>f.status!=="absage").length} Handwerker angefragt. Üblich sind 3 bis 5 Offerten.`,`Only ${q.firms.filter(f=>f.status!=="absage").length} firms asked. 3 to 5 offers are usual.`)}</p>`:""}
      ${q.firms.length&&open?`<button type="button" class="ghost qadd" data-act="q-ask" data-id="${q.id}">${L("＋ Handwerker anfragen","＋ Ask a firm")}</button>`:""}
      ${open&&q.firms.some(qGot)?`<p class="hint">${L("Einen Handwerker antippen markiert ihn als Empfehlung für die Bauherrschaft.","Tapping a firm marks it as recommended to the client.")}</p>`:""}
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
function cbAsk(id,t,fail){fail(L(`Neuen Handwerker «${t}» anlegen?`,`Create new firm «${t}»?`),id+"_q");
  const f=document.getElementById(id+"_q"),box=f&&f.closest(".f");if(!box)return;const sim=similarFirms(t);
  const b=(v,l,pri)=>`<button type="button" class="btn sm${pri?" primary":""}" data-act="cb-pick" data-for="${id}" data-v="${esc(v)}">${esc(l)}</button>`;
  const d=document.createElement("div");d.className="cbask";
  d.innerHTML=(sim.length?`<p class="hint">${L("Ähnliche Handwerker:","Similar firms:")}</p><div class="chips">${sim.map(k=>b(k.id,k.name)).join("")}</div>`:"")+`<div class="chips">${b("new:"+t,L(`Ja, «${t}» neu anlegen`,`Yes, create «${t}»`),true)}</div>`;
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
      return `<div class="cbg"><button type="button" class="cbgh" data-act="cb-grp" data-for="${id}" data-v="${esc(g)}" aria-expanded="${o}">${esc(tradeHead(g))}<span class="n">${its.length}</span></button>${o?(its.length?its.map(opt).join(""):`<div class="cbh">${L("Noch kein Handwerker für diese Arbeit. Namen eingeben für einen anderen oder neuen Handwerker.","No firm for this work yet. Type a name to choose another or a new firm.")}</div>`):""}</div>`;}).join("");}
  else{const top=free.filter(x=>x.top),rest=free.filter(x=>!x.top);
    if(top.length&&c.o.topLabel)h+=`<div class="cbh">${esc(c.o.topLabel)}</div>`;h+=top.map(opt).join("");
    if(c.o.tradeOnly){if(!top.length)h+=`<div class="cbh">${L("Noch kein Handwerker für diese Arbeit. Namen eingeben, um einen anderen oder neuen Handwerker zu wählen.","No firm for this work yet. Type a name to choose another or a new firm.")}</div>`;else h+=`<div class="cbh">${L("Andere Handwerker: Namen eingeben","Other firms: type a name")}</div>`;}
    else{if(rest.length&&top.length)h+=`<div class="cbh">${L("Alle weiteren Handwerker","All other firms")}</div>`;h+=rest.map(opt).join("");}}
  if(q.length>=3&&c.o.allowNew&&!exact)h+=`<button type="button" class="cbo new" role="option" data-act="cb-pick" data-for="${id}" data-v="${esc("new:"+q)}"><span>＋ «${esc(q)}» ${L("neu erfassen","as new firm")}</span></button>`;
  if(!h&&q)h=`<div class="cbh">${L("Keinen Handwerker gefunden","No firm found")}</div>`;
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
const pks=(id,opts,cur,o={})=>`<div class="pks${o.multi?" multi":""}${o.sm?" sm":""}${o.pct?" pct":""}${o.chip?" pkchip":""}" role="${o.multi?"group":"radiogroup"}" data-for="${id}">${opts.map(([v,l,s])=>{const on=o.multi?(cur||[]).includes(v):String(cur)===String(v);/* a long label takes the whole row instead of breaking into four lines (Begründung im Vergabeantrag, 12.12.2026) */
    const lg=String(l).replace(/<[^>]*>/g,"").length>34;return `<button type="button" class="pk${on?" on":""}${lg?" long":""}" role="${o.multi?"checkbox":"radio"}" aria-checked="${on}" data-act="pk" data-for="${id}" data-v="${esc(v)}"${o.multi?' data-m="1"':""}><span>${l}</span>${s?`<small>${s}</small>`:""}</button>`;}).join("")}</div><input type="hidden" id="${id}" value="${esc(o.multi?(cur||[]).join(","):cur==null?"":cur)}">`;
/* percent picker: the usual values to tap, «Anderer» opens a field for any other value (10 %, 2.5 %) */
const pf=v=>new Intl.NumberFormat("de-CH",{maximumFractionDigits:2}).format(+v||0);
/* typed percentage: empty counts as 0, only 0 to 100 */
const pctIn=id=>{const n=num(val(id));return n>0&&n<100?n:0;};
const pkLab=(t,auto)=>`<span class="l">${t}${auto?` <span class="auto">${auto}</span>`:""}</span>`;
/* data-when="id=a|b": shown while the hidden value of id is a or b */
/* works for single and multiple choices (several values separated by commas) */
const whenOn=(w,id,v)=>{const vs=String(v).split(",");return String(w).slice(id.length+1).split("|").some(x=>vs.includes(x));};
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
      body:`<div class="f wide qrfirst"><button type="button" class="btn" data-act="capture">${L("QR-Rechnung hochladen oder scannen","Upload or scan a QR bill")}</button><span class="hint">${L("Handwerker, Betrag und Referenz liest arkitecton aus dem QR-Code. Ohne QR-Code hier von Hand:","arkitecton reads firm, amount and reference from the QR code. Without a QR code, enter it here:")}</span></div>`
        +`<div class="f wide"><label for="fK_q">${L("Handwerker","Contractor")}</label>${cbx("fK",ws.map(w=>({v:w.k,l:(K(w.k)||{}).name||"",s:"BKP "+w.bkp,top:true})),F.id&&CW(F.id)?F.id:"",{ph:L("Handwerker mit Werkvertrag suchen","Search a contractor with a contract"),topLabel:L("Mit Werkvertrag in diesem Projekt","With a contract in this project")})}</div>`
        +`<div class="f wide">${pkLab(L("Art","Type"),L(`nächste: Akonto ${n}`,`next: progress ${n}`))}${pks("fType",[["akonto","Akonto "+n],["schluss",L("Schlussrechnung","Final invoice")],["regie",L("Regie","Time & materials")]],"akonto")}</div>`
        +fld("fAmt",L("Betrag CHF","Amount CHF"),"",{mode:"decimal",req:true,wide:true,ph:"0.00"})
        
        +more(L(`Datum heute, fällig in ${SET().term} Tagen · Nummer, Referenz`,`Dated today, due in ${SET().term} days · number, reference`),fld("fDate",L("Datum","Date"),iso(TODAY),{type:"date"})+fld("fDue",L("Fällig am","Due"),addDays(iso(TODAY),SET().term),{type:"date"})+fld("fNo",L("Rechnungsnummer","Invoice number"),"")+fld("fRef",L("Referenz","Reference"),"",{wide:true}))};}
  /* nothing preselected (B15): the trade is chosen by tapping, the not yet awarded BKP of the budget come first */
  if(F.f==="e-wkv"){const rows=budgetRows().filter(r=>r.none).sort((a,b)=>(b.kv>0)-(a.kv>0)),pre=F.id||"";
    const k0=F.k||"";
    return {title:L("Werkvertrag erfassen","Add contract"),save:L("Werkvertrag speichern","Save contract"),
      body:`<div class="f wide">${pkLab(L("Arbeitsgattung","Trade"),rows.length?L("noch nicht vergeben","not awarded yet"):"")}${rows.length?pks("fBkp",rows.slice(0,8).map(r=>[r.b.bkp,esc(r.b.bkp+" "+tx(r.b)),r.kv?"KV "+chf(r.kv,false):""]),pre):`<input type="hidden" id="fBkp" value="">`}</div>`
        +`<div class="f wide"><label for="fKid_q">${L("Handwerker","Contractor")}</label>${cbx("fKid",firmItemsByTrade(),k0||"",{allowNew:true,grouped:true,sel:pre?bkp3(pre):"",ph:L("Handwerker suchen oder neu eingeben","Search a firm or type a new one")})}<span class="hint">${L("Ein neuer Handwerker: Adresse und IBAN übernimmt arkitecton aus seiner ersten QR-Rechnung.","A new firm: arkitecton takes address and IBAN from its first QR bill.")}</span></div>`
        +fld("fSum",L("Werkvertragssumme CHF","Contract sum CHF"),F.sum||"",{mode:"decimal",req:true,wide:true})
        +`<div class="f wide">${pkLab(L("Rückbehalt","Retention"),L("aus den Einstellungen","from the settings"))}${pks("fRet",[["0","0 %"],["5","5 %"],["10","10 %"]],String(SET().ret||0),{sm:true})}</div>`
        +more(L("Weitere Angaben: andere BKP, Adresse, IBAN, E-Mail, Mitarbeitende","More: other BKP, address, IBAN, email, staff"),`<div class="f wide"><label for="fBkpO">${L("Andere BKP-Position","Other BKP item")}</label><select id="fBkpO"><option value="">${L("wie oben gewählt","as chosen above")}</option>${bkpOptions("")}</select></div>`+fld("fStreet",L("Strasse","Street"),"",{wide:true})+fld("fZip",L("PLZ","ZIP"),"",{mode:"numeric"})+fld("fCity",L("Ort","City"),"")+fld("fIban","IBAN","",{wide:true})+fld("fEmail",L("E-Mail","Email"),"",{type:"email"})+fld("fStaff",L("Anzahl Mitarbeiter","Number of staff"),"",{mode:"numeric"}))};}
  if(F.f==="q-ask"){const q=QT(F.id);if(!q)return null;const n=q.firms.filter(f=>f.status!=="absage").length;
    return {title:L("Handwerker anfragen","Ask firms"),save:L("Weiter zur Offertanfrage","Continue to the request"),
      body:fctx(esc(qName(q)))+`<div class="f wide"><label for="fQK_q">${L("Handwerker","Contractors")}${n<3?` <span class="auto">${n?L(`noch ${3-n} bis ${5-n}, üblich sind 3 bis 5 Offerten`,`${3-n} to ${5-n} more, 3 to 5 offers are usual`):L("üblich sind 3 bis 5 Offerten","3 to 5 offers are usual")}</span>`:""}</label>${cbx("fQK",firmItems(q.bkp,q.firms.map(f=>f.k)),[],{multi:true,allowNew:true,tradeOnly:true,ph:L("Handwerker suchen oder neu eingeben","Search a firm or type a new one"),topLabel:L("Handwerker für diese Arbeit","Firms for this work")})}</div>`};}
  if(F.f==="q-offer"){const q=QT(F.id),f=QFIRM(q,F.w);if(!f)return null;const k=K(f.k)||{},dr=S.qDraft&&S.qDraft.fid===f.id?S.qDraft:{},src=dr.found||{};
    const v=(key,def)=>dr[key]!=null?dr[key]:f[key]!=null?f[key]:def,tag=key=>src[key]?` <span class="auto">${L("erkannt","recognised")}</span>`:dr.read&&key==="amount"?` <span class="auto warn">${L("bitte prüfen","please check")}</span>`:"";
    const rab=v("rabatt",0),sko=v("skonto",0),rfr=v("rabattFr",null),sfr=v("skontoFr",null),apc=v("abzugPct",null),eg=!dr.read&&(f.status==="absage"||f.status==="nein")?f.status:"erhalten",ab=+v("abzug",0);
    /* an offer just uploaded counts as received, also for a firm marked «nicht eingereicht» before (otherwise the amounts stay hidden) */
    /* what came back from the firm: an offer, none by the deadline, or the firm withdrew (as in the award proposals) */
    const egPick=`<div class="f wide">${pkLab(L("Eingang","Received"))}${pks("fQE",[["erhalten",L("Offerte erhalten","Offer received")],["nein",L("Nicht eingereicht","Not submitted")],["absage",L("Abgemeldet","Withdrew")]],eg,{sm:true})}</div>`;
    const offer=(f.doc||dr.doc?"":`<div class="f wide"><label class="btn">${L("Offerte hochladen: PDF, Excel oder Foto","Upload offer: PDF, Excel or photo")}<input type="file" accept=".pdf,application/pdf,.xlsx,.xls,.csv,image/*" data-imp="qoffer" data-id="${q.id}|${f.id}"></label></div>`)
        /* one table in the order of the chain (Rox 21.12.2026): every row from the one before, every value correctable,
           marked «erkannt» (stands in the offer) or «bitte prüfen» */
        +qChainHtml(f,dr)
        +(dr.cands&&dr.cands.length?`<div class="f wide qcands">${pkLab(dr.candsFor==="netEx"?L("Gefunden: welcher Betrag ist das Total exkl. MWST?","Found: which amount is the total excl. VAT?"):L("Gefunden: welcher Betrag ist das Brutto?","Found: which amount is the gross amount?"))}${pks("fQAc",dr.cands.map((c,k)=>[String(k),"CHF "+nf2.format(c.amount),esc(c.label)]),"",{sm:false})}</div>`:"")
        +fld("fQSD",L("Skonto bei Zahlung innert Tagen","Cash discount if paid within days")+tag("skoDays"),v("skoDays","")||"",{mode:"numeric",wide:true})
        +`<p class="hint wide qskohint" id="qSkoHint" role="status" hidden><span class="ic warn" aria-hidden="true">!</span> ${L("Tage für das Skonto fehlen, sie stehen im Werkvertrag.","Days for the cash discount are missing, they go into the contract.")}</p>`
        +fld("fQSp",L("Spesen CHF: Fahrt, Übernachtung","Expenses CHF: travel, lodging")+tag("spesen"),qChainInit(f,dr).sp?nf2.format(qChainInit(f,dr).sp):"",{mode:"decimal",wide:true,ph:"0.00",hint:L("Ohne Rabatt, im Werkvertrag nach effektivem Aufwand.","No discount; in the contract as effectively spent.")})
        +`<div class="f wide">${pkLab(L("Bemerkung","Remark"))}${pks("fQB",[["k",L("komplett","complete")],["nk",L("nicht komplett","not complete")],["nb",L("nicht bereinigt","not adjusted")]],v("bem","k"),{sm:true})}</div>`
        +fld("fQD",L("Datum der Offerte","Date of the offer")+(v("date","")?"":` <span class="auto warn" data-mk="D">${L("bitte eintragen","please enter")}</span>`),v("date","")||"",{type:"date"})
        +fld("fQC",L("Kontaktperson","Contact person"),v("contact",k.contact||""),{ph:L("z. B. Herr Huber","e.g. Mr Huber")})
        +fld("fQStaff",L("Anzahl Mitarbeitende (ca.)","Number of staff (approx.)")+(src.staff?` <span class="auto">${L("erkannt","recognised")}</span>`:k.staff?` <span class="auto">${L("wie letztes Mal","as last time")}</span>`:""),v("staff",k.staff||""),{mode:"numeric"})
        +more(L("Weitere Angaben: Notiz","More: note"),fld("fQN",L("Notiz","Note"),v("note",""),{wide:true,ph:L("z. B. Pos. 361.111 bauseits","e.g. item 361.111 by the client")}));
    return {title:L("Offerte · ","Offer · ")+qFirmName(f),save:L("Speichern","Save"),
      body:fctx(esc(qName(q))+" · "+L("Kostenvoranschlag ","estimate ")+chf(qAvail(q),false))+(dr.read?`<div class="notice wide"><span class="ic ${dr.ok?"ok":"warn"}" aria-hidden="true">${dr.ok?"✓":"!"}</span><span>${esc(dr.read)}</span></div>`:"")
        +egPick+`<div class="fgrp wide" data-when="fQE=erhalten"${eg==="erhalten"?"":" hidden"}>${offer}</div>`};}
  /* step 1: the client's decision, firm and date; the office's recommendation is marked, not preselected */
  /* the award proposal (Entscheid Rox 09.12.2026): proposed firm (the recommendation is marked, not preselected), reasons to tap, total award optional */
  if(F.f==="q-va"){const q=QT(F.id);if(!q)return null;const fs=qRanked(q).filter(x=>x.tot!=null&&!qOut(x.f)),cur=q.va||{};
    const oth=(cur.why||[]).includes("x")||!!cur.other,why=(cur.why||[]).filter(k=>k!=="x").concat(oth?["x"]:[]);
    return {title:L("Vergabeantrag erstellen","Create award proposal"),save:L("Vergabeantrag erstellen","Create award proposal"),need:[["fVAF",L("Zuerst einen Handwerker für den Antrag wählen","First choose the proposed firm")],["fVAW",L("Zuerst eine Begründung wählen","First choose a reason")]],
      body:fctx(esc(qName(q))+" · "+L("Kostenvoranschlag ","cost estimate ")+chf(qAvail(q),false))
        +`<div class="f wide">${pkLab(L("Antrag an","Proposed firm"))}${pks("fVAF",fs.map(x=>[x.f.id,esc(qFirmName(x.f))+(q.rec===x.f.id?` <span class="qtag">${L("Empfehlung","Recommended")}</span>`:""),"CHF "+nf2.format(x.totSk)+L(" inkl. MWST nach Skonto"," incl. VAT after cash discount")+(qBem(x.f)&&x.f.bem!=="k"?" · "+esc(qBem(x.f)):"")]),cur.fid||"",{sm:false})}</div>`
        +`<div class="f wide">${pkLab(L("Begründung, mehrere möglich","Reasons, several possible"))}${pks("fVAW",VA_WHY.map(w=>[w[0],L(...w[1])]).concat([["x",L("Anderer","Other")]]),why,{multi:true,sm:true})}</div>`
        +`<div class="f wide" data-when="fVAW=x"${oth?"":" hidden"}><label for="fVAO">${L("Andere Begründung","Other reason")}</label><input id="fVAO" value="${esc(cur.other||"")}" placeholder="${L("z. B. Termin eingehalten, Referenzobjekt besichtigt","e.g. meets the schedule, reference visited")}"></div>`
        +fld("fVAT",L("Total Arbeitsvergabe CHF, inkl. MWST","Total award CHF, incl. VAT"),cur.total?nf2.format(cur.total):"",{mode:"decimal",wide:true,ph:L("leer lassen, wenn noch offen","leave empty if still open"),hint:L("Regie und Rundung ergeben sich als Differenz zum Total inkl. MWST nach Skonto der beantragten Offerte.","Daywork and rounding follow as the difference to the total incl. VAT after cash discount of the proposed offer.")})
        +`<p class="hint wide" id="vaRegie" role="status"></p>`
        +`<p class="hint wide">${L("Der Vergabeantrag zeigt alle Offerten mit Total inkl. MWST nach Skonto, die Abweichung ","The proposal shows all offers with the total incl. VAT after cash discount, the deviation ")+qRefLab(q)+L(" und zum Kostenvoranschlag und drei Unterschriftsfelder: Bauherrschaft, Architekt, Baumanagement."," and to the cost estimate, and three signature fields: client, architect, construction management.")}</p>`};}
  if(F.f==="q-decide"){const q=QT(F.id);if(!q)return null;const fs=qRanked(q).filter(x=>x.tot!=null&&!qOut(x.f)),cur=q.dec||{};
    return {title:L("Entscheid der Bauherrschaft","Client's decision"),save:L("Entscheid speichern","Save decision"),need:[["fQDF",L("Zuerst einen Handwerker wählen","First choose a firm")],["fQDS",L("Zuerst wählen, wie der Entscheid kam","First choose how the decision came")],["fQDD",L("Zuerst das Datum eingeben","First enter the date")]],
      body:fctx(esc(qName(q)))+`<div class="f wide">${pkLab(L("Zuschlag an","Award to"))}${pks("fQDF",fs.map(x=>[x.f.id,esc(qFirmName(x.f)),"CHF "+nf2.format(x.totSk)+L(" inkl. MWST nach Skonto"," incl. VAT after cash discount")+(x.sko?" · "+skLine(x):"")+(q.va&&q.va.fid===x.f.id?" · "+L("beantragt im Vergabeantrag","proposed in the award proposal"):q.rec===x.f.id?" · "+L("Empfehlung des Büros","office's recommendation"):"")]),cur.fid||"",{sm:false})}</div>`
        +`<div class="f wide">${pkLab(L("Wie kam der Entscheid?","How did the decision come?"))}${pks("fQDS",Object.keys(DEC_SRC).map(k=>[k,L(...DEC_SRC[k])]),cur.src||"",{sm:true})}</div>`
        +`<div class="f wide">${pkLab(L("Unterschriebener Antrag oder Beleg (freiwillig)","Signed proposal or record (optional)"))}<div class="qdecdoc"><span id="qDecDoc">${(S.qDecDoc&&S.qDecDoc.qid===q.id)||cur.doc?"✓ "+esc(((S.qDecDoc&&S.qDecDoc.qid===q.id)?S.qDecDoc.name:(DOCS().find(d=>d.id===cur.doc)||{}).name)||L("angehängt","attached")):""}</span><label class="btn sm">${L("Scan oder Foto anhängen","Attach scan or photo")}<input type="file" accept=".pdf,application/pdf,image/*" data-imp="qdecdoc" data-id="${q.id}"></label></div></div>`
        +fld("fQDD",L("Datum des Entscheids","Date of the decision"),cur.d||iso(TODAY),{type:"date"})
        +fld("fQDN",L("Notiz","Note"),cur.note||"",{wide:true,ph:L("z. B. am Telefon, in der Bausitzung","e.g. by phone, at the site meeting")})
        +`<p class="hint wide">${L("Danach erstellen Sie den Werkvertrag. Absagen an die übrigen Handwerker gehen erst nach dem Entscheid.","Then you create the contract. Rejections to the other firms go out only after the decision.")}</p>`};}
  /* step 2: the contract, prefilled from the offer; cash discount is a payment term, not deducted */
  if(F.f==="q-award"){const q=QT(F.id);if(!q||!q.dec)return null;const f=QFIRM(q,q.dec.fid);if(!f)return null;const c=qCalc(f);
    return {title:L("Werkvertrag erstellen","Create contract"),save:L("Werkvertrag erstellen","Create contract"),need:[["fWVD",L("Zuerst das Datum der Offerte eintragen","First enter the date of the offer")]],
      body:fctx(esc(qFirmName(f))+" · "+esc(qName(q)))
        +`<div class="f wide"><dl class="kv"><dt>${L("Entscheid der Bauherrschaft","Client's decision")}</dt><dd>${fdate(q.dec.d)}${q.dec.note?" · "+esc(q.dec.note):""}</dd><dt>${L("Werkvertragssumme inkl. MWST","Contract price incl. VAT")}</dt><dd>${c.totWV==null?L("in der Offerte nicht ausgewiesen","not shown in the offer"):"CHF "+nf2.format(c.totWV)}</dd>${c.rab?`<dt>${L("Rabatt","Discount")}</dt><dd>${+f.rabattFr>0?"Fr. "+nf2.format(c.rab):pf(f.rabatt)+" %"} ${L("abgezogen","deducted")}</dd>`:""}${c.abz?`<dt>${L("Allgemeiner Abzug","General deduction")}</dt><dd>Fr. ${nf2.format(c.abz)} ${L("abgezogen","deducted")}</dd>`:""}${c.sp?`<dt>${L("Spesen","Expenses")}</dt><dd>${L("nach effektivem Aufwand","as effectively spent")}</dd>`:""}</dl></div>`
        /* the offer shows only the total after cash discount without the discount in CHF: the office enters the sum (Rox 20.12.2026) */
        +(c.totWV==null?fld("fWVS",L("Werkvertragssumme inkl. MWST, vor Skonto","Contract sum incl. VAT, before cash discount"),"",{mode:"decimal",req:1,hint:L("Die Offerte weist nur das Total nach Skonto aus. Summe vor Skonto eintragen.","The offer only shows the total after cash discount. Enter the sum before cash discount.")}):"")
        +(c.sko?fld("fWVK",L("Skonto-Bedingung","Cash discount term"),qSkoTerm(f),{wide:true,hint:L("Steht so im Werkvertrag. Die Werkvertragssumme bleibt ohne Skonto.","Goes into the contract as written. The contract price stays without cash discount.")}):"")
        /* the retention is chosen consciously (Rox 21.12.2026): only a hint, no automatic change */
        +fld("fRet",L("Rückbehalt in %","Retention in %"),SET().ret,{mode:"decimal",wide:true,hint:L("Aus den Einstellungen. SIA 118: 10 % bis CHF 500'000, darüber 5 %.","From the settings. SIA 118: 10 % up to CHF 500,000, above 5 %.")})
        /* 1: no contract without the date of the offer */
        +`<input type="hidden" id="fWVD" value="${esc(f.date||"")}">`+(f.date?"":`<div class="f wide"><p class="hint" role="status"><span class="ic warn" aria-hidden="true">!</span> ${L("Das Datum der Offerte fehlt. Es steht im Werkvertrag.","The date of the offer is missing. It goes into the contract.")}</p><button type="button" class="btn sm" data-act="q-offer" data-id="${q.id}" data-c="${f.id}">${L("Datum der Offerte eintragen","Enter the date of the offer")}</button></div>`)
        +`<p class="hint wide">${L("arkitecton erstellt den Werkvertrag nach Norm SIA 118 mit der Offerte im Anhang und bereitet die Mail an den Handwerker vor.","arkitecton creates the contract based on SIA 118 with the offer attached and prepares the email to the firm.")}</p>`};}
  if(F.f==="person"&&!F.id){return null;}
  return null;}
/* the chain values for the window «Offerte»: from the offer just read, from the saved offer, or empty.
   Marks: «e» erkannt (stands in the offer), «p» bitte prüfen (computed by arkitecton or not found). */
/* the cash discount term as the offer states it, the office can change it for the contract */
function qSkoTerm(f){return L(`${+f.skonto>0?pf(f.skonto)+" %":"CHF "+nf2.format(+f.skontoFr||0)} Skonto bei Zahlung innert ${+f.skoDays?f.skoDays+" Tagen":"der Frist gemäss Offerte"}`,`${+f.skonto>0?pf(f.skonto)+" %":"CHF "+nf2.format(+f.skontoFr||0)} cash discount if paid within ${+f.skoDays?f.skoDays+" days":"the term in the offer"}`);}
function qChainInit(f,dr){dr=dr||{};const o={mk:{},Mp:f.mwst==null||f.mwst===""?8.1:+f.mwst,sp:0};
  if(dr.read){const fd=dr.found||{};if(dr.check||!(+dr.totIn>0)){["B","R","N","K","Z","X","M","T"].forEach(k=>o.mk[k]="p");if(+dr.mwst>0)o.Mp=+dr.mwst;return o;}
    const rate=+dr.mwst>0?+dr.mwst:8.1,B=+dr.amount>0?+dr.amount:null,N=dr.netto!=null?+dr.netto:B,Rc=B&&N!=null?r2(B-N):0,cond=dr.skoInTot===0&&+dr.skonto>0;
    Object.assign(o,{B,N,Rc:Rc||null,Rp:Rc&&B?(+dr.rabatt>0?+dr.rabatt:r2(Rc/B*100)):null,Kp:+dr.skonto>0?+dr.skonto:null,Mp:rate,cond});
    o.Kc=cond?r05(N*dr.skonto/100):(+dr.skoFr>0?+dr.skoFr:null);
    o.X=cond?r2(N-o.Kc):+dr.netEx;o.ref=+dr.totIn;o.refCond=cond;o.Mc=cond?r05(o.X*rate/100):+dr.mwB;o.T=cond?r2(o.X+o.Mc):+dr.totIn;
    o.mk.B=B&&fd.amount?"e":"p";if(Rc)o.mk.R="e";o.mk.N="e";if(o.Kc)o.mk.K=cond?"p":"e";
    ["X","M","T"].forEach(k=>o.mk[k]=cond?"p":"e");return o;}
  if(f.chain===1){Object.assign(o,{B:f.amount,Rp:f.rabatt||null,Rc:f.rabattFr||null,N:f.netto,Kp:f.skonto||null,Kc:f.skontoFr||null,Zp:f.abzugPct||null,Zc:f.abzug||null,sp:+f.spesen||0,X:f.netEx,Mc:f.mwB,T:f.totIn,cond:f.skoInTot===0&&+f.skontoFr>0,ref:+f.offTotIn>0?+f.offTotIn:null,refCond:!!f.offTotCond});return o;}
  if(+f.amount>0||+f.totIn>0){const r=qCalc(f),B=r.a,Rc=+r.rab||0,Kc=+r.sko||0,Zc=+r.abz||0,sp=+r.sp||0,N=B>0?r2(B-Rc):r2(r.netSk+Kc+Zc-sp);
    Object.assign(o,{B,N,sp,Rc:Rc||null,Rp:Rc&&B?(+f.rabatt>0&&!(+f.rabattFr>0)?+f.rabatt:r2(Rc/B*100)):null,Kc:Kc||null,Kp:Kc&&N?(+f.skonto>0&&!(+f.skontoFr>0)?+f.skonto:r2(Kc/N*100)):null,
      Zc:Zc||null,Zp:Zc?(+f.abzugPct>0?+f.abzugPct:r2(Zc/(N-Kc)*100)):null,X:r.netSk,Mc:r.mwSk,T:r.totSk,cond:r.skoSelf!=null});}
  return o;}
function qChainHtml(f,dr){const c=qChainInit(f,dr),fm=v=>v==null||v===""||isNaN(v)?"":nf2.format(v),fp=v=>v==null||v===""||!(+v)?"":pf(v);
  const mk=k=>c.mk[k]?` <span class="auto${c.mk[k]==="p"?" warn":""}" data-mk="${k}">${c.mk[k]==="p"?L("bitte prüfen","please check"):L("erkannt","recognised")}</span>`:"";
  const inp=(id,v,lab,ph)=>`<input id="${id}" inputmode="decimal" autocomplete="off" value="${v}" aria-label="${esc(lab)}" data-ch="1"${ph?` placeholder="${esc(ph)}"`:""}>`;
  const row=(sg,lab,k,pId,pv,cId,cv,o)=>{o=o||{};return `<div class="chrow${o.tot?" tot":""}" data-row="${k}"${o.hide?" hidden":""}><div class="chl"><span class="chs" aria-hidden="true">${sg}</span><span class="chn"><span id="chl${k}">${lab}</span>${o.sub!=null?`<small class="chsub" id="chsub${k}"${o.sub?"":" hidden"}>${o.sub}</small>`:""}${mk(k)}</span></div>`
    +`<div class="chp">${pId?inp(pId,pv,lab+" %")+`<span class="chu">%</span>`:""}</div><div class="chc">${o.ro?`<output id="${cId}">${cv}</output>`:inp(cId,cv,lab+" CHF",o.ph)}</div></div>`;};
  const na=dr&&dr.amountNA||f.amountNA;
  return `<div class="f wide"><div class="chain" id="qChain"${c.cond?' data-cond="1"':""}><div class="chrow chhead"><div class="chl"></div><div class="chp">%</div><div class="chc">CHF</div></div>`
    +row("",L("Brutto","Gross"),"B",null,"","fQA",fm(c.B),{ph:na?L("nicht ausgewiesen","not shown"):"0.00"})
    +row("−",L("Rabatt","Discount"),"R","fQRp",fp(c.Rp),"fQRc",fm(c.Rc),{ph:"0.00"})
    +row("=",L("Netto","Net"),"N",null,"","fQNe",fm(c.N),{ph:"0.00"})
    +row("−",L("Skonto","Cash discount"),"K","fQKp",fp(c.Kp),"fQKc",fm(c.Kc),{ph:"0.00",sub:c.cond?L("laut Zahlungskondition abgezogen","deducted as per payment terms"):""})
    +row("−",L("Allgemeiner Abzug","General deduction"),"Z","fQZp",fp(c.Zp),"fQZc",fm(c.Zc),{ph:"0.00"})
    +row("+",L("Spesen","Expenses"),"S",null,"","fQSx",fm(c.sp),{ro:1,hide:!(c.sp>0)})
    +row("=",L("Total exkl. MWST","Total excl. VAT"),"X",null,"","fQNx",fm(c.X),{ph:"0.00"})
    +row("+",L("MWST","VAT"),"M","fQMp",fp(c.Mp),"fQMb",fm(c.Mc),{ph:"0.00"})
    +row("=",+c.Kc>0?L("Total inkl. MWST nach Skonto","Total incl. VAT after cash discount"):L("Total inkl. MWST","Total incl. VAT"),"T",null,"","fQTi",fm(c.T),{tot:1,ph:"0.00"})
    +`</div>${c.ref!=null?`<p class="hint chref">${L("laut Offerte: Total inkl. MWST ","as per offer: total incl. VAT ")+nf2.format(c.ref)+(c.refCond?L(" (ohne Skonto)"," (without cash discount)"):"")}</p>`:""}</div>`;}
/* a value changed: the rows after it follow from the one before; a total that is corrected changes the deduction just above it */
function qChainInput(id){if(!document.getElementById("qChain"))return;
  const g=i=>{const x=document.getElementById(i);if(!x)return null;const n=num(x.value);return n==null||isNaN(n)?null:n;};
  const set=(i,v,pct)=>{const x=document.getElementById(i);if(!x||i===id)return;const t=v==null||isNaN(v)?"":pct?(+v?pf(r2(v)):""):nf2.format(v);if(x.value!==t){x.value=t;unmark(x);}};
  const unmark=x=>{const r=x.closest(".chrow"),m=r&&r.querySelector("[data-mk]");if(m)m.remove();};
  const me=document.getElementById(id);if(me&&me.closest(".chrow"))unmark(me);
  let B=g("fQA"),Rp=g("fQRp"),Rc=g("fQRc"),N=g("fQNe"),Kp=g("fQKp"),Kc=g("fQKc"),Zp=g("fQZp"),Zc=g("fQZc"),X=g("fQNx"),Mp=g("fQMp"),Mc=g("fQMb"),T=g("fQTi");const sp=g("fQSp")||0;
  const st=["fQA","fQRp","fQRc","fQNe","fQKp","fQKc","fQZp","fQZc","fQSp","fQNx","fQMp","fQMb","fQTi"].indexOf(id);
  if(st<0)return;
  /* Brutto, Rabatt, Netto */
  if(id==="fQNe"){if(B>0&&N!=null){Rc=r2(B-N);Rp=Rc/B*100;}}
  else if(st<=2){if(B>0){if(id==="fQRc")Rp=Rc!=null?Rc/B*100:null;else if(Rp!=null)Rc=r05(B*Rp/100);else if(id==="fQRp")Rc=null;N=r2(B-(Rc||0));}}
  /* Skonto and general deduction on the Netto */
  if(st<=4&&id!=="fQKc"&&N!=null&&Kp!=null)Kc=r05(N*Kp/100);else if(id==="fQKp"&&Kp==null)Kc=null;
  if(id==="fQKc")Kp=N>0&&Kc!=null?Kc/N*100:Kp;
  const base=N!=null?r2(N-(Kc||0)):null;
  if(st<=6&&id!=="fQZc"&&base!=null&&Zp!=null)Zc=r05(base*Zp/100);else if(id==="fQZp"&&Zp==null)Zc=null;
  if(id==="fQZc")Zp=base>0&&Zc!=null?Zc/base*100:Zp;
  if(id==="fQNx"){if(N!=null&&X!=null){if(Zc>0){Zc=r2(N-(Kc||0)+sp-X);Zp=base>0?Zc/base*100:Zp;}else{Kc=r2(N+sp-X);Kp=N>0?Kc/N*100:Kp;}}}
  else if(st<=8&&N!=null)X=r2(N-(Kc||0)-(Zc||0)+sp);
  /* VAT and total incl. VAT */
  if(id==="fQTi"){if(X!=null&&T!=null)Mc=r2(T-X);}
  else{if(id!=="fQMb"&&X!=null)Mc=r05(X*(Mp==null?8.1:Mp)/100);if(X!=null)T=r2(X+(Mc||0));}
  set("fQRp",Rp,1);set("fQRc",Rc);set("fQNe",N);set("fQKp",Kp,1);set("fQKc",Kc);set("fQZp",Zp,1);set("fQZc",Zc);set("fQNx",X);set("fQMb",Mc);set("fQTi",T);
  const sx=document.getElementById("fQSx");if(sx){sx.value=sp?nf2.format(sp):"";sx.textContent=sx.value;sx.closest(".chrow").hidden=!(sp>0);}
  const lt=document.getElementById("chlT");if(lt)lt.textContent=+Kc>0?L("Total inkl. MWST nach Skonto","Total incl. VAT after cash discount"):L("Total inkl. MWST","Total incl. VAT");
  const sb=document.getElementById("chsubK");if(sb)sb.hidden=!(document.getElementById("qChain").dataset.cond&&+Kc>0);
  qSkoHintUpdate();}
function qSkoHintUpdate(){const h=document.getElementById("qSkoHint");if(h)h.hidden=!(num(val("fQKc"))>0&&!String(val("fQSD")||"").trim());}
function qCalcUpdate(){qSkoHintUpdate();}
/* Regie und Rundung: the difference between the total award (if entered) and the total incl. VAT after cash discount of the proposed offer */
function vaRegieUpdate(){const e=document.getElementById("vaRegie"),q=S.form&&QT(S.form.id);if(!e||!q)return;const x=qRanked(q).find(x=>x.f.id===val("fVAF")),t=num(val("fVAT"));
  /* the amount the difference refers to is named (Rox 21.12.2026) */
  e.textContent=!x||x.tot==null?"":L("Beantragte Offerte: CHF ","Proposed offer: CHF ")+nf2.format(x.totSk)+L(" inkl. MWST nach Skonto"," incl. VAT after cash discount")+(t>0?L(" · Regie und Rundung: CHF "," · daywork and rounding: CHF ")+nf2.format(r2(t-x.totSk)):"");}
function erfSubmit(F,fail,backTo){
  if(F.f==="e-wkv"){
    let bkp=val("fBkpO")||val("fBkp");if(!bkp)return fail(L("Arbeitsgattung antippen (oder unter «Weitere Angaben» eine andere BKP-Position wählen).","Tap the trade (or choose another BKP item under «More»)."));
    const sum=num(val("fSum"));if(!(sum>0))return fail(L("Werkvertragssumme eingeben.","Enter the contract sum."),"fSum");
    let kid=val("fKid");let nn=val("fNewName");if(kid.startsWith("new:")){nn=kid.slice(4);kid="new";}
    if(!kid&&!nn){kid=cbVals("fKid")[0]||"";if(!kid){const t=cbUnmatched("fKid");if(t)return cbAsk("fKid",t,fail);}}
    if((!kid||kid==="new")&&!nn)return fail(L("Handwerker suchen und wählen oder neu eingeben.","Search and choose a firm or type a new one."),"fKid_q");
    snap();
    if(!kid||kid==="new"){const k={id:newId("k"),name:nn,street:val("fStreet"),zip:val("fZip"),city:val("fCity"),iban:val("fIban"),email:val("fEmail"),phone:""};const st=num(val("fStaff"));if(st>0)k.staff=Math.round(st);D.contractors.push(k);kid=k.id;}
    else{const k=K(kid);[["street","fStreet"],["zip","fZip"],["city","fCity"],["iban","fIban"],["email","fEmail"]].forEach(([a,b])=>{if(val(b))k[a]=val(b);});const st=num(val("fStaff"));if(st>0)k.staff=Math.round(st);}
    ensureBkp(bkp);const w={id:newId("w"),pid:D.pid,k:kid,bkp,sum:r2(sum),ret:+val("fRet")||0};D.contracts.push(w);
    closeAll();S.kid=kid;S.wid=null;S.ktab="konto";go("handwerker");S.kid=kid;saveData();render();return toast(L("Werkvertrag gespeichert","Contract saved"),0,0,1);}
  const q=QT(F.id);if(!q)return;
  if(F.f==="q-ask"){let ids=cbVals("fQK");{const t=cbUnmatched("fQK");if(t)return cbAsk("fQK",t,fail);}if(!ids.length)return fail(L("Mindestens einen Handwerker suchen und wählen oder neu eingeben.","Search and choose at least one firm or type a new one."),"fQK_q");
    snap();ids=ids.map(v=>{if(!v.startsWith("new:"))return v;const k={id:newId("k"),name:v.slice(4),street:"",zip:"",city:"",iban:"",email:"",phone:""};D.contractors.push(k);return k.id;});
    ids.forEach(k=>{if(!q.firms.some(f=>f.k===k))q.firms.push({id:newId("qf"),k,status:"angefragt",asked:iso(TODAY)});});
    S.form=null;S.quote=q.id;saveData();render();const f1=q.firms.find(f=>f.status==="angefragt"&&!f.reqSent);if(f1)mailOpen(mailReq(q,f1));else renderOverlay();
    return toast(ids.length>1?L(`${ids.length} Handwerker hinzugefügt: Offertanfragen senden`,`${ids.length} contractors added: send the requests`):L("Handwerker hinzugefügt: Offertanfrage senden","Contractor added: send the request"));}
  if(F.f==="q-offer"){const f=QFIRM(q,F.w);if(!f)return;const eg=val("fQE")||"erhalten",none=eg!=="erhalten";
    const g=i=>{const n=num(val(i));return n==null||isNaN(n)?null:n;},B=g("fQA"),Rc=g("fQRc")||0,N=g("fQNe"),Kc=g("fQKc")||0,Zc=g("fQZc")||0,sp=g("fQSp")||0,X=g("fQNx"),Mc=g("fQMb"),T=g("fQTi");
    if(!none&&!(T>0))return fail(L("Die Kette ausfüllen bis zum Total inkl. MWST, oder «Nicht eingereicht» oder «Abgemeldet» antippen.","Fill in the chain up to the total incl. VAT, or tap «Not submitted» or «Withdrew».")+"",B>0?"fQTi":"fQA");
    /* the chain must add up, row by row (Rox 21.12.2026) */
    if(!none){const off=(x,y)=>Math.abs(x-y)>0.01;
      const bad=B>0&&N!=null&&off(B-Rc,N)?["fQNe",L("Brutto minus Rabatt ergibt nicht das Netto.","Gross minus discount does not give the net.")]:
        N!=null&&X!=null&&off(N-Kc-Zc+sp,X)?["fQNx",L("Netto minus Skonto und Abzug ergibt nicht das Total exkl. MWST.","Net minus cash discount and deduction does not give the total excl. VAT.")]:
        X==null?["fQNx",L("Total exkl. MWST fehlt.","Total excl. VAT missing.")]:off(X+(Mc||0),T)?["fQTi",L("Total exkl. MWST plus MWST ergibt nicht das Total inkl. MWST.","Total excl. VAT plus VAT does not give the total incl. VAT.")]:null;
      if(bad)return fail(L("Die Kette geht nicht auf: ","The chain does not add up: ")+bad[1],bad[0]);}
    snap();const dr=S.qDraft&&S.qDraft.fid===f.id?S.qDraft:{};
    if(none)Object.assign(f,{status:eg});
    else{const Np=N!=null?N:(B>0?r2(B-Rc):null),Kp=num(val("fQKp")),Zp=num(val("fQZp")),Rp=num(val("fQRp")),Mp=num(val("fQMp"));
      /* a percentage is kept only when it is the one the amount comes from (entered in %); an amount typed in CHF stays CHF */
      const rnd=(pc,base,amt)=>pc>0&&base>0&&Math.abs(r05(base*r2(pc)/100)-amt)<0.001;
      Object.assign(f,{status:"erhalten",chain:1,amount:B>0?r2(B):null,amountNA:!(B>0)&&!!(dr.amountNA||f.amountNA),rabatt:Rc>0&&rnd(Rp,B,Rc)?r2(Rp):0,rabattFr:Rc>0?r2(Rc):null,netto:Np,
        skonto:Kc>0&&rnd(Kp,Np,Kc)?r2(Kp):0,skontoFr:Kc>0?r2(Kc):null,skoFr:Kc>0?r2(Kc):null,skoInTot:dr.read?(dr.skoInTot!=null?dr.skoInTot:null):(f.skoInTot!=null?f.skoInTot:null),
        offTotIn:dr.read?(+dr.totIn>0?+dr.totIn:null):(f.offTotIn||null),offTotCond:dr.read?(dr.skoInTot===0&&+dr.skonto>0):!!f.offTotCond,abzug:Zc>0?r2(Zc):0,abzugPct:Zc>0&&rnd(Zp,Np!=null?Np-Kc:null,Zc)?r2(Zp):null,spesen:r2(sp),netEx:r2(X),mwst:Mp==null||isNaN(Mp)?8.1:Mp,mwB:r2(Mc||0),totIn:r2(T),wvSum:null,
        skoDays:parseInt(val("fQSD"),10)||null,date:val("fQD")||null,contact:(val("fQC")||"").trim(),bem:val("fQB")||"k",note:val("fQN")});}
    if(dr.doc)f.doc=dr.doc;const st=num(val("fQStaff")),k=K(f.k);if(k&&st>0){k.staff=Math.round(st);f.staff=k.staff;}
    /* the contact person is remembered at the firm for the next offer */
    if(k&&f.contact&&!k.contact)k.contact=f.contact;
    if(none&&q.rec===f.id)q.rec=null;
    S.qDraft=null;S.form=null;S.quote=q.id;saveData();render();renderOverlay();return toast(eg==="absage"?L("Abgemeldet vermerkt","Withdrawal noted"):eg==="nein"?L("Nicht eingereicht vermerkt","Not submitted noted"):L("Offerte gespeichert","Offer saved"));}
  if(F.f==="q-va"){const fid=val("fVAF");if(!fid)return fail(L("Handwerker für den Antrag antippen.","Tap the proposed firm."));
    const why=String(val("fVAW")||"").split(",").filter(Boolean),other=why.includes("x")?(val("fVAO")||"").trim():"";
    if(why.includes("x")&&!other)return fail(L("Andere Begründung eingeben oder «Anderer» abwählen.","Enter the other reason or untap «Other»."),"fVAO");
    if(!why.length)return fail(L("Mindestens eine Begründung antippen.","Tap at least one reason."));
    const tt=String(val("fVAT")||"").trim(),total=tt?num(tt):null;if(tt&&!(total>0))return fail(L("Total Arbeitsvergabe als Betrag eingeben oder leer lassen.","Enter the total award as an amount or leave it empty."),"fVAT");
    snap();const neu=!q.va;q.va={d:iso(TODAY),fid,why:why.filter(k=>k!=="x"),other,total:total?r2(total):null};q.rec=fid;(q.log=q.log||[]).push({d:iso(TODAY),k:"vanew",fid,why:q.va.why.slice(),other:q.va.other||""});saveData();
    S.form=null;S.quote=q.id;render();
    /* straight on to sending, prepared until the office confirms (Grundsatz «vorbereitet statt gesendet») */
    if(neu&&!q.sentBH){mailOpen(mailVA(q));return;}
    renderOverlay();return toast(L("Vergabeantrag gespeichert","Award proposal saved"));}
  if(F.f==="q-decide"){const fid=val("fQDF"),d=val("fQDD"),src=val("fQDS"),note=(val("fQDN")||"").trim();if(!fid)return fail(L("Handwerker antippen.","Tap a firm."));
    if(!src)return fail(L("Antippen, wie der Entscheid kam.","Tap how the decision came."));if(!d)return fail(L("Datum des Entscheids fehlt.","Date of the decision missing."),"fQDD");
    if(q.award)return fail(L("Der Werkvertrag besteht schon.","The contract already exists."));
    snap();const ch=q.dec&&(q.dec.fid!==fid||q.dec.d!==d||q.dec.src!==src),doc=(S.qDecDoc&&S.qDecDoc.qid===q.id?S.qDecDoc.did:null)||(q.dec&&q.dec.doc)||null;S.qDecDoc=null;
    q.dec={fid,d,src,note,doc};(q.log=q.log||[]).push({d:iso(TODAY),k:ch?"decchg":"dec",fid,dd:d,src,doc,note});saveData();
    S.form=null;S.quote=q.id;render();renderOverlay();return toast(L("Zuschlag an ","Awarded to ")+qFirmName(QFIRM(q,fid))+L(" erfasst · jetzt Werkvertrag erstellen"," recorded · now create the contract"),0,0,1);}
  if(F.f==="q-award"){if(!q.dec)return fail(L("Zuerst den Entscheid der Bauherrschaft erfassen.","First record the client's decision."));const f=QFIRM(q,q.dec.fid);if(!f)return fail(L("Handwerker fehlt.","Firm missing."));const rt=num(val("fRet"));
    if(qCalc(f).totWV==null){const ws=num(val("fWVS"));if(!(ws>0))return fail(L("Werkvertragssumme vor Skonto eintragen.","Enter the contract sum before cash discount."),"fWVS");f.wvSum=r2(ws);}
    const c=qCalc(f);
    snap();withP(q.pid,()=>ensureBkp(q.bkp));if(!f.date)return fail(L("Zuerst das Datum der Offerte eintragen.","First enter the date of the offer."));
    const w={id:newId("w"),pid:q.pid,k:f.k,bkp:q.bkp,sum:c.totWV,ret:rt!=null&&rt>=0?rt:SET().ret,offer:null,quote:q.id,no:wvNext(q.pid)};if(c.sko)w.skoText=String(val("fWVK")||"").trim();if(f.doc){const dd=DOCS().find(x=>x.id===f.doc);w.offerPdf={doc:f.doc,sum:r2(c.a!=null?c.a:c.netSk),date:f.date,name:dd?dd.name:""};}D.contracts.push(w);
    Object.assign(q,{award:f.id,awardDate:q.dec.d,w:w.id});(q.log=q.log||[]).push({d:iso(TODAY),k:"wvnew",fid:f.id});saveData();
    S.form=null;S.quote=q.id;contractPDF(q,{download:false}).catch(()=>{});mailOpen(mailWV(q));render();return toast(L("Werkvertrag für ","Contract for ")+qFirmName(f)+L(" erstellt"," created"),0,0,1);}
}

/* ---------- reading an offer: PDF text, Excel cells, photo kept as document ---------- */
const uniqA=xs=>xs.filter((v,k)=>xs.findIndex(w=>Math.abs(w-v)<0.01)===k);
function guessOffer(lines){
  const out={found:{}},txt=lines.join("\n"),pc=re=>{const m=txt.match(re);return m?Number(m[1].replace(",",".")):null;};
  /* «Rabatt 3 %» as well as «3 % Rabatt», «Skonto 2 %» as well as «2 % Skonto innert 10 Tagen» */
  const pc2=w=>{const a=pc(new RegExp(w+"[^\\n%\\d]{0,25}(\\d{1,2}(?:[.,]\\d{1,2})?)\\s*%","i"));return a!=null?a:pc(new RegExp("(\\d{1,2}(?:[.,]\\d{1,2})?)\\s*%\\s*"+w,"i"));};
  const rab=pc2("rabatt"),sko=pc2("skonto"),mw=pc(/(?:mwst|mehrwertsteuer|mwst\.)[^\n%\d]{0,25}(\d{1,2}(?:[.,]\d{1,2})?)\s*%/i);
  if(rab!=null&&rab<30){out.rabatt=rab;out.found.rabatt=1;}if(sko!=null&&sko<10){out.skonto=sko;out.found.skonto=1;const sd=txt.match(/skonto[^\n]{0,40}?innert\s*(\d{1,3})\s*tag/i)||txt.match(/innert\s*(\d{1,3})\s*tag[^\n]{0,30}?skonto/i);if(sd&&+sd[1]<=120){out.skoDays=+sd[1];out.found.skoDays=1;}}if(mw!=null&&mw<20)out.mwst=mw;
  const stf=txt.match(/(\d{1,4})\s*(?:mitarbeitende|mitarbeiter(?:innen)?|angestellte|beschäftigte|fachleute)/i)||txt.match(/(?:mitarbeitende|mitarbeiter|angestellte|beschäftigte)[^\n\d]{0,20}(\d{1,4})/i);
  if(stf){out.staff=+stf[1];out.found.staff=1;}
  /* Amounts (rules Rox 20.12.2026, measured with 19 real offers on branch eval-offerten):
     2. 1'234.50, 1’234.50, 1.234,50 and 1234.50 mean the same; a space is no thousands separator (two numbers grew into one).
     1./3. An amount has exactly two decimals: postcodes, phone, offer and project numbers have none and drop out.
     Amounts in brackets are optional positions and not part of the total. */
  /* A narrow or protected space counts as thousands separator when the whole number uses it (41 286.15, test 12.12.2026).
     A plain space never does: pdf.js joins table columns with it, so «120 500.00» are two numbers.
     A three-digit number right after «digit space» is left out: it may be the rest of «41 286.15», never read as 286.15. */
  const numRe=/(\(?)(?<![\d'’ʼ.,])(\d{1,3}(?:(['’ʼ\u00A0\u202F\u2009])\d{3})(?:\3\d{3})*|\d{1,3}(?:\.\d{3})+(?=,)|\d+)([.,])(\d{2})(?!\d|[.,]\d)/g;
  const nums=t=>{t=String(t);return [...t.matchAll(numRe)].filter(m=>!m[1]&&!(m[3]&&m[4]===","&&/['’ʼ]/.test(m[3]))&&!(/^\d{3}$/.test(m[2])&&/\d[ \u00A0\u202F\u2009]$/.test(t.slice(0,m.index))))
    .map(m=>Number(m[2].replace(/['’ʼ.\u00A0\u202F\u2009]/g,"")+"."+m[5]));};
  const spl=lines.filter(l=>/(fahrt|übernachtung|uebernachtung|reise|spesen|hotel)/i.test(l)&&nums(l).length);
  if(spl.length){const sp=spl.map(l=>Math.max(...nums(l))).reduce((x,y)=>x+y,0);if(sp>0){out.spesen=r2(sp);out.found.spesen=1;}}
  /* 6. first check: amount excl. VAT + VAT = total incl. VAT (8.1, 7.7 or 2.6 %, 10 Rappen tolerance, Rox 20.12.2026).
     The amount excl. VAT found this way is the total after discount and cash discount, as the offer shows it. */
  const vals=[...new Set(lines.flatMap(nums).map(v=>Math.round(v*100)))].sort((x,y)=>x-y).map(v=>v/100);
  const near=(t,tol)=>{let lo=0,hi=vals.length-1;while(lo<hi){const m=(lo+hi)>>1;if(vals[m]<t-tol-1e-9)lo=m+1;else hi=m;}return lo<vals.length&&Math.abs(vals[lo]-t)<=tol+1e-9?vals[lo]:null;};
  /* several matching triples: the one with the largest total. Protection (Rox 20.12.2026): the total incl. VAT is at least half
     of the largest amount in the document, so three small position amounts never count as the offer total. */
  let tri=null;const top=vals.length?vals[vals.length-1]:0;
  for(let i=vals.length-1;i>=0;i--){const x=vals[i];if(x<100)break;
    for(const rate of [8.1,7.7,2.6]){const m=near(x*rate/100,0.10);if(m==null||m<=0)continue;const y=near(x+m,0.10);
      if(y!=null&&y>x&&y>=top*0.5&&(!tri||y>tri.y))tri={x,m,y,rate};}}
  /* Every offer follows the same chain (Rox 20.12.2026):
       Brutto − Rabatt = Netto − Skonto = Betrag exkl. MWST + MWST = Total inkl. MWST
     It is read as one structure, from the numbers that add up (10 Rappen per step), not line by line: labels and amounts may
     stand apart, as in table layouts. Discount or cash discount may be missing: then the step is 0. A step counts only when
     both its numbers stand in the offer and the deduction is a round percentage (steps of 0.25 %) of the amount before it.
     From the chain: amount before discount = Brutto, contract sum = Netto, comparison and ranking = Total inkl. MWST.
     No chain, nothing is taken over silently: «Beträge prüfen» (check). */
  const pcts=[];for(let k=1;k<=120;k++)pcts.push(k/4);
  /* a step back from x: the amount before (n) stands in the offer, and the deduction (d) either stands there too or its percentage
     is written in the offer; total and VAT of the chain are never reused as a step */
  const back=(x,maxP,readP,not)=>{let best=null;
    for(const p of pcts){if(p>maxP)break;const n=near(x/(1-p/100),0.15);if(n==null||n<=x||not.some(v=>Math.abs(v-n)<0.01))continue;const d=r2(n-x);
      const said=readP!=null&&Math.abs(readP-p)<1e-9;
      if(Math.abs(d-n*p/100)>0.10+1e-9||not.some(v=>Math.abs(v-d)<0.01)||(!said&&near(d,0.10)==null))continue;const sc=said?0:1;if(!best||sc<best.sc)best={n,d,p,sc};}
    return best;};
  if(tri){out.netEx=tri.x;out.mwB=tri.m;out.totIn=tri.y;out.mwst=tri.rate;out.found.netEx=out.found.mwB=out.found.totIn=1;
    const not=[tri.y,tri.m];let sk=back(tri.x,5,out.skonto,not),net=sk?sk.n:tri.x,rb=back(net,30,out.rabatt,not);
    /* one step only: it is the discount, not the cash discount, when the offer names this percentage as «Rabatt» and not as «Skonto» */
    if(sk&&!rb&&out.rabatt!=null&&Math.abs(out.rabatt-sk.p)<1e-9&&!(out.skonto!=null&&Math.abs(out.skonto-sk.p)<1e-9)){rb=sk;sk=null;net=tri.x;}
    out.netto=net;out.amount=rb?rb.n:net;out.found.amount=1;
    if(rb){out.rabatt=rb.p;out.rabFr=rb.d;out.found.rabatt=1;}else{delete out.rabatt;delete out.found.rabatt;}
    /* cash discount in the chain: deducted. Only in the payment terms (a percentage next to «Skonto», not in the chain):
       arkitecton deducts it itself and says so. «Skonto» without a percentage triggers nothing. */
    if(sk){out.skonto=sk.p;out.skoFr=sk.d;out.skoInTot=1;out.found.skonto=out.found.skoFr=1;}
    else if((+out.skonto||0)>0&&lines.some(l=>/skonto/i.test(l)&&/%/.test(l)))out.skoInTot=0;
    else{delete out.skonto;delete out.found.skonto;delete out.skoDays;}
    /* a discount, cash discount or deduction written with an amount that is not part of the chain: the chain is incomplete
       (e.g. «Rabatt CHF -1'200.00» that is no round percentage): nothing is taken over, «Beträge prüfen» */
    const ok=[out.amount,out.netto,tri.x,tri.m,tri.y,out.rabFr,out.skoFr,0].filter(v=>v!=null);
    if(lines.some(l=>/(rabatt|skonto|abzug)/i.test(l)&&nums(l.replace(/-?\d+(?:[.,]\d+)?\s*%/g," ")).some(v=>!ok.some(o=>Math.abs(Math.abs(v)-o)<=0.10+1e-9))))
      ["netEx","mwB","totIn","mwst","netto","amount","rabatt","rabFr","skonto","skoFr","skoInTot","skoDays"].forEach(k=>{delete out[k];delete out.found[k];}),out.check=1;}
  else{out.check=1;delete out.rabatt;delete out.skonto;delete out.found.rabatt;delete out.found.skonto;}
  if(out.spesen&&out.amount&&out.spesen>=out.amount){delete out.spesen;delete out.found.spesen;}
  return out;}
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
    g.check?L("Beträge prüfen: Die Beträge der Offerte ergeben keine vollständige Kette (Brutto, Rabatt, Netto, Skonto, exkl. MWST, MWST, inkl. MWST). Nichts übernommen, bitte eintragen.","Check the amounts: the offer's amounts do not form a complete chain. Nothing taken over, please enter them."):
    g.cands?L("Mehrere Beträge gefunden. Bitte den Offertbetrag ohne MWST antippen und die übrigen Angaben prüfen.","Several amounts found. Please tap the offer amount excl. VAT and check the other details."):
    g.amount||g.totIn||g.netEx?L(`${n} Angaben erkannt. Bitte prüfen und bestätigen.`,`${n} details recognised. Please check and confirm.`):L("Im Dokument wurde kein Betrag gefunden. Bitte eintragen.","No amount found in the document. Please enter it.");
  const fl=filled.length?L(" Angaben des Handwerkers übernommen: "," Contractor details taken over: ")+filled.map(x=>({street:L("Strasse","street"),zip:L("PLZ","postcode"),city:L("Ort","town"),phone:L("Telefon","phone"),email:"E-Mail",iban:"IBAN"})[x]).join(", ")+".":"";
  S.qDraft=Object.assign({fid,doc:did,read:read+fl,ok:kind!=="img"&&!!(g.amount||g.totIn)&&!g.cands},g);saveData();
  S.form=null;S.quote=qid;openForm("q-offer",qid,fid);}

/* ---------- PDF for the client and the emails ---------- */
/* the award proposal (Vergabeantrag) replaces the comparison PDF (Entscheid Rox 09.12.2026), built like the offices' own:
   all offers with gross, discount, cash discount, general deduction, VAT and net after cash discount, deviation to the cheapest offer
   and to the cost estimate, remark; the proposal with reasons, total award and daywork/rounding; three signature fields */
async function quotePDF(q){
  const p=D.projects.find(x=>x.id===q.pid)||{};await libsPDF();
  const {jsPDF}=window.jspdf,doc=new jsPDF({unit:"mm",format:"a4",orientation:"landscape"}),F=D.firm||{},rk=qRanked(q),got=rk.filter(x=>x.tot!=null),av=qAvail(q),low=qCheapest(q),va=q.va||{};
  const T=(x,X,Y,o)=>doc.text(String(x),X,Y,o||{}),font=(sz,b)=>{doc.setFont("helvetica",b?"bold":"normal");doc.setFontSize(sz);},gray=on=>doc.setTextColor(on?110:20);
  const fit=(x,w)=>{x=String(x);if(doc.getTextWidth(x)<=w)return x;while(x.length>3&&doc.getTextWidth(x+"…")>w)x=x.slice(0,-1);return x.trimEnd()+"…";};
  const b=qBudget(q)||{},neu=!q.sentBH||q.vaneu,kvl=b.kvr!=null&&b.kvr!==""?L(neu?"Kostenvoranschlag revidiert":"KV revidiert","revised estimate"):L("Kostenvoranschlag","cost estimate");
  let y=16;font(9,true);T(F.name||"",20,y);font(8);gray(1);T([F.street,[F.zip,F.city].filter(Boolean).join(" "),F.phone].filter(Boolean).join(" · "),20,y+4.5);gray(0);
  font(8);gray(1);T(L("Datum ","Date ")+fdate(va.d||iso(TODAY)),277,y,{align:"right"});gray(0);
  y=30;font(15,true);T(vaTitle(q),20,y);
  font(9);T(L("Projekt: ","Project: ")+[p.name,p.place].filter(Boolean).join(", "),20,y+6);T(L("Bauherrschaft: ","Client: ")+(p.client||""),20,y+10.5);
  font(9,true);T(kvl+" CHF "+nf2.format(av),277,y+6,{align:"right"});
  /* columns as in the offices' proposals */
  /* columns in the order of the chain (Rox 21.12.2026), every row adds up from left to right:
     Brutto − Rabatt = Netto − Skonto − Abzug = Total exkl. MWST + MWST = Total inkl. MWST (nach Skonto) */
  y=50;const C=[20,27,107,124,143,160,176,196,212,233,245,261,277],H=[[L("Nr.","No.")],[L("Unternehmung","Firm")],[L("Brutto","Gross")],[L("Rabatt","Discount")],[L("Netto","Net")],[L("Skonto","Cash disc.")],[L("Abzug","Deduction")],[L("Total exkl.","Total excl."),"MWST"],["MWST"],[L("Total inkl.","Total incl."),L("MWST nach","VAT after"),L("Skonto","cash disc.")],["Abw. %"],[L("Abw. Fr.","Dev. CHF")],[L("zum KV","to estimate")]];
  font(7,true);H.forEach((h,i)=>h.forEach((t,j)=>{if(i===9&&j)font(7,false);T(t,C[i],y+j*3,i>=2?{align:"right"}:{});font(7,true);}));
  font(6.5);gray(1);{const rl=doc.splitTextToSize(qRefLab(q),26);rl.forEach((t,j)=>T(t,C[11],y+3+j*2.6,{align:"right"}));y+=Math.max(6,(rl.length)*2.6);}gray(0);
  y+=5;doc.setLineWidth(.2);doc.line(20,y,277,y);y+=5;
  const newPage=()=>{doc.addPage();y=20;};
  rk.forEach((x,i)=>{if(y>182)newPage();const f=x.f,k=K(f.k)||{},ap=va.fid===f.id;font(8,ap);
    if(ap){doc.setFillColor(235,245,238);doc.rect(19,y-4.4,259,x.tot!=null?13.5:8,"F");}
    T(x.tot!=null?String(i+1):"",C[0],y);T(fit(qFirmName(f),76),C[1],y);
    if(x.tot!=null){const N=x.N!=null?x.N:x.a!=null?r2(x.a-x.rab):r2(x.netSk+x.sko+x.abz-x.sp),neg=v=>v?"- "+nf2.format(v):"";
      T(x.a==null?L("nicht ausgewiesen","not shown"):nf2.format(x.a),C[2],y,{align:"right"});T(neg(x.rab),C[3],y,{align:"right"});T(nf2.format(N),C[4],y,{align:"right"});
      T(neg(x.sko),C[5],y,{align:"right"});T(neg(x.abz),C[6],y,{align:"right"});T(nf2.format(x.netSk),C[7],y,{align:"right"});T(nf2.format(x.mwSk),C[8],y,{align:"right"});
      /* the percentages small below their amount */
      font(6.5,false);gray(1);const rp=x.rab?(+f.rabatt>0?+f.rabatt:x.a?x.rab/x.a*100:0):0,kp=x.sko?(+f.skonto>0?+f.skonto:N?x.sko/N*100:0):0,zp=x.abz&&+f.abzugPct>0?+f.abzugPct:0;
      if(rp)T(pf(r2(rp))+" %",C[3],y+3.4,{align:"right"});if(kp)T(pf(r2(kp))+" %",C[5],y+3.4,{align:"right"});if(zp)T(pf(zp)+" %",C[6],y+3.4,{align:"right"});T(pf(x.rate!=null?x.rate:(f.mwst==null||f.mwst===""?8.1:f.mwst))+" %",C[8],y+3.4,{align:"right"});gray(0);
      font(8,true);T(nf2.format(x.totSk),C[9],y,{align:"right"});font(8,ap);const dl=r2(x.totSk-low);T(Math.abs(dl)<0.005?"0.00":nf2.format(low?dl/low*100:0),C[10],y,{align:"right"});T(Math.abs(dl)<0.005?"0.00":nf2.format(dl),C[11],y,{align:"right"});
      const dv=av?(x.totSk/av-1)*100:null;if(dv!=null){if(dv>0)doc.setTextColor(180,40,30);T((dv>0?"+ ":"- ")+nf1(Math.abs(dv))+" %",C[12],y,{align:"right"});gray(0);}}
    else{gray(1);T(f.status==="absage"?L("abgemeldet","withdrew"):f.status==="nein"?L("nicht eingereicht","not submitted"):qOut(f)?"":L("ausstehend","outstanding"),C[2],y,{align:"right"});gray(0);}
    const addr=[[k.zip,k.city].filter(Boolean).join(" "),k.phone].filter(Boolean).join(" · ");
    const meta=x.tot!=null?[f.date?L("Offerte vom ","offer of ")+fdate(f.date):"",f.contact||"",qBem(f),x.skoSelf||x.skoCond?L("Skonto laut Zahlungskondition abgezogen","cash discount as per payment terms deducted"):"",x.sko?skLine(x):"",x.sp?L(`davon Spesen ${nf2.format(x.sp)}, ohne Rabatt`,`incl. expenses ${nf2.format(x.sp)}, no discount`):"",f.note||""].filter(Boolean).join(" · "):"";
    font(7);gray(1);if(addr){y+=3.6;T(fit(addr,76),C[1],y);}if(meta){y+=addr?3.4:7;T(fit(meta,250),C[1],y);}else if(!addr&&x.tot!=null)y+=3.4;gray(0);y+=6;});
  doc.line(20,y-3,277,y-3);font(6.8);gray(1);{const nt=doc.splitTextToSize(L("Abzüge in dieser Reihenfolge: Rabatt, Skonto, allgemeiner Abzug, dann MWST, je auf 5 Rappen. Rangfolge nach Total inkl. MWST nach Skonto, «nicht komplett» am Schluss. Abweichung "+(qRefComplete(q)?"zur günstigsten kompletten Offerte":"zur günstigsten Offerte")+" und zum Kostenvoranschlag. Der Werkvertrag gilt ohne Skonto. Beträge in CHF.","Deductions in this order: discount, cash discount, general deduction, then VAT, each to 5 Rappen. Ranked by total incl. VAT after cash discount, «not complete» at the end. Deviation "+(qRefComplete(q)?"to the cheapest complete offer":"to the cheapest offer")+" and to the cost estimate. The contract is without cash discount. Amounts in CHF."),257);doc.text(nt,20,y+1);y+=nt.length*2.9;}gray(0);y+=6;
  /* the proposal */
  if(y>140)newPage();
  const r=vaOk(q)?got.find(x=>x.f.id===va.fid):null;
  doc.setDrawColor(20);doc.setLineWidth(.3);doc.line(20,y,277,y);y+=6;font(10,true);T(L("Antrag","Proposal"),20,y);
  if(r){const k=K(r.f.k)||{};y+=6;font(9,true);T(qFirmName(r.f),20,y);font(8.5);gray(1);[[k.street,[k.zip,k.city].filter(Boolean).join(" ")].filter(Boolean).join(", "),k.phone].filter(Boolean).forEach((l,n)=>T(l,20,y+4.5+n*4));gray(0);
    const row=(t,v,yy,bold)=>{font(9,!!bold);T(t,105,yy);T(v,175,yy,{align:"right"});};
    let yy=y;row(L("Total inkl. MWST nach Skonto","Total incl. VAT after cash discount"),nf2.format(r.totSk),yy);
    if(va.total){row(L("Regie und Rundung","Daywork and rounding"),nf2.format(r2(va.total-r.totSk)),yy+5);doc.line(105,yy+7,175,yy+7);row(L("Total Arbeitsvergabe","Total award"),nf2.format(va.total),yy+11,true);yy+=11;}
    else{row(L("Total Arbeitsvergabe","Total award"),L("noch offen","still open"),yy+5);yy+=5;}
    row(kvl,nf2.format(av),yy+6);const ref=va.total||r.totSk,dk=r2(ref-av);font(8.5);gray(1);T(L(neu?"Abweichung zum Kostenvoranschlag":"Abweichung zum KV","Deviation to the estimate"),105,yy+11);T((dk>0?"+ ":"- ")+nf2.format(Math.abs(dk))+(av?" ("+(dk>0?"+ ":"- ")+nf1(Math.abs(dk/av*100))+" %)":""),175,yy+11,{align:"right"});gray(0);
    font(9,true);T(L("Begründung","Reasons"),190,y);font(9);const w=[L(...VA_PDF_WHY)];
    /* always exactly this sentence (Rox 12.12.2026), wrapped instead of cut */
    let wy=y+5;w.forEach(t=>{doc.splitTextToSize(t,85).forEach(ln=>{T(ln,190,wy);wy+=4.6;});});
    y=Math.max(yy+11,wy)+9;}
  else{y+=6;font(9);gray(1);T(L("Noch keine Unternehmung beantragt.","No firm proposed yet."),20,y);gray(0);y+=12;}
  /* three signatures as in the offices' proposals; a draft has none, so nobody signs it by mistake (Entscheid Rox 11.12.2026) */
  if(y>180)newPage();
  if(!vaOk(q)){font(11,true);T(L("Entwurf, nicht zur Unterschrift","Draft, not for signature"),20,y+8);font(9);}
  else{const sg=[[L("Bauherrschaft","Client"),p.client||""],[L("Architekt","Architect"),[signer(0).name,F.name].filter(Boolean).join(", ")],[L("Baumanagement","Construction management"),""]];
  sg.forEach(([t,n],i)=>{const X=20+i*88;font(9,true);T(t,X,y);font(8);gray(1);if(n)T(fit(n,80),X,y+4.5);T(L("Ort, Datum, Unterschrift","Place, date, signature"),X,y+22);gray(0);doc.setLineWidth(.2);doc.line(X,y+18,X+80,y+18);});}
  doc.save(vaFile(q));}
/* every email goes through one sheet: recipient, subject and text are ready and can be changed; it opens in Gmail, Outlook or the
   mail program, whichever the office uses (remembered). With the server, the same sheet sends directly from the office address. */
/* mail fields are always empty when they open (Rox 09.12.2026, fixed rule): no address from the project, the client, the firm
   or anywhere else; the office types the address itself */
/* one exception: an address the user typed a moment ago in the same flow (m.typed, e.g. inviting a new colleague) is taken over,
   so it need not be typed twice. Never an address from stored or example data. */
/* mails to the client with the proposal need a proposed firm; returns the comparison when one is missing */
function mailNeedVA(m){if(!m||(m.kind!=="va"&&m.kind!=="bh"))return null;const q=QT(m.qid);return q&&!vaOk(q)?q:null;}
function mailOpen(m){m.to=m.typed&&MAILRX.test(m.typed)?m.typed:"";delete m.typed;m.back=m.back||S.quote||null;S.mail=m;renderOverlay();}
const GLOGO='<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 2.9-2.2 5.4-4.7 7.1l7.6 5.9c4.4-4.1 6.9-10.1 6.9-17.5z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>';
function mailHTML(){const m=S.mail;if(!m)return "";const first=String(m.body||"").split("\n").filter(x=>x.trim()&&!/^Guten Tag|^Hello/.test(x))[0]||"";
  return `<div class="scrim" data-act="mail-x"></div><div class="sheet msheet" role="dialog" aria-modal="true" aria-labelledby="mT">
    <div class="ohead"><div><h2 id="mT">${esc(m.title)}</h2><div class="sub">${esc(m.ctx||"")}</div></div><button type="button" class="x" data-act="mail-x" aria-label="${L("Schliessen","Close")}">×</button></div>
    <div class="obody">
      <div class="mtextw"><button type="button" class="mcopy" data-act="mail-copy" title="${L("Betreff und Text kopieren","Copy subject and text")}" aria-label="${L("Betreff und Text kopieren","Copy subject and text")}"${mailNeedVA(m)?" disabled":""}>${ico("copy")}</button>
      <details class="mtext"><summary><b>${esc(m.subject)}</b><span>${esc(first)}</span><em>${L("Text bearbeiten","Edit text")}</em></summary>
        <div class="f"><label for="mSub">${L("Betreff","Subject")}</label><input id="mSub" value="${esc(m.subject)}"></div>
        <div class="f"><label for="mBody">${L("Text","Text")}</label><textarea id="mBody" rows="9">${esc(m.body)}</textarea></div></details></div>
      ${m.note?`<p class="hint mnote">${esc(m.note)}</p>`:""}
      ${m.att?`<div class="matt"><span>${esc(m.att.name)}</span><button type="button" class="btn sm" data-act="mail-att">${L("PDF herunterladen","Download PDF")}</button></div><p class="hint">${L("arkitecton lädt das PDF herunter, wenn Sie die Mail öffnen. Sie hängen es in Ihrem Mailprogramm an.","arkitecton downloads the PDF when you open the email. You attach it in your mail program.")}</p>`:""}
    </div>
    <div class="ofoot mfoot">
      ${(()=>{const q=mailNeedVA(m);if(!q)return "";return `<div class="mneed" role="status"><span class="ic warn" aria-hidden="true">!</span><span>${L("Zuerst einen Handwerker beantragen. Ohne Antrag ist es nur ein Entwurf und geht nicht an die Bauherrschaft.","First propose a firm. Without it the proposal is only a draft and does not go to the client.")}</span>${!q.dec&&!q.award?`<button type="button" class="btn sm primary" data-act="mail-va" data-id="${q.id}">${L("Handwerker beantragen","Propose a firm")}</button>`:""}</div>`;})()}
      <div class="msend">
        <button type="button" class="btn primary" data-act="mail-go" data-v="app"${mailNeedVA(m)?" disabled":""}>${L("Im Mailprogramm öffnen","Open in mail app")}</button>
      </div>
    </div></div>`;}
const MAILRX=/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
/* a mail needs a recipient: without a valid address nothing opens and nothing is marked as sent (with the server the same check runs before sending) */
/* no address field (Rox 12.12.2026): both links open a new mail with subject and text and without recipient;
   the office adds the address, attaches files and changes the text in its own mail program */
const mailtoHref=(su,bo)=>"mailto:?subject="+encodeURIComponent(su)+"&body="+encodeURIComponent(bo);
const gmailHref=(su,bo)=>"https://mail.google.com/mail/?view=cm&fs=1&su="+encodeURIComponent(su)+"&body="+encodeURIComponent(bo);
function openMailApp(su,bo){const a=document.createElement("a");a.href=mailtoHref(su,bo);document.body.appendChild(a);a.click();a.remove();}
function mailGo(v){const m=S.mail;if(!m)return;const su=val("mSub"),bo=val("mBody");
  if(v==="google")window.open(gmailHref(su,bo),"_blank","noopener");else openMailApp(su,bo);
  D.firm=D.firm||{};D.firm.mailMode=v;mailPrepared(m,"","mail");}
/* the mail counts as prepared (never as sent) after opening it, copying the text or sharing it (Rox 09.12.2026: all mail windows);
   the office confirms the sending afterwards */
function mailPrepared(m,to,how){
  /* an address typed here is not kept anywhere (Rox 09.12.2026): addresses are stored only where someone enters them
     on purpose, in the details of the firm or the client, and they never appear in a mail field */
  if(m.att&&!m.attDone)m.att.make();
  /* opening the mail program is not sending: the status changes only when the office confirms it (Grundsatz «vorbereitet statt gesendet») */
  const q=m.qid&&QT(m.qid);if(q)qPrep(q,m,to);
  /* the cost status for the client: same rule, prepared until the office confirms */
  const cp=m.kind==="cost"&&D.projects.find(x=>x.id===m.pid);if(cp){cp.costPrep={to,d:iso(TODAY)};}
  saveData();S.mail=null;S.quote=m.back;
  /* back to the cost status, where the office confirms the sending */
  if(cp&&S.view==="budget"){if(isDesk())S.tsel="bud:all";else S.sheet="bud:all";}
  render();renderOverlay();
  const after=m.kind==="va"?L(" Danach «Ich habe den Vergabeantrag gesendet» antippen."," Then tap «I sent the award proposal»."):q||cp?L(" Danach «Ich habe die Mail gesendet» antippen."," Then tap «I sent the email»."):"";
  toast((how==="copy"?(m.att?L("Betreff und Text kopiert, PDF heruntergeladen: in Ihrem Mailprogramm einfügen, PDF anhängen, Adresse eintragen und senden.","Subject and text copied, PDF downloaded: paste them into your mail program, attach the PDF, add the address and send."):L("Betreff und Text kopiert: in Ihrem Mailprogramm einfügen, Adresse eintragen und senden.","Subject and text copied: paste them into your mail program, add the address and send."))
    :how==="share"?(m.att?L("Text geteilt und PDF heruntergeladen: PDF anhängen und senden.","Text shared and PDF downloaded: attach the PDF and send."):L("Text geteilt: bitte senden.","Text shared: please send."))
    :m.note?L("Mail geöffnet: Adresse eintragen, Unterlagen anhängen und senden.","Email opened: add the address, attach the documents and send."):m.att?L("Mail geöffnet und PDF heruntergeladen: Adresse eintragen, PDF anhängen und senden.","Email opened and PDF downloaded: add the address, attach the PDF and send."):L("Mail geöffnet: Adresse eintragen und senden.","Email opened: add the address and send."))+after);}
/* copy or share the text instead of opening a mail program; only a successful copy or share counts as prepared */
function mailCopy(){const m=S.mail;if(!m)return;const t=val("mSub")+"\n\n"+val("mBody");
  const ok=()=>mailPrepared(m,"","copy"),no=()=>toast(L("Kopieren nicht möglich. Text unter «Text bearbeiten» markieren und kopieren.","Copying not possible. Select and copy the text under «Edit text»."));
  try{if(!navigator.clipboard)return no();navigator.clipboard.writeText(t).then(ok,no);}catch(e){no();}}
/* a prepared email per kind and firm; replaced when it is prepared again */
const qPrepOf=(q,kind,fid)=>(q.prep||[]).find(p=>p.kind===kind&&(p.fid||null)===(fid||null));
function qPrep(q,m,to){q.prep=(q.prep||[]).filter(p=>!(p.kind===m.kind&&(p.fid||null)===(m.fid||null)));q.prep.push({kind:m.kind,fid:m.fid||null,to,d:iso(TODAY),due:m.due||null});}
/* the office confirms: only now the email counts as sent (inquiry, contract, rejection, comparison to the client) */
function qConfirm(q,kind,fid){const p=qPrepOf(q,kind,fid);if(!p)return false;
  const k=p.kind==="bh"&&vaOk(q)?"va":p.kind;/* a prepared «bh» mail now carries the proposal */
  (q.log=q.log||[]).push({d:iso(TODAY),k,to:p.to,fid:p.fid,n:1});mailDone(q,Object.assign({},p,{kind:k}));q.prep=q.prep.filter(x=>x!==p);return true;}
/* cost status for the client: one email with the PDF, the client's address is taken from the project */
function mailCost(p){return {kind:"cost",pid:p.id,title:L("Kostenstand an die Bauherrschaft","Cost status to the client"),ctx:p.name,
  subject:L("Kostenstand ","Cost status ")+p.name+L(" per "," as of ")+fdate(iso(TODAY)),
  body:L(`Guten Tag\n\nIm Anhang erhalten Sie den aktuellen Kostenstand für ${p.name}, Stand ${fdate(iso(TODAY))}.\n\nFür Fragen stehen wir gerne zur Verfügung.\n\nFreundliche Grüsse\n${sig()}`,`Hello\n\nAttached is the current cost status for ${p.name}, as of ${fdate(iso(TODAY))}.\n\nKind regards\n${sig()}`),
  att:{name:L("Kostenstand ","Cost status ")+p.name+".pdf",make:()=>costPDF()}};}
function costSendBox(p){const c=p.costPrep,d=p.costSent;
  return `<div class="bar-actions costbar">${c?`<p class="hint">${L("Kostenstand vorbereitet am ","Cost status prepared on ")+fdate(c.d)+L(", Versand noch nicht bestätigt.",", sending not confirmed yet.")}</p><button type="button" class="btn primary" data-act="cost-sent">${L("Ich habe die Mail gesendet","I sent the email")}</button><button type="button" class="btn" data-act="cost-send">${L("Mail nochmals öffnen","Open email again")}</button>`
    :`${d?`<p class="hint">${L("Zuletzt gesendet am ","Last sent on ")+fdate(d.d)+(d.to?" · "+esc(d.to):"")}</p>`:""}<button type="button" class="btn primary" data-act="cost-send">${L("Kostenstand an die Bauherrschaft senden","Send cost status to the client")}</button>`}</div>`;}
const QPREPT={req:["Offertanfrage","Request for offer"],abs:["Absage","Rejection"],wv:["Werkvertrag","Contract"],bh:["Vergabeantrag an die Bauherrschaft","Award proposal to the client"],va:["Vergabeantrag an die Bauherrschaft","Award proposal to the client"]};
function mailDone(q,m){const f=QFIRM(q,m.fid),d=iso(TODAY);
  if(m.kind==="bh"){q.sentBH=d;q.vaneu=1;}
  else if(m.kind==="va"){q.sentBH=d;q.vaSent=d;q.vaneu=1;}
  else if(m.kind==="wv"){q.wsent=d;q.wneu=1;if(f)f.sent=d;}
  else if(m.kind==="req"&&f){f.reqSent=d;f.due=m.due;}
  else if(m.kind==="abs"&&f){f.sent=d;if(!q.award)f.out="absage";}}
const qP=q=>D.projects.find(x=>x.id===q.pid)||{};
const sig=()=>{const F=D.firm||{},g=signer(0);return [g.name,F.name].filter(Boolean).join("\n");};
/* older path «send to the client»: since 11.12.2026 the same mail as the award proposal, only the kind stays for prepared mails (Entscheid Rox) */
function mailBH(q){return Object.assign(mailVA(q),{kind:"bh"});}
function mailVA(q){const p=qP(q),r=q.va&&qRanked(q).find(x=>x.f.id===q.va.fid);
  return {kind:"va",qid:q.id,title:L("Vergabeantrag an die Bauherrschaft","Award proposal to the client"),ctx:qName(q)+" · "+p.name,
    subject:L("Vergabeantrag ","Award proposal ")+qName(q)+" · "+p.name,
    body:L(`Guten Tag\n\nIm Anhang erhalten Sie den Vergabeantrag für ${qName(q)} im Projekt ${p.name}.\n\n${r?`Wir beantragen die Vergabe an ${qFirmName(r.f)} für CHF ${nf2.format(r.totSk)}, Total inkl. MWST nach Skonto.\n\n`:""}Bitte senden Sie uns den Antrag unterschrieben zurück oder teilen Sie uns Ihren Entscheid mit.\n\nFreundliche Grüsse\n${sig()}`,
      `Hello\n\nAttached is the award proposal for ${qName(q)} in the project ${p.name}.\n\n${r?`We propose awarding it to ${qFirmName(r.f)} for CHF ${nf2.format(r.totSk)}, total incl. VAT after cash discount.\n\n`:""}Please return the proposal signed or let us know your decision.\n\nKind regards\n${sig()}`),
    att:{name:vaFile(q),make:()=>quotePDF(q)}};}
/* a proposal without a proposed firm is only a draft (Entscheid Rox 09.12.2026) */
const vaOk=q=>!!(q&&q.va&&q.va.fid&&QFIRM(q,q.va.fid));
const vaTitle=q=>(vaOk(q)?"":L("Entwurf ","Draft "))+L("Vergabeantrag ","Award proposal ")+qName(q);
const vaFile=q=>vaTitle(q).replace(/[\\/:*?"<>|]+/g," ").replace(/\s+/g," ").trim()+".pdf";
function mailWV(q){const p=qP(q),f=QFIRM(q,q.award),k=K(f.k)||{},c=qCalc(f),back=fdate(addDays(iso(TODAY),10));
  return {kind:"wv",qid:q.id,fid:f.id,title:L("Zuschlag und Werkvertrag an ","Award and contract to ")+qFirmName(f),ctx:qFirmName(f)+" · "+qName(q),
    subject:L("Zuschlag und Werkvertrag ","Award and contract ")+qName(q)+" · "+p.name,
    body:L(`Guten Tag\n\nVielen Dank für Ihre Offerte${f.date?" vom "+fdate(f.date):""} für ${qName(q)} im Projekt ${p.name}.\n\nIm Auftrag der Bauherrschaft erteilen wir Ihnen den Zuschlag zur Werkvertragssumme von CHF ${nf2.format(c.totWV)} inkl. MWST.\n\nIm Anhang finden Sie den Werkvertrag. Bitte senden Sie uns ein unterschriebenes Exemplar bis ${back} zurück.\n\nFreundliche Grüsse\n${sig()}`,
      `Hello\n\nThank you for your offer for ${qName(q)} in the project ${p.name}.\n\nOn behalf of the client we award you the contract at CHF ${nf2.format(c.totWV)} incl. VAT.\n\nPlease find the contract attached and return a signed copy by ${back}.\n\nKind regards\n${sig()}`),
    att:{name:wvName(q,W(q.w),K(f.k)||{}),make:()=>contractPDF(q)}};}
function mailReq(q,f){const p=qP(q),k=K(f.k)||{},due=addDays(iso(TODAY),14);
  return {kind:"req",qid:q.id,fid:f.id,due,title:L("Offertanfrage an ","Request for offer to ")+qFirmName(f),ctx:qFirmName(f)+" · "+qName(q),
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
  return {kind:"invite",title:L("Einladung an ","Invitation to ")+m.name,ctx:firm,
    subject:L(`Einladung zu arkitecton${firm?", "+firm:""}`,`Invitation to arkitecton${firm?", "+firm:""}`),
    body:L(`Hallo ${first}\n\n${me&&me!==m?me.name+" lädt dich":"Du bist"} zu arkitecton eingeladen${firm?", der Bauadministration von "+firm:""}. Dort findest du Projekte, Handwerker, Rechnungen und Kostenvoranschlag an einem Ort.\n\nAnmelden mit dieser E-Mail-Adresse:\n${url}\n\nFreundliche Grüsse\n${me&&me!==m?me.name:firm}`,
      `Hello ${first}\n\n${me&&me!==m?me.name+" invites you":"You are invited"} to arkitecton${firm?", the construction administration of "+firm:""}. Projects, contractors, invoices and budget in one place.\n\nLog in with this email address:\n${url}\n\nKind regards\n${me&&me!==m?me.name:firm}`)};}
function mailAbs(q,f){const p=qP(q),k=K(f.k)||{};
  return {kind:"abs",qid:q.id,fid:f.id,title:L("Absage an ","Rejection to ")+qFirmName(f),ctx:qFirmName(f)+" · "+qName(q),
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
  y=38;font(20,true);T(L("Werkvertrag","Construction contract"),20,y);y+=7;font(10);gray(1);T(L("nach Norm SIA 118 (2013) inkl. Korrigenda SIA 118-C1:2026, Allgemeine Bedingungen für Bauarbeiten","based on SIA standard 118 (2013) incl. corrigendum SIA 118-C1:2026, general conditions for construction work"),20,y);gray(0);y+=4;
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
  font(9.5);[L("diese Vertragsurkunde","this contract"),L(`die Offerte des Unternehmers${f.date?" vom "+fdate(f.date):""}`,"the contractor's offer"),L("die Pläne und Beschriebe der Bauleitung","the drawings and specifications of the site management"),L("die Norm SIA 118 (2013) inkl. Korrigenda SIA 118-C1:2026, Allgemeine Bedingungen für Bauarbeiten","SIA standard 118 (2013) incl. corrigendum SIA 118-C1:2026, general conditions for construction work"),L("die für die Arbeitsgattung geltenden SIA-Normen","the SIA standards for this trade")].forEach((t,i)=>{need(5);T((i+1)+".",22,y);T(t,28,y);y+=5;});
  gray(1);font(8.5);para(L("Bei Widersprüchen gilt diese Reihenfolge.","In case of contradiction, this order applies."),28,160,4.4);gray(0);
  const wn=!q.wsent||q.wneu;/* a contract already sent keeps its words */
  sec("4",L(wn?"Werkvertragssumme":"Werkpreis","Contract price"));
  const row=(a,b,bold)=>{need(6);font(9.5,bold);T(a,20,y);T(b,190,y,{align:"right"});y+=5;};
  row(L("Offertbetrag ohne MWST","Offer amount excl. VAT"),"CHF "+nf2.format(c.a));
  if(c.rab)row(rabTxt(f),"- "+nf2.format(c.rab));
  if(c.abz)row(+f.abzugPct>0?L(`Allgemeiner Abzug ${pf(f.abzugPct)} % vom Betrag nach Rabatt und Skonto`,`General deduction ${pf(f.abzugPct)} % of the amount after discount and cash discount`):L("Allgemeiner Abzug","General deduction"),"- "+nf2.format(c.abz));
  if(c.sp)row(L("Spesen: Fahrt und Übernachtung, ohne Rabatt","Expenses: travel and lodging, no discount"),"+ "+nf2.format(c.sp));
  row(L("MWST ","VAT ")+nf1(f.mwst==null||f.mwst===""?8.1:+f.mwst)+" %",nf2.format(c.mwWV));
  doc.setLineWidth(.3);doc.line(20,y-3.4,190,y-3.4);y+=1;row(L(wn?"Werkvertragssumme inkl. MWST":"Werkpreis inkl. MWST","Contract price incl. VAT"),"CHF "+nf2.format(c.totWV),true);
  /* the cash discount term exactly as the office wrote it in «Werkvertrag erstellen» (Rox 21.12.2026) */
  {const st=w.skoText!=null?w.skoText:(c.sko?qSkoTerm(f):"");if(c.sko&&st){font(9.5);para(L(`Zahlungsbedingung: ${st.replace(/\.\s*$/,"")}. Der Skonto ist ${wn?"in der Werkvertragssumme":"im Werkpreis"} nicht abgezogen.`,`Payment term: ${st.replace(/\.\s*$/,"")}. Not deducted from the contract price.`),20,170,4.8);}}
  font(8.5);gray(1);para(L("Rabatt und Skonto gelten auf die Arbeit. Abgerechnet wird nach den Preisen der Offerte und dem ausgeführten Ausmass, soweit die Offerte nichts anderes festlegt.","Discount and cash discount apply to the work. Billing per the offer's prices and the work actually done, unless the offer states otherwise.")+(c.sp?L(` Spesen werden nach effektivem Aufwand gegen Beleg abgerechnet, höchstens CHF ${nf2.format(c.sp)} ohne MWST.`,` Expenses are billed as effectively spent against receipts, at most CHF ${nf2.format(c.sp)} excl. VAT.`):""),20,170,4.4);gray(0);
  sec("5",L("Termine","Schedule"));
  [L("Arbeitsbeginn","Start of work"),L("Vollendung","Completion")].forEach(t=>{need(8);gray(1);T(t,20,y);gray(0);doc.setLineWidth(.2);doc.line(70,y+.8,140,y+.8);y+=7;});
  sec("6",L("Zahlungen","Payments"));
  para(L(`Abschlagszahlungen nach Baufortschritt auf Rechnung des Unternehmers, geprüft durch die Bauleitung. Zahlungsfrist ${SET().term} Tage nach Eingang der geprüften Rechnung. ${ret?`Rückbehalt ${ret} % bis zur Abnahme des Werks. `:""}Die Schlussabrechnung folgt nach der Abnahme.`,`Progress payments per the contractor's invoices, checked by the site management. Payment within ${SET().term} days. ${ret?`Retention ${ret} % until acceptance. `:""}Final account after acceptance.`),20,170,4.6);
  sec("7",L("Abnahme und Mängelhaftung","Acceptance and defects"));
  /* no own wording of the norm (Rox 21.12.2026): the text is checked by a lawyer before the first real contract */
  para(L("Abnahme und Haftung für Mängel, einschliesslich Rüge- und Verjährungsfristen sowie Sicherheitsleistungen, richten sich nach der Norm SIA 118 (2013) inkl. Korrigenda SIA 118-C1:2026 und den zwingenden Bestimmungen des Obligationenrechts.","Acceptance and liability for defects, including notice and limitation periods and securities, follow SIA standard 118 (2013) incl. corrigendum SIA 118-C1:2026 and the mandatory provisions of the Swiss Code of Obligations."),20,170,4.6);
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
  {ok:QUOTES().some(q=>q.pid===p.id)||ws>0,t:L("Offertanfrage","Request for offer"),s:L("ab CHF ","from CHF ")+nf0.format(qQMIN()),act:"nav",ex:'data-v="budget"'},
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
/* example for the award proposal (fictitious): BKP 281 floor coverings, offers in, proposal not created yet;
   the decision of BKP 285 came verbally, as its note already says */
function seedQuotesVA2(){const d=n=>addDays(iso(TODAY),-n);
  const m=QUOTES().find(x=>x.pid==="p1"&&x.bkp==="285");if(m&&m.dec&&!m.dec.src){m.dec.src="oral";(m.log||[]).forEach(e=>{if((e.k==="dec"||e.k==="decchg")&&!e.src)e.src="oral";});}
  if(QUOTES().some(x=>x.pid==="p1"&&x.bkp==="281"))return;
  const mk=(name,zip,city,phone,staff)=>{let k=D.contractors.find(x=>x.name===name);if(!k){k={id:newId("k"),name,street:"",zip,city,iban:"",email:k_mail(name.toLowerCase().replace(/[^a-z]+/g,"-").replace(/^-|-$/g,"")),phone,staff};D.contractors.push(k);}return k.id;};
  const F=[{k:mk("Bodenbau Weber AG","8805","Richterswil","044 786 21 40",14),status:"erhalten",amount:48600,rabatt:8,skonto:2,skoDays:30,abzug:650,date:d(9),contact:"Daniel Weber",bem:"k"},
    {k:mk("Parkett Gerber GmbH","8810","Horgen","044 725 33 18",6),status:"erhalten",amount:47900,rabatt:5,skonto:0,date:d(7),contact:"Sabine Gerber",bem:"nb"},
    {k:mk("Belagswerk Frey AG","8820","Wädenswil","044 780 52 61",11),status:"erhalten",amount:44200,rabatt:3,skonto:2,skoDays:10,date:d(6),contact:"Martin Frey",bem:"nk",note:L("Sockelleisten nicht offeriert","Skirting boards not offered")},
    {k:mk("Bodenwerk Roth AG","8804","Au ZH","044 781 10 09",8),status:"nein"},
    {k:mk("Boden Moser GmbH","8942","Oberrieden","044 720 64 22",4),status:"absage"}].map(f=>Object.assign({id:newId("qf"),asked:d(24),reqSent:d(24),due:d(8),mwst:8.1,spesen:0},f));
  QUOTES().push({id:newId("q"),pid:"p1",bkp:"281",rec:null,sentBH:null,award:null,firms:F,log:F.map(f=>({d:d(24),k:"req",fid:f.id}))});}
/* example data for the new comparison fields (fictitious firms and people) */
function seedQuotesVA(){const d=n=>addDays(iso(TODAY),-n),by=(q,re)=>q&&q.firms.find(f=>re.test(qFirmName(f)));
  const set=(q,re,o)=>{const f=by(q,re);if(f)Object.keys(o).forEach(x=>{if(f[x]==null||x==="status"||x==="bem")f[x]=o[x];});return f;};
  const a=QUOTES().find(x=>x.pid==="p1"&&x.bkp==="112");
  if(a&&!a.award){set(a,/Abbruch Huber/,{contact:"Peter Huber",bem:"k",abzug:160});
    const kl=set(a,/Demontage Keller/,{contact:"Sandra Keller",bem:"nb"});if(kl&&!(+kl.rabattFr>0)){kl.rabatt=0;kl.rabattFr=400;}
    set(a,/Brunner Rückbau/,{contact:"Urs Brunner",bem:"nk",note:L("Entsorgung Sonderabfall nicht offeriert","Disposal of hazardous waste not offered")});
    const st=by(a,/Rückbau Steiner/);if(st&&!qGot(st))st.status="nein";
    let z=D.contractors.find(k=>k.name==="Rückbau Zehnder AG");if(!z){z={id:newId("k"),name:"Rückbau Zehnder AG",street:"",zip:"",city:"",iban:"",email:k_mail("rueckbau-zehnder"),phone:"",staff:9};D.contractors.push(z);}
    if(!a.firms.some(f=>f.k===z.id))a.firms.push({id:newId("qf"),k:z.id,status:"absage",asked:d(20),reqSent:d(20)});}
  const g=QUOTES().find(x=>x.pid==="p1"&&x.bkp==="421");
  if(g){set(g,/Zollinger/,{contact:"Anna Zollinger",bem:"k"});set(g,/Baumann/,{contact:"Reto Baumann",bem:"nb"});set(g,/Natur und Garten Meier/,{contact:"Lukas Meier",bem:"k"});}
  const m=QUOTES().find(x=>x.pid==="p1"&&x.bkp==="285");
  if(m){set(m,/Malerei Bühler/,{contact:"Thomas Bühler",bem:"k"});set(m,/Farbwerk Steiner/,{contact:"Nina Steiner",bem:"k"});set(m,/Maler Frei/,{contact:"Marco Frei",bem:"nb"});}}
const k_mail=s=>"offerten@"+s+".example";
