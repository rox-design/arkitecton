"""Branch navigation: Anmelden (bald verfügbar), Projekte nicht doppelt in der Leiste, Neues Projekt nur neben dem Titel «Projekte», IBAN neutral."""
import asyncio
from playwright.async_api import async_playwright
from common import URL,ok,done,start
BASE=URL.replace('/app/','/')
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    # Landingpage und Seite «Anmelden (bald verfügbar)»
    pg=await (await b.new_context()).new_page();await pg.goto(BASE);await pg.wait_for_timeout(400)
    a=pg.locator('header a[href="anmelden/"]')
    ok('Landing: Knopf «Anmelden (bald verfügbar)»',await a.count()==1 and 'bald verfügbar' in (await a.inner_text()))
    ok('Landing: FAQ «Kann ich mich anmelden?»',await pg.locator('#fragen summary:has-text("Kann ich mich anmelden?")').count()==1)
    ok('Landing: kein «keine Anmeldung» ohne «noch»',await pg.locator('text=benötigt keine Anmeldung').count()==0)
    await a.click();await pg.wait_for_timeout(400)
    t=await pg.locator('main').inner_text()
    ok('Anmelden-Seite: ehrlich und ohne Formular','Server' in t and 'ohne Anmeldung' in t and 'Browser' in t and await pg.locator('input').count()==0)
    ok('Anmelden-Seite: führt zur Testversion',await pg.locator('a[href="../app/"]').count()==1)
    ok('Anmelden-Seite: kein Gedankenstrich',('—' not in t) and ('–' not in t))
    # Desktop: Leiste
    ctx,pg,errs=await start(b,room='navi')
    names=await pg.evaluate("activeProjects().map(x=>x.name)")
    sub=lambda:pg.locator('#firmNav .nsub')
    await pg.click('#firmNav [data-v="buero"]');await pg.wait_for_timeout(300)
    ok('Leiste Home: keine Projektliste, kein «Neues Projekt»',await sub().count()==0 and await pg.locator('.rail [data-act="form-project"]').count()==0)
    await pg.click('#firmNav [data-v="projekte"]');await pg.wait_for_timeout(300)
    ok('Leiste Projekte: keine Projektliste',await sub().locator('[data-act="pick-project"]').count()==0)
    await pg.evaluate("D.pid=activeProjects()[1].id;go('rechnungen')");await pg.wait_for_timeout(400)
    cur=sub().locator('.nsp.cur')
    ok('Leiste im Projekt: nur das offene Projekt',await cur.count()==1 and (await cur.inner_text()).strip()==names[1] and await sub().locator('.nsp').count()==1)
    await cur.click();await pg.wait_for_timeout(300)
    ok('Offenes Projekt in der Leiste führt zur Übersicht',await pg.evaluate("S.view")=='uebersicht' and await pg.evaluate("D.pid")==await pg.evaluate("activeProjects()[1].id"))
    await pg.click('#firmNav [data-v="projekte"]');await pg.wait_for_timeout(300);await pg.click('#main .ph [data-act="form-project"]');await pg.wait_for_timeout(300)
    ok('«＋» neben «Projekte» öffnet das Projektformular',await pg.evaluate("S.form&&S.form.f==='project'"))
    await pg.keyboard.press('Escape');await pg.wait_for_timeout(200)
    # IBAN neutral
    await pg.evaluate("D.pid=activeProjects()[0].id;go('handwerker')");await pg.wait_for_timeout(400)
    cnt=await pg.evaluate("(()=>{const ks=[...new Set(PC().map(w=>w.k))].map(K);const l=D.contractors.filter(k=>k.pid===D.pid&&!D.contracts.some(w=>w.k===k.id));return [...ks,...l].filter(k=>missingInfo(k).length).length})()")
    noIb=await pg.evaluate("[...new Set(PC().map(w=>w.k))].map(K).filter(k=>!k.iban&&!missingInfo(k).length).length")
    ok('Kachel «Angaben fehlen» zählt nur Adresse und E-Mail, nicht leer',cnt>=1)
    ok('Beispieldaten: Firma nur ohne IBAN zählt nicht',noIb>=1,noIb)
    k=await pg.evaluate("[...new Set(PC().map(w=>w.k))].map(K).find(k=>!k.iban&&!missingInfo(k).length).id")
    await pg.evaluate(f"S.kid='{k}';render()");await pg.wait_for_timeout(400)
    body=await pg.locator('main').inner_text()
    ok('Firma ohne IBAN: neutral «IBAN: nicht erfasst»','IBAN: nicht erfasst' in body and 'IBAN fehlt' not in body)
    ok('Firma ohne IBAN: kein Warnzeichen',await pg.locator('main .neg:has-text("IBAN")').count()==0)
    ok('Firma ohne IBAN: kein «Angaben ergänzen»','Angaben ergänzen' not in body)
    # B52: fehlende Angaben pro Firma nur einmal auf Home, auch wenn sie in mehreren Projekten arbeitet
    multi=await pg.evaluate("(()=>{const m={};activeProjects().forEach(p=>D.contracts.filter(w=>w.pid===p.id).forEach(w=>{(m[w.k]=m[w.k]||new Set()).add(p.id)}));return Object.entries(m).filter(([k,v])=>v.size>1&&K(k)&&missingInfo(K(k)).length).map(([k])=>K(k).name)})()")
    ok('B52: Beispieldaten haben eine Firma mit fehlenden Angaben in mehreren Projekten',len(multi)>=1,multi)
    await pg.evaluate("go('buero')");await pg.wait_for_timeout(400)
    if await pg.locator('main [data-act="next-all"]').count():await pg.locator('main [data-act="next-all"]').first.click();await pg.wait_for_timeout(300)
    rows=await pg.locator('main :text-is("Angaben ergänzen")').evaluate_all("els=>els.map(e=>(e.closest('button,li,.npt,a')||e.parentElement).innerText.replace(/\\s+/g,' '))")
    names=[n for n in multi]
    ok('B52: Home nennt jede Firma nur einmal unter «Angaben ergänzen»',all(sum(n in r for r in rows)==1 for n in names),rows)
    ok('Keine Skriptfehler (Desktop)',not errs,errs)
    # Handy und 320 px: untere Leiste unverändert, keine Projektliste
    for w in (390,320):
      ctx,pg,errs=await start(b,mobile=True,width=w,room='navm'+str(w))
      ok(f'{w} px: untere Leiste mit vier Bereichen',await pg.locator('#tabbar [data-act="nav"]').count()==4)
      ok(f'{w} px: keine Projektliste in der unteren Leiste',await pg.locator('#tabbar [data-act="pick-project"]').count()==0)
      ok(f'{w} px: kein waagrechtes Scrollen',await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
      ok(f'{w} px: keine Skriptfehler',not errs,errs)
    await b.close()
  done()
asyncio.run(main())
