"""Behebung Schritt 1 (UX-Testlauf, 07.12.2026): vorbereitet statt gesendet (Kostenstand, Papiereingabe, Bewerbung),
Unterlage ersetzen (SG7), Kostenstand senden (SG5), Rechnung ohne QR sichtbar (B04), Ort aus dem Namen (B17), Datum beschriftet (B05)."""
import asyncio
from playwright.async_api import async_playwright
from common import ok,done,start,URL

async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for mob in [False,True]:
      tag='Handy' if mob else 'Desktop'
      ctx,pg,errs=await start(b,mobile=mob)
      await pg.evaluate("window.open=(u)=>{window.__op=(window.__op||[]).concat([u]);return null}")
      # SG5: Kostenstand an die Bauherrschaft, vorbereitet bis bestätigt
      await pg.evaluate("go('budget')");await pg.wait_for_timeout(300)
      if mob:
        await pg.locator('#main .stats [data-act=sheet]').first.click();await pg.wait_for_timeout(300)
      bt=pg.locator('[data-act=cost-send]').first
      ok(f'{tag}: Kostenstand senden sichtbar auf der Budget-Seite',await bt.count()==1 and await bt.is_visible())
      await bt.click();await pg.wait_for_timeout(300)
      async with pg.expect_download() as d: await pg.click('#overlay [data-act=mail-go][data-v=app]')
      ok(f'{tag}: Kostenstand als PDF dazu',(await d.value).suggested_filename.endswith('.pdf'))
      ok(f'{tag}: Kostenstand vorbereitet, nicht gesendet',await pg.evaluate("!!P().costPrep&&!P().costSent"))
      cf=pg.locator('[data-act=cost-sent]').first
      ok(f'{tag}: «Ich habe die Mail gesendet» sichtbar',await cf.count()==1 and await cf.is_visible())
      await cf.click();await pg.wait_for_timeout(300)
      ok(f'{tag}: erst jetzt als gesendet vermerkt',await pg.evaluate("!P().costPrep&&!!P().costSent&&!P().costSent.to"))
      await pg.evaluate("closeAll()")
      # SG7: Unterlage ersetzen statt dazulegen
      await pg.evaluate("go('profil')");await pg.wait_for_timeout(300)
      # since 29.12.2026 no «Nächster Schritt» in Büroprofil: the section says what runs out, the document's «···» replaces it
      old=await pg.evaluate("(()=>{const d=docsFor('firm','firm').find(d=>{const v=docValid(d);return v&&v.c!=='ok'});return d&&d.id})()")
      ok(f'{tag}: Ablaufende Unterlage steht in der Titelzeile, Abschnitt offen',bool(old) and await pg.evaluate("(()=>{const s=document.querySelector('#main .docs');return !!s.querySelector('.sh .sum')&&!s.classList.contains('folded')})()"))
      await pg.click(f'#main [data-act=dmore][data-id="{old}"]');await pg.wait_for_timeout(300)
      row=pg.locator('#pop [data-act=doc-replace],#overlay [data-act=doc-replace]').first
      async with pg.expect_file_chooser() as fc: await row.click()
      await (await fc.value).set_files(files=[{'name':'Neuer Auszug.pdf','mimeType':'application/pdf','buffer':b'%PDF-1.4 test'}])
      await pg.wait_for_timeout(800)
      ok(f'{tag}: danach wird nach «Gültig bis» gefragt',await pg.locator('#fUntil').count()==1)
      await pg.fill('#fUntil','2027-12-31');await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(400)
      r=await pg.evaluate(f"(()=>{{const o=DOCS().find(x=>x.id==='{old}'),n=DOCS().find(x=>x.id===o.replacedBy);return [!!n,n&&n.until,docsFor('firm','firm').some(x=>x.id==='{old}'),docsOld('firm','firm').some(x=>x.id==='{old}')]}})()")
      ok(f'{tag}: neue Fassung gültig, alte unter «Frühere Fassungen», nicht gelöscht',r==[True,'2027-12-31',False,True],r)
      ok(f'{tag}: «Frühere Fassungen» sichtbar',await pg.locator('#main .dold').count()>=1)
      ok(f'{tag}: Datum der Unterlage beschriftet','vom ' in await pg.locator('#main .docs .dm').first.inner_text())
      # Papiereingabe: Antippen öffnet nur das Blatt
      t=await pg.evaluate("(()=>{const t=D.tenders.find(x=>x.paper&&x.paper.due&&!x.paper.done);return t&&t.id})()")
      if t:
        await pg.evaluate(f"go('ausschreibungen');S.tid='{t}';render()");await pg.wait_for_timeout(300)
        await pg.evaluate(f"(()=>{{const b=document.createElement('button');b.dataset.act='t-paper';b.dataset.id='{t}';document.body.appendChild(b);b.click();b.remove();}})()");await pg.wait_for_timeout(300)
        ok(f'{tag}: Papiereingabe: Antippen vermerkt noch nichts',await pg.evaluate(f"!D.tenders.find(x=>x.id==='{t}').paper.done"))
        ok(f'{tag}: Blatt mit «Papiereingabe ist versendet»','Papiereingabe ist versendet' in await pg.locator('#overlay button[type=submit]').inner_text())
        await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(300)
        ok(f'{tag}: erst nach Bestätigung versendet',await pg.evaluate(f"!!D.tenders.find(x=>x.id==='{t}').paper.done"))
      else:
        ok(f'{tag}: Beispiel mit Papiereingabe vorhanden',False)
      ok(f'{tag}: keine Skriptfehler',not errs,errs)
      await ctx.close()
    # B04 and B17 on the computer
    ctx,pg,errs=await start(b)
    await pg.evaluate("go('rechnungen')");await pg.wait_for_timeout(300)
    await pg.click('[data-act=capture]');await pg.wait_for_timeout(300)
    ok('Rechnung ohne QR erfassen direkt im Erfassen sichtbar',await pg.locator('#overlay [data-act=manual]').count()==1)
    await pg.evaluate("closeAll();openForm('project')");await pg.wait_for_timeout(300)
    await pg.fill('#fName','Haus Lindenweg 5 Thalwil');await pg.wait_for_timeout(100)
    ok('Ort aus dem Namen erkannt, auch ohne Komma',await pg.input_value('#fPlace')=='Thalwil')
    ok('Bewerbung: Knopf heisst «… als eingereicht vermerken»',await pg.evaluate("(()=>{const t=D.tenders.find(x=>x.status==='arbeit');if(!t)return false;go('ausschreibungen');S.tid=t.id;render();return /als eingereicht vermerken/.test(document.getElementById('main').innerText)})()"))
    # Korrekturen 08.12.2026
    # B16: eingetippte Firma wird nicht still angelegt
    await pg.evaluate("closeAll();go('handwerker');openForm('e-wkv')");await pg.wait_for_timeout(300)
    await pg.locator('#overlay .pk').first.click()
    await pg.fill('#fKid_q','Neue Testfirma Xyz AG');await pg.fill('#fSum','12000');n0=await pg.evaluate("D.contractors.length")
    await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(300)
    ok('B16: Frage «Neuen Handwerker … anlegen?» statt still anlegen',await pg.evaluate("D.contractors.length")==n0 and 'Neuen Handwerker «Neue Testfirma Xyz AG» anlegen?' in await pg.locator('#overlay').inner_text())
    await pg.locator('#overlay .cbask .btn.primary').click();await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(400)
    ok('B16: nach «Ja» angelegt',await pg.evaluate("D.contractors.some(k=>k.name==='Neue Testfirma Xyz AG')"))
    # B15: Werkvertrag ohne Vorauswahl
    await pg.evaluate("closeAll();openForm('e-wkv')");await pg.wait_for_timeout(300)
    ok('B15: keine Arbeitsgattung vorausgewählt',await pg.locator('#overlay .pks[data-for=fBkp] .pk.on').count()==0)
    ok('B15: Rückbehalt «aus den Einstellungen»','aus den Einstellungen' in await pg.locator('#overlay').inner_text())
    # Kostenstand: Knopf oben im Blatt
    await pg.evaluate("closeAll();go('budget')");await pg.wait_for_timeout(300)
    y=await pg.evaluate("(()=>{const b=document.querySelector('[data-act=cost-send]'),t=document.querySelector('#tpanel table, #tpanel .btable, #tpanel .brow');return b&&t?b.getBoundingClientRect().top<t.getBoundingClientRect().top:false})()")
    ok('Kostenstand senden oben im Blatt, vor der Tabelle',y)
    # SG7: eingereichte Bewerbung behält die eingereichte Fassung
    r=await pg.evaluate("""(async()=>{const d=DOCS().find(x=>x.scope==='firm'&&x.until&&!x.replacedBy);const a=D.tenders[0],b=D.tenders[1];a.status='eingereicht';b.status='arbeit';a.link=Object.assign({},a.link,{zz:d.id});b.link=Object.assign({},b.link,{zz:d.id});
      await replaceDoc(d.id,new File(['x'],'neu.pdf',{type:'application/pdf'}));closeAll();return [a.link.zz===d.id,b.link.zz!==d.id];})()""")
    ok('SG7: eingereicht behält die alte Fassung, offen zeigt auf die neue',r==[True,True],r)
    # B24 und B27: Unterlagen der Bewerbung
    t=await pg.evaluate("(()=>{const t=D.tenders.find(x=>x.status==='arbeit'&&docsOf(x).some(d=>!d.auto&&!d.partner&&!d.linked&&!d.done));return t&&t.id})()")
    await pg.evaluate(f"closeAll();go('ausschreibungen');S.tid='{t}';render()");await pg.wait_for_timeout(300)
    cb=pg.locator('#main input[data-act=t-doc]:not(:checked)').first;did=await cb.get_attribute('data-d')
    await cb.click();await pg.wait_for_timeout(300)
    ok('B24: Abhaken fragt nach dem Grund',await pg.evaluate(f"!T('{t}').done['{did}']") and await pg.locator('#overlay [data-for=fWhy] .pk').count()==3)
    await pg.locator('#overlay [data-for=fWhy] .pk').first.click();await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(300)
    ok('B24: mit Grund erledigt, Grund sichtbar',await pg.evaluate(f"T('{t}').done['{did}']")=='Auf Papier' and 'Ohne Dokument: Auf Papier' in await pg.locator('#main').inner_text())
    pt=await pg.evaluate("(()=>{for(const x of D.tenders){const d=docsOf(x).find(d=>d.partner);if(d)return [x.id,d.id,d.partner]}return null})()")
    if pt:
      await pg.evaluate(f"closeAll();const x=T('{pt[0]}');x.status='arbeit';x.partners=Object.assign({{}},x.partners,{{'{pt[2]}':(D.office.partners.find(p=>p.disc.includes('{pt[2]}'))||{{}}).id}});S.tid=x.id;go('ausschreibungen');S.tid=x.id;render()");await pg.wait_for_timeout(300)
      ok('B27: Entwurf aus dem Büroprofil, nicht erfüllt',await pg.evaluate(f"(()=>{{const d=docsOf(T('{pt[0]}')).find(d=>d.id==='{pt[1]}');return !d.done&&d.draft}})()") and 'Entwurf aus dem Büroprofil, bitte prüfen' in await pg.locator('#main').inner_text())
      await pg.locator(f'#main [data-f=tpdoc][data-w={pt[1]}]').click();await pg.wait_for_timeout(300);await pg.click('#overlay button[type=submit]');await pg.wait_for_timeout(300)
      ok('B27: nach «Angaben stimmen» erfüllt',await pg.evaluate(f"docsOf(T('{pt[0]}')).find(d=>d.id==='{pt[1]}').done"))
    else:ok('B27: Beispiel mit Unterlage Partnerbüro vorhanden',False)
    # B25: Auslastung bei der Wahl der Person
    t2=await pg.evaluate("D.tenders.find(x=>crewOf(x).length).id")
    await pg.evaluate(f"closeAll();openForm('crew','{t2}',0)");await pg.wait_for_timeout(300)
    ok('B25: Personen mit Auslastung in anderen Ausschreibungen',await pg.evaluate("[...document.querySelectorAll('#cm0 option')].slice(1).every(o=>/Ausschreibung/.test(o.textContent))"))
    ok('B25: Rolle aus der Zeile hat den Fokus',await pg.evaluate("document.activeElement&&document.activeElement.id==='cm0'"))
    ok('keine Skriptfehler',not errs,errs)
    await ctx.close()
    # Landingpage: kein «Anmelden», keine Statistik «Anmeldungen»
    pg=await (await b.new_context()).new_page();await pg.goto(URL.replace('/app/','/'));await pg.wait_for_timeout(600)
    tx=await pg.inner_text('body')
    ok('B33: kein Knopf «Anmelden» auf der Landingpage',await pg.locator('a[href="login/"]').count()==0)
    ok('B34: keine Statistik «Anmeldungen in der App»','Anmeldungen in der App' not in tx)
    await b.close()
  done()
asyncio.run(main())
