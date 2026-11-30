"""Offertvergleich (Entwurf «erfassung»): Berechnung, Empfehlung, PDF an die Bauherrschaft, Zuspruch mit Werkvertrag, Firmen informieren, schmale Bildschirme."""
import asyncio
from playwright.async_api import async_playwright
from common import ok,done,start,URL
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    ctx,pg,errs=await start(b,width=1440)
    # without the draft: nothing of the comparison shows up
    await pg.goto(URL+'?raum=e2e#uebersicht');await pg.wait_for_timeout(1500)
    ok('Beispieldaten haben zwei Offertvergleiche',await pg.evaluate("QUOTES().map(q=>q.bkp+':'+q.firms.length).join()")=='421:3,112:4')
    # calculation as in the office's Excel: discount, then cash discount on the rest, VAT 8.1 %, each to 5 Rappen
    c=await pg.evaluate("qCalc({amount:33850,rabatt:2,skonto:2})")
    ok('Rabatt, Skonto, MWST auf 5 Rappen',c['rab']==677 and c['sko']==663.45 and c['mw']==2633.25 and c['tot']==35142.8,c)
    ok('Offerten-Punkt steht sichtbar im nächsten Schritt',await pg.locator('#main [data-act=q-open]').count()>0)
    q=await pg.evaluate("QUOTES().find(q=>q.bkp==='421').id")
    await pg.evaluate(f"S.quote='{q}';renderOverlay()");await pg.wait_for_timeout(300)
    ok('Vergleich nach Betrag sortiert, günstigste zuerst',await pg.evaluate(f"(()=>{{const r=qRanked(QT('{q}')).filter(qGot).map(f=>qCalc(f).tot);return r.every((v,i)=>!i||r[i-1]<=v)}})()"))
    await pg.click('#overlay [data-act=q-rec] >> nth=0');await pg.wait_for_timeout(300)
    ok('Empfehlung gesetzt',await pg.evaluate(f"!!QT('{q}').rec"))
    await pg.evaluate("window.open=(u)=>{window.__op=(window.__op||[]).concat([u]);return null}")
    await pg.click('#overlay [data-act=q-send]');await pg.wait_for_timeout(300)
    ok('Mail wie eine Anmeldung: Mit Gmail senden, oder Adresse und Senden',await pg.locator('#overlay [data-act=mail-go]').count()==2 and await pg.locator('#overlay .mor').count()==1 and 'Offertvergleich' in await pg.input_value('#mSub'))
    async with pg.expect_download() as d: await pg.click('#overlay [data-act=mail-go][data-v=google]')
    ok('PDF für die Bauherrschaft',(await d.value).suggested_filename.endswith('.pdf'))
    ok('Gmail geöffnet, Wahl gemerkt, Versand vermerkt',await pg.evaluate(f"window.__op.some(u=>String(u).startsWith('https://mail.google.com/'))&&D.firm.mailMode==='google'&&!!QT('{q}').sentBH"))
    ok('Keine doppelten Knöpfe: Zusage nur bei den Firmen',await pg.locator('#overlay .qfoot [data-act=q-yes]').count()==0 and await pg.locator('#overlay .qacts [data-act=q-yes]').count()==3 and await pg.locator('#overlay .qacts [data-act=q-no]').count()==3,[await pg.locator('#overlay [data-act=q-yes]').count(),await pg.locator('#overlay .qacts [data-act=q-no]').count()])
    await pg.locator('#overlay .qacts [data-act=q-yes]').first.click();await pg.wait_for_timeout(300)
    await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(500)
    r=await pg.evaluate(f"(()=>{{const x=QT('{q}'),w=W(x.w);return [w&&w.bkp,w&&w.k===QFIRM(x,x.award).k,w&&w.sum===qCalc(QFIRM(x,x.award)).tot]}})()")
    ok('Zusage legt den Werkvertrag mit dem Total an',r==['421',True,True],r)
    ok('Danach öffnet sich gleich die Mail mit dem Werkvertrag',await pg.evaluate("S.mail&&S.mail.kind")=='wv')
    async with pg.expect_download() as d: await pg.click('#overlay [data-act=mail-go][data-v=google]')
    ok('Werkvertrag nach SIA 118 als PDF',(await d.value).suggested_filename.startswith('Werkvertrag'))
    ok('Werkvertrag gesendet vermerkt, Vergleich wieder offen',await pg.evaluate(f"!!QT('{q}').wsent&&S.quote==='{q}'"))
    for i in range(4):
      bt=pg.locator('#overlay .qacts [data-act=q-no]').first
      if await bt.count():
        await bt.click();await pg.wait_for_timeout(200);await pg.click('#overlay [data-act=mail-go][data-v=google]');await pg.wait_for_timeout(250)
    ok('Alle Absagen gesendet, Vergleich erledigt',await pg.evaluate(f"qState(QT('{q}')).k")=='done')
    ok('Absage enthält keine Preise',await pg.evaluate(f"(()=>{{const x=QT('{q}'),f=x.firms.find(f=>f.id!==x.award),m=mailAbs(x,f);return !/CHF|\\d'\\d{{3}}/.test(m.subject+m.body)}})()"))
    # ask firms through the search field: suggestions first, then typing, then a new firm
    await pg.evaluate("closeAll()");q2=await pg.evaluate("QUOTES().find(q=>q.bkp==='112').id")
    ok('Abbruch-Beispiel: 4 Firmen, 3 Offerten da',await pg.evaluate(f"(()=>{{const q=QT('{q2}');return q.firms.length===4&&q.firms.filter(qGot).length===3}})()"))
    await pg.evaluate(f"S.quote='{q2}';openForm('q-ask','{q2}')");await pg.wait_for_timeout(300)
    ok('Firmen anfragen: keine lange Liste, sondern ein Suchfeld',await pg.locator('#overlay .pk').count()==0 and await pg.locator('#fQK_q').count()==1)
    await pg.fill('#fQK_q','fenst');await pg.wait_for_timeout(150)
    ok('Tippen filtert die Firmen',await pg.locator('#overlay .cbo').first.inner_text()=='Fenster Frei AG')
    await pg.locator('#overlay .cbo').first.click()
    await pg.fill('#fQK_q','Spezialabbruch Test AG');await pg.wait_for_timeout(150)
    await pg.locator('#overlay .cbo.new').click()
    ok('Gewählte Firmen stehen als Marken über dem Feld',await pg.locator('#overlay .cbc').count()==2)
    await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(400)
    ok('Nach dem Anfragen öffnet sich gleich die Offertanfrage',await pg.evaluate("S.mail&&S.mail.kind")=='req')
    await pg.fill('#mTo','info@spezialabbruch.example');await pg.click('#overlay [data-act=mail-go][data-v=google]');await pg.wait_for_timeout(300)
    ok('Anfrage gesendet vermerkt, Adresse bei der Firma gemerkt',await pg.evaluate(f"(()=>{{const q=QT('{q2}'),f=q.firms.find(f=>f.reqSent===iso(TODAY));return !!f&&!!f.due&&D.contractors.some(k=>k.email==='info@spezialabbruch.example'||K(f.k).email)}})()"))
    ok('Beide angefragt, die neue Firma angelegt',await pg.evaluate(f"QT('{q2}').firms.length===6&&D.contractors.some(k=>k.name==='Spezialabbruch Test AG')"))
    ok('Keine Skriptfehler (Desktop)',not errs,errs)
    await ctx.close()
    for w in (390,320):
      ctx,pg,errs=await start(b,mobile=True,width=w)
      await pg.goto(URL+'?raum=e2e#uebersicht');await pg.wait_for_timeout(1500)
      for js,name in (("S.quote=QUOTES()[0].id;renderOverlay()",'Vergleich'),("(()=>{const q=QUOTES()[0];S.quote=q.id;openForm('q-offer',q.id,q.firms[0].id)})()",'Offerte'),("openForm('e-wkv')",'Werkvertrag'),("openForm('project')",'Neues Projekt')):
        await pg.evaluate("closeAll()");await pg.evaluate(js);await pg.wait_for_timeout(300)
        ok(f'{w}px: {name} ohne seitliches Überlaufen',await pg.evaluate("![...document.querySelectorAll('#overlay *')].some(e=>e.getBoundingClientRect().right>innerWidth+1)"))
      ok(f'{w}px: keine Skriptfehler',not errs,errs)
      await ctx.close()
    await b.close()
  done()
asyncio.run(main())
