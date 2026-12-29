"""Empty office (Rox 28.12.2026): one reminder field, no «Alles erledigt» too early, five first steps, «Neues Projekt» on the empty page,
one marked item in the navigation, no double ways between Büroprofil and Einstellungen.
Since 29.12.2026: one checklist (Home), one way to «Neues Projekt», no zeros on empty pages, requests for offer right at the positions."""
import asyncio,os,sys
sys.path.insert(0,os.path.dirname(__file__))
from playwright.async_api import async_playwright
from common import launch
URL=os.environ.get('ARK_URL','http://localhost:8766/app/')
SHOT=os.environ.get('LEER_SHOT','')
bad=0
def ok(n,c,x=''):
  global bad
  if not c: bad+=1
  print(('OK   ' if c else 'FAIL ')+n,'' if c else x)
async def main():
  async with async_playwright() as p:
    b=await launch(p)
    for w,h in ((1440,900),(390,844),(320,640)):
      desk=w>820;t=str(w)
      c=await b.new_context(viewport={'width':w,'height':h},locale='de-CH');g=await c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
      await g.goto(URL+'?raum=leer');await g.click('[data-act=start-empty]');await g.wait_for_timeout(300);await g.evaluate("closeAll();D.noticeOk=1;render()")
      txt=lambda:g.inner_text('#main')
      async def go(v,shot=True):
        await g.evaluate(f"closeAll();go('{v}')");await g.wait_for_timeout(500)
        if SHOT and shot:await g.screenshot(path=f'{SHOT}/{t}-{v}.png',full_page=True)
        return await txt()
      vis=lambda s:g.evaluate("s=>[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>e.innerText.trim())",s)
      over=lambda:g.evaluate("document.documentElement.scrollWidth<=innerWidth")
      x=await go('buero');steps=await g.evaluate("[...document.querySelectorAll('.steps .st')].map(e=>e.firstChild.textContent)")
      ok(t+' Home: fünf erste Schritte in der Reihenfolge',steps==['Büro erfassen','Neues Projekt','Kostenvoranschlag erfassen','Erste Offertanfrage senden','Erste Rechnung scannen'],steps)
      ok(t+' Home: kein «Alles erledigt»','Alles erledigt' not in x);ok(t+' Home passt in die Breite',await over())
      ok(t+' Home ohne Rechnung: nur «Noch keine Rechnungen.»','Noch keine Rechnungen.' in x and 'Filter' not in x and await vis('#main .ainv .chips,#main .ainv .ainv-h')==[])
      ok(t+' Büroname fehlt: nichts in Leiste und Kopf','Büroname' not in ' '.join(await vis('.rail,.topbar')) and await vis('#railFirm,#topFirm')==[])
      ok(t+' Schritt 4 verweist auf Schritt 3','Zuerst Schritt 3.' in x)
      x=await go('projekte');ok(t+' Projekte leer: Knopf «Neues Projekt»',await vis('#main .empty .btn')==['Neues Projekt'],await vis('#main .empty .btn'));ok(t+' Projekte leer: genau ein Weg, keine Kacheln',len(await vis('[data-act=form-project]'))==1 and await vis('#main .stat')==[]);ok(t+' Projekte passt in die Breite',await over())
      x=await go('ausschreibungen');ok(t+' Ausschreibungen: Warnung, kein «Alles erledigt»','Solange Referenzen und Team fehlen' in x and 'Alles erledigt' not in x)
      x=await go('profil');ok(t+' Büroprofil: kein Kasten «Nächster Schritt»',await vis('#main .tnext')==[])
      r=await vis('#main .tsec .sum.l-crit');ok(t+' Büroprofil: rote Status bei Büro, Team, Referenzen',r==['Angaben fehlen','noch niemand','noch keine'],r)
      ok(t+' Büroprofil: «Festlegen» erst mit Team',await vis('[data-f=signers]')==[]);ok(t+' Büroprofil: keine Kachel umrandet',await vis('#main .stat.sel')==[])
      ok(t+' Büroprofil: Kacheln oben',await g.evaluate("document.querySelector('#main .stats').getBoundingClientRect().top<document.querySelector('#main .tsec').getBoundingClientRect().top"));ok(t+' Büroprofil: kein Warnsatz','Solange Referenzen' not in x)
      e=await vis('#main [data-act=nav][data-v=einstellungen]');ok(t+' Büroprofil: Einstellungen nur auf dem Handy',bool(e)!=desk,e);ok(t+' Büroprofil passt in die Breite',await over())
      if not desk:
        for v in ('buero','profil'):
          await go(v,False);r=await g.evaluate("(()=>{const s=document.querySelector('#main .stats'),t=[...s.children].map(e=>e.getBoundingClientRect()),b=s.getBoundingClientRect();return [t.length,Math.abs(t[2].width-b.width)<2,t[2].top>t[0].bottom]})()");ok(t+' '+v+': dritte Kachel über die ganze Breite',r==[3,True,True],r)
      if desk:await g.click('#footNav [data-v=einstellungen]')
      else:await g.locator('#main [data-act=nav][data-v=einstellungen]').click()
      await g.wait_for_timeout(300);ok(t+' Einstellungen erreichbar',await g.evaluate("S.view")=='einstellungen')
      x=await go('einstellungen');ok(t+' Einstellungen: kein Abschnitt «Büroprofil»','Zum Büroprofil' not in x)
      m=await vis('.rail [aria-current=page],.tabbar [aria-current=page]');ok(t+' Navigation: genau ein Bereich markiert',m==(['Einstellungen'] if desk else ['Büroprofil']),m)
      f=await g.evaluate("[...document.querySelectorAll('[data-set^=rem]')].map(e=>[e.closest('.setrow').querySelector('.st').innerText.trim(),e.value,e.nextElementSibling.textContent])")
      ok(t+' Mahnen: ein Feld, 30',len(f)==1 and f[0][0].startswith('Mahnen alle') and f[0][1:]==['30','Tage nach Fälligkeit'],f);ok(t+' Einstellungen passt in die Breite',await over())
      await g.fill('[data-set=remEvery]','5');await g.press('[data-set=remEvery]','Tab');ok(t+' Mahnen: 5 Tage abgelehnt','10 bis 180' in await g.inner_text('#setErr') and await g.evaluate('SET().remEvery')==30)
      await g.fill('[data-set=remEvery]','20');await g.press('[data-set=remEvery]','Tab');ok(t+' Mahnen: 20 gespeichert',await g.evaluate('SET().remEvery')==20)
      # the steps move on, and the button on «Projekte» goes away with the first project
      await go('projekte',False);await g.click('#main .empty .btn');await g.fill('#fName','Testprojekt');await g.click('#frmSave');await g.wait_for_timeout(300)
      await go('projekte',False);ok(t+' Projekte: Knopf weg mit dem ersten Projekt',await vis('#main .empty .btn')==[]);ok(t+' Projekte: dafür ein «＋» neben dem Titel',len(await vis('[data-act=form-project]'))==1 and len(await vis('#main .ph [data-act=form-project]'))==1 and len(await vis('#main .stat'))==3)
      await go('uebersicht',False);x=await txt();ok(t+' Übersicht: keine zweite Checkliste, kein «Alles erledigt»',await vis('#main .steps')==[] and 'einrichten' not in x.lower() and 'Alles erledigt' not in x)
      await g.click('.pbact [data-k=pmenu]');await g.wait_for_timeout(200);ok(t+' ··· ohne «Neues Projekt»','Neues Projekt' not in await g.inner_text('#overlay'))
      done=lambda:g.evaluate("[...document.querySelectorAll('.steps li')].map(e=>e.classList.contains('done')?1:0)")
      await g.evaluate("P().budget=[{bkp:'214',de:'Montagebau in Holz',en:'Timber',kv:90000},{bkp:'281',de:'Bodenbeläge',en:'Floors',kv:50000},{bkp:'511',de:'Bewilligungen',en:'Permits',kv:4000}]")
      x=await go('buero',False);ok(t+' Schritt 4 ohne Verweis, sobald ein KV da ist','Zuerst Schritt 3.' not in x)
      await g.locator('.steps li button').nth(3).click();await g.wait_for_timeout(500)
      box='#tpanel' if desk else '#overlay';r=await vis(box+' .browq .code');ok(t+' Schritt 4 zeigt die nicht vergebenen Positionen',r==['214','281','511'],r)
      r=await vis(box+' [data-act=q-new]');ok(t+' «Offertanfrage» pro Position, nicht bei Gebühren',r==['Offertanfrage']*2,r);ok(t+' Positionen passen in die Breite',await over())
      if SHOT:await g.screenshot(path=f'{SHOT}/{t}-anfrage.png')
      await g.click(box+' [data-act=q-new][data-id="281"]');await g.wait_for_timeout(300);ok(t+' Knopf öffnet «Handwerker anfragen»',await g.evaluate("S.form&&S.form.f==='q-ask'&&QT(S.form.id).bkp==='281'"));await g.evaluate("closeAll();D.quotes=[];D.contractors.push({id:'kx',name:'Muster Boden AG'});D.quotes=D.quotes||[];D.quotes.push({id:'qx',pid:D.pid,bkp:'281',firms:[{id:'fx',k:'kx',status:'angefragt',asked:iso(TODAY)}]})")
      await go('buero',False);ok(t+' Offertanfrage nur vorbereitet: Schritt offen',await done()==[0,1,1,0,0],await done())
      await g.evaluate("D.quotes[0].firms[0].reqSent=iso(TODAY)");await go('buero',False);ok(t+' Offertanfrage gesendet: Schritt erledigt',await done()==[0,1,1,1,0],await done())
      await g.evaluate("Object.assign(D.firm,{name:'Büro Test',iban:'CH9300762011623852957'})");await go('buero',False)
      if desk:ok(t+' Büroname steht in der Leiste, sobald er erfasst ist',await vis('#railFirm')==['Büro Test'])
      await g.evaluate("D.office.team.push({id:'m1',name:'Test Person',career:[],extra:[]})");await go('profil',False);ok(t+' «Festlegen» mit einer Person im Team',await g.evaluate("document.querySelectorAll('[data-f=signers]').length")==1)
      ok(t+' keine Fehler im Browser',not errs,errs);await c.close()
    await b.close()
  print('FERTIG',bad,'Fehler');sys.exit(1 if bad else 0)
asyncio.run(main())
