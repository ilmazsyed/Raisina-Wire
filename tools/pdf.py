# Rebuilds the PDF, share image and icon from the deck. Run tools/serve.mjs first.
from playwright.sync_api import sync_playwright
from PIL import Image
P='/'.join(__file__.split('/')[:-2]) or '.'; P+='/public/'
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(viewport={'width':1600,'height':900}); g.goto('http://localhost:8787/deck',wait_until='networkidle'); g.evaluate('document.fonts.ready')
    g.pdf(path=P+'Ilmaz-Syed-Portfolio.pdf',width='1600px',height='900px',print_background=True,tagged=True,outline=True)
    g.add_style_tag(content='#ctl{display:none!important}.play{--z:1!important}.s{transition:none!important}'); g.evaluate("document.documentElement.style.setProperty('--z',1)"); g.screenshot(path='/tmp/share.png'); b.close()
i=Image.open('/tmp/share.png').convert('RGB'); i.crop((0,30,1600,870)).resize((1200,630),Image.LANCZOS).save(P+'img/share.jpg',quality=88)
Image.open(P+'img/portrait.webp').crop((90,20,490,420)).resize((180,180),Image.LANCZOS).save(P+'img/icon.png')
from pypdf import PdfReader, PdfWriter
from pypdf.generic import RectangleObject
w=PdfWriter(clone_from=PdfReader(P+'Ilmaz-Syed-Portfolio.pdf'))
for q in w.pages:  # trim the hairline that page rounding leaves at the bottom edge
    t=float(q.mediabox.top); q.mediabox=q.cropbox=RectangleObject([0,t-674.6,1199.2,t])
w.add_metadata({'/Title':'Ilmaz Syed: portfolio','/Author':'Ilmaz Syed'}); w.write(P+'Ilmaz-Syed-Portfolio.pdf')
