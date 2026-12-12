"""Serve the exact public candidate files, unmodified, with real workers and IDB.
Browser checks use DOM clicks and persisted certificates, not internal state injection.
No physical iPhone claim. Run: python tests/browser_smoke.py
"""
import functools, http.server, pathlib, tempfile, threading, time, json
from playwright.sync_api import sync_playwright, expect
root=pathlib.Path(__file__).resolve().parents[1]
output=root/'browser-evidence'
output.mkdir(exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
with tempfile.TemporaryDirectory() as td:
    pathlib.Path(td,'ant-garden-app').symlink_to(root,target_is_directory=True)
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=td))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/ant-garden-app/'
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--no-sandbox'])
        context=browser.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True,record_video_dir=str(output),record_video_size={'width':390,'height':844})
        page=context.new_page()
        page.set_default_timeout(60000)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        read_game="""async()=>{const d=await new Promise((ok,err)=>{let r=indexedDB.open('ant-garden');r.onsuccess=()=>ok(r.result);r.onerror=()=>err(r.error)});try{return await new Promise((ok,err)=>{let r=d.transaction('data').objectStore('data').get('game');r.onsuccess=()=>ok(r.result);r.onerror=()=>err(r.error)})}finally{d.close()}}"""
        def record():
            return page.evaluate("""async()=>{const v=await ("""+read_game+""")();if(!v)return v;const pack=l=>({...l,board:Array.from(l.board),pixels:Array.from(l.pixels)});return {...v,level:pack(v.level),original:v.original?pack(v.original):null}}""")
        def speed(v):
            page.locator('#settings').click()
            page.locator('#ant-speed').fill(str(v))
            page.locator('#ant-speed').dispatch_event('change')
            page.locator('#close').click()
        def choose_first():
            page.locator('.picture[data-ready="1"]').first.click()
            expect(page.locator('#game')).to_be_visible(timeout=60000)
            page.wait_for_function("""()=>document.getElementById('count').textContent.includes('блоков')""")
        def step(col):
            button=page.locator(f'#queues button[data-col="{col}"]')
            expect(button).to_be_enabled(timeout=90000)
            button.click()
        def settled():
            page.wait_for_function("""()=>!document.querySelector('#slots .arriving') && !document.getElementById('status').textContent.includes('в пути')""",timeout=120000)
        try:
            page.goto(url)
            expect(page.locator('header small')).to_contain_text('0.1.37')
            expect(page.locator('footer')).to_contain_text('0.1.37')
            expect(page.locator('#size')).to_have_value('48')
            expect(page.locator('#offline')).to_have_text('Доступно офлайн',timeout=60000)
            expect(page.locator('.picture[data-ready="1"]')).to_have_count(6,timeout=60000)
            page.screenshot(path=str(output/'48-gallery.png'),full_page=True)
            # New packet appears first without renumbering the previous illustrations.
            packet=['Клубничный шорткейк','Синнабон','Рыжий кот с зелёными глазами','Ягодная тарталетка','Шоколадный эклер','Пышные пионы']
            assert page.locator('.picture span').all_text_contents()[:6]==packet
            page.screenshot(path=str(output/'new-packet-gallery.png'),full_page=True)
            choose_first()
            page.wait_for_timeout(250)
            # Check actual rendered box ink, not merely the palette formula.
            contrast=page.locator('#queues .box').evaluate_all("""els=>els.map(e=>{const s=getComputedStyle(e),lum=c=>{const [r,g,b]=c.match(/\\d+/g).slice(0,3).map(Number).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b},a=lum(s.color),b=lum(s.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)})""")
            assert contrast and min(contrast)>=4.5,contrast
            print('PASS: actual box count ink contrast',min(contrast),flush=True)
            # Freeze a real in-flight level, persist exact pending deliveries, reload offline.
            page.locator('#settings').click()
            page.locator('#ant-speed').fill('0.35')
            page.locator('#ant-speed').dispatch_event('change')
            page.locator('#close').click()
            rec=record()
            # Shortcake's first strategic move deliberately has no pickups; the second unlocks 39.
            for col in rec['level']['solution'][:2]: step(col)
            page.wait_for_timeout(900)
            # Emulate browser lifecycle event; real tab occlusion is platform dependent.
            page.evaluate("""()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));}""")
            page.wait_for_timeout(300)
            frozen=record()
            assert frozen['motion'] and len(frozen['motion']['events'])>0
            count=page.locator('#count').inner_text()
            slots=page.locator('#slots').inner_text()
            page.wait_for_timeout(1800)
            assert page.locator('#count').inner_text()==count
            assert page.locator('#slots').inner_text()==slots
            page.evaluate("""()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));}""")
            assert 'в пути' in page.locator('#status').inner_text()
            # Freeze again before a true reload; compare saved visual count on resume.
            page.evaluate("""()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));}""")
            page.wait_for_timeout(300)
            frozen=record()
            context.set_offline(True)
            page.reload()
            expect(page.locator('#resume')).to_be_visible()
            page.locator('#resume').click()
            expect(page.locator('#count')).to_have_text(str(frozen['motion']['left'])+' блоков')
            expect(page.locator('#status')).to_contain_text('в пути')
            speed(4)
            settled()
            assert page.locator('#count').inner_text()!=str(frozen['motion']['left'])+' блоков'
            context.set_offline(False)
            page.locator('#back').click()
            expect(page.locator('.picture[data-ready="1"]')).to_have_count(6,timeout=60000)
            choose_first()
            page.wait_for_timeout(250)
            print('PASS: lifecycle freeze and actual offline reload with in-flight deliveries',flush=True)
            page.locator('#back').click()
            expect(page.locator('.picture[data-ready="1"]')).to_have_count(6,timeout=60000)
            for i,title in enumerate(packet):
                page.locator('.picture[data-ready="1"]').nth(i).click()
                expect(page.locator('#game')).to_be_visible(timeout=60000)
                expect(page.locator('#levelName')).to_have_text(title+(' · Стратегия' if i%2==0 else ''))
                page.wait_for_timeout(250)
                rec=record()
                assert rec['level']['w']==48 and rec['level']['h']==48
                assert rec['level']['slots']==5
                assert 7<=len(rec['level']['palette'])<=10
                page.locator('#board').screenshot(path=str(output/f'packet-{i+1}-cube.png'))
                page.locator('#settings').click()
                page.locator('#block-look').select_option('flat')
                page.locator('#close').click()
                page.locator('#board').screenshot(path=str(output/f'packet-{i+1}-flat.png'))
                page.locator('#settings').click()
                page.locator('#block-look').select_option('cube')
                page.locator('#close').click()
                before=int(page.locator('#count').inner_text().split()[0])
                speed(4)
                # Derive the first productive certified prefix from the exact generated level.
                # A legal preparatory move can leave the count unchanged (e.g. cinnamon seed 11).
                expected=page.evaluate("""async()=>{const {level:l}=await ("""+read_game+""")(),c=await import('./core.js');c.verify(l);const s=c.state(l),initial=s.left,counts=[];for(const col of l.solution){c.move(s,col);counts.push(s.left);if(s.left<initial)break;}return counts;}""")
                assert expected and expected[-1]<before,(title,expected)
                for col,left in zip(rec['level']['solution'],expected):
                    step(col)
                    settled()
                    expect(page.locator('#count')).to_have_text(str(left)+' блоков')
                after=int(page.locator('#count').inner_text().split()[0])
                assert after==expected[-1] and after<before,(title,before,after,expected)
                print('PACKET_UI',title,before,after,flush=True)
                page.locator('#back').click()
                expect(page.locator('#gallery')).to_be_visible()
                expect(page.locator('.picture[data-ready="1"]')).to_have_count(6,timeout=60000)
            # Replay a witnessed losing sequence from a fresh real UI level.
            choose_first()
            page.wait_for_timeout(250)
            rec=record()
            assert rec['level']['strategic'] and rec['level']['losingSequence']
            for col in rec['level']['losingSequence']: step(col)
            settled()
            expect(page.locator('#status')).to_contain_text('Тупик')
            assert int(page.locator('#count').inner_text().split()[0])>0
            page.screenshot(path=str(output/'packet-legal-loss.png'),full_page=True)
            print('PASS: new strategic level genuine UI loss',flush=True)
            page.locator('#back').click()
            expect(page.locator('#gallery')).to_be_visible()
            # Prior six illustrations are still the first page of the previous filter.
            page.locator('#art-filter').select_option('previous')
            expect(page.locator('.picture[data-ready="1"]')).to_have_count(6,timeout=60000)
            # Inspect all six exact new maps in real UI, not just the first.
            titles=page.locator('.picture span').all_text_contents()
            assert len(titles)==6 and titles[0]=='Тукан на ветке',titles
            for i,title in enumerate(titles):
                page.locator('.picture[data-ready="1"]').nth(i).click()
                expect(page.locator('#game')).to_be_visible(timeout=60000)
                expect(page.locator('#levelName')).to_have_text(title+(' · Стратегия' if i%2==0 else ''))
                page.wait_for_timeout(250)
                rec=record()
                assert rec['level']['w']==48 and rec['level']['h']==48
                assert rec['level']['slots']==5
                assert 7<=len(rec['level']['palette'])<=10
                assert bool(rec['level'].get('strategic',False))==(i%2==0)
                # Screenshot exact board at device scale; no promo substitution.
                page.locator('#board').screenshot(path=str(output/f'art-{i+1}-cube.png'))
                page.locator('#settings').click()
                page.locator('#block-look').select_option('flat')
                page.locator('#close').click()
                page.locator('#board').screenshot(path=str(output/f'art-{i+1}-flat.png'))
                page.locator('#settings').click()
                page.locator('#block-look').select_option('cube')
                page.locator('#close').click()
                page.locator('#back').click()
                expect(page.locator('#gallery')).to_be_visible()
                expect(page.locator('.picture[data-ready="1"]')).to_have_count(6,timeout=60000)
            # Previous gallery still includes the existing 48-grid maps.
            page.locator('#art-filter').select_option('previous')
            expect(page.locator('.picture[data-ready="1"]')).to_have_count(6,timeout=60000)
            page.locator('#art-filter').select_option('previous')
            expect(page.locator('.picture[data-ready="1"]')).to_have_count(6,timeout=60000)
            print('PASS: all six 48-cell maps opened, 7–10 colors, correct capacity, old gallery available',flush=True)
            # Actual 'fewer steps' regression: previous 3-color request could
            # reject the toucan and other prepared art as dominated.
            page.locator('#style-palette').select_option('few')
            page.locator('.style-panel summary').click()
            page.locator('#style-steps').select_option('less')
            expect(page.locator('.picture[data-ready="1"]')).to_have_count(6,timeout=60000)
            choose_first()
            page.wait_for_timeout(250)
            rec=record()
            assert 3<=len(rec['level']['palette'])<=6
            assert rec['level']['slots']==5
            assert rec['level']['strategic']
            page.locator('#board').screenshot(path=str(output/'few-less.png'))
            page.locator('#back').click()
            expect(page.locator('#gallery')).to_be_visible()
            page.locator('#style-palette').select_option('simple')
            page.locator('#style-steps').select_option('standard')
            page.locator('.style-panel summary').click()
            expect(page.locator('.picture[data-ready="1"]')).to_have_count(6,timeout=60000)
            print('PASS: reduced-palette edge case through UI',flush=True)
            choose_first()
            initial=page.locator('#count').inner_text()
            page.screenshot(path=str(output/'48-game.png'),full_page=True)
            page.wait_for_timeout(300)
            rec=record()
            assert rec and rec['level']['w']==48 and rec['level']['h']==48
            assert rec['level']['slots']==5
            assert rec['level']['strategic']
            # Click actual legal heads, observe actual nonempty motion canvas.
            # Record actual sustained motion at normal speed before speeding
            # through the functional regression. Video is not a collision proof.
            speed(1)
            page.locator('#settings').click()
            page.locator('#fps').select_option('60')
            page.locator('#close').click()
            seq=rec['level']['solution']
            step(seq[0])
            page.wait_for_timeout(4500)
            step(seq[1])
            page.wait_for_timeout(1200)
            step(seq[2])
            # Toucan has matching color sources among the first five certified
            # moves. Observe both distinct box ids losing their ants via DOM.
            step(seq[3])
            step(seq[4])
            def same_color_pairs():
                return page.evaluate("""()=>{const a=[...document.querySelectorAll('#slots [data-id]')].map(e=>({id:e.dataset.id,color:e.dataset.color,n:+e.querySelector('b').textContent}));return a.filter(x=>a.some(y=>x.id!==y.id&&x.color===y.color))}""")
            pair=same_color_pairs()
            assert len(pair)>=2,pair
            before_counts={b['id']:b['n'] for b in pair}
            page.wait_for_function("""old=>Object.entries(old).every(([id,n])=>{const e=document.querySelector('#slots [data-id="'+id+'"]');return !e||+e.querySelector('b').textContent<n})""",arg=before_counts,timeout=14000)
            print('PASS: two distinct same-color boxes both release actual ants',before_counts,flush=True)
            page.wait_for_timeout(16000)
            page.screenshot(path=str(output/'48-normal-speed-traffic.png'),full_page=True)
            page.locator('#settings').click()
            print('60 FPS actual animation diagnostics:',page.locator('#diagnostics').inner_text(),flush=True)
            page.locator('#fps').select_option('30')
            page.locator('#close').click()
            speed(.35)
            page.wait_for_timeout(1600)
            speed(4)
            page.wait_for_function("""()=>{const c=document.getElementById('flight-layer');if(!c||c.width<=1)return false;const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;for(let i=3;i<d.length;i+=4)if(d[i])return true;return false}""",timeout=15000)
            page.screenshot(path=str(output/'48-traffic.png'),full_page=True)
            settled()
            after=page.locator('#count').inner_text()
            page.locator('#settings').click()
            print('Full traffic actual animation diagnostics:',page.locator('#diagnostics').inner_text(),flush=True)
            page.locator('#close').click()
            assert after!=initial
            page.wait_for_timeout(300)
            print('48 real moves, count:',initial,'->',after,flush=True)
            # IndexedDB resume and offline Service Worker shell.
            context.set_offline(True)
            page.reload()
            expect(page.locator('#resume')).to_be_visible(timeout=60000)
            page.locator('#resume').click()
            expect(page.locator('#game')).to_be_visible()
            expect(page.locator('#count')).to_have_text(after)
            page.locator('#hint').click()
            expect(page.locator('#queues button.highlight')).to_be_visible()
            page.locator('#queues button.highlight').click()
            settled()
            assert page.locator('#count').inner_text()!=after
            context.set_offline(False)
            page.locator('#back').click()
            expect(page.locator('#gallery')).to_be_visible()
            # Complete actual 16-cell level using its persisted certified path.
            page.locator('#art-filter').select_option('all')
            page.locator('#size').select_option('16')
            page.locator('#difficulty').select_option('easy')
            choose_first()
            page.wait_for_timeout(300)
            rec=record()
            assert rec['level']['w']==16
            for col in rec['level']['solution']: step(col)
            settled()
            expect(page.locator('#count')).to_have_text('0 блоков')
            expect(page.locator('#status')).to_contain_text('Картина разобрана')
            expect(page.locator('#completion')).to_be_visible()
            expect(page.locator('#completion-title')).to_have_text('Великолепно!')
            expect(page.locator('#complete-next')).to_be_enabled()
            expect(page.locator('#completion-name')).to_have_text(rec['name'])
            page.screenshot(path=str(output/'16-win.png'),full_page=True)
            # Finish dialog is based on the physical timeline, persists through reload,
            # and the actions use the exact saved level and ordered art identity.
            finished=record()
            assert finished['motion'] is None
            assert finished['stage']['art']==rec['stage']['art']
            assert finished['history']==rec['level']['solution']
            first=finished['stage']['art']
            next_id=finished['stage']['order'][finished['stage']['order'].index(first)+1]
            context.set_offline(True)
            page.reload()
            expect(page.locator('#resume')).to_be_visible()
            page.locator('#resume').click()
            expect(page.locator('#completion')).to_be_visible()
            page.locator('#complete-repeat').click()
            expect(page.locator('#completion')).not_to_be_visible()
            expect(page.locator('#count')).to_have_text(str(sum(x>=0 for x in rec['level']['board']))+' блоков')
            page.wait_for_timeout(250)
            replay=record()
            assert replay['level']==rec['level'] and replay['history']==[]
            assert replay['stage']==rec['stage']
            for col in replay['level']['solution']: step(col)
            settled()
            expect(page.locator('#completion')).to_be_visible()
            page.locator('#complete-next').click()
            expect(page.locator('#completion')).not_to_be_visible()
            page.wait_for_timeout(300)
            nxt=record()
            assert nxt['stage']['art']==next_id and nxt['stage']['order']==rec['stage']['order']
            assert nxt['stage']['difficulty']==rec['stage']['difficulty']
            assert nxt['level']['w']==nxt['level']['h']==16 and nxt['history']==[]
            assert nxt['level']['styleSettings']==rec['level']['styleSettings']
            expect(page.locator('#stage-label')).to_contain_text('Уровень 2')
            for col in nxt['level']['solution']: step(col)
            settled()
            expect(page.locator('#completion')).to_be_visible()
            page.locator('#complete-home').click()
            expect(page.locator('#gallery')).to_be_visible()
            expect(page.locator('#resume')).not_to_be_visible()
            expect(page.locator(f'.picture[data-art="{first}"][data-completed="1"]')).to_be_visible()
            expect(page.locator(f'.picture[data-art="{next_id}"][data-completed="1"]')).to_be_visible()
            page.reload()
            expect(page.locator('#resume')).not_to_be_visible()
            page.locator('#size').select_option('16')
            expect(page.locator(f'.picture[data-art="{first}"][data-completed="1"]')).to_be_visible()
            context.set_offline(False)
            print('PASS: settled victory, offline restored dialog, exact repeat, ordered next, completed marks and gallery home',flush=True)
            print('16 real UI win, moves:',len(rec['level']['solution']),flush=True)
            assert not errors,errors
            print('PASS: real browser shell/gallery/48 moves/worker/offline/IDB resume/16 victory',flush=True)
        except Exception:
            page.screenshot(path=str(output/'failure.png'),full_page=True)
            print('page errors:',errors,flush=True)
            print('notice:',page.locator('#notice').inner_text(),flush=True)
            raise
        finally:
            context.close()
            browser.close()
    server.shutdown()
