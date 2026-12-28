"""Review Rox 21.12.2026 (Branch offerten-lesen): Offertdatum nie still, Skonto-Bedingung im Werkvertrag bearbeitbar,
Norm SIA 118 mit Korrigenda C1:2026, Hinweis Rückbehalt, «Offerte hochladen» in jeder Firmenzeile ohne Offerte,
Referenzzeile unter der Kette, Bezug für Regie und Rundung, nur «Im Mailprogramm öffnen», Meldungen schliessen beim nächsten Tippen.
Nur erfundene Zahlen und die fiktiven Beispieldaten."""
import asyncio,shutil
from playwright.async_api import async_playwright
from common import ok,done,start,launch
def pdftext(path):
    from pypdf import PdfReader
    return " ".join(pg.extract_text() or "" for pg in PdfReader(path).pages)
Q281="QUOTES().find(q=>q.bkp==='281')"
async def main():
  async with async_playwright() as p:
    b=await launch(p)
    for mobile,w,tag in ((False,1440,'Desktop'),(True,320,'320 px')):
      ctx,pg,errs=await start(b,mobile=mobile,width=w,room='rv'+str(w))
      await pg.evaluate(f"(()=>{{const q={Q281};D.pid=q.pid;S.quote=q.id;renderOverlay()}})()");await pg.wait_for_timeout(300)
      # 6: every firm without an offer has a visible upload button, also «nicht eingereicht» and «abgemeldet»
      r=await pg.evaluate(f"""(()=>{{const q={Q281};return q.firms.filter(f=>!(+f.amount>0)&&!(+f.totIn>0)).map(f=>!!document.querySelector('#overlay input[data-imp=qoffer][data-id="'+q.id+'|'+f.id+'"]'))}})()""")
      ok(tag+': jede Firma ohne Offerte hat «Offerte hochladen» in der Zeile',len(r)>0 and all(r),r)
      # 1 + 7: a manual offer without a date: the field stays empty with «bitte eintragen»
      fid=await pg.evaluate(f"(()=>{{const q={Q281},f=q.firms.find(f=>!(+f.amount>0)&&!(+f.totIn>0));S.qDraft=null;openForm('q-offer',q.id,f.id);return f.id}})()");await pg.wait_for_timeout(300)
      await pg.click('#overlay [data-act=pk][data-for=fQE][data-v=erhalten]')
      ok(tag+': Datum der Offerte leer, «bitte eintragen»',await pg.input_value('#fQD')=='' and await pg.locator('#overlay [data-mk=D]').is_visible())
      await pg.fill('#fQA',"10'000.00");await pg.fill('#fQKp','2');await pg.wait_for_timeout(150)
      await pg.click('#frmSave');await pg.wait_for_timeout(400)
      ok(tag+': gespeichert ohne Datum, kein heutiges Datum eingesetzt',await pg.evaluate(f"(()=>{{const f=QFIRM({Q281},'{fid}');return f.status==='erhalten'&&!f.date}})()"))
      # 10: the message closes with the next tap
      await pg.evaluate("toast('Test Meldung',0,0,0)");await pg.wait_for_timeout(100)
      await pg.mouse.click(5,5);await pg.wait_for_timeout(150)
      ok(tag+': Meldung schliesst beim nächsten Tippen',not await pg.evaluate("document.getElementById('toast').classList.contains('on')"))
      # decision for this firm, then «Werkvertrag erstellen» is locked until the date is there
      await pg.evaluate(f"(()=>{{const q={Q281};q.dec={{fid:'{fid}',d:iso(TODAY),src:'mail'}};q.award=null;closeAll();S.quote=q.id;openForm('q-award',q.id)}})()");await pg.wait_for_timeout(300)
      t=await pg.inner_text('#overlay')
      ok(tag+': Werkvertrag gesperrt: «Zuerst das Datum der Offerte eintragen»',await pg.locator('#frmSave').is_disabled() and 'Zuerst das Datum der Offerte eintragen' in t,t[-200:])
      ok(tag+': Rückbehalt mit Hinweis SIA 118',"SIA 118: 10 % bis CHF 500'000, darüber 5 %." in t)
      ok(tag+': Skonto-Bedingung vorausgefüllt aus der Offerte',(await pg.input_value('#fWVK')).startswith('2 % Skonto bei Zahlung innert'))
      await pg.click('#overlay [data-act=q-offer]');await pg.wait_for_timeout(300)
      await pg.fill('#fQD','2026-12-01');await pg.click('#frmSave');await pg.wait_for_timeout(400)
      await pg.evaluate(f"(()=>{{const q={Q281};closeAll();S.quote=q.id;openForm('q-award',q.id)}})()");await pg.wait_for_timeout(300)
      ok(tag+': mit Datum ist «Werkvertrag erstellen» frei',await pg.locator('#frmSave').is_enabled())
      # 3: the contract takes exactly the cash discount term the office wrote
      await pg.fill('#fWVK','2 % Skonto auf alle Zahlungen')
      await pg.click('#frmSave');await pg.wait_for_timeout(700)
      ok(tag+': nur «Im Mailprogramm öffnen» im Mailfenster',await pg.locator('#overlay [data-act=mail-go]').count()==1 and 'Gmail' not in await pg.inner_text('#overlay'))
      if not mobile:
        async with pg.expect_download() as d: await pg.click('#overlay [data-act=mail-att]')
        path=await (await d.value).path();tx=" ".join(pdftext(path).split())
        ok('Werkvertrag-PDF: Skonto-Bedingung genau wie eingetragen','Zahlungsbedingung: 2 % Skonto auf alle Zahlungen. Der Skonto ist in der Werkvertragssumme nicht abgezogen.' in tx,tx[:0])
        ok('Werkvertrag-PDF: Offertdatum aus der Offerte, nicht heute','gemäss Offerte vom 01.12.2026' in tx)
        ok('Werkvertrag-PDF: Norm SIA 118 (2013) inkl. Korrigenda SIA 118-C1:2026','Norm SIA 118 (2013) inkl. Korrigenda SIA 118-C1:2026' in tx and 'Rügefrist von zwei Jahren' not in tx)
      # 8: the award proposal names the amount Regie und Rundung refer to
      await pg.evaluate("closeAll();S.mail=null")
      q=await pg.evaluate("(()=>{const q=QUOTES().find(q=>!q.award&&!q.dec&&qRanked(q).filter(x=>x.tot!=null).length>1);D.pid=q.pid;S.quote=q.id;openForm('q-va',q.id);return q.id})()");await pg.wait_for_timeout(300)
      await pg.locator('#overlay .pk[data-for=fVAF]').first.click();await pg.wait_for_timeout(150)
      t=await pg.inner_text('#vaRegie')
      ok(tag+': Vergabeantrag: Bezug «Total inkl. MWST nach Skonto» mit Betrag, kein «Netto»',t.startswith('Beantragte Offerte: CHF ') and 'inkl. MWST nach Skonto' in t and 'Netto' not in await pg.inner_text('#overlay'),t)
      ok(tag+': keine Skriptfehler',not errs,errs)
      await ctx.close()
    # 7: reference line after reading an offer with the cash discount only in the payment terms (invented numbers)
    ctx,pg,errs=await start(b,mobile=False,width=1440,room='rvref')
    await pg.evaluate(f"""(()=>{{const q={Q281},f=q.firms.find(f=>!(+f.amount>0)&&!(+f.totIn>0));S.qDraft=Object.assign({{fid:f.id,read:'Offerte.pdf'}},{{amount:10000,netto:10000,netEx:10000,mwB:810,totIn:10810,mwst:8.1,skonto:2,skoInTot:0,found:{{amount:1,netEx:1,totIn:1}}}});openForm('q-offer',q.id,f.id)}})()""");await pg.wait_for_timeout(300)
    t=await pg.inner_text('#overlay .chref')
    ok('Referenzzeile: «laut Offerte: Total inkl. MWST 10’810.00 (ohne Skonto)»',t.replace('’',"'")=="laut Offerte: Total inkl. MWST 10'810.00 (ohne Skonto)",t)
    ch=[await pg.input_value(x) for x in ('#fQKc','#fQNx','#fQMb','#fQTi')]
    ok('Kette: Skonto vor der MWST, MWST nach Skonto',ch==["200.00","9'800.00","793.80","10'593.80"],ch)
    ok('keine Skriptfehler (Referenz)',not errs,errs)
    await b.close()
  done()
asyncio.run(main())
