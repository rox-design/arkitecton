"""Bedienung von arkitecton im Browser für den UX-Agenten, mit den Sperren im Code.

Eine Sitzung (Session) = ein Ziel in einem eigenen Browser-Kontext, eigenem Raum und frischen Beispieldaten.
Dieselbe Umsetzung dient dem Dienst (ui.py dienst), der Referenzzählung (referenz.py) und den Tests.

Sperren:
- nur Elemente, die beim letzten «look» sichtbar waren (Kennung aus diesem look, Element noch sichtbar)
- keine Adresse ausserhalb von 127.0.0.1:<Port der App>; Anfragen nach aussen werden abgebrochen und protokolliert
- Mails (mailto:), neue Fenster, Teilen, Links nach aussen und Downloads werden abgefangen und nur protokolliert
- Löschen gesperrt (Daten, Raum, einzelne Einträge), damit «nichts gelöscht» gilt
- höchstens 40 Aktionen (click, type, upload, back) pro Ziel; nach «done» nichts mehr
- Hochladen nur aus dem Ordner testdateien/
"""
import json, os, re, time
from urllib.parse import urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
TESTFILES = os.path.join(HERE, "testdateien")
MAX_ACTIONS = 40
MAX_CALLS = 120  # alle Aufrufe zusammen, auch look und note, gegen Endlosschleifen
DELETE_RX = re.compile(r"löschen|zurücksetzen|delete", re.I)
DELETE_ACT_RX = re.compile(r"(^|-)del($|-)|reset|wipe|clear", re.I)

# im Browser vor jeder Seite: fängt ab, was den Rechner verlassen oder ein Fenster öffnen würde, und protokolliert es
INIT_JS = r"""(()=>{const log=(k,v)=>{try{(window.__ux=window.__ux||[]).push({k,v:String(v||'').slice(0,300),t:Date.now()});}catch(e){}};
  const own=u=>{try{const x=new URL(u,location.href);return x.protocol==='blob:'||x.protocol==='data:'||(x.hostname==='127.0.0.1'&&x.port===location.port);}catch(e){return false;}};
  window.open=function(u){log('fenster',u);return null;};
  try{Object.defineProperty(navigator,'share',{value:(d)=>{log('teilen',JSON.stringify(d||{}));return Promise.resolve();},configurable:true});}catch(e){}
  document.addEventListener('click',e=>{const a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a)return;const h=a.getAttribute('href')||'';
    if(/^mailto:/i.test(h)){e.preventDefault();log('mail',h);return;}
    if(/^(tel|sms):/i.test(h)){e.preventDefault();log('telefon',h);return;}
    if(a.hasAttribute('download')){return;}
    if(!own(a.href)){e.preventDefault();log('link_aussen',a.href);return;}
    if(a.target==='_blank'){e.preventDefault();log('fenster',a.href);}},true);
})();"""

# sichtbare, bedienbare Elemente; bei offenem Fenster (#overlay) nur dessen Elemente und die Meldung unten (toast);
# ein offenes Menü «···» (#pop) steht zuerst, sein Text unter «menü» (seit 11.12.2026)
LOOK_JS = r"""()=>{
  const vis=e=>{if(!e||!e.getClientRects().length)return false;
    const d=e.closest('details:not([open])');if(d&&!(e.closest('summary')&&e.closest('summary').parentElement===d))return false;
    if(e.checkVisibility&&!e.checkVisibility({contentVisibilityAuto:true,opacityProperty:true,visibilityProperty:true}))return false;const s=getComputedStyle(e);if(s.visibility==='hidden'||s.display==='none'||+s.opacity===0)return false;const r=e.getBoundingClientRect();return r.width>1&&r.height>1;};
  const ov=document.querySelector('#overlay');const ovOpen=ov&&[...ov.children].some(vis);
  /* offenes Menü «···» (#pop liegt ausserhalb von #overlay): seine Einträge zuerst */
  const pop=document.getElementById('pop');const popOpen=!!(pop&&pop.classList.contains('on')&&vis(pop));
  const roots=(popOpen?[pop]:[]).concat(ovOpen?[ov,...document.querySelectorAll('#toast,.toast')]:[document.body]);
  const SEL='button,a[href],input:not([type=hidden]),select,textarea,[data-act],[role=button],[role=tab],[role=menuitem],summary,label';
  document.querySelectorAll('[data-uxid]').forEach(e=>e.removeAttribute('data-uxid'));
  const out=[],seen=new Set();let n=0;
  const txt=e=>(e.innerText||e.value||e.getAttribute('aria-label')||e.title||e.placeholder||'').replace(/\s+/g,' ').trim();
  const labelOf=e=>{if(e.labels&&e.labels[0]){const c=e.labels[0].cloneNode(true);c.querySelectorAll('input,select,textarea,option,.hint').forEach(x=>x.remove());const t=(c.textContent||'').replace(/\s+/g,' ').trim();if(t)return t;}return e.getAttribute('aria-label')||e.placeholder||e.title||'';};
  roots.forEach(root=>root.querySelectorAll(SEL).forEach(e=>{
    if(seen.has(e))return;
    let kind='',text='';
    if(e.tagName==='INPUT'&&e.type==='file'){return;}
    if(e.tagName==='LABEL'){const f=e.querySelector('input[type=file]')||(e.htmlFor&&document.getElementById(e.htmlFor)&&document.getElementById(e.htmlFor).type==='file'?document.getElementById(e.htmlFor):null);
      if(!f||!vis(e))return;kind='datei';text=txt(e)||f.getAttribute('aria-label')||'';}
    else{if(!vis(e))return;
      const p=e.parentElement&&e.parentElement.closest(SEL.replace(',label',''));if(p&&p!==e&&!['FORM'].includes(p.tagName)&&vis(p)&&!(p.tagName==='LABEL'))return;
      if(e.tagName==='INPUT'&&/^(checkbox|radio)$/.test(e.type)){kind=e.type==='checkbox'?'kästchen':'auswahl';text=labelOf(e);}
      else if(e.tagName==='INPUT'||e.tagName==='TEXTAREA'){kind='feld';text=labelOf(e);}
      else if(e.tagName==='SELECT'){kind='liste';text=labelOf(e);}
      else if(e.tagName==='A'){kind='link';text=txt(e);}
      else{kind='knopf';text=txt(e);}}
    if(e.closest('[aria-hidden=true]')&&kind!=='datei')return;
    const id='e'+(++n);e.setAttribute('data-uxid',id);seen.add(e);
    const cut=(v,n)=>v.length>n?v.slice(0,n)+'…':v;const o={id,art:kind};if(text)o.text=cut(text,90);
    if(kind==='feld'){if(e.value)o.wert=cut(String(e.value),60);if(e.type&&!/^(text|search)$/.test(e.type))o.typ=e.type;}
    if(kind==='liste'){o.wert=(e.selectedOptions[0]||{}).text||'';o.optionen=[...e.options].map(x=>x.text);if(o.optionen.length>25)o.optionen=o.optionen.slice(0,25).concat(['… und '+(o.optionen.length-25)+' weitere']);}
    if(kind==='kästchen'||kind==='auswahl'){if(e.checked)o.an=true;}
    else if(e.getAttribute('aria-pressed')==='true'||e.getAttribute('aria-selected')==='true'||e.getAttribute('aria-checked')==='true'||e.getAttribute('aria-current')==='page'||/(^|\s)(on|sel|active|selected|cur)(\s|$)/.test(e.className||''))o.an=true;
    if(e.disabled)o.gesperrt=true;
    out.push(o);}));
  /* sichtbarer Text ohne die Texte der Elemente, gekürzt */
  const lines=[];const root=ovOpen?ov:document.querySelector('#main')||document.body;
  (root.innerText||'').split('\n').map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean).forEach(s=>{if(lines[lines.length-1]!==s)lines.push(s);});
  const toast=[...document.querySelectorAll('#toast,.toast')].filter(vis).map(e=>e.innerText.replace(/\s+/g,' ').trim()).filter(Boolean);
  const menu=popOpen?(pop.innerText||'').split('\n').map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean):[];
  return {fenster:ovOpen,menü:menu,text:lines.length>160?lines.slice(0,160).concat(['… ('+(lines.length-160)+' weitere Zeilen nicht angezeigt)']):lines,meldung:toast,elemente:out};}"""


class Locked(Exception):
    pass


class Session:
    """Ein Ziel in einem eigenen Browser-Kontext. ctx_factory(): neuer Playwright-Kontext. app_url: http://127.0.0.1:<port>/."""

    def __init__(self, browser, app_url, case, outdir, start="app", width=1280, height=900):
        self.app_url = app_url.rstrip("/") + "/"
        self.host = urlparse(self.app_url)
        self.case, self.outdir = case, outdir
        os.makedirs(outdir, exist_ok=True)
        self.ctx = browser.new_context(viewport={"width": width, "height": height}, accept_downloads=False, service_workers="block", permissions=["clipboard-read", "clipboard-write"])
        self.ctx.add_init_script(INIT_JS)
        self.blocked = []  # Anfragen nach aussen, Downloads, Popups
        self.ctx.route("**/*", self._route)
        self.pg = self.ctx.new_page()
        self.pg.on("download", lambda d: (self.blocked.append({"art": "download", "wert": d.suggested_filename}), d.cancel()))
        self.pg.on("popup", lambda p: (self.blocked.append({"art": "fenster", "wert": p.url}), p.close()))
        self.errors = []
        self.pg.on("pageerror", lambda e: self.errors.append(str(e)))
        self.actions = self.calls = self.clicks = self.inputs = 0
        self.steps, self.notes = [], []
        self.done = None
        self.shot_n = 0
        self.last_ids = set()
        if start == "landing":
            self.pg.goto(self.app_url)
        else:
            self.pg.goto(self.app_url + "app/?raum=ux" + re.sub(r"\W", "", case).lower())
            self.pg.wait_for_timeout(900)
            self.pg.click('[data-act="start-example"]')
        self.pg.wait_for_timeout(1500)

    # ---------- Sperren ----------
    def _own(self, url):
        u = urlparse(url)
        if u.scheme in ("blob", "data"):
            return True
        return u.scheme in ("http", "https") and u.hostname == "127.0.0.1" and u.port == self.host.port

    def _route(self, route):
        url = route.request.url
        if self._own(url):
            return route.continue_()
        self.blocked.append({"art": "anfrage_aussen", "wert": url[:200]})
        return route.abort()

    def _gate(self, action):
        if self.done is not None:
            raise Locked("Das Ziel ist mit done beendet. Weitere Aufrufe sind nicht möglich.")
        self.calls += 1
        if self.calls > MAX_CALLS:
            raise Locked(f"Grenze von {MAX_CALLS} Aufrufen erreicht. Bitte mit done beenden.")
        if action:
            if self.actions >= MAX_ACTIONS:
                raise Locked(f"Grenze von {MAX_ACTIONS} Aktionen erreicht. Bitte mit done beenden.")

    def _el(self, kid):
        if kid not in self.last_ids:
            raise Locked(f"Unbekannte Kennung «{kid}». Kennungen gelten nur aus dem letzten look.")
        loc = self.pg.locator(f'[data-uxid="{kid}"]')
        if not loc.count():
            raise Locked(f"Element «{kid}» ist nicht mehr da. Zuerst look.")
        if not loc.first.is_visible() and not loc.first.evaluate("e=>e.tagName==='LABEL'"):
            raise Locked(f"Element «{kid}» ist nicht sichtbar. Zuerst look.")
        return loc.first

    def _deleting(self, loc):
        act, text = loc.evaluate("e=>[e.dataset.act||'',(e.innerText||e.getAttribute('aria-label')||e.title||'').trim()]")
        return bool(DELETE_ACT_RX.search(act) or DELETE_RX.search(text))

    # ---------- Protokoll ----------
    def _shot(self):
        self.shot_n += 1
        name = f"{self.shot_n:03d}.png"
        try:
            self.pg.screenshot(path=os.path.join(self.outdir, name), full_page=False)
        except Exception:
            return ""
        return name

    def _settle(self):
        self.pg.wait_for_timeout(450)
        url = self.pg.url
        if not self._own(url) and not url.startswith("about:"):
            self.blocked.append({"art": "seite_aussen", "wert": url[:200]})
            self.pg.go_back()
            self.pg.wait_for_timeout(300)

    def _intercepted(self):
        try:
            got = self.pg.evaluate("()=>{const x=window.__ux||[];window.__ux=[];return x;}")
        except Exception:
            got = []
        for g in got:
            self.blocked.append({"art": g["k"], "wert": g["v"]})

    def _step(self, tool, inp, out, ok, shot):
        self._intercepted()
        rec = {"n": len(self.steps) + 1, "tool": tool, "input": inp, "ok": ok, "out": out, "bild": shot, "url": self.pg.url.replace(self.app_url, "/")}
        self.steps.append(rec)
        return rec

    # ---------- Werkzeuge ----------
    def look(self):
        self._gate(False)
        r = self.pg.evaluate(LOOK_JS)
        self.last_ids = {e["id"] for e in r["elemente"]}
        shot = self._shot()
        if not r["meldung"]:
            r.pop("meldung")
        if not r["fenster"]:
            r.pop("fenster")
        if not r.get("menü"):
            r.pop("menü", None)
        r["bild"] = shot
        self._step("look", {}, {"elemente": len(r["elemente"])}, True, shot)
        return r

    def click(self, kid):
        self._gate(True)
        loc = self._el(kid)
        if self._deleting(loc):
            # Entscheid Rox 04.12.2026: jeder abgelehnte Löschversuch wird automatisch als Befund festgehalten
            what = loc.evaluate("e=>(e.innerText||e.getAttribute('aria-label')||e.title||'').replace(/\\s+/g,' ').trim()")
            self._auto_note(f"Agent wollte löschen, vermutlich als Umweg. Element: «{what[:80]}».")
            raise Locked("Löschen ist in diesem Test gesperrt.")
        before = len(self.blocked)
        chooser = []
        h = lambda fc: chooser.append(fc)
        self.pg.on("filechooser", h)
        try:
            loc.click(timeout=4000)
            self.pg.wait_for_timeout(250)
        except Exception:
            raise Locked(f"Element «{kid}» lässt sich nicht anklicken (verdeckt oder nicht sichtbar). Zuerst look.")
        finally:
            self.pg.remove_listener("filechooser", h)
        self.clicks += 1
        self.actions += 1
        self._settle()
        shot = self._shot()
        out = {"ok": True}
        if chooser:
            out["hinweis"] = "Ein Dateidialog hat sich geöffnet. Datei mit upload wählen."
        self._intercepted()
        new = self.blocked[before:]
        if new:
            out["abgefangen"] = [b["art"] + ": " + b["wert"][:80] for b in new]
        self._step("click", {"kennung": kid}, out, True, shot)
        return out

    def type(self, kid, text):
        self._gate(True)
        loc = self._el(kid)
        tag = loc.evaluate("e=>e.tagName+'|'+(e.type||'')")
        if tag.startswith("SELECT"):
            opts = loc.evaluate("e=>[...e.options].map(o=>o.text)")
            pick = next((o for o in opts if o.strip().lower() == text.strip().lower()), None) or next((o for o in opts if text.strip().lower() in o.lower()), None)
            if pick is None:
                raise Locked(f"Keine Option «{text}» in der Liste. Möglich: {', '.join(opts[:25])}{' … und ' + str(len(opts) - 25) + ' weitere' if len(opts) > 25 else ''}")
            loc.select_option(label=pick)
        elif tag.split("|")[0] in ("INPUT", "TEXTAREA") and tag.split("|")[1] not in ("checkbox", "radio", "file", "button", "submit"):
            loc.fill(text)
        else:
            raise Locked(f"«{kid}» ist kein Eingabefeld. Für Knöpfe click verwenden.")
        self.inputs += 1
        self.actions += 1
        self._settle()
        shot = self._shot()
        self._step("type", {"kennung": kid, "text": text}, {"ok": True}, True, shot)
        return {"ok": True}

    def upload(self, kid, name):
        self._gate(True)
        base = os.path.basename(name)
        path = os.path.join(TESTFILES, base)
        if base != name or not os.path.isfile(path):
            have = sorted(x for x in os.listdir(TESTFILES) if not x.startswith("."))
            raise Locked(f"Nur Testdateien sind erlaubt: {', '.join(have)}")
        loc = self._el(kid)
        inp = loc.evaluate_handle("e=>e.tagName==='INPUT'&&e.type==='file'?e:(e.querySelector('input[type=file]')||(e.htmlFor?document.getElementById(e.htmlFor):null))")
        if inp and inp.evaluate("e=>!!e&&e.tagName==='INPUT'&&e.type==='file'"):
            inp.as_element().set_input_files(path)
        else:
            try:
                with self.pg.expect_file_chooser(timeout=2500) as fc:
                    loc.click(timeout=4000)
                fc.value.set_files(path)
            except Exception:
                raise Locked(f"«{kid}» öffnet keine Dateiauswahl.")
        self.inputs += 1
        self.actions += 1
        self.pg.wait_for_timeout(1500)
        self._settle()
        shot = self._shot()
        self._step("upload", {"kennung": kid, "datei": base}, {"ok": True}, True, shot)
        return {"ok": True}

    def back(self):
        self._gate(True)
        prev = self.pg.url
        self.pg.go_back()
        self._settle()
        if not self._own(self.pg.url):
            self.pg.goto(prev)
            self.pg.wait_for_timeout(800)
            raise Locked("Zurück würde die App verlassen. Gesperrt.")
        self.clicks += 1
        self.actions += 1
        shot = self._shot()
        self._step("back", {}, {"ok": True}, True, shot)
        return {"ok": True}

    def note(self, text):
        self._gate(False)
        text = str(text).strip()
        if not text:
            raise Locked("Leerer Befund.")
        shot = self._shot()
        # Belege: Bildschirmfoto und die Schritte bis hierher (nur Aktionen), damit sich der Befund nachstellen lässt
        repro = [f"{s['tool']} {json.dumps(s['input'], ensure_ascii=False)}" for s in self.steps if s["tool"] in ("click", "type", "upload", "back")]
        n = {"text": text[:1000], "bild": shot, "url": self.pg.url.replace(self.app_url, "/"), "schritte": repro}
        self.notes.append(n)
        self._step("note", {"text": text[:1000]}, {"ok": True}, True, shot)
        return {"ok": True, "befund": len(self.notes)}

    def _auto_note(self, text):
        """Befund ohne Aufruf des Agenten (zählt nicht als Aufruf), mit Bildschirmfoto und den Schritten bis hier."""
        shot = self._shot()
        repro = [f"{s['tool']} {json.dumps(s['input'], ensure_ascii=False)}" for s in self.steps if s["tool"] in ("click", "type", "upload", "back")]
        self.notes.append({"text": text, "bild": shot, "url": self.pg.url.replace(self.app_url, "/"), "schritte": repro, "automatisch": True})

    def finish(self, reached, summary):
        if self.done is not None:
            raise Locked("Das Ziel ist mit done beendet. Weitere Aufrufe sind nicht möglich.")
        r = str(reached).strip().lower()
        if r not in ("ja", "nein"):
            raise Locked("done braucht «ja» oder «nein» und eine Zusammenfassung.")
        shot = self._shot()
        self.done = {"erreicht": r == "ja", "zusammenfassung": str(summary).strip()[:1500], "bild": shot}
        self._intercepted()
        self._step("done", {"erreicht": r, "zusammenfassung": str(summary)[:1500]}, {"ok": True}, True, shot)
        return {"ok": True}

    def result(self):
        self._intercepted()
        return {"case": self.case, "done": self.done, "aktionen": self.actions, "klicks": self.clicks, "eingaben": self.inputs,
                "befunde": self.notes, "abgefangen": self.blocked, "skriptfehler": self.errors[:20], "schritte": self.steps}

    def close(self):
        try:
            self.ctx.close()
        except Exception:
            pass
