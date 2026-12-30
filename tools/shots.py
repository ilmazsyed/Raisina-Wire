import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for n,w,h in(('d',1440,900),('m',390,844)):
        g=b.new_page(viewport={'width':w,'height':h},has_touch=n=='m'); er=[]; g.on('pageerror',lambda e:er.append(str(e))); g.on('console',lambda m:er.append(m.text) if m.type=='error' else None)
        g.goto('http://localhost:8787/',wait_until='load'); g.wait_for_timeout(3500); g.screenshot(path=f'/tmp/{n}0.png')
        H=g.evaluate('document.documentElement.scrollHeight'); print(n,'width',g.evaluate('[document.documentElement.scrollWidth,innerWidth]'),'height',H)
        y=0;k=1
        while y<H-h:
            y+=int(h*.92); g.evaluate(f'scrollTo({{top:{y},behavior:"instant"}})'); g.wait_for_timeout(1500); g.screenshot(path=f'/tmp/{n}{k}.png'); k+=1
        g.click('#fab'); g.fill('#q1','What has he built?'); g.keyboard.press('Enter'); g.wait_for_timeout(1500); g.screenshot(path=f'/tmp/{n}chat.png'); print(k,er)
    b.close()
