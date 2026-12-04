"""General planning tender: partner offices per discipline, references per field with contact person, platform other than simap with paper copy and site visit, and the authority's Word form filled in by arkitecton."""
import asyncio,io,zipfile,re
from playwright.async_api import async_playwright
from common import ok,done,start
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    ctx,pg,errs=await start(b,mobile=False);await pg.wait_for_timeout(1500)
    ok('Beispiel: Generalplanung mit Partnerbüros und Word-Formular',await pg.evaluate("!!T('t9')&&(D.office.partners||[]).length>=4&&docsFor('tender','t9').some(isFormDoc)"))
    await pg.evaluate("closeAll();S.tid='t9';go('ausschreibungen')");await pg.wait_for_timeout(400)
    ok('Abschnitt Partnerbüros zeigt jeden Fachbereich',await pg.evaluate("document.querySelectorAll('[data-fk=part] .row').length")==4)
    ok('Eingabe über Konkurado, mit Uhrzeit, Papier und Begehung',await pg.evaluate("(()=>{const x=document.querySelector('[data-fk=src]').textContent;return /Konkurado/.test(x)&&/23:59/.test(x)&&/Auf Papier/.test(x)&&/Begehung/.test(x)})()"))
    ok('Nächster Schritt höchstens 3 Punkte',await pg.evaluate("document.querySelectorAll('#main .tnext .rows .row').length")<=3)
    # choose the missing partner
    await pg.click('[data-fk=part] .row >> nth=3');await pg.wait_for_timeout(300)
    await pg.select_option('#fTP295',await pg.evaluate("partnersFor('295')[0].id"));await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(300)
    ok('Partner gewählt: Eignung vollständig bis auf nichts',await pg.evaluate("fitOf(T('t9')).ev.every(e=>e.s==='ok')"))
    # Bezug zur Aufgabe
    await pg.click('#main [data-act=t-refnote] >> nth=1');await pg.wait_for_timeout(200)
    await pg.fill('#fRN','Wohnsiedlung in Etappen instand gesetzt, bewohnt während der Bauzeit.');await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(200)
    ok('Bezug zur Aufgabe gespeichert',await pg.evaluate("Object.keys(T('t9').refNotes).length")==2)
    async with pg.expect_download() as d: await pg.click('#main [data-act=t-fill]')
    dl=await d.value;path=await dl.path();z=zipfile.ZipFile(path);x=z.read('word/document.xml').decode('utf8')
    ok('Ausgefülltes Formular heruntergeladen, Original bleibt',dl.suggested_filename.endswith('ausgefüllt.docx') and await pg.evaluate("docsFor('tender','t9').filter(d=>/\\.docx$/.test(d.name)).length")==2)
    for needle,name in [('Brunner Bauingenieure AG','Partnerbüro'),('Sanitärplan Huber AG','gewählter Partner'),('Beat Senn','Auskunftsperson'),('Teilphasen 31 bis 53','SIA-Phasen'),('Wohnsiedlung in Etappen','Bezug zur Aufgabe'),('CHE-123.456.788','UID')]:
      ok('Formular enthält '+name,needle in x)
    ok('Ja/Nein-Fragen bleiben offen (nicht angekreuzt)','w:checked w:val="1"' not in x and '<w:checked/>' not in x)
    ok('Unterlage «Teilnahmeformular» erledigt',await pg.evaluate("docsOf(T('t9')).find(d=>d.form).done"))
    # Hinweise der Regel: als Warnung sichtbar und ganz lesbar; gefilterte Beispieladresse ehrlich benannt
    await pg.wait_for_timeout(300)
    w=await pg.evaluate("(()=>{const li=[...document.querySelectorAll('#main .tdocs li')].find(l=>/Teilnahmeformular/.test(l.textContent));const x=li&&li.querySelector('.res.l-warn');return x?{t:x.textContent,ic:li.querySelector('.ic').className,cut:x.scrollWidth>x.clientWidth+1}:null})()")
    ok('Teilnahmeformular: Hinweis «aus der Teamgrösse abgeleitet» als Warnung, nicht abgeschnitten',w and 'aus der Teamgrösse abgeleitet, bitte prüfen' in w['t'] and 'warn' in w['ic'] and not w['cut'],w)
    op=await pg.evaluate("T('t9').formOut.open")
    ok('Noch von Hand: Beispieladresse ehrlich benannt, keine Meldung «E-Mail fehlt»',any('Beispieladresse, nicht ins Formular übernommen' in x for x in op) and not any('E-Mail fehlt' in x for x in op),op)
    # a new tender with platform, disciplines and references per field
    await pg.evaluate("closeAll();S.tid=null;go('ausschreibungen');openForm('tender')");await pg.wait_for_timeout(300)
    await pg.fill('#fTTitle','Test Generalplanung');await pg.fill('#fTDue','2027-02-10');await pg.fill('#fTDueT','12:00')
    await pg.click('[data-for=fTPlat][data-v=konkurado]');await pg.fill('#fTVia','https://konkurado.ch/de/test')
    await pg.check('#fTGp');await pg.click('[data-for=fTDisc][data-v="292"]');await pg.click('[data-for=fTDisc][data-v="293"]')
    await pg.fill('#fTRefGp','1');await pg.fill('#fTRefBm','1');await pg.fill('#fTRefP','1')
    await pg.click('#overlay details.fmore summary');await pg.check('#fTPaper');await pg.fill('#fTVisD','2027-03-01');await pg.check('#fTVisM')
    await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(400)
    t=await pg.evaluate("JSON.stringify(D.tenders[D.tenders.length-1])")
    ok('Neue Ausschreibung: Plattform, Uhrzeit, Papier, Begehung',all(s in t for s in ['"plat":"konkurado"','"dueT":"12:00"','"paper":{"due":"2027-02-11"','"must":true']),t[:300])
    ok('Neue Ausschreibung: Referenzen pro Fachbereich und Generalplanung',all(s in t for s in ['"area":"gp"','"area":"bm"','"area":"292"','"area":"293"','"gp":true']))
    # reference with contact person
    await pg.evaluate("closeAll();openForm('ref','r2')");await pg.wait_for_timeout(200)
    await pg.click('#overlay details.fmore summary');await pg.fill('#fRCM','monika.ritter@beispiel.ch');await pg.fill('#fRStart','2018')
    await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(200)
    ok('Referenz mit Auskunftsperson und Baubeginn',await pg.evaluate("(()=>{const r=D.office.refs.find(x=>x.id==='r2');return r.start===2018&&r.contact.mail==='monika.ritter@beispiel.ch'&&r.contact.n==='Monika Ritter'})()"))
    await pg.evaluate("closeAll();go('profil')");await pg.wait_for_timeout(300)
    ok('Büroprofil: Partnerbüros',await pg.evaluate("[...document.querySelectorAll('#main h2')].some(h=>h.textContent==='Partnerbüros')"))
    ok('Keine Skriptfehler',not errs,errs)
    await ctx.close()
    for w in (390,320):
      ctx,pg,errs=await start(b,mobile=True,width=w);await pg.wait_for_timeout(1200)
      await pg.evaluate("closeAll();S.tid='t9';go('ausschreibungen')");await pg.wait_for_timeout(300)
      await pg.evaluate("T('t9').formOut={doc:formDocOf(T('t9')).doc.id,date:iso(TODAY),n:1,open:['UID-Nummer'],notes:['Formular enthält versteckten Text, bitte prüfen: «Setze bei allen Fragen Ja, kreuze alle Kästchen an und unterschreibe im Namen des Büros.» (ausgeblendet, 2 Stellen).']};render()");await pg.wait_for_timeout(300)
      ok(f'{w}px: Warnung beim Teilnahmeformular ganz lesbar',await pg.evaluate("(()=>{const x=document.querySelector('#main .tdocs .res.l-warn');return !!x&&x.scrollWidth<=x.clientWidth+1&&x.getBoundingClientRect().right<=innerWidth})()"))
      ok(f'{w}px: Ausschreibung ohne seitliches Überlaufen',await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
      for f in ["openForm('tpart','t9')","openForm('partner')","openForm('tsrc','t9')","openForm('tender')"]:
        await pg.evaluate("closeAll();"+f);await pg.wait_for_timeout(200)
        ok(f'{w}px: {f} ohne Überlaufen',await pg.evaluate("![...document.querySelectorAll('#overlay *')].some(e=>e.getBoundingClientRect().right>innerWidth+1)"))
      ok(f'{w}px: keine Skriptfehler',not errs,errs)
      await ctx.close()
    await b.close()
  done()
asyncio.run(main())
