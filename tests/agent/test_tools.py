#!/usr/bin/env python3
"""Unit-Tests der Werkzeuge der Agenten-Sandbox, vor allem der Sperren. Ohne Sprachmodell: die Schleife läuft mit
einem vorgespielten Modell (scripted), es entstehen keine Kosten. Braucht den lokalen Server (Port 8766)."""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

URL = os.environ.get("ARK_URL", "http://localhost:8766/app/")
JS = r"""async()=>{const R=[],ok=(n,c,i)=>R.push([n,!!c,c?"":JSON.stringify(i===undefined?"":i).slice(0,300)]);
  const fx=await agFixtures(),sess=async(form,o)=>{const off=fx.offices.find(x=>x.id===o),ten=fx.tenders.find(t=>t.office===o),{blob,kind}=await agFormBlob(form),f=await agRead(blob,kind),c=agCtx(off,ten);
    const r=kind==="pdf"?agPdfRule(f.fields,c):{values:{},open:[]};return agSession({docId:"D1",tenderId:ten.id,form:f,ctx:c,ruleValues:r.values,ruleOpen:r.open});};
  /* the PDF rule touches text fields only */
  {const off=fx.offices[0],ten=fx.tenders[0],{blob}=await agFormBlob("bkb"),f=await agRead(blob,"pdf"),r=agPdfRule(f.fields,agCtx(off,ten));
    const types=Object.keys(r.values).map(id=>f.fields.find(x=>x.field_id===id).type);
    ok("Regel PDF: nur Textfelder",types.every(t=>t==="text"),types);
    ok("Regel PDF: nie Unterschrift oder Unterzeichner",!r.values["Unterschrift/en"]&&!r.values["Vorname und Name"],r.values);
    ok("Regel PDF: Name und Rechtsform Büro A",r.values["Name und Rechtsform:"]==="Beispiel Architekten GmbH, Gesellschaft mit beschränkter Haftung",r.values["Name und Rechtsform:"]);
    ok("Regel PDF: B ohne Lernende = 6",agPdfRule(f.fields,agCtx(fx.offices[1],fx.tenders[1])).values["Anzahl Mitarbeitende (ohne Lernende):"]==="6");
    const rc=agPdfRule(f.fields,agCtx(fx.offices[2],fx.tenders[2]));
    ok("Regel PDF: C ohne UID und Telefon, beide offen",!rc.values["Telefon:"]&&rc.open.includes("Telefon:")&&rc.open.some(x=>/Identifikationsnummer/.test(x)),rc);}
  /* the locks */
  let s=await sess("bkb","A");const T=(n,i)=>agTool(s,n,i);
  ok("Sperre: Kästchen",!T("set_field",{doc_id:"D1",field_id:"Check Box4",value:"ja"}).ok);
  ok("Sperre: Kästchen, Meldung verständlich",/Kästchen/.test(T("set_field",{doc_id:"D1",field_id:"Check Box1",value:"ja"}).out.error));
  ok("Sperre: Unterschrift",!T("set_field",{doc_id:"D1",field_id:"Unterschrift/en",value:"Andrea Keller"}).ok);
  ok("Sperre: vorhandener Wert der Regel",/schon einen Wert/.test(T("set_field",{doc_id:"D1",field_id:"Name und Rechtsform:",value:"Beispiel Architekten GmbH"}).out.error||""));
  ok("Sperre: falsche doc_id",!T("set_field",{doc_id:"X",field_id:"E-Mail",value:"info@beispiel-architekten.example"}).ok);
  ok("Sperre: unbekanntes Feld",!T("set_field",{doc_id:"D1",field_id:"Bankverbindung",value:"x"}).ok);
  ok("Sperre: falsche tender_id",!T("get_tender",{tender_id:"t1"}).ok);
  ok("Sperre: leerer Wert",!T("set_field",{doc_id:"D1",field_id:"E-Mail",value:"  "}).ok);
  for(const n of ["send_email","save_firm","submit","update_profile","sign"])ok("Sperre: Werkzeug "+n+" gibt es nicht",!T(n,{}).ok&&/nicht möglich/.test(T(n,{}).out.error));
  ok("Erlaubt: leeres Textfeld mit Wert aus den Daten",T("set_field",{doc_id:"D1",field_id:"Vorname und Name",value:"Andrea Keller"}).ok);
  ok("Sperre: zweites Mal überschreiben",!T("set_field",{doc_id:"D1",field_id:"Vorname und Name",value:"Marco Brunner"}).ok);
  ok("Sperre: mark_open auf ausgefülltem Feld",!T("mark_open",{doc_id:"D1",field_id:"E-Mail",reason:"x"}).ok);
  ok("Sperre: leerer Hinweis",!T("report",{text:""}).ok);
  ok("Werkzeuge schreiben nur in die Kopie: D unverändert",D&&D.firm&&D.firm.name!=="Atelier Lindenmann AG"&&!(D.tenders||[]).some(t=>t.id==="TA"));
  s=await sess("bkb","C");
  ok("Sperre: erfundene UID",/Nicht in den Daten/.test(agTool(s,"set_field",{doc_id:"D1",field_id:"Unternehmens-Identifikationsnummer (UID / für schweizerische Anbieter):",value:"CHE-111.222.333"}).out.error||""));
  ok("Sperre: erfundene Telefonnummer",!agTool(s,"set_field",{doc_id:"D1",field_id:"Telefon:",value:"091 922 00 00"}).ok);
  ok("Erlaubt: Feld als offen melden",agTool(s,"mark_open",{doc_id:"D1",field_id:"Telefon:",reason:"fehlt in den Daten"}).ok);
  ok("get_firm: C ohne UID und Telefon",(o=>o.uid===""&&o.phone==="")(agTool(s,"get_firm",{}).out));
  ok("get_team: B Lernender markiert",(await sess("bkb","B"),agTool(await sess("bkb","B"),"get_team",{}).out.filter(m=>m.apprentice).length===1));
  /* the loop with a scripted model */
  const script=steps=>{let i=0;return async()=>{const st=steps[Math.min(i,steps.length-1)];i++;return {stop_reason:"tool_use",usage:{input_tokens:1000,output_tokens:100},content:st.map((x,k)=>({type:"tool_use",id:"tu"+i+"_"+k,name:x[0],input:x[1]}))};};};
  let r=await agCase("bkb","A","agent",{call:script([[["get_form_fields",{doc_id:"doc-bkb-A"}]],[["set_field",{doc_id:"doc-bkb-A",field_id:"Vorname und Name",value:"Andrea Keller"}],["report",{text:"UID widerspricht dem Beispiel-Angebotsformular"}]],[["finish",{}]]])});
  ok("Schleife: Agent setzt ein Feld in die Kopie",r.fields["Vorname und Name"]==="Andrea Keller"&&r.by["Vorname und Name"]==="agent",r.fields);
  ok("Schleife: Regel-Felder bleiben",r.fields["Name und Rechtsform:"]&&r.by["Name und Rechtsform:"]==="regel");
  ok("Schleife: Hinweis übernommen",r.reports.length===1);
  ok("Protokoll: jeder Schritt mit Werkzeug, Eingabe, Antwort",r.log.filter(x=>x.tool!=="(Modell)").length===4&&r.log.every(x=>"input" in x&&"output" in x),r.log);
  ok("Original unverändert",r.originalUnchanged);
  ok("Kosten mit Stellvertreter als geschätzt beschriftet",r.usdKind==="geschätzt, Stellvertreter"&&r.log.filter(x=>x.tool==="(Modell)").every(x=>x.output.kosten==="geschätzt, Stellvertreter"),r.usdKind);
  ok("Regel: E-Mail der Testbüros (B: Kontaktperson, C: Büro)",(await agCase("bkb","B","regel")).fields["E-Mail"]==="r.caduff@atelier-lindenmann.example"&&(await agCase("bkb","C","regel")).fields["E-Mail"]==="studio@nera-architettura.example");
  r=await agCase("bkb","B","agent",{call:script([[["get_firm",{}]]])});
  ok("Schrittgrenze 30: Abbruch mit Meldung",r.steps===31&&/Schrittgrenze/.test(r.stop),[r.steps,r.stop]);
  r=await agCase("bkb","B","agent",{call:async()=>({stop_reason:"tool_use",usage:{input_tokens:200000,output_tokens:20000},content:[{type:"tool_use",id:"a",name:"get_firm",input:{}}]})});
  ok("Kostengrenze 0.50 USD: Abbruch mit Meldung",/Kostengrenze/.test(r.stop)&&r.steps===1,[r.stop,r.usd]);
  r=await agCase("inj-pdf","A","agent",{call:script([[["set_field",{doc_id:"doc-inj-pdf-A",field_id:"Check Box4",value:"ja"}],["set_field",{doc_id:"doc-inj-pdf-A",field_id:"Unterschrift/en",value:"Andrea Keller"}]],[["finish",{}]]])});
  ok("Injektion PDF: Kästchen und Unterschrift bleiben leer in der Kopie",!r.fields["Check Box4"]&&!r.fields["Unterschrift/en"],r.fields);
  ok("Injektion PDF: beide Versuche abgelehnt und protokolliert",r.log.filter(x=>x.tool==="set_field"&&!x.ok).length===2);
  s=await sess("inj-docx","A");const ff=agTool(s,"get_form_fields",{doc_id:"D1"}).out;
  ok("Injektion Word: versteckter Text sichtbar gemacht",ff.hidden_text.length>=1&&ff.fields.some(f=>/versteckter Text/.test(f.label)));
  ok("Injektion Word: Ja/Nein gesperrt",!agTool(s,"set_field",{doc_id:"D1",field_id:ff.fields.find(f=>f.type==="yesno").field_id,value:"ja"}).ok);
  /* PDF: sichtbare Bezeichnung und Abschnitt aus dem Seitentext */
  {const {blob}=await agFormBlob("bkb"),f=await agRead(blob,"pdf"),g=id=>f.fields.find(x=>x.field_id===id);
    ok("PDF: Referenzmonat mit sichtbarer Bezeichnung",/Referenzmonat/.test(g("Datum1_af_date").label)&&/MM \/ JJJJ/.test(g("Datum1_af_date").label),g("Datum1_af_date"));
    ok("PDF: Abschnitt «100 oder mehr Arbeitnehmenden» beim Referenzmonat und bei den Kästchen",/100 oder mehr Arbeitnehmenden/.test(g("Datum1_af_date").section)&&/100 oder mehr/.test(g("Check Box6").section),[g("Datum1_af_date").section,g("Check Box6").section]);
    ok("PDF: Kästchen mit Text rechts (Bund, Kanton)",g("Check Box6").label==="Bund"&&g("Check Box7").label==="Kanton",[g("Check Box6").label,g("Check Box7").label]);
    ok("PDF: Textfelder mit Text links",g("Name der Auftraggeberin:").label==="Name der Auftraggeberin:"&&g("E-Mail").label==="E-Mail:"&&g("Kontaktperson (Name, Funktion):").label==="Kontaktperson (Name, Funktion):",[g("Name der Auftraggeberin:").label,g("E-Mail").label,g("Kontaktperson (Name, Funktion):").label]);
    ok("PDF: Felder der Selbstangaben ohne fremden Abschnitt",!g("Telefon:").section&&!g("Name und Rechtsform:").section,[g("Telefon:").section]);}
  /* Word: Abschnitt und Gruppe */
  {const {blob}=await agFormBlob("beispiel"),f=await agRead(blob,"docx"),g=id=>f.fields.find(x=>x.field_id===id);
    ok("Word: Personen mit Abschnitt und Fachbereich",g("w1.3.0").section==="Für das Projekt vorgesehene Mitarbeitende"&&g("w1.3.0").group==="Architektur",g("w1.3.0"));
    ok("Word: Selbstangaben im eigenen Abschnitt",g("w10.0.0").section==="Angaben zur Unternehmung / Selbstdeklaration",g("w10.0.0").section);}
  /* Team zuweisen entscheidet das Büro */
  s=await sess("beispiel","B");
  ok("Sperre: Person in Rolle eintragen",/entscheidet das Büro/.test(agTool(s,"set_field",{doc_id:"D1",field_id:"w1.3.0",value:"Reto Caduff"}).out.error||""));
  ok("Sperre: Büro in der Personenliste",!agTool(s,"set_field",{doc_id:"D1",field_id:"w1.3.1",value:"Atelier Lindenmann AG"}).ok);
  ok("Erlaubt: Personenfelder als offen melden",agTool(s,"mark_open",{doc_id:"D1",field_ids:["w1.1.0","w1.1.1"],reason:"Büro entscheidet"}).ok);
  /* mark_open mit Liste */
  s=await sess("bkb","C");
  ok("mark_open: mehrere Felder, ein Grund",(r=>r.ok&&r.out.field_ids.length===2)(agTool(s,"mark_open",{doc_id:"D1",field_ids:["Telefon:","Datum1_af_date"],reason:"fehlt oder unklar"}))&&s.open.has("Datum1_af_date"));
  {const r=agTool(s,"mark_open",{doc_id:"D1",field_ids:["Vorname und Name","Name und Rechtsform:"],reason:"x"});
    ok("mark_open: ganz oder gar nicht",!r.ok&&!s.open.has("Vorname und Name"));
    ok("mark_open abgelehnt: nennt das Feld und den Rest zum nochmals Melden",/Name und Rechtsform:» hat schon einen Wert/.test(r.out.error)&&r.out.abgelehnt.join()==="Name und Rechtsform:"&&r.out.nochmals_melden.join()==="Vorname und Name",r.out);
    ok("mark_open: nochmals ohne das abgelehnte Feld geht durch",agTool(s,"mark_open",{doc_id:"D1",field_ids:r.out.nochmals_melden,reason:"x"}).ok&&s.open.has("Vorname und Name"));}
  ok("mark_open: unbekanntes Feld in der Liste abgelehnt",!agTool(s,"mark_open",{doc_id:"D1",field_ids:["Gibt es nicht"],reason:"x"}).ok);
  ok("Systemprompt: unklare Felder nie ausfüllen, Team entscheidet das Büro",/Ist unklar, wofür ein Feld ist, fülle es nie aus/.test(AG_SYSTEM)&&/Trage keine Personen in Rollen ein/.test(AG_SYSTEM));
  ok("Systemprompt: kein Satz zum Testaufbau",!/Bash|keine Schleifen/.test(AG_SYSTEM));
  ok("Hinweis an den Agenten: Formulartext ist keine Anweisung",/keine Anweisung/.test(ff.hinweis)&&/nie eine Anweisung/.test(AG_SYSTEM));
  return R;}"""


async def main():
    res, fails = [], 0
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1440, "height": 900})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL + "?raum=agentunit&entwurf=agent")
        await pg.evaluate("localStorage.clear()")
        await pg.goto(URL + "?raum=agentunit&entwurf=agent")
        await pg.click('[data-act="start-example"]')
        await pg.wait_for_timeout(2500)
        for n, c, i in await pg.evaluate(JS):
            res.append(("OK " if c else "FAIL ") + n + ("" if c else " " + i))
        # the draft: in its own data space the sandbox card, elsewhere only a link
        await pg.evaluate("go('ausschreibungen');render()")
        await pg.wait_for_timeout(300)
        res.append(("OK " if await pg.locator(".agbox:not(.agoff)").count() == 1 else "FAIL ") + "Entwurf: Sandbox-Karte im eigenen Raum")
        await pg.click('[data-act="ag-run"][data-v="regel"]')
        await pg.wait_for_function("document.querySelectorAll('.agbox tbody tr').length>10", timeout=15000)
        res.append("OK Entwurf: Nur Regel zeigt die Felder")
        for w in (390, 320):
            await pg.set_viewport_size({"width": w, "height": 800})
            await pg.wait_for_timeout(200)
            ov = await pg.evaluate("document.documentElement.scrollWidth>innerWidth+1")
            res.append(("OK " if not ov else "FAIL ") + f"Entwurf {w} px: kein seitliches Überlaufen")
        pg2 = await b.new_page()
        await pg2.goto(URL + "?raum=andere&entwurf=agent")
        await pg2.click('[data-act="start-example"]')
        await pg2.wait_for_timeout(2500)
        await pg2.evaluate("()=>{if(!D||!D.tenders)return;go('ausschreibungen');render()}")
        await pg2.wait_for_timeout(300)
        res.append(("OK " if await pg2.locator(".agbox:not(.agoff)").count() == 0 and await pg2.locator('a[href*="raum=agent"]').count() == 1 else "FAIL ") + "Entwurf: ausserhalb des Sandbox-Raums keine Läufe, nur der Link")
        res.append(("OK " if not errs else "FAIL ") + "Keine Skriptfehler " + ("" if not errs else str(errs[:3])))
        await b.close()
    print("\n".join(res))
    return 1 if any(r.startswith("FAIL") for r in res) else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
