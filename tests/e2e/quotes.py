"""Offertvergleich (Entwurf «erfassung»): Berechnung, Empfehlung, PDF an die Bauherrschaft, Zuspruch mit Werkvertrag, Firmen informieren, schmale Bildschirme."""
import asyncio
from playwright.async_api import async_playwright
from common import ok,done,start,URL
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    ctx,pg,errs=await start(b,width=1440)
    # without the draft: nothing of the comparison shows up
    ok('Ohne Entwurf keine Offerten-Punkte',await pg.evaluate("go('uebersicht'),!document.querySelector('[data-act=q-open]')"))
    await pg.goto(URL+'?raum=e2e&entwurf=erfassung#uebersicht');await pg.wait_for_timeout(1500)
    ok('Beispieldaten haben zwei Offertvergleiche',await pg.evaluate("QUOTES().map(q=>q.bkp+':'+q.firms.length).join()")=='421:3,112:2')
    # calculation as in the office's Excel: discount, then cash discount on the rest, VAT 8.1 %, each to 5 Rappen
    c=await pg.evaluate("qCalc({amount:33850,rabatt:2,skonto:2})")
    ok('Rabatt, Skonto, MWST auf 5 Rappen',c['rab']==677 and c['sko']==663.45 and c['mw']==2633.25 and c['tot']==35142.8,c)
    ok('Offerten-Punkt steht sichtbar im nächsten Schritt',await pg.locator('#main [data-act=q-open]').count()>0)
    q=await pg.evaluate("QUOTES().find(q=>q.bkp==='421').id")
    await pg.evaluate(f"S.quote='{q}';renderOverlay()");await pg.wait_for_timeout(300)
    ok('Vergleich nach Betrag sortiert, günstigste zuerst',await pg.evaluate(f"(()=>{{const r=qRanked(QT('{q}')).filter(qGot).map(f=>qCalc(f).tot);return r.every((v,i)=>!i||r[i-1]<=v)}})()"))
    await pg.click('#overlay [data-act=q-rec] >> nth=0');await pg.wait_for_timeout(300)
    ok('Empfehlung gesetzt',await pg.evaluate(f"qState(QT('{q}')).k")=='send')
    async with pg.expect_download() as d: await pg.click('#overlay [data-act=q-send]')
    ok('PDF für die Bauherrschaft',(await d.value).suggested_filename.endswith('.pdf'))
    ok('An Bauherrschaft gesendet vermerkt',await pg.evaluate(f"!!QT('{q}').sentBH"))
    await pg.click('#overlay [data-act=q-award]');await pg.wait_for_timeout(300)
    await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(500)
    r=await pg.evaluate(f"(()=>{{const x=QT('{q}'),w=W(x.w);return [w&&w.bkp,w&&w.k===QFIRM(x,x.award).k,w&&w.sum===qCalc(QFIRM(x,x.award)).tot,qState(x).k]}})()")
    ok('Zuspruch legt den Werkvertrag mit dem Nettobetrag an',r[:3]==['421',True,True],r)
    ok('Danach: Firmen informieren',r[3]=='inform',r)
    await pg.click('#overlay [data-act=q-inform]');await pg.wait_for_timeout(300)
    n=await pg.locator('#overlay [data-act=q-mail]').count()
    for i in range(n): await pg.locator('#overlay [data-act=q-mail]').first.click();await pg.wait_for_timeout(200)
    ok('Alle Firmen informiert, Vergleich erledigt',await pg.evaluate(f"qState(QT('{q}')).k")=='done')
    ok('Absage enthält keine Preise',await pg.evaluate(f"(()=>{{const x=QT('{q}'),f=x.firms.find(f=>f.id!==x.award);let u='';const o=openMail;openMail=(a,s,t)=>{{u=s+t}};qMailFirm(x,f);openMail=o;return !/CHF|\\d'\\d{{3}}/.test(u)}})()"))
    ok('Keine Skriptfehler (Desktop)',not errs,errs)
    await ctx.close()
    for w in (390,320):
      ctx,pg,errs=await start(b,mobile=True,width=w)
      await pg.goto(URL+'?raum=e2e&entwurf=erfassung#uebersicht');await pg.wait_for_timeout(1500)
      for js,name in (("S.quote=QUOTES()[0].id;renderOverlay()",'Vergleich'),("(()=>{const q=QUOTES()[0];S.quote=q.id;openForm('q-offer',q.id,q.firms[0].id)})()",'Offerte'),("openForm('e-wkv')",'Werkvertrag'),("openForm('project')",'Neues Projekt')):
        await pg.evaluate("closeAll()");await pg.evaluate(js);await pg.wait_for_timeout(300)
        ok(f'{w}px: {name} ohne seitliches Überlaufen',await pg.evaluate("![...document.querySelectorAll('#overlay *')].some(e=>e.getBoundingClientRect().right>innerWidth+1)"))
      ok(f'{w}px: keine Skriptfehler',not errs,errs)
      await ctx.close()
    await b.close()
  done()
asyncio.run(main())
