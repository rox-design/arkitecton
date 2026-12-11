"""Subscription (abo/): throwaway addresses refused; after starting the free month the app opens the new office empty in its own space, with the office name and the person; a colleague is invited by email. No dashes on any page of the app."""
import asyncio
from playwright.async_api import async_playwright
from common import ok,done,start,URL
B=URL.replace('/app/','/')
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    ctx=await b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,locale='de-CH')
    pg=await ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto(B+'abo/');await pg.evaluate("localStorage.removeItem('arkitecton:account')");await pg.goto(B+'abo/');await pg.wait_for_timeout(400)
    await pg.fill('#email','x@yopmail.com');await pg.click('#f1 .btn');await pg.wait_for_timeout(300)
    ok('Wegwerf-Adresse abgewiesen',await pg.evaluate("document.querySelector('.step.on').id")=='s1')
    await pg.fill('#email','lea@test-buero.ch');await pg.click('#f1 .btn');await pg.wait_for_timeout(300)
    await pg.click('#f2 .btn');await pg.wait_for_timeout(300)
    await pg.fill('#firm','Test Büro AG');await pg.click('#f3 .btn');await pg.wait_for_timeout(250)
    await pg.fill('#fn','Lea');await pg.fill('#ln','Graf');await pg.click('#f4 .btn');await pg.wait_for_timeout(250)
    await pg.click('#planGo');await pg.wait_for_timeout(250);await pg.click('#startBtn');await pg.wait_for_timeout(300)
    acc=await pg.evaluate("JSON.parse(localStorage.getItem('arkitecton:account'))")
    ok('Konto angelegt wie für den Server',acc and acc['firm']=='Test Büro AG' and acc['email']=='lea@test-buero.ch' and acc['space'].startswith('b'))
    await pg.click('#goProj');await pg.wait_for_timeout(1800)
    ok('App öffnet das eigene Büro, nicht die Beispieldaten',await pg.evaluate("D&&D.example===false&&D.firm.name==='Test Büro AG'&&D.projects.length===0"))
    ok('Die Person ist im Team',await pg.evaluate("D.office.team.some(m=>m.name==='Lea Graf'&&m.email==='lea@test-buero.ch')"))
    ok('Gleich das Formular für das erste Projekt',await pg.evaluate("S.form&&S.form.f==='project'"))
    await pg.evaluate("closeAll()")
    await pg.goto(B+'app/?raum='+acc['space']+'#einladen');await pg.wait_for_timeout(1500)
    ok('Kollegen einladen öffnet das Formular für eine Person',await pg.evaluate("S.form&&S.form.f==='person'"))
    await pg.fill('#fMName','Marco Brunner');await pg.fill('#fMEmail','marco@test-buero.ch');await pg.click('#overlay [type=submit],#overlay .ofoot .btn.primary');await pg.wait_for_timeout(400)
    ok('Danach die Einladung als Mail, mit der eben eingetippten Adresse (Ausnahme)',await pg.evaluate("S.mail&&S.mail.kind==='invite'") and await pg.input_value('#mTo')=='marco@test-buero.ch')
    ok('Einladung nennt Büro und Absender',await pg.evaluate("/Test Büro AG/.test(S.mail.subject)&&/Lea Graf lädt dich/.test(S.mail.body)"))
    ok('Abo und App ohne Skriptfehler',not errs,errs)
    await ctx.close()
    # no dashes anywhere in the app (rule: comma, colon or full stop)
    for mob in (False,True):
      ctx,pg,errs=await start(b,mobile=mob)
      bad=[]
      for js in ["go('buero')","go('projekte')","go('ausschreibungen')","go('profil')","go('einstellungen')"]+[f"D.pid='{x}';{v}" for x in ('p1','p2') for v in ("go('uebersicht')","S.rtab='kred';go('rechnungen')","S.rtab='deb';go('rechnungen')","go('handwerker')","go('budget')")]:
        await pg.evaluate("closeAll();S.kid=null;S.tid=null;"+js);await pg.wait_for_timeout(200)
        t=await pg.evaluate("document.body.innerText")
        if '–' in t or '—' in t:bad.append(js+': '+t[max(0,t.find('–')-30):t.find('–')+10])
        for k in await pg.evaluate("[...document.querySelectorAll('#main .stats .stat[data-k]')].map(e=>e.dataset.k)"):
          await pg.evaluate("closeAll();S.tsel=null;S.kid=null;S.tid=null;"+js);await pg.wait_for_timeout(120)
          el=await pg.query_selector(f'#main .stats .stat[data-k="{k}"]')
          if el:await el.click();await pg.wait_for_timeout(200)
          t=await pg.evaluate("document.body.innerText")
          if '–' in t or '—' in t:bad.append(js+' '+k+': '+t[max(0,t.find('–')-30):t.find('–')+10])
      ok(('Handy' if mob else 'Desktop')+': keine Gedankenstriche auf den Seiten und in den Kacheln',not bad,bad[:3])
      await ctx.close()
    await b.close()
  done()
asyncio.run(main())
