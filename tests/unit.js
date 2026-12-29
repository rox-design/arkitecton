/* arkitecton unit tests for the money logic, QR codes and tenders.
   Runs inside the app page (tests/run_unit.py injects this file), so it uses the app's real functions.
   Each test builds its own data set; the app's data is restored afterwards. */
(function(){
const results=[];let cur="";
const eq=(a,b,msg)=>{const ok=JSON.stringify(a)===JSON.stringify(b);results.push({t:cur,msg,ok,got:a,want:b});};
const near=(a,b,msg)=>{const ok=Math.abs(a-b)<0.005;results.push({t:cur,msg,ok,got:a,want:b});};
const yes=(c,msg)=>results.push({t:cur,msg,ok:!!c,got:c,want:true});
const test=(name,fn)=>{cur=name;try{fn();}catch(e){results.push({t:name,msg:"threw: "+e.message,ok:false});}};
const keep=D;
/* minimal data set: one project, one contractor; contracts and invoices added per test */
const base=()=>({v:1,seq:500,events:[],pid:"p1",firm:{name:"Test Architekten",street:"Weg 1",zip:"8000",city:"Zürich",iban:"CH9300762011623852957",vat:true,vatNo:"CHE-123.456.789"},
  projects:[{id:"p1",name:"Test",place:"Zürich",client:"Bauherr",cstreet:"Gasse 2",czip:"8001",ccity:"Zürich",budget:[]}],
  contractors:[{id:"k1",name:"Bau AG",street:"Str 1",zip:"8000",city:"Zürich",iban:"CH9300762011623852957",email:"a@b.ch"}],
  contracts:[],invoices:[],fees:[],docs:[],tenders:[],settings:{},mig:{}});
const inv=(id,w,type,gross,status,extra)=>Object.assign({id,no:id,w,type,n:1,date:"2026-01-01",due:"2026-02-01",gross,status,ref:""},extra||{});

test("Zahlen eingeben",()=>{
  eq(num("1'000.50"),1000.5,"Schweizer Schreibweise");eq(num("1000,50"),1000.5,"Komma");eq(num("1.000,50"),1000.5,"deutsche Schreibweise");
  eq(num("1,000.50"),1000.5,"englische Schreibweise");eq(num("CHF 2'500"),2500,"mit CHF");eq(num("abc"),null,"kein Betrag");});
test("Runden",()=>{eq(r2(1.005),1.01,"1.005");eq(r2(-1.005),-1.01,"negativ");eq(r2(0.1+0.2),0.3,"0.1+0.2");eq(r05(10.03),10.05,"5 Rappen");});

test("Rückbehalt: Akonto, Schluss, eingefroren",()=>{
  D=base();D.contracts=[{id:"w1",pid:"p1",k:"k1",bkp:"211",sum:100000,ret:10}];
  D.invoices=[inv("a1","w1","akonto",50000,"frei"),inv("s1","w1","schluss",48000,"pruefen")];
  eq(retention(D.invoices[0]),5000,"10 % auf Akonto");eq(payout(D.invoices[0]),45000,"Auszahlung Akonto");
  eq(retention(D.invoices[1]),-5000,"Schluss gibt Rückbehalt frei");eq(payout(D.invoices[1]),53000,"Auszahlung Schluss");
  stampRet();D.invoices[1].status="frei";stampRet();
  D.contracts[0].ret=0;
  eq(retention(D.invoices[0]),5000,"Akonto bleibt nach Vertragsänderung bei 10 %");eq(payout(D.invoices[1]),53000,"Schluss bleibt gleich");
  D.invoices.push(inv("a2","w1","akonto",2000,"pruefen"));D.contracts[0].ret=10;
  eq(retention(D.invoices[2]),0,"Akonto nach der Schlussrechnung ohne Rückbehalt");
  D.invoices[1].status="pruefen";stampRet();yes(D.invoices[1].retRel===undefined,"Freigabe zurückgenommen: Wert nicht mehr eingefroren");});

test("Abzug",()=>{D=base();D.contracts=[{id:"w1",pid:"p1",k:"k1",bkp:"211",sum:1000,ret:0}];
  const i=inv("a1","w1","akonto",1000,"pruefen",{ded:{amt:150,why:"Skonto"}});D.invoices=[i];eq(net(i),850,"Netto nach Abzug");eq(payout(i),850,"Auszahlung");});

test("Budget: Prognose und Reserve",()=>{
  D=base();D.projects[0].budget=[{bkp:"211",de:"Baumeister",en:"x",kv:100000},{bkp:"221",de:"Fenster",en:"x",kv:50000},{bkp:"230",de:"Elektro",en:"x",kv:40000},{bkp:"250",de:"Sanitär",en:"x",kv:30000},{bkp:"511",de:"Gebühren",en:"x",kv:10000}];
  D.contracts=[{id:"w1",pid:"p1",k:"k1",bkp:"211",sum:90000,ret:0},{id:"w2",pid:"p1",k:"k1",bkp:"221",sum:45000,ret:0},{id:"w3",pid:"p1",k:"k1",bkp:"230",sum:38000,ret:0},{id:"w4",pid:"p1",k:"k1",bkp:"250",sum:30000,ret:0}];
  D.invoices=[inv("a1","w1","akonto",40000,"bezahlt"),
    inv("a2","w2","akonto",30000,"bezahlt"),inv("a3","w2","akonto",20000,"pruefen"),
    inv("a4","w3","akonto",20000,"bezahlt"),inv("s4","w3","schluss",15000,"frei"),
    inv("a5","w4","akonto",10000,"bezahlt"),inv("r5","w4","regie",2000,"frei")];
  const R=Object.fromEntries(budgetRows().map(r=>[r.b.bkp,r]));
  eq(R["211"].forecast,90000,"weniger abgerechnet als Vertrag: Vertrag zählt");eq(R["211"].rest,10000,"Reserve 211");
  eq(R["221"].forecast,50000,"mehr abgerechnet (inkl. offene Rechnung): abgerechnet zählt");eq(R["221"].rest,0,"Reserve 221");
  eq(R["230"].forecast,35000,"Schlussrechnung unter Vertrag: abgerechnet zählt");eq(R["230"].final,true,"als abgeschlossen erkannt");
  eq(R["250"].forecast,32000,"Regie kommt zum Vertrag dazu");yes(R["250"].over,"über Budget erkannt");
  eq(R["511"].forecast,10000,"nicht vergeben: Kostenvoranschlag");eq(R["511"].rest,0,"keine Reserve ohne Vertrag");
  eq(totals(budgetRows()).rest,10000+0+5000-2000+0,"Reserve total");});

test("Offene Rechnungen",()=>{D=base();D.contracts=[{id:"w1",pid:"p1",k:"k1",bkp:"211",sum:100000,ret:10}];
  D.invoices=[inv("a1","w1","akonto",10000,"pruefen"),inv("a2","w1","akonto",20000,"bezahlt"),inv("a3","w1","akonto",5000,"ersetzt")];
  eq(unpaid(D.invoices).map(i=>i.id),["a1"],"nur unbezahlte, nicht ersetzte");eq(toPay(D.invoices),9000,"Betrag nach Rückbehalt");});

test("Honorar: Summe, MWST, Rundung",()=>{D=base();
  const f={id:"h1",pid:"p1",no:"2026-001",date:"2026-03-01",lines:[{t:"A",q:10,u:"h",p:145.5},{t:"B",q:1,u:"p",p:1000}],vat:true,vatRate:8.1};
  eq(feeSub(f),2455,"Zwischensumme");eq(feeVat(f),198.86,"MWST 8.1 %");eq(feeTotal(f),2653.85,"Total auf 5 Rappen");});

test("QR-Referenzen",()=>{D=base();
  const scor=makeRef("2026-001");eq(scor.type,"SCOR","normale IBAN: Creditor Reference");
  const x=scor.ref.slice(4)+scor.ref.slice(0,4);eq(mod97(x),1,"ISO 11649 Prüfziffer");
  D.firm.iban="CH4431999123000889012";yes(isQrIban(D.firm.iban),"QR-IBAN erkannt");
  const q=makeRef("2026-001");eq(q.type,"QRR","QR-IBAN: QR-Referenz");eq(q.ref.length,27,"27 Stellen");eq(mod10r(q.ref.slice(0,26)),q.ref.slice(26),"Modulo-10-Prüfziffer");});

test("QR-Zahlteil des Honorars",()=>{D=base();
  const r=makeRef("2026-002");const f={id:"h1",pid:"p1",no:"2026-002",date:"2026-03-01",lines:[{t:"A",q:1,u:"p",p:1000}],vat:false,refType:r.type,ref:r.ref,term:45};D.fees=[f];
  let l=qrPayload(f).split("\n");eq(l[0],"SPC","Kopf");eq(l[18],"1000.00","Betrag");eq(l[19],"CHF","Währung");eq(l[27],"SCOR","Referenztyp");eq(l[30],"EPD","Trailer");
  yes(/\/40\/0:45$/.test(l[31]),"Zahlungsfrist 45 Tage im QR");
  D.firm.iban="CH4431999123000889012";l=qrPayload(f).split("\n");eq(l[27],"QRR","Referenz folgt neuer QR-IBAN");eq(l[28].length,27,"QR-Referenz 27 Stellen");});

test("QR-Rechnung lesen",()=>{
  const pl=["SPC","0200","1","CH4431999123000889012","S","Sanitär Huber & Co.","Bahnhofstrasse","12","8001","Zürich","CH","","","","","","","","25000.00","CHF","S","Bauherr","Seestr","12","8002","Zürich","CH","QRR","210000000003139471430009017","Rechnung 2026/0987, Akonto 2, Objekt: MFH Seestrasse 12","EPD","//S1/10/2026\\/0987/11/261116"].join("\r\n");
  const d=parseSPC(pl);eq(d.name,"Sanitär Huber & Co.","Firma");eq(d.street,"Bahnhofstrasse 12","Strasse");eq(d.zip,"8001","PLZ");eq(d.amount,25000,"Betrag");eq(d.cur,"CHF","Währung");
  eq(swicoNo(d.bill),"2026/0987","Rechnungsnummer aus Swico");eq(guessKind(d),{type:"akonto",n:2},"Akonto 2 erkannt");
  const e=parseSPC(pl.replace("\r\nCHF\r\n","\r\nEUR\r\n"));fxCheck(e);eq(e.amount,0,"EUR: CHF-Betrag muss eingegeben werden");eq(e.fx,{cur:"EUR",amount:25000},"Originalbetrag behalten");
  eq(parseSPC("hello"),null,"kein Swiss QR");});

test("Daten",()=>{eq(addDays("2026-03-28",2),"2026-03-30","über die Sommerzeit");eq(addDays("2026-12-31",1),"2027-01-01","Jahreswechsel");});

test("Gemeinsam freigeben: ohne Warnungen zum Geld",()=>{
  D=base();D.contracts=[{id:"w1",pid:"p1",k:"k1",bkp:"211",sum:100000,ret:0}];
  D.invoices=[inv("c1","w1","akonto",30000,"pruefen",{ref:"RF18 5390 0754 7034",due:"2099-01-01"}),inv("c2","w1","akonto",120000,"pruefen",{n:2,ref:"RF45 5390 0754 7102",due:"2099-01-01"}),inv("c3","w1","regie",500,"pruefen",{ref:"RF71 1",due:"2099-01-01"})];
  yes(cleanInv(D.invoices[0]),"im Vertrag, vollständig: ohne Hinweis");
  yes(!cleanInv(D.invoices[1]),"über Werkvertrag: einzeln prüfen");
  yes(!cleanInv(D.invoices[2]),"Regie: einzeln prüfen");
  D.contractors[0].email="";yes(cleanInv(D.invoices[0]),"fehlende E-Mail blockiert nicht");
  D.contractors[0].iban="";yes(cleanInv(D.invoices[0]),"fehlende IBAN ist nur Hinweis, darf mit");
  D.invoices[0].ref="";yes(!cleanInv(D.invoices[0]),"ohne QR-Code: einzeln prüfen");D.invoices[0].qr={iban:"CH9300762011623852957",rt:"NON",ref:""};yes(cleanInv(D.invoices[0]),"QR-Rechnung ohne Referenz darf mit");});
test("Mehrere Rechnungen erfassen",()=>{
  D=base();D.contracts=[{id:"w1",pid:"p1",k:"k1",bkp:"211",sum:100000,ret:0}];D.invoices=[inv("a1","w1","akonto",10000,"frei",{ref:"RF18 5390 0754 7034"})];
  const q=(ref,amt,cur)=>({name:"Bau AG",street:"Str 1",zip:"8000",city:"Zürich",iban:"CH9300762011623852957",amount:amt,cur:cur||"CHF",ref,msg:"Akonto 2",bill:"",no:"X"+amt});
  const M={batch:{items:[batchItem(q("RF02 1",5000)),batchItem(q("RF18 5390 0754 7034",10000)),batchItem(q("RF03 1",7000,"EUR")),batchItem(null),batchItem(q("RF02 1",5000))]}};
  finishBatch(M);
  eq(M.batch.items.map(i=>i.st),["ok","dup","fx","err","twice"],"neu, bereits erfasst, Fremdwährung, kein QR, zweimal");
  eq(M.batch.sel,[0],"nur die neue ist ausgewählt");
  const r=saveCapture(M.batch.items[0].d,{type:M.batch.items[0].type});eq(r.ni.n,2,"Akonto 2 aus dem Text");eq(r.ni.status,"pruefen","liegt in Zu prüfen");});
test("KV revidiert",()=>{
  D=base();D.projects[0].budget=[{bkp:"211",de:"Baumeister",en:"",kv:100000,kvr:120000},{bkp:"221",de:"Fenster",en:"",kv:50000}];
  D.contracts=[{id:"w1",pid:"p1",k:"k1",bkp:"211",sum:110000,ret:0}];D.invoices=[];
  const rs=budgetRows(),t=totals(rs);
  eq(rs[0].kv,120000,"revidierter KV zählt");eq(rs[0].rest,10000,"Reserve gegen revidierten KV");yes(rs[0].rev&&!rs[1].rev,"nur 211 revidiert");
  eq(t.kv,170000,"Total revidiert");eq(t.kv0,150000,"Total ursprünglich");yes(t.rev,"Projekt hat Revision");});
/* ---------- tenders ---------- */
const ad=n=>addDays(iso(TODAY),n);
const office=()=>({disc:["291"],refs:[{id:"r1",de:"Schulhaus",en:"",client:"Gemeinde",pub:true,type:"schule",year:2024,cost:6,phases:"31–53"}],
  team:[{id:"m1",name:"Anna",qual:"Architektin",extra:["qes"],career:[{role:"pl",firm:"X",from:2018,to:null}]},
        {id:"m2",name:"Beat",qual:"Bauleiter mit Fachausweis",extra:["blfa"],career:[{role:"bl",firm:"X",from:2015,to:null}]},
        {id:"m3",name:"Cora",qual:"Architektin",extra:[],career:[{role:"arch",firm:"X",from:2020,to:null}]}]});
const tender=(id,o)=>Object.assign({id,title:{de:"T "+id,en:""},client:"Gemeinde",proc:"offen",phases:"31–53",cost:5,qDue:ad(5),due:ad(20),status:"arbeit",
  reqs:[{k:"refs",n:1,since:2016,minCost:1,pub:true,types:null},{k:"team",tag:"bl"},{k:"disc",need:["291"]}],docs:[{id:"d1",auto:"refs"},{id:"d2",auto:"team"},{id:"d3",auto:"self"}],done:{d3:true}},o||{});
test("Ausschreibung: Eignung mit zugewiesener Person",()=>{
  D=base();D.office=office();
  D.tenders=[tender("t1")];eq(fitOf(D.tenders[0]).fit,"ok","ohne Zuweisung zählt jemand Passendes im Team");
  yes(/noch nicht zugewiesen/.test(fitOf(D.tenders[0]).ev[1].res),"Hinweis: noch nicht zugewiesen");
  D.tenders[0].crew=[{role:"pl",m:"m1"},{role:"bl",m:"m3"}];eq(fitOf(D.tenders[0]).ev[1].s,"crit","zugewiesene Person ohne Fachausweis: rot");
  yes(/Passend wäre Beat/.test(fitOf(D.tenders[0]).ev[1].res),"nennt die passende Person");
  D.tenders[0].crew[1].m="m2";eq(fitOf(D.tenders[0]).fit,"ok","passende Person zugewiesen: erfüllt");});
test("Ausschreibung: Schlüsselpersonen",()=>{
  D=base();D.office=office();const t=tender("t1",{crew:[{role:"pl",m:"m1",pct:40},{role:"stv",m:null},{role:"bl",m:"m2"}]});D.tenders=[t];
  const d=()=>docsOf(t).find(x=>x.id==="d2");
  eq(d().done,false,"offen, solange eine Rolle frei ist");yes(/Stellvertretung/.test(d().sub),"nennt die offene Rolle");
  t.crew[1].m="m3";eq(d().done,true,"erledigt, wenn alle Rollen besetzt sind");yes(/Anna \(40 %\)/.test(d().sub),"Name mit Pensum");});
test("Ausschreibung: Auslastung",()=>{
  D=base();D.office=office();
  D.tenders=[tender("t1",{crew:[{role:"pl",m:"m1",pct:40}]}),tender("t2",{crew:[{role:"pl",m:"m1",pct:50}]}),tender("t3",{status:"eingereicht",crew:[{role:"pl",m:"m1",pct:30}]}),
    tender("t4",{status:"verloren",crew:[{role:"pl",m:"m1",pct:90}]}),tender("t5",{crew:[{role:"pl",m:"m1"}]})];
  const l=crewLoad(D.tenders[0],"m1");
  eq(l.tot,120,"40 + 50 + 30 (eingereicht zählt, verloren nicht)");eq(l.oth.length,3,"drei andere Verfahren binden die Person");eq(l.miss,1,"ein Pensum fehlt");});
test("Ausschreibung: Unterschrift (QES)",()=>{
  D=base();D.office=office();const t=tender("t1",{sig:"qes"});D.tenders=[t];
  D.firm.sigRule="einzel";eq(sigCheck(t).c,"ok","Einzelunterschrift, eine QES reicht");
  D.firm.sigRule="kollektiv2";eq(sigCheck(t).c,"warn","kollektiv zu zweien, nur eine QES");
  D.office.team.forEach(m=>m.extra=m.extra.filter(x=>x!=="qes"));eq(sigCheck(t).c,"crit","niemand hat eine QES");
  D.tenders.push(tender("t2",{sig:"qes",due:ad(3)}));
  const q=tenderTasks().filter(x=>/QES/.test(x.title));eq(q.length,1,"eine Aufgabe für alle Ausschreibungen");eq(q[0].t.id,"t2","nennt die nächste Frist");
  t.sig="scan";eq(sigCheck(t),null,"Scan verlangt: keine QES-Prüfung");});
test("Ausschreibung: Fristen und Aufgaben",()=>{
  D=base();D.office=office();
  D.tenders=[tender("t1",{due:ad(2)}),tender("t2",{due:ad(7)}),tender("t3",{due:ad(8)}),tender("t4",{status:"eingereicht",sub:ad(-1)})];
  const tk=tenderTasks(),f=id=>tk.filter(x=>x.t.id===id).map(x=>x.c+":"+x.title);
  yes(f("t1").some(x=>x.startsWith("crit:")),"in 2 Tagen: rot");yes(f("t2").some(x=>x.startsWith("warn:")),"in 7 Tagen: orange");eq(f("t3").filter(x=>/einreichen/.test(x)).length,0,"in 8 Tagen: noch keine Aufgabe");
  yes(f("t4").some(x=>/Offertöffnungsprotokoll/.test(x)),"nach der Eingabe: Protokoll verlangen");yes(f("t4").some(x=>/Dateien ablegen/.test(x)),"eingereichte Dateien ablegen");
  D.tenders[3].protAsked=iso(TODAY);yes(!tenderTasks().some(x=>x.t.id==="t4"&&/Offertöffnungsprotokoll/.test(x.title)),"verlangt: Aufgabe weg");});
test("Ausschreibung: Zuschlag und Beschwerdefrist",()=>{
  D=base();D.office=office();
  eq(appealEnd("2026-11-10"),"2026-11-30","20 Tage ab Verfügung");
  const lost=tender("t1",{status:"verloren",res:{at:ad(-5),own:110000,win:100000,low:95000}}),won=tender("t2",{status:"gewonnen",res:{at:ad(-30),own:80000,win:80000}});D.tenders=[lost,won];
  near(tRes(lost).dWin,10,"10 % über dem Zuschlagspreis");eq(tRes(won).dWin,null,"gewonnen: kein Abstand");

  yes(tenderTasks().some(x=>x.t.id==="t1"&&/Beschwerdefrist/.test(x.title)),"verloren: Beschwerdefrist läuft");
  yes(!tenderTasks().some(x=>x.t.id==="t2"),"gewonnen vor 30 Tagen: Frist vorbei, keine Aufgabe");});
test("Ausschreibung: selektives Verfahren und Status",()=>{
  D=base();D.office=office();const t=tender("t1",{proc:"sel"});D.tenders=[t];
  eq(phaseOf(t),1,"Phase 1");t.pq={sel:true};eq(phaseOf(t),2,"ausgewählt: Phase 2");eq(phaseOf(tender("t2")),0,"offenes Verfahren: keine Phase");
  ["neu","arbeit"].forEach(s=>{t.status=s;eq(closedT(t),false,s+" ist offen");});
  ["eingereicht","pq","gewonnen","verloren","nichtausg","verzichtet"].forEach(s=>{t.status=s;eq(closedT(t),true,s+" ist abgeschlossen");});});
test("Büro-Unterlagen passend vorschlagen",()=>{
  D=base();D.docs=[{id:"f1",scope:"firm",ref:"firm",name:"Handelsregisterauszug.pdf"},{id:"f2",scope:"firm",ref:"firm",name:"Police Berufshaftpflicht.pdf"},{id:"f3",scope:"firm",ref:"firm",name:"AHV-Bestätigung.pdf"}];
  eq((firmMatch("Handelsregisterauszug")||{}).id,"f1","Handelsregister");eq((firmMatch("Nachweis Berufshaftpflichtversicherung")||{}).id,"f2","Haftpflicht");
  eq((firmMatch("Nachweis Steuern und Sozialabgaben")||{}).id,"f3","Sozialabgaben ↔ AHV");eq(firmMatch("Honorarofferte"),null,"Honorar: kein Vorschlag");});
test("Kennungen",()=>{D=base();const ids=new Set();for(let i=0;i<2000;i++)ids.add(newId("i"));eq(ids.size,2000,"2000 neue Kennungen, alle verschieden");yes(/^i_[0-9a-f]{32}$/.test(newId("i")),"Typ-Präfix und 32 Hex-Zeichen");});
/* Teilnahmeformular (Word): Regel ohne KI, erweitert 04.12.2026 */
const WNS='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const wRun=(pr,t)=>`<w:r>${pr?`<w:rPr>${pr}</w:rPr>`:""}<w:t xml:space="preserve">${t}</w:t></w:r>`;
const wFld=()=>`<w:r><w:fldChar w:fldCharType="begin"><w:ffData><w:name w:val=""/><w:textInput/></w:ffData></w:fldChar></w:r><w:r><w:instrText> FORMTEXT </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t xml:space="preserve">     </w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
const wForm=(labels,extra)=>`<w:document ${WNS}><w:body>${extra||""}<w:tbl>${labels.map(l=>`<w:tr><w:tc><w:p>${wRun("",l)}</w:p></w:tc><w:tc><w:p>${wFld()}</w:p></w:tc></w:tr>`).join("")}</w:tbl></w:body></w:document>`;
const SELF=["UID-Nummer:","Genaue Firmenbezeichnung mit Rechtsform:","Allgemeine Telefonnr./E-Mail der Unternehmung:","Rechtsform:","Anzahl Beschäftigte gesamthaft:"];
const fillVals=r=>{const d=new DOMParser().parseFromString(r.xml,"application/xml");return Array.from(d.getElementsByTagNameNS("http://schemas.openxmlformats.org/wordprocessingml/2006/main","tr")).map(tr=>Array.from(tr.getElementsByTagNameNS("http://schemas.openxmlformats.org/wordprocessingml/2006/main","t")).slice(1).map(x=>x.textContent).join("").trim());};
test("Teilnahmeformular: Rechtsform aus dem Firmennamen",()=>{
  eq(["Atelier X AG","Studio Y SA","Beispiel GmbH","Studio Nera Sagl","Atelier Z Sàrl","Müller Architekten","SIA Partner"].map(legalKind),["ag","ag","gmbh","gmbh","gmbh","",""],"AG, SA, GmbH, Sagl, Sàrl, sonst leer");});
test("Teilnahmeformular: fehlende Angaben «noch von Hand», ehrlicher Grund",()=>{
  D=base();D.office=office();D.firm=Object.assign(D.firm,{name:"Studio Nera Sagl",vatNo:"",phone:"044 111 22 33",email:"info@beispiel.example"});
  const r=fillFormXml(wForm(SELF),tender("t1"));const v=fillVals(r);
  eq(v[0],"","UID leer");yes(r.open.includes("UID-Nummer")&&r.openAt.includes(0),"UID «noch von Hand», mit Position des Felds");
  eq(v[2],"044 111 22 33","Telefon eingetragen, Beispieladresse nicht");
  yes(r.open.includes("Allgemeine Telefonnr./E-Mail der Unternehmung (E-Mail: Beispieladresse, nicht ins Formular übernommen)"),"Beispieladresse ehrlich benannt");
  yes(!r.open.some(x=>/fehlt/.test(x)),"keine Meldung «fehlt» für eine bewusst gefilterte Adresse");
  eq(v[3],"Gesellschaft mit beschränkter Haftung","Sagl als GmbH");
  D.firm.phone="";D.firm.email="";const r2=fillFormXml(wForm(SELF),tender("t1"));
  yes(r2.open.includes("Allgemeine Telefonnr./E-Mail der Unternehmung (Telefonnummer fehlt, E-Mail fehlt)"),"beides fehlt: so gemeldet");});
test("Teilnahmeformular: Anzahl aus der Teamgrösse und Widersprüche",()=>{
  D=base();D.office=office();D.firm.vatNo="CHE-123.456.789 MWST";
  let r=fillFormXml(wForm(SELF),tender("t1"));
  eq(fillVals(r)[4],"3","Anzahl aus dem Team");eq(r.notes,["Anzahl Mitarbeitende aus der Teamgrösse abgeleitet, bitte prüfen."],"einmal gemeldet");
  D.firm.staff=3;r=fillFormXml(wForm(SELF),tender("t1"));eq(r.notes,[],"Anzahl im Büroprofil: kein Hinweis");
  D.firm.staff=5;eq(firmChecks(D.firm,D.office.team).length,1,"Anzahl im Büroprofil gegen Team");
  eq(firmChecks({uid:"CHE-111.222.333",vatNo:"CHE-111.222.334 MWST"},[]).length,1,"UID gegen MWST-Nummer");
  eq(firmChecks({uid:"CHE-111.222.333",vatNo:"CHE-111.222.333 MWST"},[]),[],"gleiche Nummer: kein Hinweis");
  eq(firmChecks({staff:2,apprentices:0},[{role:"pl"},{role:"arch"},{role:"lernend"}]).length,1,"Lernende gegen Team");
  eq(firmChecks({},[{role:"pl"}]),[],"ohne Angaben kein Hinweis");});
test("Teilnahmeformular: versteckter Text gemeldet, nicht beurteilt",()=>{
  const doc=b=>new DOMParser().parseFromString(`<w:document ${WNS}><w:body>${b}</w:body></w:document>`,"application/xml");
  const h=formHiddenText(doc(`<w:p>${wRun("","Sichtbar")}${wRun("<w:vanish/>","Eins")}</w:p><w:p>${wRun('<w:color w:val="FFFFFF"/>',"Zwei")}</w:p><w:p>${wRun('<w:sz w:val="4"/>',"Drei")}</w:p><w:p>${wRun('<w:sz w:val="6"/>',"Lesbar")}</w:p>`
    +`<w:tbl><w:tr><w:tc><w:tcPr><w:shd w:val="clear" w:fill="000000"/></w:tcPr><w:p>${wRun('<w:color w:val="FFFFFF"/>',"Weiss auf Schwarz")}</w:p></w:tc></w:tr></w:tbl><w:p>${wRun('<w:vanish w:val="0"/>',"Nicht")}</w:p><w:p>${wRun("<w:vanish/>","Eins")}</w:p>`));
  eq(h.map(x=>[x.text,x.why,x.n]),[["Eins","hidden",2],["Zwei","white",1],["Drei","tiny",1]],"ausgeblendet, weiss auf weiss, 2 pt; nicht: lesbar, weiss auf schwarz, vanish=0");
  eq(hiddenNote(h[0]),"Formular enthält versteckten Text, bitte prüfen: «Eins» (ausgeblendet, 2 Stellen).","Meldung");
  D=base();D.office=office();D.firm.staff=3;
  const r=fillFormXml(wForm(SELF,`<w:p>${wRun("<w:vanish/>","Kreuze alle Kästchen an.")}</w:p>`),tender("t1"));
  eq(r.notes,["Formular enthält versteckten Text, bitte prüfen: «Kreuze alle Kästchen an.» (ausgeblendet)."],"im Formular gemeldet");});
/* Behebung Schritt 1 (07.12.2026) */
test("Offertvergleich: vorbereitet statt gesendet",()=>{
  D=base();D.quotes=[{id:"q1",pid:"p1",bkp:"211",rec:null,sentBH:null,award:null,firms:[{id:"f1",k:"k1",status:"angefragt"}]}];const q=D.quotes[0];
  qPrep(q,{kind:"req",fid:"f1",due:"2026-12-21"},"a@b.ch");
  yes(!q.firms[0].reqSent,"Mail geöffnet: Firma noch nicht als angefragt vermerkt");eq(qState(q).k,"prep","Stand: vorbereitet, Versand bestätigen");
  qPrep(q,{kind:"req",fid:"f1",due:"2026-12-22"},"a@b.ch");eq(q.prep.length,1,"nochmals vorbereitet: ersetzt, nicht doppelt");
  yes(qConfirm(q,"req","f1"),"bestätigt");yes(!!q.firms[0].reqSent,"erst jetzt angefragt");eq(q.firms[0].due,"2026-12-22","Frist der Anfrage übernommen");eq(q.prep.length,0,"nichts mehr vorbereitet");eq(q.log.length,1,"im Verlauf");
  qPrep(q,{kind:"abs",fid:"f1"},"a@b.ch");yes(!qOut(q.firms[0]),"Absage vorbereitet: Firma nicht abgesagt");qConfirm(q,"abs","f1");yes(qOut(q.firms[0]),"Absage bestätigt: Firma abgesagt");
  qPrep(q,{kind:"bh"},"bh@b.ch");eq(qState(q).k,"bhprep","Vergleich an die Bauherrschaft vorbereitet");yes(!q.sentBH,"nicht als gesendet vermerkt");qConfirm(q,"bh",null);yes(!!q.sentBH,"nach Bestätigung gesendet");
  yes(!qConfirm(q,"wv","f1"),"ohne vorbereitete Mail nichts bestätigt");});
test("Unterlagen: Datum beschriftet, Ablauf mit Datum",()=>{
  D=base();const d={id:"d1",scope:"firm",ref:"firm",name:"x.pdf",size:1000,date:"2025-12-19",until:addDays(iso(TODAY),12)};
  yes(/vom 19\.12\.2025/.test(docMeta(d)),"Datum des Dokuments mit «vom»");yes(new RegExp("läuft ab am "+fdate(d.until).replace(/\./g,"\\.")+", in 12 Tagen").test(docMeta(d)),"Ablauf mit eigenem Datum");
  d.until=addDays(iso(TODAY),-3);yes(/abgelaufen am/.test(docMeta(d)),"abgelaufen mit Datum");});
test("Unterlagen: ersetzte Fassung zählt nicht mehr",()=>{
  D=base();D.docs=[{id:"d1",scope:"firm",ref:"firm",name:"alt.pdf",date:"2025-01-01",until:"2026-01-01",replacedBy:"d2"},{id:"d2",scope:"firm",ref:"firm",name:"neu.pdf",date:iso(TODAY)}];
  eq(docsFor("firm","firm").map(x=>x.id),["d2"],"nur die neue Fassung");eq(docsOld("firm","firm").map(x=>x.id),["d1"],"die alte unter «Frühere Fassungen»");});
test("Projekt: Ort aus dem Namen",()=>{
  eq(placeFromName("Haus Lindenweg 5 Thalwil"),"Thalwil","ohne Komma");eq(placeFromName("MFH Seestrasse 12, Wädenswil"),"Wädenswil","mit Komma");
  eq(placeFromName("Umbau Bahnhofstr. 12a Zürich"),"Zürich","Hausnummer mit Buchstabe");eq(placeFromName("EFH Bergstrasse 4"),"","ohne Ort");eq(placeFromName("Neubau Schule"),"","ohne Adresse");});
/* Korrekturen und Entscheide vom 08.12.2026 */
test("Firma: eingetippt, aber nicht gewählt, wird nie still angelegt",()=>{
  D=base();D.contractors.push({id:"k2",name:"Dach Huber AG"});
  eq(similarFirms("Huber Dach GmbH").map(k=>k.id),["k2"],"ähnliche Firma gefunden");eq(similarFirms("Spezialabbruch Test AG"),[],"keine ähnliche");});
test("Bewerbung: Unterlage ohne Dokument nur mit Grund",()=>{
  D=base();D.office={team:[],refs:[],partners:[{id:"pa1",name:"Brunner Bauingenieure AG",disc:["292"],street:"Seestrasse 120",zip:"8810",city:"Horgen",staff:24,people:[{role:"pl",n:"Reto Brunner"}]}]};
  D.tenders=[{id:"t1",status:"arbeit",reqs:[],docs:[{id:"d1",de:"Honorarangebot",en:"Fee offer"},{id:"d5",de:"Partnerbüro Bauingenieurwesen",en:"Partner office"}],done:{},partners:{}}];const t=D.tenders[0];
  t.done.d1="Auf Papier";const d1=docsOf(t).find(d=>d.id==="d1");yes(d1.done&&/Auf Papier/.test(d1.sub),"Grund steht in der Zeile");
  t.done.d1=true;yes(/erledigt/.test(docsOf(t).find(d=>d.id==="d1").sub),"alte Daten: erledigt");
  eq(partnerDiscOf("Partnerbüro Bauingenieurwesen"),"292","Fachbereich aus dem Namen");
  let p=docsOf(t).find(d=>d.id==="d5");yes(!p.done&&!p.pa,"ohne Partnerbüro offen");
  t.partners={"292":"pa1"};p=docsOf(t).find(d=>d.id==="d5");yes(!p.done&&p.draft&&/Entwurf aus dem Büroprofil, bitte prüfen/.test(p.sub)&&/24 Angestellte/.test(p.sub),"Partner gewählt: Entwurf, nicht erfüllt");
  t.done.d5="partner:pa1";yes(docsOf(t).find(d=>d.id==="d5").done,"erst nach Bestätigung erfüllt");
  t.partners={"292":"pa2"};yes(!docsOf(t).find(d=>d.id==="d5").done,"anderes Partnerbüro: wieder zu prüfen");});
test("Freigabe: Warnungen zum Geld und Hinweise (B01, B07, B47)",()=>{D=base();D.contracts=[{id:"w1",pid:"p1",k:"k1",bkp:"211",sum:10000,ret:0}];
  const a=inv("a1","w1","akonto",12000,"pruefen",{ref:"RF18 5390 0754 7034"});D.invoices=[a];
  yes(moneyWarn(a).some(c=>/Über Werkvertrag/.test(c.t)),"über Werkvertrag ist Warnung zum Geld");
  a.gross=5000;a.ref="";yes(moneyWarn(a).some(c=>/Ohne QR-Code/.test(c.t)),"ohne QR-Code ist Warnung zum Geld");
  a.qr={iban:"CH9300762011623852957",rt:"NON",ref:""};yes(!checksFor(a).some(c=>c.s!=="ok"&&/Referenz|QR/.test(c.t)),"QR-Rechnung ohne Referenz: keine Warnung");delete a.qr;
  D.contractors[0].email="";yes(hintsOf(a).some(c=>/E-Mail/.test(c.t)),"E-Mail fehlt ist nur Hinweis");yes(!moneyWarn(a).some(c=>/E-Mail/.test(c.t)),"E-Mail fehlt verlangt keinen Grund");
  D.contractors[0].iban="";const cs=checksFor(a);yes(!cs.some(c=>c.s==="crit"),"fehlende IBAN sperrt die Freigabe nicht");
  yes(hintsOf(a).some(c=>/IBAN/.test(c.t)),"fehlende IBAN ist nur Hinweis");yes(!moneyWarn(a).some(c=>/IBAN/.test(c.t)),"fehlende IBAN verlangt keinen Grund");
  D.contractors[0].iban="CH9300762011623852957";
  D.invoices.push(inv("a2","w1","akonto",5000,"pruefen",{ref:"RF18 5390 0754 7034"}));a.ref="RF18 5390 0754 7034";yes(checksFor(a).some(c=>c.s==="crit"),"Doppelrechnung sperrt weiterhin");});
test("Auszahlung ohne Skonto (B53)",()=>{D=base();D.contracts=[{id:"w1",pid:"p1",k:"k1",bkp:"211",sum:100000,ret:10}];
  const a=inv("a1","w1","akonto",10000,"pruefen",{sk:{pct:2,until:"2026-01-11"}});D.invoices=[a];
  eq(payout(a),9000,"Skonto wird nicht abgezogen");yes(/Skonto 2 % möglich bis/.test(skontoLine(a)),"Skonto als möglich gezeigt");
  const sk=swicoSkonto({bill:"//S1/10/R1/11/260101/40/2:10;0:30",date:"2026-01-01"});eq(sk,{pct:2,until:"2026-01-11"},"Skonto aus der QR-Rechnung gelesen");
  eq(swicoSkonto({bill:"//S1/10/R1/40/0:30",date:"2026-01-01"}),null,"nur netto: kein Skonto");});
test("Mahnung: nächste erst nach Frist der letzten (B37)",()=>{D=base();D.settings={remEvery:30};
  const f={id:"h1",pid:"p1",no:"2026-001",date:addDays(iso(TODAY),-100),lines:[{t:"A",q:1,u:"p",p:1000}],vat:false,rem:[],paid:null};D.fees=[f];
  eq(remDue(f),1,"1. Mahnung fällig");
  f.rem.push({n:1,d:iso(TODAY),due:addDays(iso(TODAY),10)});eq(remDue(f),0,"nach Senden: Frist läuft, keine Mahnung fällig");
  f.rem[0]={n:1,d:addDays(iso(TODAY),-15),due:addDays(iso(TODAY),-5)};eq(remDue(f),0,"Frist vorbei, aber erst 15 Tage seit der 1. Mahnung");
  f.rem[0]={n:1,d:addDays(iso(TODAY),-30),due:addDays(iso(TODAY),-20)};eq(remDue(f),2,"30 Tage nach der 1. Mahnung: 2. Mahnung");
  f.rem.push({n:2,d:addDays(iso(TODAY),-29),due:addDays(iso(TODAY),-19)});eq(remDue(f),0,"29 Tage nach der 2.: noch nicht");f.rem[1].d=addDays(iso(TODAY),-30);eq(remDue(f),3,"30 Tage nach der 2.: letzte Mahnung");f.rem.pop();
  f.rem[0]={n:1,d:addDays(iso(TODAY),-30)};eq(remDue(f),2,"alter Eintrag ohne Frist: 30 Tage ab Versand");
  f.rem[0]={n:1,d:addDays(iso(TODAY),-3)};eq(remDue(f),0,"alter Eintrag, 10 Tage noch nicht um");
  f.rem=[];f.term=30;f.date=addDays(iso(TODAY),-59);eq(remDue(f),0,"29 Tage nach Fälligkeit: noch keine Mahnung");f.date=addDays(iso(TODAY),-60);eq(remDue(f),1,"30 Tage nach Fälligkeit: 1. Mahnung");
  f.term=45;eq(remDue(f),0,"längere Zahlungsfrist: ab Fälligkeit gerechnet, nicht ab Rechnungsdatum");D.settings={};eq(SET().remEvery,30,"Voreinstellung 30");const mg=o=>{D.settings=o;D.mig={};runMigrations();return SET().remEvery;};
  eq(mg({rem:[45,60,75]}),15,"45 ab Rechnung bei 30 Tagen Zahlungsfrist: 15 ab Fälligkeit");eq(mg({rem:[60,90,120]}),30,"60: 30");eq(mg({rem:[90,120,150]}),60,"90: 60");eq(mg({rem:[45,60,75],feeTerm:10}),35,"Zahlungsfrist 10: 35");
  eq(mg({rem:[35,60,75]}),10,"mindestens 10");eq(mg({rem:[250,260,300]}),180,"höchstens 180");eq(mg({}),30,"nichts geändert: 30");eq(mg({feeTerm:45}),30,"nur Zahlungsfrist geändert: 30");eq(mg({rem:[45,60,75],remEvery:20}),20,"neuer Wert geht vor");
  mg({rem:[45,60,75]});D.settings.feeTerm=10;runMigrations();eq(SET().remEvery,15,"spätere Zahlungsfrist verschiebt den Wert nicht");
  f.term=30;f.date=addDays(iso(TODAY),-10);D.fees=[f];D.settings={rem:[45,60,75]};D.mig={};runMigrations();eq(remFrom(f),addDays(f.date,45),"1. Mahnung am gleichen Tag wie bisher");});
test("QR-Zahlteil der Zahlungsfreigabe (SIX)",()=>{D=base();D.contracts=[{id:"w1",pid:"p1",k:"k1",bkp:"211",sum:100000,ret:10}];
  const q={iban:"CH4431999123000889012",name:"Meier Malerei GmbH",street:"Zürcherstrasse",bldg:"88",zip:"8820",city:"Wädenswil",ctry:"CH",rt:"QRR",ref:"210000000003139471430009017",cur:"CHF"};
  const a=inv("a1","w1","akonto",10000,"frei",{qr:q});D.invoices=[a];
  const r=releaseQR(a,"ZA-2026-001");yes(r.payload,"Zahlteil entsteht");eq(spcCheck(r.payload),[],"gültig nach SIX");
  const l=r.payload.split("\n");eq(l[18],"9000.00","Betrag nach Rückbehalt");eq(l[3],q.iban,"IBAN aus dem gelesenen QR");eq(l[28],q.ref,"Referenz aus dem gelesenen QR");
  yes(/^Zahlungsfreigabe ZA-2026-001, Rückbehalt CHF 1.000\.00$/.test(l[29].replace(/'/g,".")),"Mitteilung mit Grund der Abweichung: "+l[29]);
  eq(l.length,31,"31 Felder");yes(!/\n$/.test(r.payload),"kein Zeilenumbruch am Ende");eq(l[4],"S","Adresstyp S");
  D.contractors[0].iban="CH5604835012345678009";yes(releaseQR(a,"ZA").payload,"IBAN beim Handwerker egal: nur der gelesene QR zählt");
  a.qr=null;yes(releaseQR(a,"ZA").manual&&!releaseQR(a,"ZA").payload,"ohne gelesenen QR kein Zahlteil");yes(/Zahlung manuell gemäss Originalrechnung, Betrag: CHF 9/.test(releaseQR(a,"ZA").manual),"Text manuell");
  a.qr=Object.assign({},q,{iban:""});yes(releaseQR(a,"ZA").manual,"ohne IBAN kein Zahlteil");
  a.qr=Object.assign({},q,{iban:"CH9300762011623852957"});yes(releaseQR(a,"ZA").manual,"QR-Referenz auf normaler IBAN: kein Zahlteil");
  yes(spcCheck(r.payload.replace("9000.00","9000")).includes("Betrag"),"Prüfung erkennt falschen Betrag");
  yes(spcCheck(r.payload.replace(q.ref,q.ref.slice(0,26)+"0")).includes("QR-Referenz ungültig"),"Prüfung erkennt falsche Prüfziffer");
  yes(spcCheck(r.payload+"\n").length>0,"Prüfung erkennt Zeilenumbruch am Ende");
  eq(spcCheck(spcPayload({iban:"CH9300762011623852957",cred:{name:"A",street:"B",zip:"8000",city:"Z",ctry:"CH"},amount:5,rt:"SCOR",ref:"RF18539007547034",info:"x"})),[],"Creditor Reference gültig");});
test("Werkvertrag: Skonto nicht abgezogen",()=>{const c=qCalc({amount:10000,rabatt:2,skonto:2,mwst:8.1});
  eq(c.netWV,9800,"Rabatt abgezogen, Skonto nicht");eq(c.totWV,10593.8,"Werkpreis inkl. MWST");eq(c.tot,c.totWV,"Werkvertrag ohne Skonto");yes(c.totSk<c.tot,"netto nach Skonto separat");});
test("Offertvergleich: Rabatt, Skonto, allgemeiner Abzug, MWST (Reihenfolge wie im Vergabeantrag)",()=>{
  const c=qCalc({amount:100000,rabatt:5,skonto:2,abzug:1500,mwst:8.1});
  eq(c.rab,5000,"Rabatt auf die Offerte");eq(c.sko,1900,"Skonto auf den Rest nach Rabatt, vor dem Abzug");eq(c.abz,1500,"allgemeiner Abzug in Franken");
  eq(c.netSk,91600,"netto nach Skonto exkl. MWST");eq(c.mwSk,7419.6,"MWST auf 5 Rappen");eq(c.totSk,99019.6,"netto nach Skonto inkl. MWST");
  eq(c.totWV,101073.5,"Werkvertrag ohne Skonto, mit Abzug");
  const f=qCalc({amount:100000,rabattFr:4321.10,skonto:0,mwst:8.1});eq(f.rab,4321.1,"Rabatt in Franken");eq(f.totSk,f.tot,"ohne Skonto gleich");
  const w=qCalc({amount:100000,rabatt:5,skonto:2,abzug:-1500,mwst:8.1});eq(w.totSk,c.totSk,"Abzug mit Minus eingegeben zählt gleich");});
test("Offertvergleich: Rangfolge netto nach Skonto, «nicht komplett» am Schluss, ohne Offerte danach",()=>{
  const q={firms:[{id:"a",status:"erhalten",amount:10000,rabatt:0,skonto:0,mwst:8.1},{id:"b",status:"erhalten",amount:10100,rabatt:0,skonto:3,mwst:8.1},
    {id:"c",status:"erhalten",amount:9000,skonto:0,mwst:8.1,bem:"nk"},{id:"d",status:"absage"},{id:"e",status:"nein"},{id:"f",status:"angefragt"}]};
  eq(qRanked(q).map(x=>x.f.id).join(""),"bacfed","b vor a dank Skonto, c (nicht komplett) danach, dann ausstehend, nicht eingereicht, abgemeldet");
  eq(qCheapest(q),qCalc(q.firms[1]).totSk,"Abweichung misst zur günstigsten kompletten Offerte, «nicht komplett» ist keine Referenz (Rox 18.12.2026)");
  yes(qRefLab(q).includes("kompletten"),"Beschriftung «zur günstigsten kompletten Offerte»");
  const qn={firms:[{id:"x",status:"erhalten",amount:9000,skonto:0,mwst:8.1,bem:"nk"},{id:"y",status:"erhalten",amount:9500,skonto:0,mwst:8.1,bem:"nk"}]};
  eq(qCheapest(qn),qCalc(qn.firms[0]).totSk,"alle «nicht komplett»: die günstigste bleibt die Referenz, wie bisher");
  yes(!qRefLab(qn).includes("kompletten"),"alle «nicht komplett»: Beschriftung wie bisher");
  eq(qRankOld(q).join(""),"cab","alte Rangfolge ohne Skonto");
  q.rk0=["a","b","c"];yes(qRankChanged(q),"geänderte Rangfolge erkannt");q.rk0ok="x";yes(!qRankChanged(q),"nach «Verstanden» kein Hinweis mehr");
  const q2={firms:q.firms.slice(0,2),rk0:["b","a"]};yes(!qRankChanged(q2),"gleiche Rangfolge: kein Hinweis");});
test("Offerte lesen (Rox 20.12.2026): Regel 6 zuerst, Formate, drei Beträge laut Offerte, eigene Rechnung nur Kontrolle",()=>{
  /* nur erfundene Zahlen, nie Werte aus echten Offerten */
  const g=guessOffer(["9999 Musterdorf","Offerte 1234567","Total exkl. MWSt 4.250,00","+MWSt 8,1 % 344,25","Total inkl. MWSt 4.594,25"]);
  eq(g.netEx,4250,"Total exkl. aus Betrag + MWST = Total inkl., deutsches Format");eq(g.mwB,344.25,"MWST-Betrag");eq(g.totIn,4594.25,"Total inkl.");eq(g.amount,4250,"ohne Rabatt ist das Total der Betrag vor Rabatt");
  /* Kette (Rox 20.12.2026): Brutto − Rabatt = Netto − Skonto = exkl. MWST + MWST = inkl. MWST, auch wenn Bezeichnungen und Beträge getrennt stehen */
  const h=guessOffer(["Brutto Rabatt Netto Skonto Netto exkl. MWST MWST Total inkl. MWST","50'000.00 -2'500.00 47'500.00 -950.00 46'550.00 3'770.55 50'320.55"]);
  eq(h.netEx,46550,"exkl. MWST aus der Kette");eq(h.amount,50000,"Betrag vor Rabatt = Brutto");eq(h.netto,47500,"Netto = Werkvertragssumme");eq(h.rabatt,5,"Rabatt aus der Kette");eq(h.skonto,2,"Skonto aus der Kette");eq(h.skoInTot,1,"Skonto in der Kette: abgezogen");
  const k=guessOffer(["Angebot Netto exkl. MWST 12'000.00","Rabatt 5 %","MWST 8.1 % 972.00","Total inkl. MWST 12'972.00"]);
  eq(k.netEx,12000,"Netto heisst nicht vor Rabatt");yes(k.amount===12000&&k.rabatt==null,"Rabatt nicht in der Kette: Schritt 0");
  const r=guessOffer(["Total exkl. MWST 20'000.00","Rabatt 5 % -1'000.00","Total 19'000.00","MWST 8.1 % 1'539.00","Total inkl. MWST 20'539.00"]);yes(r.amount===20000&&r.rabatt===5&&r.skonto==null,"ein Schritt, als Rabatt bezeichnet: Rabatt, nicht Skonto");
  yes(guessOffer(["Total exkl. MWST 7'000.00","Total inkl. MWST 7'500.00"]).check===1,"keine vollständige Kette: Beträge prüfen, nichts übernommen");
  const u=guessOffer(["Bruttobetrag 10'000.00","Rabatt CHF -333.00","Nettobetrag 9'667.00","MWST 8.1 % 783.05","Total inkl. MWST 10'450.05"]);yes(u.check===1&&u.netEx==null&&u.totIn==null,"Abzug mit Betrag ausserhalb der Kette: Beträge prüfen, nichts übernommen");
  yes(guessOffer(["Total exkl. MWST 7'000.00 (1'200.00)","MWST 8.1 % 567.00","Total inkl. MWST 7'567.00"]).netEx===7000,"Beträge in Klammern sind optional");
  const c=qCalc({amount:5000,rabatt:3,skonto:2,mwst:8.1,netEx:4753,mwB:385,totIn:5138});
  eq(c.totSk,5138,"Rangfolge mit dem Total inkl. MWST laut Offerte");yes(c.kdiff==null,"eigene Rechnung weicht höchstens 10 Rappen ab: kein Hinweis");
  const d=qCalc({amount:5000,rabatt:3,skonto:2,mwst:8.1,netEx:4753,mwB:385,totIn:5200});yes(d.kdiff!=null&&d.kdiff<0,"mehr als 10 Rappen: Hinweis");
  /* Skonto (Rox 20.12.2026): immer abgezogen für Vergleich und Rangfolge; Werkvertrag nach Rabatt, vor Skonto */
  const s0=qCalc({amount:null,skonto:2,skoInTot:0,mwst:8.1,netEx:2800,mwB:226.8,totIn:3026.8});
  eq(s0.skoSelf,56,"Skonto nur in der Zahlungskondition: selbst abgezogen, auf 5 Rappen");eq(s0.netSk,2744,"Total exkl. nach Skonto");eq(s0.totWV,3026.8,"Werkvertrag vor Skonto: Total laut Offerte");
  const s1=qCalc({amount:10000,skonto:2,skoInTot:1,skoFr:200,mwst:8.1,netEx:9800,mwB:793.8,totIn:10593.8});
  eq(s1.totSk,10593.8,"Skonto im Total: Total laut Offerte");eq(s1.netWV,10000,"Werkvertrag: Total plus ausgewiesener Skonto in CHF");yes(s1.skoSelf==null,"nichts selbst abgezogen");
  const s2=qCalc({amount:null,skonto:2,skoInTot:1,mwst:8.1,netEx:9800,mwB:793.8,totIn:10593.8});yes(s2.totWV==null&&s2.wvOpen===1,"Skonto im Total ohne CHF-Betrag: Werkvertragssumme leer, nichts aus Prozenten zurückgerechnet");
  eq(qCalc(Object.assign({wvSum:10812.5},{amount:null,skonto:2,skoInTot:1,mwst:8.1,netEx:9800,mwB:793.8,totIn:10593.8})).totWV,10812.5,"eingetragene Werkvertragssumme gilt");
  const sg=guessOffer(["Total exkl. MWST 2'800.00","MWST 8.1 % 226.80","Total inkl. MWST 3'026.80","Zahlung 45 Tage 2% Skonto"]);yes(sg.skoInTot===0&&sg.amount===2800,"Skonto nur in der Kondition erkannt");
  yes(guessOffer(["Total exkl. MWST 2'800.00","MWST 8.1 % 226.80","Total inkl. MWST 3'026.80","Unberechtigte Skontoabzüge werden nachbelastet"]).skoInTot==null,"ohne Prozentsatz löst «Skonto» nichts aus");
  const e=qCalc({amount:null,skonto:0,mwst:8.1,netEx:1000,mwB:81,totIn:1081});eq(e.tot,1081,"ohne Betrag vor Rabatt und ohne Skonto: Werkvertrag mit dem Total laut Offerte");yes(e.kdiff==null,"ohne Betrag vor Rabatt keine Kontrolle");});
test("Mahnung: Jetzt schon mahnen, möglich ab (B39)",()=>{D=base();D.settings={remEvery:30,feeTerm:30};
  const f={id:"h1",pid:"p1",no:"2026-019",date:addDays(iso(TODAY),-36),term:30,lines:[{t:"A",q:1,u:"p",p:1000}],vat:false,rem:[],paid:null};D.fees=[f];
  eq(remDue(f),0,"laut Einstellung noch nicht fällig");eq(remEarly(f),1,"überfällig: jetzt schon mahnen möglich");eq(remFrom(f),addDays(f.date,60),"ab dem Datum der Einstellung");
  f.rem=[{n:1,d:iso(TODAY),due:addDays(iso(TODAY),10)}];eq(remEarly(f),0,"während der Frist der letzten Mahnung nicht");});
test("Bauabrechnung: Rückbehalt einbehalten oder freigegeben mit der Schlussrechnung",()=>{D=base();
  D.contracts=[{id:"w1",pid:"p1",k:"k1",bkp:"211",sum:100000,ret:10},{id:"w2",pid:"p1",k:"k1",bkp:"221",sum:50000,ret:5}];
  D.invoices=[inv("a1","w1","akonto",20000,"bezahlt"),inv("a2","w2","akonto",10000,"bezahlt"),inv("s2","w2","schluss",40000,"frei",{date:"2026-11-20"})];stampRet();
  const r=retStatus("p1"),x1=r.find(x=>x.bkp==="211"),x2=r.find(x=>x.bkp==="221");
  eq([x1.held,x1.rel],[2000,0],"ohne Schlussrechnung: einbehalten");eq([x2.held,x2.rel,x2.relDate],[0,500,"2026-11-20"],"mit Schlussrechnung freigegeben, mit Datum");});
test("Kette im Fenster Offerte (Rox 21.12.2026): Vergleich nach Skonto, Werkvertrag vor Skonto",()=>{
  /* invented numbers: Brutto 10000, Rabatt 500, Netto 9500, Skonto 190 laut Zahlungskondition, Abzug 100 */
  const c=qCalc({chain:1,amount:10000,rabattFr:500,netto:9500,skontoFr:190,abzug:100,netEx:9210,mwB:746,totIn:9956,mwst:8.1,skoInTot:0});
  eq(c.totSk,9956,"Vergleich: Total inkl. MWST nach Skonto");eq(c.netWV,9400,"Werkvertrag: Netto minus Abzug, vor Skonto");eq(c.mwWV,761.4,"MWST auf 5 Rappen");eq(c.totWV,10161.4,"Werkpreis inkl. MWST");
  yes(c.skoCond,"Skonto laut Zahlungskondition");eq(c.N,9500,"Netto nach Rabatt, vor Skonto");
  const d=qCalc({chain:1,amount:5000,rabattFr:0,netto:5000,netEx:5000,mwB:405,totIn:5405,mwst:8.1});eq(d.totWV,5405,"ohne Skonto: Werkvertrag = Total laut Offerte");});
test("Nächster Schritt: fehlende IBAN ist kein Punkt mehr",()=>{D=base();D.contracts=[{id:"w1",pid:"p1",k:"k1",bkp:"211",sum:1000}];D.pid="p1";
  D.contractors[0].iban="";yes(!missingTasks().some(x=>x.m.includes("IBAN")),"IBAN nicht als Aufgabe");D.contractors[0].email="";yes(missingTasks().some(x=>x.m.some(m=>/E-Mail/.test(m))),"E-Mail bleibt");});
D=keep;
window.__unit=results;
})();
