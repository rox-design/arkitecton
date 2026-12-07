"""Behebung Schritt 1 (UX-Testlauf, 07.12.2026): vorbereitet statt gesendet (Kostenstand, Papiereingabe, Bewerbung),
Unterlage ersetzen (SG7), Kostenstand senden (SG5), Rechnung ohne QR sichtbar (B04), Ort aus dem Namen (B17), Datum beschriftet (B05)."""
import asyncio
from playwright.async_api import async_playwright
from common import ok,done,start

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
      await pg.fill('#mTo','bauherr@test-mail.ch')
      async with pg.expect_download() as d: await pg.click('#overlay [data-act=mail-go][data-v=google]')
      ok(f'{tag}: Kostenstand als PDF dazu',(await d.value).suggested_filename.endswith('.pdf'))
      ok(f'{tag}: Kostenstand vorbereitet, nicht gesendet',await pg.evaluate("!!P().costPrep&&!P().costSent"))
      cf=pg.locator('[data-act=cost-sent]').first
      ok(f'{tag}: «Ich habe die Mail gesendet» sichtbar',await cf.count()==1 and await cf.is_visible())
      await cf.click();await pg.wait_for_timeout(300)
      ok(f'{tag}: erst jetzt als gesendet vermerkt',await pg.evaluate("!P().costPrep&&!!P().costSent&&P().costSent.to==='bauherr@test-mail.ch'"))
      await pg.evaluate("closeAll()")
      # SG7: Unterlage ersetzen statt dazulegen
      await pg.evaluate("go('profil')");await pg.wait_for_timeout(300)
      row=pg.locator('#main [data-act=doc-replace]').first
      ok(f'{tag}: Abgelaufene Unterlage: Zeile ersetzt direkt',await row.count()>=1)
      old=await row.get_attribute('data-id')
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
    ok('keine Skriptfehler',not errs,errs)
    await b.close()
  done()
asyncio.run(main())
