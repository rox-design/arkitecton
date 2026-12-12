"""Rückmeldungen aus dem Test mit dem Architekten (12.12.2026): Skonto auch in CHF, allgemeiner Abzug auch in %
(vom Betrag nach Rabatt und Skonto), Offertbetrag beim Hochladen nie still gewählt. Nur fiktive Zahlen, keine echte Offerte."""
import asyncio
from playwright.async_api import async_playwright
from common import ok,done,start,launch
def pdftext(path):
    from pypdf import PdfReader
    return " ".join(pg.extract_text() or "" for pg in PdfReader(path).pages)

async def main():
  async with async_playwright() as p:
    b=await launch(p)
    # ---------- 3: reading the offer amount ----------
    ctx,pg,errs=await start(b,mobile=False,width=1440,room='tf-lesen')
    G=lambda lines:pg.evaluate("l=>{const g=guessOffer(l);return {a:g.amount||null,c:(g.cands||[]).map(x=>x.amount),f:!!g.found.amount}}",lines)
    r=await G(["Abbruch Muster AG","Bahnhofstrasse 1","3360 Musterdorf","Offerte Nr. 2026-114","Total Kapitel 1 exkl. MWST 3'360.00","Total exkl. MWST 31'527.35","MWST 8.1 % 2'553.70","Total inkl. MWST 34'081.05"])
    ok('Lesen: Kapiteltotal und Postleitzahl zählen nicht, Total exkl. MWST wird genommen',r=={'a':31527.35,'c':[],'f':True},r)
    r=await G(["Total Baumeister exkl. MWST 3'360.00","Total Umgebung exkl. MWST 31'527.35"])
    ok('Lesen: zwei mögliche Beträge: keiner still gewählt, beide zum Antippen',r['a'] is None and sorted(r['c'])==[3360.0,31527.35] and not r['f'],r)
    for sep,name in ((' ','schmales Leerzeichen'),(' ','geschütztes Leerzeichen'),('’','typografischer Apostroph'),("'","Apostroph")):
      r=await G([f"Total exkl. MWST 31{sep}527.35"])
      ok(f'Lesen: Tausendertrennung mit {name}',r['a']==31527.35,r)
    r=await G(["3360 Musterdorf","Datum 12.12.2026","Total 31'527.35"])
    ok('Lesen: Postleitzahl, Jahr und Datum sind kein Betrag',r=={'a':31527.35,'c':[],'f':True},r)
    r=await G(["Position 1 3'360.00","Position 2 28'167.35"])
    ok('Lesen: ohne Totalzeile mehrere Beträge zum Antippen, keiner still',r['a'] is None and len(r['c'])==2,r)
    # the form shows the candidates, a tap fills the amount
    q=await pg.evaluate("QUOTES().find(q=>q.bkp==='281').id");fid=await pg.evaluate(f"QT('{q}').firms.find(f=>/Roth/.test(qFirmName(f))).id")
    await pg.evaluate(f"(()=>{{const g=guessOffer(['Total Baumeister exkl. MWST 3\\'360.00','Total Umgebung exkl. MWST 31\\'527.35']);S.qDraft=Object.assign({{fid:'{fid}',read:'Mehrere Beträge gefunden.',ok:false}},g);openForm('q-offer','{q}','{fid}')}})()")
    await pg.wait_for_timeout(300)
    ok('Formular: Feld leer, Kandidaten mit Bezeichnung zum Antippen',await pg.input_value('#fQA')=='' and await pg.locator('#overlay .pks[data-for=fQAc] .pk').count()==2 and 'Total Umgebung exkl. MWST' in await pg.inner_text('#overlay'))
    await pg.locator('#overlay .pks[data-for=fQAc] .pk',has_text="31'527.35").click();await pg.wait_for_timeout(200)
    ok('Formular: Antippen übernimmt den Betrag und rechnet',await pg.input_value('#fQA')=="31'527.35" and "31'527.35" in await pg.inner_text('#qCalc'))
    await pg.screenshot(path='/tmp/tf/kandidaten_d.png')
    await ctx.close()
    for mobile,w,tag in ((False,1440,'Desktop'),(True,320,'320 px')):
      ctx,pg,errs=await start(b,mobile=mobile,width=w,room='tf'+str(w))
      q=await pg.evaluate("QUOTES().find(q=>q.bkp==='281').id")
      before=await pg.evaluate(f"QT('{q}').firms.map(f=>[qFirmName(f),f.skonto,f.skontoFr||null,f.abzug,f.abzugPct||null,qGot(f)?qCalc(f).totSk:null])")
      ok(tag+': bestehende Offerten behalten ihre Werte (Skonto in %, Abzug in CHF)',before[0][1]==2 and before[0][2] is None and before[0][3]==650 and before[0][4] is None,before)
      fid=await pg.evaluate(f"QT('{q}').firms.find(f=>/Roth/.test(qFirmName(f))).id")
      await pg.evaluate(f"openForm('q-offer','{q}','{fid}')");await pg.wait_for_timeout(300)
      # 1: cash discount in CHF (Roth: in the example «nicht eingereicht», now the offer came in)
      await pg.click('#overlay [data-for=fQE][data-v=erhalten]');await pg.fill('#fQA',"40'000.00");await pg.fill('#fQRv','5')
      await pg.click('#overlay [data-for=fQSu][data-v=chf]');await pg.fill('#fQSv','500');await pg.dispatch_event('#fQSv','input')
      row=await pg.evaluate("(()=>{const a=document.getElementById('fQSv').getBoundingClientRect(),b=document.querySelector('.pks[data-for=fQSu]').getBoundingClientRect(),c=document.querySelector('.pks[data-for=fQRu]').getBoundingClientRect();return [Math.abs(a.top+a.height/2-(b.top+b.height/2))<4,b.left>=a.right-1,Math.abs(b.width-c.width)<1]})()")
      ok(tag+': Skonto: Feld und Umschalter %/CHF auf derselben Zeile, gleich breit wie beim Rabatt',row==[True,True,True],row)
      # 2: general deduction in %
      await pg.click('#overlay [data-for=fQAu][data-v=pct]');await pg.fill('#fQAb','1.5');await pg.dispatch_event('#fQAb','input');await pg.wait_for_timeout(150)
      row=await pg.evaluate("(()=>{const a=document.getElementById('fQAb').getBoundingClientRect(),b=document.querySelector('.pks[data-for=fQAu]').getBoundingClientRect();return [Math.abs(a.top+a.height/2-(b.top+b.height/2))<4,b.left>=a.right-1]})()")
      ok(tag+': allgemeiner Abzug: Feld und Umschalter %/CHF auf derselben Zeile',row==[True,True],row)
      calc=await pg.inner_text('#qCalc')
      # Werkvertrag ohne Skonto: 38000 - 562.50 = 37437.50, MWST 3032.45 -> 40469.95
      # 40000 - 5 % 2000 = 38000; Skonto CHF 500 -> 37500; Abzug 1.5 % of 37500 = 562.50 -> 36937.50; MWST 8.1 % 2991.95 -> 39929.45
      ok(tag+': Rechnung: Rabatt, Skonto CHF, Abzug 1.5 % vom Betrag nach Rabatt und Skonto, MWST',"Skonto CHF 500.00" in calc and "Allgemeiner Abzug 1.5 %" in calc and "562.50" in calc and "39'929.45" in calc,calc.replace('\n',' | '))
      if w==320:
        ov=await pg.evaluate("document.querySelector('#overlay .sheet,#overlay .dlg,#overlay [role=dialog]').scrollWidth<=document.querySelector('#overlay .sheet,#overlay .dlg,#overlay [role=dialog]').clientWidth+1")
        ok(tag+': nichts ragt seitlich hinaus',ov)
        await pg.locator('#fQSv').scroll_into_view_if_needed();await pg.screenshot(path='/tmp/tf/formular_320.png')
      else:
        await pg.locator('#fQSv').scroll_into_view_if_needed();await pg.screenshot(path='/tmp/tf/formular_d.png')
      await pg.fill('#fQSD','10');await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(400)
      f=await pg.evaluate(f"(()=>{{const f=QFIRM(QT('{q}'),'{fid}'),c=qCalc(f);return [f.skonto,f.skontoFr,f.abzug,f.abzugPct,c.sko,c.abz,c.totSk,c.totWV]}})()")
      ok(tag+': gespeichert: Skonto CHF 500, Abzug 1.5 %, Werkvertrag ohne Skonto',f==[0,500,0,1.5,500,562.5,39929.45,40469.95],f)
      # an offer with % again keeps working
      await pg.evaluate(f"S.qDraft=null;openForm('q-offer','{q}','{fid}')");await pg.wait_for_timeout(300)
      ok(tag+': beim Öffnen stehen CHF beim Skonto und % beim Abzug',await pg.evaluate("[document.querySelector('.pks[data-for=fQSu] .pk.on').dataset.v,document.querySelector('.pks[data-for=fQAu] .pk.on').dataset.v,document.getElementById('fQSv').value,document.getElementById('fQAb').value]")==['chf','pct','500.00','1.5'])
      await pg.evaluate("closeAll();render()")
      if w==1440:
        await pg.evaluate(f"QT('{q}').va={{fid:'{fid}',why:['best'],d:'2026-12-12'}};saveData()")
        async with pg.expect_download() as d: await pg.evaluate(f"quotePDF(QT('{q}'))")
        txt=pdftext(await (await d.value).path())
        ok('Vergabeantrag-PDF: Skonto in CHF (500.00 mit «CHF» darunter)',"500.00" in txt and "CHF" in txt)
        ok('Vergabeantrag-PDF: Abzug als «- 562.50» und «1.5 %»',"- 562.50" in txt and "1.5 %" in txt)
        await pg.evaluate(f"(()=>{{const x=QT('{q}');x.dec={{fid:'{fid}',d:'2026-12-12',src:'oral'}};x.award='{fid}';saveData()}})()")
        async with pg.expect_download() as d: await pg.evaluate(f"contractPDF(QT('{q}'))")
        txt=pdftext(await (await d.value).path()).replace('\n',' ')
        ok('Werkvertrag-PDF: Abzug 1.5 % vom Betrag nach Rabatt und Skonto, Skonto CHF als Zahlungsbedingung',"Allgemeiner Abzug 1.5 % vom Betrag nach Rabatt und Skonto" in txt and "CHF 500.00 Skonto bei Zahlung innert 10 Tagen" in txt,txt[:900])
      # 4: reason «Beste Erfüllung der Zuschlagskriterien / Verhandelt und bereinigt», on top, not preselected
      ZK='Beste Erfüllung der Zuschlagskriterien / Verhandelt und bereinigt'
      q2=await pg.evaluate("QUOTES().find(q=>q.bkp==='281'&&!q.va&&true)?.id||QUOTES().find(q=>q.bkp==='281').id")
      await pg.evaluate(f"QT('{q2}').va=null;saveData();S.quote='{q2}';openForm('q-va','{q2}')");await pg.wait_for_timeout(300)
      opts=await pg.evaluate("[...document.querySelectorAll('.pks[data-for=fVAW] .pk')].map(e=>[e.innerText.trim(),e.getAttribute('aria-pressed')||e.getAttribute('aria-checked')])")
      ok(tag+': Begründung: neues Stichwort zuoberst, ein Eintrag, nicht vorausgewählt, bisherige bleiben',opts[0][0]==ZK and opts[0][1]!='true' and [o[0] for o in opts][1:5]==['Bestes Angebot','Alles angeboten','Festpreis bis Bauvollendung','Gute Erfahrungen'] and sum(1 for o in opts if 'Zuschlagskriterien' in o[0])==1,opts)
      await pg.locator('#overlay .pks[data-for=fVAF] .pk').first.click();await pg.locator('#overlay .pks[data-for=fVAW] .pk').first.click()
      if w==320:
        await pg.screenshot(path='/tmp/tf/begruendung_320.png')
      await pg.click('#frmSave');await pg.wait_for_timeout(500)
      ok(tag+': gespeichert als eigenes Stichwort',await pg.evaluate(f"JSON.stringify(QT('{q2}').va.why)")=='["zk"]')
      if w==1440:
        async with pg.expect_download() as d: await pg.evaluate(f"quotePDF(QT('{q2}'))")
        import shutil;shutil.copy(await (await d.value).path(),'/tmp/tf/va_zk.pdf')
        txt=' '.join(pdftext('/tmp/tf/va_zk.pdf').split())
        ok('Vergabeantrag-PDF: Begründung vollständig, nicht abgeschnitten','Beste Erfüllung der Zuschlagskriterien /' in txt and 'Verhandelt und bereinigt' in txt and '…' not in txt.split('Begründung')[-1][:120],txt[txt.find('Begründung'):txt.find('Begründung')+160])
      await pg.evaluate(f"(()=>{{const x=QT('{q2}');x.vaSent='2026-12-12';(x.log=x.log||[]).push({{k:'va',d:'2026-12-12'}});closeAll();S.quote='{q2}';renderOverlay()}})()");await pg.wait_for_timeout(300);await pg.evaluate("document.querySelectorAll('#overlay details.qlog').forEach(d=>d.open=true)")
      ok(tag+': Verlauf und Antrag zeigen das Stichwort',(await pg.inner_text('#overlay')).count('Begründung: '+ZK)>=2)
      ok(tag+': keine Skriptfehler',not errs,errs)
      await ctx.close()
    await b.close()
  done()
import os;os.makedirs('/tmp/tf',exist_ok=True)
asyncio.run(main())
