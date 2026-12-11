"""Feste Regel (Rox 09.12.2026): Mailfelder nie mit einer Adresse vorausfüllen, auch nicht aus Projekt- oder Firmendaten.
Öffnet jedes Mailfenster und schlägt fehl, wenn im Adressfeld beim Öffnen etwas steht. Wo arkitecton die Mail direkt im
Mailprogramm oder in Gmail öffnet (Rückfrage, Mahnung, Ausschreibung), darf der Empfänger dort ebenfalls nicht vorausgefüllt sein."""
import asyncio
from playwright.async_api import async_playwright
from common import ok,done,start,launch
RESULTS=[]
async def main():
  async with async_playwright() as p:
    b=await launch(p)
    for mobile,w,tag in ((False,1440,'Desktop'),(True,320,'320 px')):
      ctx,pg,errs=await start(b,mobile=mobile,width=w,room='mf'+str(w))
      # the example data do hold addresses: the test is only meaningful if they exist and still do not show up
      ok(tag+': Beispieldaten: Firmen haben Adressen, die Beispieladresse der Bauherrschaft ist entfernt',await pg.evaluate("D.contractors.some(k=>k.email)&&!D.projects.some(p=>p.cemail==='familie.graf@beispiel.invalid')"))
      # existing data from before: the example address set by the old migration is removed on the next start
      await pg.evaluate("D.projects[0].cemail='familie.graf@beispiel.invalid';delete D.mig.cmail2;saveData()");await pg.reload();await pg.wait_for_timeout(1500)
      ok(tag+': bestehende Daten: Beispieladresse der Bauherrschaft per Migration entfernt',await pg.evaluate("D.projects[0].cemail===''"))
      await pg.evaluate("window.open=(u)=>{window.__op=(window.__op||[]).concat([String(u)]);return null}")
      # real-looking addresses everywhere, so a prefill could not hide behind the filter for example addresses
      await pg.evaluate("D.projects.forEach(p=>p.cemail='bauherr@test-mail.ch');D.contractors.forEach(k=>k.email='firma@test-mail.ch');(D.office.team||[]).forEach(m=>m.email='kollege@test-mail.ch');(D.tenders||[]).forEach(t=>t.mail='vergabe@test-mail.ch');saveData()")
      async def sheet(name,js):
        await pg.evaluate("closeAll();S.mail=null;render()");await pg.wait_for_timeout(150)
        await pg.evaluate(js);await pg.wait_for_timeout(350)
        n=await pg.locator('#mTo').count();v=await pg.input_value('#mTo') if n else None
        good=n==1 and v==''
        ok(f'{tag}: {name}: Adressfeld leer',good,f'Feld {"fehlt" if not n else repr(v)}')
        ok(f'{tag}: {name}: «Text kopieren» im Fenster',await pg.locator('#overlay [data-act=mail-copy]').count()==1)
        if tag=='Desktop':RESULTS.append((name,'leer' if good else f'NICHT leer: {v!r}'))
      q285="QUOTES().find(q=>q.bkp==='285')";q112="QUOTES().find(q=>q.bkp==='112')"
      await sheet('Offertanfrage an eine Firma',f"(()=>{{const q={q112};S.quote=q.id;mailOpen(mailReq(q,q.firms[0]))}})()")
      await sheet('Vergleich an die Bauherrschaft (alte Vergleiche)',f"(()=>{{const q={q112};S.quote=q.id;mailOpen(mailBH(q))}})()")
      # Vergabeantrag through the real path
      await pg.evaluate("closeAll();S.mail=null;D.pid='p1';S.quote=QUOTES().find(q=>q.bkp==='281').id;renderOverlay()");await pg.wait_for_timeout(300)
      await pg.click('#overlay .qfoot [data-act=q-va]');await pg.wait_for_timeout(300)
      await pg.locator('#overlay .pk[data-for=fVAF]').first.click();await pg.click('#overlay .pk[data-for=fVAW][data-v=best]')
      await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(400)
      v=await pg.input_value('#mTo');ok(f'{tag}: Vergabeantrag an die Bauherrschaft: Adressfeld leer',v=='',repr(v))
      if tag=='Desktop':
        RESULTS.append(('Vergabeantrag an die Bauherrschaft','leer' if v=='' else f'NICHT leer: {v!r}'))
        await pg.screenshot(path='/tmp/mailfeld-vergabeantrag.png')
      ok(tag+': Platzhalter nur «E-Mail-Adresse»',await pg.get_attribute('#mTo','placeholder')=='E-Mail-Adresse')
      # «Mail vorbereiten» with an empty field does nothing and marks nothing as sent
      await pg.click('#overlay [data-act=mail-go][data-v=app]');await pg.wait_for_timeout(200)
      ok(tag+': leeres Feld: Meldung, nichts vorbereitet',await pg.evaluate("!!S.mail&&!(QUOTES().find(q=>q.bkp==='281').prep||[]).length"))
      await sheet('Absage an eine Firma',f"(()=>{{const q={q285},f=q.firms.find(f=>f.id!==q.dec.fid);S.quote=q.id;mailOpen(mailAbs(q,f))}})()")
      # Werkvertrag through the real path
      await pg.evaluate(f"closeAll();S.mail=null;S.quote={q285}.id;openForm('q-award',{q285}.id)");await pg.wait_for_timeout(300)
      await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(600)
      v=await pg.input_value('#mTo') if await pg.locator('#mTo').count() else None
      ok(f'{tag}: Zusage und Werkvertrag an die Firma: Adressfeld leer',v=='',repr(v))
      if tag=='Desktop':RESULTS.append(('Zusage und Werkvertrag an die Firma','leer' if v=='' else f'NICHT leer: {v!r}'))
      # fester Knopfbereich (Rox 11.12.2026): Versand unten fest, die Meldung «Werkvertrag … erstellt» liegt nicht darauf
      await pg.wait_for_timeout(300)
      fk=await pg.evaluate("(()=>{const t=document.getElementById('toast'),f=document.querySelector('#overlay.on .msheet .ofoot');if(!f||!f.querySelector('#mTo'))return 'kein fester Knopfbereich';if(!t.classList.contains('on'))return 'ok';const r=t.getBoundingClientRect();return [...f.querySelectorAll('button,input')].some(e=>{const b=e.getBoundingClientRect();return b.width&&r.left<b.right-1&&b.left<r.right-1&&r.top<b.bottom-1&&b.top<r.bottom-1})?'Meldung verdeckt Knopf':'ok'})()")
      ok(f'{tag}: Werkvertrag-Mail: Versand im festen Knopfbereich, Meldung darüber',fk=='ok',fk)
      await sheet('Kostenstand an die Bauherrschaft',"(()=>{D.pid='p1';mailOpen(mailCost(P()))})()")
      await sheet('Einladung an eine Person im Team',"(()=>{const m=(D.office.team||[]).find(m=>m.email)||Object.assign({},D.office.team[0],{email:'kollege@test-mail.ch'});mailOpen(mailInvite(m))})()")
      # the one exception: an address typed a moment ago in the same flow (new colleague) is taken over
      await pg.evaluate("closeAll();S.mail=null;render();openForm('person')");await pg.wait_for_timeout(300)
      await pg.fill('#fMName','Lea Test');await pg.fill('#fMEmail','lea@test-buero.ch');await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(400)
      v=await pg.input_value('#mTo') if await pg.locator('#mTo').count() else None
      ok(tag+': Ausnahme: Einladung mit der eben eingetippten Adresse',v=='lea@test-buero.ch',repr(v))
      if tag=='Desktop':RESULTS.append(('Einladung an eine neue Person, Adresse eben eingetippt (Ausnahme)','übernommen' if v=='lea@test-buero.ch' else f'falsch: {v!r}'))
      # invitation again for the same person later: the address is now stored data, so the field stays empty
      await pg.evaluate("closeAll();S.mail=null;render();const m=D.office.team.find(m=>m.name==='Lea Test');openForm('person',m.id);S.form.w='invite';renderOverlay()");await pg.wait_for_timeout(300)
      await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(400)
      v=await pg.input_value('#mTo') if await pg.locator('#mTo').count() else None
      ok(tag+': Einladung später mit gespeicherter Adresse: Feld leer',v=='',repr(v))
      # typed addresses are not stored silently
      await pg.evaluate("closeAll();S.mail=null;D.projects.forEach(p=>p.cemail='');D.contractors.forEach(k=>k.email='');saveData();D.pid='p1';mailOpen(mailCost(P()))");await pg.wait_for_timeout(300)
      await pg.fill('#mTo','neu@test-mail.ch');await pg.click('#overlay [data-act=mail-go][data-v=google]');await pg.wait_for_timeout(300)
      q=await pg.evaluate("(()=>{const q=QUOTES().find(q=>q.bkp==='112');S.quote=q.id;mailOpen(mailReq(q,q.firms[0]));return q.id})()");await pg.wait_for_timeout(300)
      await pg.fill('#mTo','firma-neu@test-mail.ch');await pg.click('#overlay [data-act=mail-go][data-v=google]');await pg.wait_for_timeout(300)
      ok(tag+': eingetippte Adressen werden nicht bei Bauherrschaft oder Firma gespeichert',await pg.evaluate("!D.projects.some(p=>p.cemail)&&!D.contractors.some(k=>k.email)"))
      await pg.evaluate("closeAll();S.mail=null;render()")
      # copy instead of opening the mail program: counts as prepared only if the copy worked (Rox 09.12.2026)
      await ctx.grant_permissions(['clipboard-read','clipboard-write'])
      await pg.evaluate("closeAll();S.mail=null;D.pid='p1';P().costPrep=null;P().costSent=null;void(navigator.clipboard.writeText=()=>Promise.reject(new Error('x')));mailOpen(mailCost(P()))");await pg.wait_for_timeout(300)
      await pg.click('#overlay [data-act=mail-copy]');await pg.wait_for_timeout(300)
      ok(tag+': Kopieren scheitert: nichts vorbereitet',await pg.evaluate("!P().costPrep&&!!S.mail"))
      await pg.evaluate("void(navigator.clipboard.writeText=()=>Promise.resolve())");await pg.click('#overlay [data-act=mail-copy]');await pg.wait_for_timeout(300)
      ok(tag+': Text kopiert: als vorbereitet vermerkt, noch nicht gesendet',await pg.evaluate("!!P().costPrep&&!P().costSent&&!S.mail"))
      await pg.evaluate("closeAll();S.mail=null;render()")
      # Rückfrage zur Rechnung: Gmail and the mail program open without a recipient
      qid=await pg.evaluate("(()=>{const i=D.invoices.find(i=>i.status==='pruefen'&&live(i));if(!i)return null;D.pid=W(i.w).pid;go('rechnungen');S.drawer=i.id;S.queryOpen=1;render();renderOverlay();return i.id})()");await pg.wait_for_timeout(400)
      gm=await pg.locator('#overlay [data-act=gmail-query]').count()
      if gm:await pg.click('#overlay [data-act=gmail-query]');await pg.wait_for_timeout(200)
      url=await pg.evaluate("(window.__op||[]).filter(u=>u.includes('mail.google.com')).pop()||''")
      href=await pg.get_attribute('#overlay a[data-act=mail-query]','href') if await pg.locator('#overlay a[data-act=mail-query]').count() else 'mailto:?'
      good=gm==1 and '&to=' not in url and 'to=' not in url.split('?')[1].split('&')[1:2][0] if url else False
      good=gm==1 and url!='' and 'to=' not in url and href.startswith('mailto:?')
      ok(tag+': Rückfrage zur Rechnung: Gmail und Mailprogramm ohne Empfänger',good,[url[:80],href[:40]])
      if tag=='Desktop':RESULTS.append(('Rückfrage zur Rechnung (Gmail, Mailprogramm)','leer' if good else 'NICHT leer'))
      # Mahnung zur Honorarrechnung
      await pg.evaluate("closeAll();S.drawer=null;render()")
      f=await pg.evaluate("(()=>{for(const p of D.projects){const f=(D.fees||[]).find(f=>f.pid===p.id&&remLevel(f));if(f){D.pid=p.id;openForm('remind',f.id);return f.id}}return null})()");await pg.wait_for_timeout(300)
      h=await pg.get_attribute('#overlay [data-act=rem-mail]','data-href') if f else ''
      if f:
        ok(tag+': Mahnung: «Text kopieren» vorhanden, Bestätigung erst danach',await pg.locator('#overlay [data-act=rem-copy]').count()==1 and await pg.locator('#frmSave').is_hidden())
        await pg.click('#overlay [data-act=rem-copy]');await pg.wait_for_timeout(300)
        ok(tag+': Mahnung: nach dem Kopieren erscheint «Ich habe die Mahnung gesendet»',await pg.locator('#frmSave').is_visible())
      t=await pg.inner_text('#overlay') if f else ''
      good=bool(f) and (h or '').startswith('mailto:?') and '@' not in t
      ok(tag+': Mahnung: Mailprogramm ohne Empfänger, keine Adresse im Fenster',good,(h or '')[:40])
      if tag=='Desktop':RESULTS.append(('Mahnung zur Honorarrechnung','leer' if good else 'NICHT leer'))
      await pg.evaluate("closeAll();render()")
      # Ausschreibung: Einsicht ins Offertöffnungsprotokoll
      pm=await pg.evaluate("(()=>{const t=(D.tenders||[]).find(t=>t.mail)||(D.tenders||[])[0];return t?protMail(Object.assign({},t,{mail:t.mail||'vergabe@test-mail.ch'})):''})()")
      good=pm.startswith('mailto:?')
      ok(tag+': Ausschreibung, Offertöffnungsprotokoll: Mailprogramm ohne Empfänger',good,pm[:40])
      if tag=='Desktop':RESULTS.append(('Ausschreibung: Einsicht Offertöffnungsprotokoll','leer' if good else 'NICHT leer'))
      ok(tag+': keine Skriptfehler',not errs,errs)
    await b.close()
  print('\n'.join(f'LISTE {n}: {r}' for n,r in RESULTS))
  done()
asyncio.run(main())
