"""Behebung Schritt 2: Freigabe und Zahlung (B01, B07, B45, B47, B53), Rückfrage und Mahnung «vorbereitet statt gesendet» (B37).
Screenshots in /tmp/beh2 for the visual check."""
import asyncio,os,sys,subprocess,tempfile
from playwright.async_api import async_playwright
R=[]
def ok(name,cond,info=''):R.append(('OK ' if cond else 'FAIL ')+name+(' '+str(info) if info else ''))
SHOT='/tmp/beh2';os.makedirs(SHOT,exist_ok=True)
async def act(pg,a,**kw):
  await pg.evaluate("([a,kw])=>{const b=document.createElement('button');b.dataset.act=a;Object.entries(kw).forEach(([k,v])=>b.dataset[k]=v);b.style.display='none';document.body.appendChild(b);b.click();b.remove()}",[a,kw]);await pg.wait_for_timeout(450)
async def run(b,w,h,tag):
  mob=w<700
  ctx=await b.new_context(viewport={'width':w,'height':h},is_mobile=mob,has_touch=mob,accept_downloads=True,locale='de-CH')
  pg=await ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  await pg.goto('http://localhost:8766/app/?raum=beh2'+tag);await pg.evaluate('localStorage.clear()');await pg.goto('http://localhost:8766/app/?raum=beh2'+tag)
  await pg.click('[data-act="start-example"]');await pg.wait_for_timeout(2500)
  await pg.evaluate("go('buero')");await pg.wait_for_timeout(500)
  # Home tile B53
  t=await pg.inner_text('[data-k="sum-inv"]');ok(tag+' Kachel heisst «Auszuzahlen» und nennt den Rückbehalt','Auszuzahlen' in t and 'nach Rückbehalt' in t,t.replace('\n',' | '))
  tot=await pg.evaluate("r2(D.projects.reduce((a,p)=>a+withP(p.id,()=>toPay(PI())),0))")
  rows=await pg.evaluate("r2(allInv().filter(x=>x.kind==='inv'&&x.open).reduce((a,x)=>a+x.amt,0))")
  ok(tag+' Kachel und Tabelle auf derselben Grundlage',abs(tot-rows)<0.01,(tot,rows))
  await pg.screenshot(path=f'{SHOT}/{tag}-home.png')
  # B45: Rappen in the list
  await pg.evaluate("go('rechnungen')");await pg.wait_for_timeout(500)
  amts=await pg.evaluate("[...document.querySelectorAll('.rows .ra')].map(e=>e.textContent)")
  ok(tag+' Liste mit Rappen',amts and all('.' in a for a in amts),amts[:3])
  # GR-0233: missing IBAN is a hint; it has no QR reference, so «Trotzdem freigeben» asks for a reason; payment release stays possible
  gid=await pg.evaluate("(D.invoices.find(i=>i.no==='GR-0233')||{}).id")
  if gid:
    await pg.evaluate(f"D.pid=W(INV('{gid}').w).pid;render()")
    await act(pg,'open-inv',id=gid)
    dis=await pg.evaluate("!!document.querySelector('#overlay [data-act=\"approve\"][disabled]')");ok(tag+' GR-0233 Freigabe nicht gesperrt',not dis)
    await act(pg,'approve',id=gid)
    f=await pg.evaluate("S.form&&S.form.f");ok(tag+' Freigabefenster öffnet',f=='appr',f)
    txt=await pg.inner_text('#overlay');ok(tag+' fehlende IBAN unter Hinweise, nicht unter Warnungen zum Geld',txt.index('Hinweise')<txt.index('Für die Zahlung fehlt') and 'gesperrt' not in txt)
    await pg.screenshot(path=f'{SHOT}/{tag}-appr.png')
    await pg.evaluate("submitForm()");await pg.wait_for_timeout(300)
    s=await pg.evaluate(f"INV('{gid}').status");ok(tag+' ohne Grund keine Freigabe (ohne QR-Referenz)',s!='frei',s)
    await pg.click('#overlay [data-act="pk"][data-for="fWhy"]');await pg.wait_for_timeout(200)
    await pg.evaluate("submitForm()");await pg.wait_for_timeout(500)
    s,why=await pg.evaluate(f"[INV('{gid}').status,INV('{gid}').why]");ok(tag+' mit Grund freigegeben',s=='frei' and why=='Mit Firma geklärt',(s,why))
    dis=await pg.evaluate("!!document.querySelector('#overlay [data-act=\"pay-pdf\"][disabled]')");ok(tag+' Zahlungsfreigabe nicht gesperrt',not dis)
    await pg.screenshot(path=f'{SHOT}/{tag}-gr0233-frei.png')
    await act(pg,'close')
  else: ok(tag+' GR-0233 in den Beispieldaten',False)
  mid=await pg.evaluate("(D.invoices.find(i=>i.no==='MM-2026-088')||{}).id")
  if mid:
    st,why,mw=await pg.evaluate(f"[INV('{mid}').status,INV('{mid}').why||'',moneyWarn(INV('{mid}')).length]");ok(tag+' MM-088 freigegeben, fehlende Angaben nur Hinweis',st=='frei' and mw==0 and not why,(st,why,mw))
  # a hint only: no reason asked
  hid=await pg.evaluate("(()=>{const i=PIx().find(i=>i.status==='pruefen'&&!moneyWarn(i).length&&hintsOf(i).length&&!checksFor(i).some(c=>c.s==='crit'));return i&&i.id})()")
  if hid:
    await act(pg,'open-inv',id=hid);await act(pg,'approve',id=hid)
    why=await pg.evaluate("!!document.querySelector('#overlay [data-for=\"fWhy\"]')");ok(tag+' Hinweis: Fenster ohne Grund',not why)
    await pg.evaluate("submitForm()");await pg.wait_for_timeout(400)
    ok(tag+' Hinweis: freigegeben',await pg.evaluate(f"INV('{hid}').status")=='frei')
    await act(pg,'close')
  # query: confirm only after preparing
  qid=await pg.evaluate("(PIx().find(i=>i.status==='pruefen')||{}).id")
  if qid:
    await act(pg,'open-inv',id=qid);await act(pg,'query')
    hid_=await pg.evaluate("getComputedStyle(document.getElementById('qConfirm')).display==='none'");ok(tag+' Rückfrage: Bestätigung erst nach Vorbereiten',hid_)
    await act(pg,'mark-query',id=qid);ok(tag+' Rückfrage ohne Vorbereitung nicht gesendet',await pg.evaluate(f"INV('{qid}').status")=='pruefen')
    await pg.evaluate("void(navigator.clipboard&&(navigator.clipboard.writeText=()=>Promise.reject(new Error('x'))))");await act(pg,'copy-query');await pg.wait_for_timeout(300)
    ok(tag+' N1: Kopieren gescheitert, nicht vorbereitet',await pg.evaluate(f"!INV('{qid}').qprep&&document.getElementById('qConfirm').hidden"))
    await pg.evaluate("navigator.clipboard&&(navigator.clipboard.writeText=()=>Promise.resolve())");await act(pg,'copy-query');await pg.wait_for_timeout(300)
    vis=await pg.evaluate("!document.getElementById('qConfirm').hidden");ok(tag+' nach Kopieren: «Ich habe die Rückfrage gesendet»',vis)
    await pg.screenshot(path=f'{SHOT}/{tag}-query.png')
    await act(pg,'mark-query',id=qid);ok(tag+' Rückfrage nach Bestätigung',await pg.evaluate(f"INV('{qid}').status")=='rueckfrage')
    await act(pg,'close')
  # reminder: preview, prepared, confirmed, new deadline
  fid=await pg.evaluate("(()=>{for(const p of D.projects){const f=(D.fees||[]).find(f=>f.pid===p.id&&remDue(f));if(f){D.pid=p.id;return f.id;}}})()")
  if fid:
    await pg.evaluate("S.rtab='deb';go('rechnungen')");await pg.wait_for_timeout(300)
    n0=await pg.evaluate(f"(FE('{fid}').rem||[]).length")
    await act(pg,'fee-remind',id=fid);ok(tag+' Mahnung öffnet Vorschau',await pg.evaluate("S.form&&S.form.f")=='remind')
    ok(tag+' Mahnung: «Ich habe die Mahnung gesendet» erst nach Vorbereiten',await pg.evaluate("getComputedStyle(document.getElementById('frmSave')).display==='none'"))
    await pg.screenshot(path=f'{SHOT}/{tag}-remind.png')
    await pg.evaluate("submitForm()");await pg.wait_for_timeout(300)
    ok(tag+' Mahnung ohne Vorbereitung nicht vermerkt',await pg.evaluate(f"(FE('{fid}').rem||[]).length")==n0)
    try:
      async with pg.expect_download(timeout=15000) as d: await act(pg,'rem-pdf')
      ok(tag+' Mahnung als PDF',True)
    except Exception as e: ok(tag+' Mahnung als PDF',False,str(e)[:80])
    await pg.wait_for_timeout(400)
    ok(tag+' Mahnung: nach PDF erscheint die Bestätigung',not await pg.evaluate("document.getElementById('frmSave').hidden"))
    await pg.evaluate("submitForm()");await pg.wait_for_timeout(500)
    n1,due,rd=await pg.evaluate(f"[(FE('{fid}').rem||[]).length,FE('{fid}').rem.slice(-1)[0].due,remDue(FE('{fid}'))]")
    ok(tag+' Mahnung bestätigt: Stufe und neue Frist',n1==n0+1 and due and rd==0,(n0,n1,due,rd))
    await pg.screenshot(path=f'{SHOT}/{tag}-fee-after.png')
  # payment release carries the original invoice with its QR payment part, or says it follows
  await pg.wait_for_timeout(800)
  oid=await pg.evaluate("(D.invoices.find(i=>i.status==='frei'&&invFile(i))||{}).id")
  ok(tag+' Beispieldaten: Originalrechnung vorhanden',bool(oid))
  async def pdf(js,name):
    async with pg.expect_download(timeout=20000) as d: await pg.evaluate(js)
    f=os.path.join(tempfile.gettempdir(),tag+name);await (await d.value).save_as(f)
    t=subprocess.run(['pdftotext',f,'-'],capture_output=True,text=True).stdout
    n=[l for l in subprocess.run(['pdfinfo',f],capture_output=True,text=True).stdout.splitlines() if l.startswith('Pages')]
    return t,int(n[0].split()[-1]) if n else 0
  if oid:
    t,n=await pdf(f"payPDF(INV('{oid}'))",'za1.pdf');ok(tag+' Zahlungsfreigabe mit Originalrechnung im Anhang',n>=2 and 'im Anhang' in t and t.count('Zahlteil')>=2,n);ok(tag+' Original ohne Zahlteil (eigener Zahlteil in der Freigabe)','Zahlteil entfernt' in t and 'Nicht diesen Betrag' not in t)
  nid=await pg.evaluate("(D.invoices.find(i=>i.status==='frei'&&!invFile(i))||{}).id")
  if nid:
    t,n=await pdf(f"payPDF(INV('{nid}'))",'za2.pdf');ok(tag+' ohne Original: «folgt separat»','folgt separat' in t,n)
  t,n=await pdf("payPDFAll(PIx().filter(i=>i.status==='frei'))",'za3.pdf');ok(tag+' Sammel-PDF mit Anhang und Vermerk',n>=2 and 'Originalrechnung im Anhang' in t,n);ok(tag+' Sammel-PDF lässt keine Rechnung weg',all(x in t for x in await pg.evaluate("PIx().filter(i=>i.status==='frei').map(i=>i.no)")))
  # SG1: after approval the next invoice to check is one tap away
  nx=await pg.evaluate("(()=>{const i=PIx().find(i=>i.status==='frei');if(!i)return null;S.drawer=i.id;renderOverlay();return !!document.querySelector('#overlay .nextinv [data-act=open-inv]')})()")
  ok(tag+' SG1: «Nächste Rechnung» nach der Freigabe',nx is None or nx==(await pg.evaluate("PIx().some(i=>i.status==='pruefen')")))
  await act(pg,'close')
  # B38: Mahnstufe column shows sent and due apart
  rc=await pg.evaluate("allInv().filter(x=>x.kind==='fee'&&(x.remSent||x.remDue)).map(x=>x.rem)")
  ok(tag+' B38: Mahnstufe «gesendet» und «fällig» getrennt',rc and all(('gesendet' in r) or ('fällig' in r) for r in rc),rc[:3])
  # B39: an overdue fee before the setting can be reminded now
  e=await pg.evaluate("(()=>{for(const p of D.projects){const f=(D.fees||[]).find(f=>f.pid===p.id&&remEarly(f));if(f){D.pid=p.id;S.rtab='deb';go('rechnungen');S.fdrawer=f.id;render();return f.id;}}return null})()")
  if e:
    t=await pg.inner_text('#overlay');ok(tag+' B39: «Jetzt schon mahnen» und «laut Einstellung ab»','Jetzt schon mahnen' in t and 'laut Einstellung ab' in t)
    await pg.screenshot(path=f'{SHOT}/{tag}-b39.png');await act(pg,'close')
  else: ok(tag+' B39: Beispiel mit überfälligem Honorar vor der Mahnfrist',False)
  # N2, N3, N7: reminder sent wording, missing client email, number in the text, PDF not in the email
  r=await pg.evaluate("""(()=>{const f=(D.fees||[]).find(f=>(f.rem||[]).length&&!f.paid);return f?feeState(f).t:''})()""")
  ok(tag+' N2: Status «1. Mahnung gesendet»',('gesendet' in r) or r=='',r)
  fid2=await pg.evaluate("""(()=>{for(const p of D.projects){if(realMail(p.cemail))continue;const f=(D.fees||[]).find(f=>f.pid===p.id&&remLevel(f));if(f){D.pid=p.id;closeAll();openForm('remind',f.id);return f.id;}}return null})()""")
  if fid2:
    t=await pg.inner_text('#overlay');ok(tag+' N3: Hinweis E-Mail fehlt mit Feld','E-Mail der Bauherrschaft fehlt' in t and await pg.locator('#fRMail').count()==1)
    ok(tag+' N7: Mahntext nennt Rechnungsnummer',await pg.evaluate(f"FE('{fid2}').no") in t)
    await pg.fill('#fRMail','keller@test');await act(pg,'rem-setmail');ok(tag+' N3: ungültige Adresse abgelehnt','nicht gültig' in await pg.inner_text('#overlay'))
    await pg.fill('#fRMail','herr.keller@beispiel.invalid');await act(pg,'rem-setmail');t=await pg.inner_text('#overlay')
    ok(tag+' N3: nach Ergänzen «Als Mail öffnen» und Hinweis zum PDF','Als Mail öffnen' in t and 'das PDF in der Mail anhängen' in t)
    await pg.screenshot(path=f'{SHOT}/{tag}-n3.png');await act(pg,'close')
  else: ok(tag+' N3: Beispiel ohne E-Mail der Bauherrschaft',False)
  # N4: approval window shows firm, number and payout
  aid=await pg.evaluate("(()=>{const i=D.invoices.find(i=>i.status==='pruefen'&&live(i)&&(moneyWarn(i).length||hintsOf(i).length)&&!checksFor(i).some(c=>c.s==='crit'));if(!i)return null;D.pid=W(i.w).pid;closeAll();S.drawer=i.id;openForm('appr',i.id);return i.id})()")
  if aid:
    ws=await pg.evaluate(f"[moneyWarn(INV('{aid}')).map(c=>c.why||''),[...document.querySelectorAll('#overlay .pk[data-for=fWhy]')].map(b=>b.textContent.trim())]")
    want={'Mit Firma geklärt'}|({'Rapporte geprüft'} if 'rapporte' in ws[0] else set())|({'Betrag geprüft'} if 'betrag' in ws[0] else set())
    ok(tag+' Gründe passend zur Warnung',set(ws[1])==want,ws)
    t=await pg.inner_text('#overlay');ok(tag+' N4: Freigabefenster mit Firma, Rechnung und Auszahlung',await pg.evaluate(f"K(W(INV('{aid}').w).k).name") in t and await pg.evaluate(f"INV('{aid}').no") in t and 'Auszahlung' in t)
    await pg.screenshot(path=f'{SHOT}/{tag}-n4.png');await act(pg,'close')
  # N8: mail window
  await pg.evaluate("D.pid='p1';closeAll();go('budget')");await pg.wait_for_timeout(300);await act(pg,'cost-send');await pg.wait_for_timeout(300)
  t=await pg.inner_text('#overlay');ok(tag+' N8: «Mail vorbereiten», kein «Server»','Mail vorbereiten' in t and 'Server' not in t and 'Später kann arkitecton die Mail selbst senden' in t)
  await pg.screenshot(path=f'{SHOT}/{tag}-n8.png');await pg.evaluate("closeAll();render()")
  # N10: overdue fee in the Home list and tile
  await pg.evaluate("go('buero')");await pg.wait_for_timeout(400)
  ov=await pg.evaluate("allInv().filter(x=>x.kind==='fee'&&x.early).map(x=>x.lab)")
  ok(tag+' N10: überfälliges Honorar in der Liste als «Überfällig»',ov and all(l=='Überfällig' for l in ov),ov)
  tt=await pg.inner_text('[data-k="sum-fee"]');ok(tag+' N10: Kachel nennt «überfällig» oder fällige Mahnung','überfällig' in tt or 'Mahnung' in tt,tt.replace(chr(10),' | '))
  await pg.screenshot(path=f'{SHOT}/{tag}-n10.png')
  # one menu: every action of the desktop «···» is also in the phone sheet (cause of the «···» error on Budget)
  miss=await pg.evaluate("""['rechnungen','handwerker','budget'].flatMap(k=>{const ph=(sheetDef(k).groups||[]).flatMap(g=>g[1]).map(x=>x.act||('imp:'+x.imp));return popItems('nav',k).map(x=>x.act?x.act:'imp:'+x.imp).filter(a=>!['form'].includes(a)&&!ph.includes(a)).map(a=>k+':'+a);})""")
  ok(tag+' «···» Handy enthält alle Aktionen vom Computer',not miss,miss)
  if tag=='d':
    # Bauabrechnung: actual state of the retention, no claim about a warranty bond
    async with pg.expect_download(timeout=30000) as d: await pg.evaluate("D.pid='p1';render();finalPDF()")
    fp=os.path.join(tempfile.gettempdir(),'ba.pdf');await (await d.value).save_as(fp);bt=subprocess.run(['pdftotext',fp,'-'],capture_output=True,text=True).stdout
    exp=await pg.evaluate("retStatus('p1').map(x=>x.rel?'freigegeben mit der Schlussrechnung vom '+fdate(x.relDate):'einbehalten')")
    ok(tag+' Bauabrechnung: Rückbehalt nach tatsächlichem Stand, ohne «Garantieschein»','Garantieschein' not in bt and all(e in bt.replace(chr(10),' ') for e in exp) and len(exp)>0,exp)
    # old contract with the cash discount deducted: listed on opening, changed only after yes
    await pg.evaluate("""(()=>{const q=QUOTES().find(q=>q.firms.some(f=>+f.skonto&&qGot(f)));const f=q.firms.find(f=>+f.skonto&&qGot(f));const c=qCalc(f);
      D.contracts.push({id:'wsko',pid:q.pid,k:f.k,bkp:q.bkp,sum:c.totSk!=null?c.totSk:c.tot,ret:5,quote:q.id,no:'9'});q.award=f.id;q.w='wsko';delete D.mig.wvsko;saveData();})()""")
    await pg.reload();await pg.wait_for_timeout(2500)
    ok(tag+' Skonto-Werkverträge: Liste beim Öffnen',await pg.evaluate("S.form&&S.form.f")=='wvsko')
    await pg.screenshot(path=f'{SHOT}/{tag}-wvsko.png')
    s0=await pg.evaluate("W('wsko').sum")
    await pg.evaluate("closeAll()");await pg.reload();await pg.wait_for_timeout(2500)
    ok(tag+' × fragt beim nächsten Öffnen wieder, nichts geändert',await pg.evaluate("S.form&&S.form.f")=='wvsko' and await pg.evaluate("W('wsko').sum")==s0)
    await pg.evaluate("submitForm()");await pg.wait_for_timeout(400)
    ok(tag+' nach Ja: Werkpreis ohne Skonto',await pg.evaluate("(()=>{const w=W('wsko'),q=QT(w.quote),f=q.firms.find(x=>x.k===w.k);return w.sum===qCalc(f).totWV&&w.sum>"+str(s0)+"})()"))
  ok(tag+' keine Fehler',not errs,errs[:2])
  await ctx.close()
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for w,h,tag in [(390,844,'m'),(320,640,'s'),(1440,900,'d')]:await run(b,w,h,tag)
    await b.close()
  for r in R:print(r)
  sys.exit(1 if any(r.startswith('FAIL') for r in R) else 0)
asyncio.run(main())
