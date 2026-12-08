"""Payment release with its own QR payment part.
Reads every QR code from the generated PDFs (rendered at 200 dpi, OpenCV) and checks each payment QR
against the independent Python library «qrbill» (validates IBAN, reference, amount, addresses per the SIX guidelines)
and field by field against the payload qrbill builds from the same data."""
import asyncio,os,sys,subprocess,tempfile,glob
import cv2,qrbill
from playwright.async_api import async_playwright
R=[]
def ok(name,cond,info=''):R.append(('OK ' if cond else 'FAIL ')+name+(' '+str(info) if info else ''))
TMP=tempfile.mkdtemp()
def qrs(pdf):
  """all decoded QR texts per page"""
  for f in glob.glob(TMP+'/pg-*'):os.remove(f)
  subprocess.run(['pdftoppm','-r','200','-png',pdf,TMP+'/pg'],check=True)
  out=[];det=cv2.QRCodeDetector()
  for f in sorted(glob.glob(TMP+'/pg-*.png')):
    img=cv2.imread(f);okk,txt,_,_=det.detectAndDecodeMulti(img)
    out.append([t for t in (txt if okk else []) if t])
  return out
def six(t):
  l=t.replace('\r\n','\n').split('\n')
  adr=lambda o:{'name':l[o+1],'street':l[o+2],'house_num':l[o+3],'pcode':l[o+4],'city':l[o+5],'country':l[o+6]}
  b=qrbill.QRBill(account=l[3],creditor=adr(4),amount=l[18],currency=l[19],debtor=adr(20) if l[20] else None,
    reference_number=l[28] or None,additional_information=l[29])
  ref=b.qr_data().replace('\r\n','\n')
  return ref==t.replace('\r\n','\n'),l
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch();ctx=await b.new_context(viewport={'width':1280,'height':900},accept_downloads=True,locale='de-CH')
    pg=await ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto('http://localhost:8766/app/?raum=qrp');await pg.evaluate('localStorage.clear()');await pg.goto('http://localhost:8766/app/?raum=qrp')
    await pg.click('[data-act="start-example"]');await pg.wait_for_timeout(3500)
    async def pdf(js,name):
      async with pg.expect_download(timeout=30000) as d: await pg.evaluate(js)
      f=os.path.join(TMP,name);await (await d.value).save_as(f);return f
    # an approved invoice with retention, an original attached and a read QR code
    iid=await pg.evaluate("(D.invoices.find(i=>i.status==='frei'&&i.qr&&invFile(i)&&r2(payout(i))!==r2(i.gross))||{}).id")
    ok('Beispiel: freigegebene Rechnung mit Rückbehalt, Original und gelesenem QR',bool(iid))
    if iid:
      pay,gross,sealno=await pg.evaluate(f"[payout(INV('{iid}')).toFixed(2),INV('{iid}').gross.toFixed(2),'']")
      f=await pdf(f"payPDF(INV('{iid}'))",'single.pdf');pages=qrs(f)
      spc=[(n,t) for n,ts in enumerate(pages) for t in ts if t.startswith('SPC')]
      ok('Einzeln: genau ein QR-Code zum Zahlen',len(spc)==1,[(n,t.split(chr(10))[18] if chr(10) in t else '') for n,t in spc])
      if spc:
        n,t=spc[0];same,l=six(t)
        ok('Einzeln: QR-Zahlteil gültig nach SIX (Bibliothek qrbill)',same,l[:4])
        ok('Einzeln: Betrag = freigegeben, nicht Rechnungsbetrag',l[18]==pay and l[18]!=gross,(l[18],pay,gross))
        ok('Einzeln: Mitteilung nennt Zahlungsfreigabe und Rückbehalt','Zahlungsfreigabe ZA-' in l[29] and 'Rückbehalt CHF' in l[29],l[29])
        ok('Einzeln: Zahlteil auf Seite 2',n==1,n)
      p1=subprocess.run(['pdftotext','-f','1','-l','2',f,'-'],capture_output=True,text=True).stdout
      ok('Einzeln: Echtheit-Code oben rechts auf Seite 1 und 2, nicht abgedeckt',p1.count('Echtheit prüfen')==2)
      txt=subprocess.run(['pdftotext',f,'-'],capture_output=True,text=True).stdout
      orig=pages[2] if len(pages)>2 else []
      ok('Einzeln: Original ohne Zahlteil, kein QR-Code darauf',len(pages)>=3 and not any(t.startswith('SPC') for t in orig),[t[:20] for t in orig])
      ok('Einzeln: Vermerk «Zahlteil entfernt, Zahlung mit dem Zahlteil auf Seite 2»','Zahlteil entfernt, Zahlung mit dem Zahlteil auf Seite 2' in txt)
      ok('Einzeln: kein zweiter Betrag zum Abtippen auf dem Original',subprocess.run(['pdftotext','-f','3','-l','3',f,'-'],capture_output=True,text=True).stdout.count(nf_gross)==0 if (nf_gross:=f"{float(gross):,.2f}".replace(',',"'")) else True)
      ok('Einzeln: Zahlteil mit Empfangsschein','Empfangsschein' in txt and 'Zahlteil' in txt)
    # an original without a recognisable payment part and a photo: unchanged, with the note
    for kind in ('pdf','png'):
      xid=await pg.evaluate(f"""(async()=>{{const i=D.invoices.find(i=>i.status==='frei'&&(!invFile(i)||/^Test\\./.test(invFile(i).name)));if(!i)return null;D.docs=(D.docs||[]).filter(d=>!(d.ref===i.id&&/^Test\\./.test(d.name)));
        let b;if('{kind}'==='pdf'){{await libsPDF();const d=new window.jspdf.jsPDF();d.text('Rechnung ohne Zahlteil',20,20);b=new Blob([d.output('arraybuffer')],{{type:'application/pdf'}});}}
        else{{const c=document.createElement('canvas');c.width=600;c.height=800;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,600,800);x.fillStyle='#000';x.fillText('Foto einer Rechnung',40,40);b=await new Promise(r=>c.toBlob(r,'image/png'));}}
        const id=newId('f');await FDB.put(id,b);DOCS().push({{id,scope:'inv',ref:i.id,name:'Test.{kind}',type:b.type,size:b.size,date:i.date}});return i.id;}})()""")
      if xid:
        f=await pdf(f"payPDF(INV('{xid}'))",kind+'x.pdf');txt=subprocess.run(['pdftotext',f,'-'],capture_output=True,text=True).stdout
        ok(f'Original {kind} ohne erkennbaren Zahlteil: unverändert, Vermerk','Zahlung nur mit dem Zahlteil der Zahlungsfreigabe' in txt)
    # same amount: original unchanged, still only one payment QR? (two codes with the same amount are allowed)
    eid=await pg.evaluate("(D.invoices.find(i=>i.status==='frei'&&i.qr&&invFile(i)&&r2(payout(i))===r2(i.gross))||{}).id")
    if eid:
      f=await pdf(f"payPDF(INV('{eid}'))",'same.pdf');txt=subprocess.run(['pdftotext',f,'-'],capture_output=True,text=True).stdout
      amts={t.replace('\r\n','\n').split('\n')[18] for ts in qrs(f) for t in ts if t.startswith('SPC')}
      ok('Gleicher Betrag: auch hier Original ohne Zahlteil, ein QR-Code','Zahlteil entfernt' in txt and len(amts)==1,amts)
    # no read QR code: no payment QR, manual text
    mid=await pg.evaluate("(()=>{const i=D.invoices.find(i=>i.status==='frei');if(!i)return null;i.__q=i.qr;delete i.qr;return i.id})()")
    if mid:
      f=await pdf(f"payPDF(INV('{mid}'))",'manual.pdf');txt=subprocess.run(['pdftotext',f,'-'],capture_output=True,text=True).stdout
      spc=[t for ts in qrs(f) for t in ts if t.startswith('SPC')]
      own=[t for t in spc if 'Zahlungsfreigabe' in t]
      ok('Ohne gelesenen QR: kein eigener Zahlteil, Text manuell',not own and 'Zahlung manuell gemäss Originalrechnung, Betrag: CHF' in txt,len(own))
      await pg.evaluate(f"(()=>{{const i=INV('{mid}');if(i.__q)i.qr=i.__q;delete i.__q;}})()")
    # collective PDF: one payment part per invoice on its own page, each valid, no total
    li=await pg.evaluate("PIx().filter(i=>i.status==='frei').map(i=>[i.id,payout(i).toFixed(2),!!(i.qr&&i.qr.iban)])")
    f=await pdf("payPDFAll(PIx().filter(i=>i.status==='frei'))",'all.pdf');pages=qrs(f)
    spc=[(n,t) for n,ts in enumerate(pages) for t in ts if t.startswith('SPC')]
    want=sorted(a for _,a,q in li if q)
    got=sorted(t.replace('\r\n','\n').split('\n')[18] for _,t in spc)
    ok('Sammel-PDF: pro Rechnung mit gelesenem QR ein Zahlteil mit ihrem Betrag',got==want,(got,want))
    ok('Sammel-PDF: jeder Zahlteil auf eigener Seite',len({n for n,_ in spc})==len(spc))
    ok('Sammel-PDF: alle Zahlteile gültig nach SIX',all(six(t)[0] for _,t in spc))
    tot=await pg.evaluate("r2(PIx().filter(i=>i.status==='frei').reduce((a,i)=>a+payout(i),0)).toFixed(2)")
    txt=subprocess.run(['pdftotext',f,'-'],capture_output=True,text=True).stdout
    ok('Sammel-PDF: Total zur Zahlung als Übersicht, ohne QR-Code über das Total','Total zur Zahlung' in txt and len(spc)==len(want) and (len(li)<2 or not any(t.replace(chr(13),'').split(chr(10))[18]==tot for _,t in spc)),(tot,len(li)))
    ok('keine Fehler',not errs,errs[:2])
    await b.close()
  for r in R:print(r)
  sys.exit(1 if any(r.startswith('FAIL') for r in R) else 0)
asyncio.run(main())
