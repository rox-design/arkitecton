"""Mailfenster (Rox 12.12.2026): kein Adressfeld mehr, nirgends. Zwei Wege: «Mit Gmail senden» und «Im Mailprogramm öffnen»,
beide öffnen eine neue Mail mit Betreff und Text, ohne Empfänger. Kopieren als kleines Symbol beim Text, «Teilen» gibt es nicht mehr.
Betreff und Text bleiben im Fenster bearbeitbar; die Bestätigung «Ich habe … gesendet» erscheint erst nach dem Öffnen oder Kopieren.
Gilt auch für Rückfrage, Mahnung und Ausschreibung (Feste Regel seit 09.12.2026: nie ein Empfänger vorausgefüllt)."""
import asyncio
from urllib.parse import urlparse,parse_qs
from playwright.async_api import async_playwright
from common import ok,done,start,launch
RESULTS=[]
SPY="""window.__op=[];window.open=(u)=>{window.__op.push(String(u));return null};
HTMLAnchorElement.prototype.click=function(){window.__op.push(this.href)}"""
def norecip(u):
  if u.startswith('mailto:'):return u.startswith('mailto:?') and 'subject=' in u and 'body=' in u
  q=parse_qs(urlparse(u).query);return 'mail.google.com' in u and 'to' not in q and 'su' in q and 'body' in q
async def main():
  async with async_playwright() as p:
    b=await launch(p)
    for mobile,w,tag in ((False,1440,'Desktop'),(True,320,'320 px')):
      ctx,pg,errs=await start(b,mobile=mobile,width=w,room='mf'+str(w))
      await ctx.grant_permissions(['clipboard-read','clipboard-write'])
      await pg.evaluate(SPY)
      # real-looking addresses everywhere, so a prefill could not hide behind the filter for example addresses
      await pg.evaluate("D.projects.forEach(p=>p.cemail='bauherr@test-mail.ch');D.contractors.forEach(k=>k.email='firma@test-mail.ch');(D.office.team||[]).forEach(m=>m.email='kollege@test-mail.ch');(D.tenders||[]).forEach(t=>t.mail='vergabe@test-mail.ch');saveData()")
      async def check(name):
        o='#overlay '
        noaddr=await pg.locator(o+'#mTo').count()==0 and await pg.locator(o+'input[type=email]').count()==0
        txt=await pg.inner_text('#overlay')
        links=await pg.locator(o+'[data-act=mail-go][data-v=google]').count()==1 and await pg.locator(o+'[data-act=mail-go][data-v=app]').count()==1
        names='Mit Gmail senden' in txt and 'Im Mailprogramm öffnen' in txt
        icon=await pg.locator(o+'.mcopy[data-act=mail-copy]').count()==1 and await pg.get_attribute(o+'.mcopy','aria-label')
        nogo='Teilen' not in txt and 'Text kopieren' not in txt and 'Mail vorbereiten' not in txt and 'E-Mail-Adresse' not in txt and '@' not in txt
        good=noaddr and links and names and bool(icon) and nogo
        ok(f'{tag}: {name}: kein Adressfeld, zwei Links, Kopier-Symbol, kein Teilen',good,[noaddr,links,names,icon,nogo])
        # subject and text stay editable
        await pg.click(o+'.mtext>summary');await pg.wait_for_timeout(100)
        ed=await pg.locator(o+'#mSub').is_editable() and await pg.locator(o+'#mBody').is_editable()
        ok(f'{tag}: {name}: Betreff und Text bearbeitbar',ed)
        # Rox 12.12.2026: no grey heading above «Betreff», labels one size, content one size, the copy icon does not cover a field
        st=await pg.evaluate('''(()=>{const o=document.getElementById('overlay'),cs=e=>e&&getComputedStyle(e).fontSize,sm=o.querySelector('.mtext>summary'),
          ls=[...o.querySelectorAll('.mtext .f label')].map(cs),r=e=>e.getBoundingClientRect(),c=r(o.querySelector('.mcopy')),i=r(o.querySelector('#mSub'));
          return [sm.getBoundingClientRect().height===0,new Set(ls).size===1&&ls.length===2,cs(o.querySelector('#mSub'))===cs(o.querySelector('#mBody')),c.bottom<=i.top+1]})()''')
        ok(f'{tag}: {name}: offen ohne graue Überschrift, gleiche Schriftgrössen, Symbol deckt kein Feld',all(st),st)
        # the copy icon has a tap target of at least 40 px
        bb=await pg.locator(o+'.mcopy').bounding_box();ok(f'{tag}: {name}: Kopier-Symbol mindestens 40 px',bb and bb['width']>=40 and bb['height']>=40,bb)
        if tag=='Desktop':RESULTS.append((name,'in Ordnung' if good and ed else 'FEHLER'))
      async def sheet(name,js):
        await pg.evaluate("closeAll();S.mail=null;render()");await pg.wait_for_timeout(150)
        await pg.evaluate(js);await pg.wait_for_timeout(350);await check(name)
      q285="QUOTES().find(q=>q.bkp==='285')";q112="QUOTES().find(q=>q.bkp==='112')"
      await sheet('Offertanfrage an eine Firma',f"(()=>{{const q={q112};S.quote=q.id;mailOpen(mailReq(q,q.firms[0]))}})()")
      # both links open without recipient, with the edited subject and text
      await pg.fill('#mSub','Betreff geändert');await pg.fill('#mBody','Text geändert')
      await pg.evaluate("window.__op=[]");await pg.click('#overlay [data-act=mail-go][data-v=google]');await pg.wait_for_timeout(300)
      u=await pg.evaluate("window.__op.pop()||''")
      ok(tag+': Gmail: neue Mail ohne Empfänger, mit geändertem Betreff und Text',norecip(u) and 'Betreff%20ge' in u and 'Text%20ge' in u,u[:120])
      ok(tag+': nach dem Öffnen: Fenster zu, Offertanfrage vorbereitet, noch nicht gesendet',await pg.evaluate(f"(()=>{{const q={q112};return !S.mail&&(q.prep||[]).some(p=>p.kind==='req'&&p.fid===q.firms[0].id)&&!q.firms[0].reqSent}})()"))
      await pg.evaluate(f"(()=>{{const q={q112};S.quote=q.id;mailOpen(mailReq(q,q.firms[1]||q.firms[0]))}})()");await pg.wait_for_timeout(300)
      await pg.evaluate("window.__op=[]");await pg.click('#overlay [data-act=mail-go][data-v=app]');await pg.wait_for_timeout(300)
      u=await pg.evaluate("window.__op.pop()||''")
      ok(tag+': Mailprogramm: mailto ohne Empfänger, mit Betreff und Text',norecip(u),u[:80])
      await sheet('Vergleich an die Bauherrschaft (alte Vergleiche)',f"(()=>{{const q={q112};S.quote=q.id;mailOpen(mailBH(q))}})()")
      # Vergabeantrag through the real path
      await pg.evaluate("closeAll();S.mail=null;D.pid='p1';S.quote=QUOTES().find(q=>q.bkp==='281').id;renderOverlay()");await pg.wait_for_timeout(300)
      await pg.click('#overlay .qfoot [data-act=q-va]');await pg.wait_for_timeout(300)
      await pg.locator('#overlay .pk[data-for=fVAF]').first.click();await pg.click('#overlay .pk[data-for=fVAW][data-v=best]')
      await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(400)
      await check('Vergabeantrag an die Bauherrschaft')
      await sheet('Absage an eine Firma',f"(()=>{{const q={q285},f=q.firms.find(f=>f.id!==q.dec.fid);S.quote=q.id;mailOpen(mailAbs(q,f))}})()")
      await pg.evaluate(f"closeAll();S.mail=null;S.quote={q285}.id;openForm('q-award',{q285}.id)");await pg.wait_for_timeout(300)
      await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(600)
      await check('Zusage und Werkvertrag an die Firma')
      await sheet('Kostenstand an die Bauherrschaft',"(()=>{D.pid='p1';mailOpen(mailCost(P()))})()")
      await sheet('Einladung an eine Person im Team',"(()=>{const m=(D.office.team||[]).find(m=>m.email)||Object.assign({},D.office.team[0],{email:'kollege@test-mail.ch'});mailOpen(mailInvite(m))})()")
      # a new colleague: the address typed in the form is not put into the mail either (no address field anymore)
      await pg.evaluate("closeAll();S.mail=null;render();openForm('person')");await pg.wait_for_timeout(300)
      await pg.fill('#fMName','Lea Test');await pg.fill('#fMEmail','lea@test-buero.ch');await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(400)
      await check('Einladung an eine neue Person')
      await pg.evaluate("window.__op=[]");await pg.click('#overlay [data-act=mail-go][data-v=google]');await pg.wait_for_timeout(300)
      u=await pg.evaluate("window.__op.pop()||''");ok(tag+': Einladung: Gmail ohne Empfänger',norecip(u),u[:100])
      # copy instead of opening: counts as prepared only if the copy worked
      await pg.evaluate("closeAll();S.mail=null;D.pid='p1';P().costPrep=null;P().costSent=null;void(navigator.clipboard.writeText=()=>Promise.reject(new Error('x')));mailOpen(mailCost(P()))");await pg.wait_for_timeout(300)
      await pg.click('#overlay .mcopy');await pg.wait_for_timeout(300)
      ok(tag+': Kopieren scheitert: nichts vorbereitet',await pg.evaluate("!P().costPrep&&!!S.mail"))
      await pg.evaluate("window.__cp='';void(navigator.clipboard.writeText=t=>{window.__cp=t;return Promise.resolve()})");await pg.click('#overlay .mcopy');await pg.wait_for_timeout(300)
      ok(tag+': Symbol kopiert Betreff und Text, als vorbereitet vermerkt, noch nicht gesendet',await pg.evaluate("!!P().costPrep&&!P().costSent&&!S.mail&&window.__cp.includes('\\n\\n')"))
      await pg.evaluate("closeAll();S.mail=null;render()")
      # Rückfrage zur Rechnung
      await pg.evaluate("(()=>{const i=D.invoices.find(i=>i.status==='pruefen'&&live(i));D.pid=W(i.w).pid;go('rechnungen');S.drawer=i.id;S.queryOpen=1;render();renderOverlay()})()");await pg.wait_for_timeout(400)
      t=await pg.inner_text('#overlay')
      await pg.evaluate("window.__op=[]");await pg.click('#overlay [data-act=gmail-query]');await pg.wait_for_timeout(200);await pg.click('#overlay [data-act=mail-query]');await pg.wait_for_timeout(200)
      us=await pg.evaluate("window.__op")
      good=len(us)==2 and all(norecip(u) for u in us) and 'Teilen' not in t and await pg.locator('#overlay .mcopy[data-act=copy-query]').count()==1 and 'Im Mailprogramm öffnen' in t
      ok(tag+': Rückfrage zur Rechnung: Gmail und Mailprogramm ohne Empfänger, Kopier-Symbol, kein Teilen',good,[u[:60] for u in us])
      if tag=='Desktop':RESULTS.append(('Rückfrage zur Rechnung','in Ordnung' if good else 'FEHLER'))
      await pg.evaluate("closeAll();S.drawer=null;render()")
      # Mahnung zur Honorarrechnung
      f=await pg.evaluate("(()=>{for(const p of D.projects){const f=(D.fees||[]).find(f=>f.pid===p.id&&remLevel(f));if(f){D.pid=p.id;openForm('remind',f.id);return f.id}}return null})()");await pg.wait_for_timeout(300)
      ok(tag+': Mahnung vorhanden',bool(f))
      if f:
        t=await pg.inner_text('#overlay')
        ok(tag+': Mahnung: Kopier-Symbol, zwei Links, kein Teilen, keine Adresse, Bestätigung erst danach',await pg.locator('#overlay .mcopy[data-act=rem-copy]').count()==1 and 'Teilen' not in t and 'Mit Gmail senden' in t and 'Im Mailprogramm öffnen' in t and '@' not in t and await pg.locator('#frmSave').is_hidden())
        await pg.evaluate("window.__op=[]");await pg.click('#overlay [data-act=rem-mail][data-v=app]');await pg.wait_for_timeout(300)
        u=await pg.evaluate("window.__op.pop()||''")
        ok(tag+': Mahnung: Mailprogramm ohne Empfänger, danach «Ich habe die Mahnung gesendet»',norecip(u) and await pg.locator('#frmSave').is_visible(),u[:60])
        if tag=='Desktop':RESULTS.append(('Mahnung zur Honorarrechnung','in Ordnung' if norecip(u) else 'FEHLER'))
      await pg.evaluate("closeAll();render()")
      pm=await pg.evaluate("(()=>{const t=(D.tenders||[])[0];return t?protMail(t):''})()")
      ok(tag+': Ausschreibung, Offertöffnungsprotokoll: Mailprogramm ohne Empfänger',norecip(pm),pm[:40])
      ok(tag+': keine Skriptfehler',not errs,errs)
    await b.close()
  print('\n'.join(f'LISTE {n}: {r}' for n,r in RESULTS))
  done()
asyncio.run(main())
