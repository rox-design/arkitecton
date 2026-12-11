"""Layout check for arkitecton. Run before every release:
   python3 -m http.server 8766 &   then   python3 tests/layout_check.py
Fails on: page errors, horizontal overflow, cut-off tile values, elements outside the screen, tap targets under 40 px on phone,
messages (toast) on top of a button in an open window or with their own button cut off."""
import asyncio,sys
from playwright.async_api import async_playwright
URL="http://localhost:8766/app/"
VIEWS=["buero","ausschreibungen","uebersicht","rechnungen","handwerker","budget","einstellungen"]
CHECK="""(phone)=>{const m=document.getElementById('main'),out=[];const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'};
 if(m.scrollWidth>m.clientWidth+1)out.push('horizontal overflow '+m.scrollWidth+'>'+m.clientWidth);
 const mr=m.getBoundingClientRect();if(phone&&(mr.left>1||mr.width<innerWidth-1))out.push('main is not full width: '+Math.round(mr.left)+'/'+Math.round(mr.width));
 [...m.querySelectorAll('.sv,.ra,h1:not(.srh)')].filter(vis).forEach(e=>{if(e.scrollWidth>e.clientWidth+1)out.push('cut off: '+e.textContent.trim().slice(0,30))});
 [...m.querySelectorAll('.row,.stat,h1')].filter(vis).forEach(e=>{const r=e.getBoundingClientRect();if(r.right>innerWidth+1||r.left<-1)out.push('outside screen: '+e.textContent.trim().slice(0,30))});
 if(phone)[...document.querySelectorAll('main button,main summary,.tabbar button,.topbar button')].filter(vis).forEach(e=>{if(getComputedStyle(e).pointerEvents==='none')return;const r=e.getBoundingClientRect();if(r.height<40||r.width<40)out.push('small tap target '+Math.round(r.width)+'x'+Math.round(r.height)+': '+(e.getAttribute('aria-label')||e.textContent).trim().slice(0,24))});
 return out}"""
# Fenster mit Knopfbereich: Seite und Knopf, der sie öffnet
WINDOWS=[("uebersicht","q-open"),("uebersicht","form-project-edit"),("rechnungen","open-inv"),("handwerker","open-k"),("budget","form")]
SHOW="""()=>{undoSnap={d:JSON.stringify(D),files:[]};toast('Zuschlag an Abbruch Huber AG erfasst, jetzt Werkvertrag erstellen und an die Firma senden',8000,false,true)}"""
TOAST="""()=>{
 const t=document.getElementById('toast'),out=[],r=t.getBoundingClientRect(),hit=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
 if(r.left<-1||r.right>innerWidth+1||r.top<-1||r.bottom>innerHeight+1)out.push('toast outside screen');
 const u=t.querySelector('.tundo');if(!u)out.push('toast without undo button');else{const ur=u.getBoundingClientRect();if(ur.left<r.left-1||ur.right>r.right+1||ur.top<r.top-1||ur.bottom>r.bottom+1||u.scrollWidth>u.clientWidth+1)out.push('toast button cut off');if(ur.height<40)out.push('toast button under 40 px')}
 const foot=document.querySelector('#overlay.on .ofoot');[...document.querySelectorAll(foot?'#overlay.on .ofoot button,#overlay.on .ofoot a.btn':'#overlay.on button,#overlay.on a.btn')].forEach(e=>{const b=e.getBoundingClientRect();if(b.width&&b.height&&hit(r,b))out.push('toast covers: '+(e.getAttribute('aria-label')||e.textContent||e.name||'').trim().slice(0,30))});
 return out}"""
async def toasts(pg,name,bad):
  for v,act in WINDOWS:
    await pg.evaluate(f"location.hash='{v}'"); await pg.wait_for_timeout(700)
    el=pg.locator(f'main [data-act="{act}"]').first
    if not await el.count() or not await el.is_visible(): continue
    # Meldung gleich beim Öffnen, während das Fenster noch einblendet, geprüft danach
    await el.click(); await pg.wait_for_timeout(30); await pg.evaluate(SHOW); await pg.wait_for_timeout(500)
    for x in await pg.evaluate(TOAST): bad.append(f"{name} / {v} {act}: {x}")
    await pg.evaluate("undoSnap=null;document.getElementById('toast').classList.remove('on');closeAll();render()"); await pg.wait_for_timeout(200)
async def main():
  bad=[]
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for name,vp in [("desktop",(1440,900)),("laptop",(1100,720)),("phone",(390,844)),("small phone",(360,640))]:
      pg=await (await b.new_context(viewport={"width":vp[0],"height":vp[1]})).new_page()
      pg.on("pageerror",lambda e,name=name:bad.append(f"{name}: page error {e}"))
      await pg.goto(URL); await pg.click('[data-act="start-example"]'); await pg.wait_for_timeout(300)
      for v in VIEWS:
        await pg.evaluate(f"location.hash='{v}'"); await pg.wait_for_timeout(900)
        for x in await pg.evaluate(CHECK,"phone" in name): bad.append(f"{name} / {v}: {x}")
      await toasts(pg,name,bad)
    await b.close()
  print("\n".join(bad) if bad else "layout check passed"); sys.exit(1 if bad else 0)
asyncio.run(main())
