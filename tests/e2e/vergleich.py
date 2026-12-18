"""Offertvergleich netto nach Skonto (Entscheid Rox 09.12.2026): Reihenfolge Rabatt, Skonto, allgemeiner Abzug, MWST;
Rabatt in % oder Fr.; Abweichung zur günstigsten und zum KV; Datum, Kontaktperson, Bemerkung; nicht eingereicht, abgemeldet;
Hinweis bei geänderter Rangfolge; Werkvertrag ohne Skonto. Nur fiktive Zahlen."""
import asyncio
from playwright.async_api import async_playwright
from common import ok,done,start,launch
async def main():
  async with async_playwright() as p:
    b=await launch(p)
    for mobile,w,tag in ((False,1440,'Desktop'),(True,320,'320 px')):
      ctx,pg,errs=await start(b,mobile=mobile,width=w,room='vgl'+str(w))
      q285=await pg.evaluate("QUOTES().find(q=>q.bkp==='285').id");q112=await pg.evaluate("QUOTES().find(q=>q.bkp==='112').id")
      ov=lambda:pg.inner_text('#overlay')
      # changed ranking is shown, never silent
      await pg.evaluate(f"D.pid='p1';S.quote='{q285}';renderOverlay()");await pg.wait_for_timeout(300)
      t=await ov()
      ok(tag+': Hinweis «Rangfolge neu berechnet (mit Skonto)» mit der bisherigen Reihenfolge','Rangfolge neu berechnet (mit Skonto)' in t and 'Bisher, ohne Skonto: 1. Farbwerk Steiner GmbH' in t)
      ok(tag+': Spalte heisst «Netto nach Skonto, inkl. MWST»','Netto nach Skonto, inkl. MWST' in t)
      ok(tag+': Entscheid und Empfehlung unverändert',await pg.evaluate(f"(()=>{{const q=QT('{q285}');return q.dec&&qFirmName(QFIRM(q,q.dec.fid))==='Malerei Bühler AG'}})()"))
      await pg.click('#overlay [data-act=q-rankok]');await pg.wait_for_timeout(300)
      ok(tag+': «Verstanden» blendet den Hinweis aus und steht im Verlauf','Rangfolge neu berechnet' not in (await pg.inner_text('#overlay .qlist')) and await pg.locator('#overlay .qrank').count()==0 and await pg.evaluate(f"QT('{q285}').log.some(e=>e.k==='rank')"))
      # BKP 112: two deviations, remarks, firms without offer
      await pg.evaluate(f"S.quote='{q112}';renderOverlay()");await pg.wait_for_timeout(300);t=await ov()
      ok(tag+': Abweichung zur günstigsten (kompletten) Offerte und zum KV',('günstigste Offerte' in t or 'günstigste komplette Offerte' in t) and 'zur günstigsten' in t and 'unter KV' in t)
      ok(tag+': Datum, Kontaktperson und Bemerkung','Offerte vom' in t and 'Sandra Keller' in t and 'nicht bereinigt' in t and 'nicht komplett' in t)
      ok(tag+': «nicht eingereicht» und «abgemeldet»','nicht eingereicht' in t and 'abgemeldet' in t)
      order=await pg.evaluate(f"qRanked(QT('{q112}')).map(x=>x.f.status==='erhalten'?(x.f.bem||'k'):x.f.status).join()")
      ok(tag+': Reihenfolge: Offerten, «nicht komplett» am Schluss, dann ohne Offerte',order=='k,nb,nk,nein,absage',order)
      ok(tag+': Rangnummer sichtbar',await pg.locator('#overlay .qc .qrk').first.is_visible() and (await pg.locator('#overlay .qc .qrk').first.inner_text()).strip()=='1')
      ok(tag+': kein seitliches Scrollen',await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
      # PDF of the comparison from the unchanged example data
      if not mobile:
        async with pg.expect_download(timeout=20000) as d: await pg.evaluate(f"quotePDF(QT('{q112}'))")
        dl=await d.value
        ok(tag+': ohne beantragte Firma als «Entwurf Vergabeantrag …»',dl.suggested_filename.startswith('Entwurf Vergabeantrag BKP 112'),dl.suggested_filename)
        pass
      # the offer form: discount in Fr., general deduction, remark, contact
      fid=await pg.evaluate(f"QT('{q112}').firms.find(f=>/Huber/.test(qFirmName(f))).id")
      await pg.evaluate(f"openForm('q-offer','{q112}','{fid}')");await pg.wait_for_timeout(300)
      await pg.fill('#fQA',"20'000.00");await pg.click('#overlay [data-for=fQRu][data-v=chf]');await pg.fill('#fQRv','1000');await pg.fill('#fQSv','2')
      bx=await pg.evaluate("(()=>{const a=document.getElementById('fQRv').getBoundingClientRect(),b=document.querySelector('.pks[data-for=fQRu]').getBoundingClientRect();return [Math.abs(a.top+a.height/2-(b.top+b.height/2))<4,b.left>=a.right]})()")
      ok(tag+': Rabatt: Feld und Umschalter auf derselben Zeile',bx==[True,True],bx)
      ok(tag+': kein «Fr.» mehr im Rabatt','Fr.' not in await pg.locator('#fQRv').evaluate("e=>e.closest('.f').innerText"))
      await pg.fill('#fQAb','500');await pg.dispatch_event('#fQAb','input');await pg.wait_for_timeout(150)
      calc=await pg.inner_text('#qCalc')
      # 20000 - 1000 = 19000; Skonto 2 % = 380; Abzug 500 -> 18120; MWST 8.1 % = 1467.70 -> 19587.70; ohne Skonto 18500 + 1498.50 = 19998.50
      ok(tag+': Rechnung im Formular: Rabatt CHF, Skonto, Abzug, MWST',"19'587.70" in calc and "19'998.50" in calc and 'Allgemeiner Abzug' in calc,calc.replace('\n',' | '))
      ok(tag+': Skonto ohne Tage: Hinweis, Speichern bleibt möglich',await pg.locator('#qSkoHint').is_visible() and 'Tage für das Skonto fehlen' in await pg.inner_text('#qSkoHint'))
      ok(tag+': Hinweis unter den Tagen: im Vergleich abgezogen, im Werkvertrag nicht','Im Vergleich abgezogen. Im Werkvertrag als Zahlungsbedingung, nicht abgezogen.' in await pg.inner_text('#overlay'))
      await pg.click('#overlay [data-for=fQB][data-v=nb]');await pg.fill('#fQC','Martin Huber')
      await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(300)
      f=await pg.evaluate(f"(()=>{{const f=QFIRM(QT('{q112}'),'{fid}');return [f.rabattFr,f.rabatt,f.abzug,f.bem,f.contact,qCalc(f).totSk,qCalc(f).totWV]}})()")
      ok(tag+': Offerte gespeichert mit Rabatt Fr., Abzug, Bemerkung, Kontakt',f==[1000,0,500,'nb','Martin Huber',19587.7,19998.5],f)
      # not submitted
      fid2=await pg.evaluate(f"QT('{q112}').firms.find(f=>/Brunner/.test(qFirmName(f))).id")
      await pg.evaluate(f"openForm('q-offer','{q112}','{fid2}')");await pg.wait_for_timeout(300)
      await pg.click('#overlay [data-for=fQE][data-v=nein]');await pg.wait_for_timeout(100)
      ok(tag+': «Nicht eingereicht» blendet die Beträge aus',await pg.locator('#fQA').is_hidden())
      await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(300)
      ok(tag+': Firma als «nicht eingereicht» vermerkt, nicht in der Rangfolge',await pg.evaluate(f"(()=>{{const q=QT('{q112}'),f=QFIRM(q,'{fid2}');return f.status==='nein'&&!qGot(f)&&qOut(f)}})()"))
      # the contract stays without cash discount (question 11)
      wv=await pg.evaluate(f"(()=>{{const q=QT('{q285}'),f=QFIRM(q,q.dec.fid),c=qCalc(f);return [c.totWV===c.tot,c.totSk<c.tot]}})()")
      ok(tag+': Werkvertrag ohne Skonto',wv==[True,True])
      await pg.evaluate(f"closeAll();S.quote='{q285}';openForm('q-award','{q285}')");await pg.wait_for_timeout(300)
      ok(tag+': Werkvertrag-Formular zeigt Werkpreis ohne Skonto',await pg.evaluate(f"document.querySelector('#overlay').textContent.includes(nf2.format(qCalc(QFIRM(QT('{q285}'),QT('{q285}').dec.fid)).totWV))"))
      await pg.evaluate("closeAll()")
      ok(tag+': keine Skriptfehler',not errs,errs)
    await b.close()
  done()
asyncio.run(main())
