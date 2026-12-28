"""Einheitlichkeit (Rox 28.12.2026): je Rolle eine Schriftgrösse in allen Fenstern (Computer, Handy, 320 px) und keine alten Wörter in der App."""
import asyncio,re,sys
from playwright.async_api import async_playwright
from common import launch
B='http://localhost:8766/app/?raum=einheit'
ROLES={'titel':'#main h2,#overlay h2','bez':'.f>label:not(.btn):not(.chk),.sl,dt,.qkpi span,.qhead span,.chn','hinweis':'.hint,.rm,.rl,.ss,.ohead .sub,.needhint,.qm small,.qv small,.pillst','knopf':'#main .btn,#overlay .btn,.ghost,.chip',
 'inhalt':'.rt,.ra,.qnm,dd','zahl':'.stats .sv,.qkpi b,.pc-v','feld':'#overlay input:not([type=checkbox]):not([type=file]):not([type=radio]),#overlay select,#overlay textarea'}
SOLL={1280:dict(titel=18,bez=12.5,hinweis=14,knopf=15,inhalt=15,zahl=21,feld=15),1440:dict(titel=18,bez=12.5,hinweis=14,knopf=15,inhalt=15,zahl=21,feld=15),390:dict(titel=18,bez=12.5,hinweis=12.5,knopf=15,inhalt=15,zahl=18,feld=16),320:dict(titel=18,bez=12.5,hinweis=12.5,knopf=15,inhalt=15,zahl=14,feld=16)}
q=lambda b,js='':f"(()=>{{const q=QUOTES().find(q=>q.bkp==='{b}');S.quote=q.id;{js};renderOverlay()}})()"
W=[('Home',"go('buero')"),('Projekte',"go('projekte')"),('Übersicht',"go('uebersicht')"),('Rechnungen',"S.rtab='kred';go('rechnungen')"),('Honorar',"S.rtab='deb';go('rechnungen')"),('Handwerker',"go('handwerker')"),('Ein Handwerker',"go('handwerker');S.kid='k2';render()"),('Kostenvoranschlag',"go('budget')"),('Ausschreibungen',"go('ausschreibungen')"),('Eine Ausschreibung',"go('ausschreibungen');S.tid='t9';render()"),('Büroprofil',"go('profil')"),('Einstellungen',"go('einstellungen')"),
 ('Einnahmen',"go('buero');S.sheet='income';renderOverlay()"),('BKP',"go('budget');S.kvx='221';renderOverlay()"),('Offertvergleich',q('281')),('Zuschlag',q('285')),('Offerte',q('281',"openForm('q-offer',q.id,q.firms[0].id)")),('Vergabeantrag',q('281',"openForm('q-va',q.id)")),('Entscheid',q('112',"openForm('q-decide',q.id)")),('Offertanfrage',q('281',"mailOpen(mailReq(q,q.firms[3]))")),
 *[(f,f"openForm({a})") for f,a in(('Projekt',"'project','p1'"),('Neues Projekt',"'project'"),('Handwerker erfassen',"'contractor','k2'"),('Werkvertrag',"'e-wkv'"),('Honorarrechnung',"'fee'"),('Unterschriften',"'signers'"),('Ausschreibung',"'tender'"),('Kriterien',"'zk','t9','gek'"),('Team',"'crew','t9'"),('Partner',"'tpart','t9'"))],
 ('Rechnung',"go('rechnungen');S.drawer='i5';S.queryOpen=true;renderOverlay()")]
READ="""R=>Object.fromEntries(Object.entries(R).map(([k,s])=>[k,[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length&&(e.matches('input,select,textarea')||e.textContent.trim())&&!e.closest('#pop')).map(e=>[Math.round(parseFloat(getComputedStyle(e).fontSize)*10)/10,(e.textContent||e.id).trim().slice(0,30)])]))"""
ALT=[r'Budget\b',r'Projekt erfassen',r'Projekt anlegen\b(?!\.)',r'Erstes Projekt',r'Offerten einholen',r'Nochmals nachfragen',r'Zuspruch',r'Als Vertragssumme',r'Ausbezahlt',r'Firmen anfragen',r'eine Firma']
bad=[]
def ok(t,c,x=''):
  print(('OK   ' if c else 'FAIL ')+t+('' if c else f'  {x}'));c or bad.append(t)
async def main():
  async with async_playwright() as p:
    b=await launch(p)
    for w,soll in SOLL.items():
      c=await b.new_context(viewport={'width':w,'height':900},is_mobile=w<800,has_touch=w<800,locale='de-CH');g=await c.new_page()
      await g.goto(B);await g.click('[data-act=start-example]');await g.wait_for_timeout(1800);off={};alt=[];cut=[]
      for n,js in W:
        await g.evaluate("closeAll();S.tsel=null;S.tid=null;S.kid=null;S.rtab='kred';D.pid='p1';render()");await g.evaluate(js);await g.wait_for_timeout(150)
        for r,li in (await g.evaluate(READ,ROLES)).items():
          for fs,t in li:
            if abs(fs-soll[r])>.11:off.setdefault(r,[]).append((n,fs,t))
        cut+=[(n,t) for t in await g.evaluate("[...document.querySelectorAll('.stats .sv,.stats .ss,.nextinv .rt,.nextinv .rm')].filter(e=>{const r=document.createRange();r.selectNodeContents(e);return e.getClientRects().length&&r.getBoundingClientRect().width>e.getBoundingClientRect().width+.1}).map(e=>e.textContent)")]
        tx=await g.evaluate("document.getElementById('main').innerText+' '+document.getElementById('overlay').innerText+' '+[...document.querySelectorAll('[aria-label],[placeholder]')].map(e=>(e.ariaLabel||'')+' '+(e.placeholder||'')).join(' ')")
        alt+=[(n,m.group(0)) for a in ALT for m in re.finditer(a,tx)]
      await g.evaluate("closeAll();S.tid=null;S.kid=null;D.pid='p1';go('budget')");await g.wait_for_timeout(150)
      ys=await g.evaluate("[...document.querySelectorAll('.stats .sv')].map(e=>Math.round(e.getBoundingClientRect().top))");per=2 if w<800 else 4
      ok(f'{w} px: Kostenvoranschlag: Beträge auf gleicher Höhe',all(len(set(ys[i:i+per]))==1 for i in range(0,len(ys),per)),ys)
      await g.evaluate("go('rechnungen');S.drawer='i8';renderOverlay()")
      ok(f'{w} px: Status Rückfrage: ein Link «Rückfrage», «Selbst ergänzen» bleibt',await g.evaluate("[document.querySelectorAll('#overlay [data-act=query]').length,document.querySelector('#overlay').innerText.includes('Selbst ergänzen')].join()")=='1,true')
      z=await g.evaluate("(()=>{const i=PIx().find(i=>i.status==='pruefen'&&!K(W(i.w).k).iban)||INV('i5');K(W(i.w).k).iban='';S.drawer=i.id;renderOverlay();return [document.querySelectorAll('#overlay [data-act=query]').length,!!document.querySelector('#overlay .ofoot [data-act=query]'),document.querySelector('#overlay').innerText.includes('Selbst ergänzen')].join()})()")
      ok(f'{w} px: Status Zu prüfen ohne IBAN: «Rückfrage» nur als Knopf unten',z=='1,true,true',z)
      await g.evaluate("closeAll();go('projekte')");z=await g.evaluate("[[...document.querySelectorAll('#main .stats .sl')].map(e=>e.textContent).join(),[...document.querySelectorAll('#main .ph [data-act=form-project]')].filter(e=>e.getClientRects().length).length].join('|')")
      ok(f'{w} px: Projekte: drei Kacheln, ＋ nur auf dem Handy',z=='Kostenvoranschlag,Mehrkosten,Über KV|'+('1' if w<800 else '0'),z)
      await g.evaluate("go('uebersicht')");await g.click('.pswitch');await g.wait_for_timeout(300)
      z=await g.evaluate("[...document.querySelectorAll('#pop button,#overlay .obody button')].map(e=>e.dataset.act).filter((x,i,a)=>a.indexOf(x)===i).join()")
      ok(f'{w} px: Projekt wechseln wechselt nur das Projekt',z=='pick-project',z)
      for r in ROLES:ok(f'{w} px: {r} überall {soll[r]} px',r not in off,off.get(r,[])[:8])
      ok(f'{w} px: Beträge und Zusatz in Kacheln, nächste Rechnung: nichts abgeschnitten',not cut,cut[:8])
      ok(f'{w} px: keine alten Wörter',not alt,alt[:8]);await c.close()
    await b.close()
  sys.exit(1 if bad else 0)
asyncio.run(main())
