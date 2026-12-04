#!/usr/bin/env python3
"""Erzeugt die Testdateien für den UX-Agenten im Ordner testdateien/ (nur diese darf ui.py hochladen).

- MUSTER Rechnung Meier Malerei Akonto 1.pdf: Akonto-Rechnung der Meier Malerei GmbH für MFH Seestrasse 12, BKP 285,
  CHF 12'000.00, innerhalb des Werkvertrags (CHF 34'600), mit QR-Einzahlungsschein. Gross «MUSTER» und «Testdokument,
  nicht bezahlen» im PDF. Die IBAN ist erfunden: Prüfziffer gültig, Bankenclearing 99999 (siehe TEST_IBAN).
- MUSTER Kostenvoranschlag Testprojekt.xlsx: Kostenvoranschlag nach BKP mit stimmigen Summen (Vorlage der App).
- MUSTER Handelsregisterauszug.pdf: neuer Auszug für das Beispielbüro (Ziel 7), Datum heute, gross «MUSTER».

Braucht den lokalen Server im Repo (python3 -m http.server 8766 --bind 127.0.0.1); die Dateien entstehen mit den
Bibliotheken der App (jsPDF, qrcode-gen, SheetJS) im Browser.
"""
import base64, os, sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "testdateien")
URL = os.environ.get("ARK_URL", "http://127.0.0.1:8766/app/") + "?raum=uxtestdateien"


def iban(country, bban):
    s = bban + country + "00"
    n = int("".join(str(int(c, 36)) for c in s))
    return f"{country}{98 - n % 97:02d}{bban}"


TEST_IBAN = iban("CH", "99999" + "000000012345")  # erfunden, keine echte Bankverbindung

JS = r"""async([ib])=>{await libsPDF();await libXLSX();const {jsPDF}=window.jspdf,doc=new jsPDF({unit:"mm",format:"a4"});
  const T=(t,x,y,o)=>doc.text(String(t),x,y,o||{}),font=(sz,b)=>{doc.setFont("helvetica",b?"bold":"normal");doc.setFontSize(sz);};
  const C={name:"Meier Malerei GmbH",street:"Werkstrasse",nr:"7",zip:"8810",city:"Horgen"},Db={name:"Beispiel Architekten GmbH",street:"Zugerstrasse",nr:"18",zip:"8820",city:"Wädenswil"};
  const no="MM-2026-117",date="2026-12-01",amt=12000;
  /* Briefkopf und Rechnung */
  font(14,true);T(C.name,20,22);font(9);T(C.street+" "+C.nr+", "+C.zip+" "+C.city+" · 044 000 00 00 · test@meier-malerei.example",20,28);
  font(10);[Db.name,"Bauleitung MFH Seestrasse 12",Db.street+" "+Db.nr,Db.zip+" "+Db.city].forEach((l,i)=>T(l,120,48+i*5));
  font(9);T("Horgen, 01.12.2026",120,72);
  font(15,true);T("Akontorechnung Nr. 1",20,88);
  font(10);T("Rechnung "+no+" · Objekt: MFH Seestrasse 12 · BKP 285 Malerarbeiten",20,96);T("Werkvertrag vom 15.09.2026 über CHF 34'600.00",20,102);
  let y=116;const row=(a,b,bold)=>{font(10,bold);T(a,20,y);T(b,190,y,{align:"right"});y+=7;};
  row("Akonto 1, Malerarbeiten gemäss Werkvertrag","11'100.83");row("MWST 8.1 %","899.17");doc.line(20,y-4,190,y-4);row("Total","CHF 12'000.00",true);
  font(9);T("Zahlbar innert 30 Tagen netto.",20,y+6);
  /* MUSTER */
  doc.setTextColor(200,30,30);font(70,true);T("MUSTER",105,150,{align:"center",angle:30});font(12,true);T("Testdokument für arkitecton, nicht bezahlen. Erfundene IBAN.",105,172,{align:"center"});doc.setTextColor(0,0,0);
  /* QR-Einzahlungsschein */
  const Y=192;doc.setLineDashPattern([1,1],0);doc.line(0,Y,210,Y);doc.line(62,Y,62,297);doc.setLineDashPattern([],0);
  const bill="//S1/10/"+no+"/11/261201/30/000000000/32/8.1/40/0:30";
  const pay=["SPC","0200","1",ib,"S",C.name,C.street,C.nr,C.zip,C.city,"CH","","","","","","","",amt.toFixed(2),"CHF","S",Db.name,Db.street,Db.nr,Db.zip,Db.city,"CH","NON","","Akonto 1 Malerarbeiten MFH Seestrasse 12, Rechnung "+no,"EPD",bill].join("\n");
  qrcode.stringToBytes=qrcode.stringToBytesFuncs["UTF-8"];const q=qrcode(0,"M");q.addData(pay,"Byte");q.make();
  const n=q.getModuleCount(),qs=46,m=qs/n,qx=67,qy=Y+17;doc.setFillColor(0,0,0);
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(q.isDark(r,c))doc.rect(qx+c*m,qy+r*m,m+.01,m+.01,"F");
  const cx=qx+qs/2,cy=qy+qs/2;doc.setFillColor(255,255,255);doc.rect(cx-3.5,cy-3.5,7,7,"F");doc.setFillColor(0,0,0);doc.rect(cx-3.1,cy-3.1,6.2,6.2,"F");doc.setFillColor(255,255,255);doc.rect(cx-.65,cy-2.2,1.3,4.4,"F");doc.rect(cx-2.2,cy-.65,4.4,1.3,"F");
  const fib=ib.replace(/(.{4})/g,"$1 ").trim();
  font(11,true);T("Empfangsschein",5,Y+10);T("Zahlteil",67,Y+10);
  let py=Y+10;const blk=(h,ls)=>{font(8,true);T(h,118,py);py+=4;font(10);ls.forEach(l=>{T(l,118,py);py+=4.4;});py+=2.5;};
  blk("Konto / Zahlbar an",[fib,C.name,C.street+" "+C.nr,C.zip+" "+C.city]);blk("Zusätzliche Informationen",["Akonto 1, Rechnung "+no]);blk("Zahlbar durch",[Db.name,Db.street+" "+Db.nr,Db.zip+" "+Db.city]);
  font(8,true);T("Währung",67,Y+68);T("Betrag",87,Y+68);font(10);T("CHF",67,Y+73);T("12 000.00",87,Y+73);
  font(8);[fib,C.name,C.zip+" "+C.city].forEach((l,i)=>T(l,5,Y+18+i*4));T("CHF  12 000.00",5,Y+72);
  const u8=new Uint8Array(doc.output("arraybuffer"));let bs="";for(let i=0;i<u8.length;i+=0x8000)bs+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));const pdf=btoa(bs);
  /* Kostenvoranschlag: Vorlage der App, stimmige Summen */
  const ws=XLSX.utils.aoa_to_sheet(kvTemplate(false)),wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Kostenvoranschlag");
  const xl=XLSX.write(wb,{type:"base64",bookType:"xlsx"});
  /* Handelsregisterauszug (Ziel 7) */
  const h=new jsPDF({unit:"mm",format:"a4"});h.setFont("helvetica","bold");h.setFontSize(15);h.text("Handelsregisterauszug",20,25);
  h.setFont("helvetica","normal");h.setFontSize(10);["Beispiel Architekten GmbH","Zugerstrasse 18, 8820 Wädenswil","Rechtsform: Gesellschaft mit beschränkter Haftung","Auszug vom "+fdate(iso(TODAY))].forEach((l,i)=>h.text(l,20,38+i*6));
  h.setTextColor(200,30,30);h.setFont("helvetica","bold");h.setFontSize(70);h.text("MUSTER",105,150,{align:"center",angle:30});h.setFontSize(12);h.text("Testdokument für arkitecton, kein amtlicher Auszug.",105,172,{align:"center"});
  const u2=new Uint8Array(h.output("arraybuffer"));let b2="";for(let i=0;i<u2.length;i+=0x8000)b2+=String.fromCharCode.apply(null,u2.subarray(i,i+0x8000));
  return {pdf,xl,pay,hr:btoa(b2)};}"""


def main():
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page()
        pg.goto(URL)
        pg.wait_for_timeout(1200)
        r = pg.evaluate(JS, [TEST_IBAN])
        b.close()
    open(os.path.join(OUT, "MUSTER Rechnung Meier Malerei Akonto 1.pdf"), "wb").write(base64.b64decode(r["pdf"]))
    open(os.path.join(OUT, "MUSTER Kostenvoranschlag Testprojekt.xlsx"), "wb").write(base64.b64decode(r["xl"]))
    open(os.path.join(OUT, "MUSTER Handelsregisterauszug.pdf"), "wb").write(base64.b64decode(r["hr"]))
    print("Test-IBAN (erfunden):", TEST_IBAN)
    print("Dateien:", ", ".join(sorted(os.listdir(OUT))))
    return 0


if __name__ == "__main__":
    sys.exit(main())
