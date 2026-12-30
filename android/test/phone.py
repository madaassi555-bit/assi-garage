"""Opens the app on a connected (virtual) phone and checks it like a user would.
Talks to the page through the web view's debugging port, so only the test copy works.
Results: android/test/out/report.json and pictures, pushed to the branch test-results."""
import json, os, subprocess, sys, time, urllib.request
import websocket

APP = 'app.assi.garage.test'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
os.makedirs(OUT, exist_ok=True)
report = {}


def adb(*args, check=True):
    return subprocess.run(['adb', *args], check=check, capture_output=True, text=True, timeout=180).stdout.strip()


def shot(name):
    with open(f'{OUT}/{name}.png', 'wb') as f:
        f.write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True, timeout=60).stdout)


class Page:
    """The page inside the app. errors collects every JavaScript error, also the early ones."""
    def __init__(self):
        self.n, self.errors, last = 0, [], None
        for _ in range(60):
            pid = adb('shell', 'pidof', APP, check=False)
            if pid:
                adb('forward', 'tcp:9222', f'localabstract:webview_devtools_remote_{pid.split()[0]}', check=False)
                try:
                    tabs = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json', timeout=5))
                    page = [t for t in tabs if 'appassets' in t['url']][0]
                    self.ws = websocket.create_connection(page['webSocketDebuggerUrl'], timeout=120, suppress_origin=True)
                    self.call('Runtime.enable')
                    return
                except Exception as err:
                    last = err
            time.sleep(2)
        raise SystemExit(f'the app did not open: {last}')

    def call(self, method, **params):
        self.n += 1
        self.ws.send(json.dumps({'id': self.n, 'method': method, 'params': params}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get('method') == 'Runtime.exceptionThrown':
                d = m['params']['exceptionDetails']
                self.errors.append(d.get('exception', {}).get('description', d.get('text')))
            if m.get('id') == self.n:
                return m['result']

    def run(self, code):
        r = self.call('Runtime.evaluate', expression=f'(async()=>{{{code}}})()', awaitPromise=True, returnByValue=True, userGesture=True)
        if 'exceptionDetails' in r:
            raise RuntimeError(r['exceptionDetails'].get('exception', {}).get('description', str(r)))
        return r['result'].get('value')


def step(name, work, ok=lambda v: True):
    try:
        value = work()
        good = bool(ok(value))
    except Exception as err:
        value, good = str(err)[:600], False
    report[name] = {'ok': good, 'value': value}
    with open(f'{OUT}/report.json', 'w') as f:
        json.dump(report, f, indent=1, ensure_ascii=False)
    print(('ok   ' if good else 'FAIL ') + name, value, flush=True)


def start():
    adb('shell', 'am', 'start', '-W', '-n', f'{APP}/app.shell.MainActivity')
    page = Page()
    time.sleep(4)
    return page


adb('uninstall', APP, check=False)
adb('install', '-r', 'android/app/build/outputs/apk/debug/app-debug.apk')
page = start()

# General checks, keep them.
step('opens', lambda: page.run("return document.body.innerText"), lambda v: len(v) > 5)
shot('1-arabic')
step('app bridge', lambda: page.run("return [typeof NativeApp, NativeApp.btState(), NativeApp.btDevices()]"), lambda v: v[0] == 'object' and v[1] in ('none', 'denied', 'off', 'ready') and v[2].startswith('['))


# Checks for this app. Change them together with the app: press every important button here.
def click(what, until, seconds=40):
    """Presses something and waits until the text appears."""
    return page.run(f"""document.querySelector({json.dumps(what)}).click();
      for (let i = 0; i < {seconds * 5}; i++) {{ await new Promise(r => setTimeout(r, 200)); if (document.body.innerText.includes({json.dumps(until)})) return document.body.innerText; }}
      throw new Error('never saw it: ' + document.body.innerText);""")


step('connect screen', lambda: click('[data-id=check]', 'شبك السيارة'), lambda v: 'OBD' in v)
shot('2-connect')
step('unknown adapter fails politely', lambda: page.run("""const { connect } = await import('/js/car.js');
  try { await connect('00:11:22:33:44:55', () => {}); return 'connected'; } catch (e) { return e.code; }"""), lambda v: v == 'bluetooth')
step('check finds the faults', lambda: click('#demo-go', 'P0301'), lambda v: 'P0171' in v and 'P0442' in v)
shot('3-result')
step('meaning of a fault', lambda: click('.fault', 'بوجيه'), lambda v: 'وقت صار العطل' in v)
shot('4-code')
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
time.sleep(3)
step('back returns to the result', lambda: page.run("return !!document.querySelector('.verdict.red')"), lambda v: v is True)
step('numbers keep changing', lambda: page.run("""const seen = new Set();
  for (let i = 0; i < 100 && seen.size < 3; i++) { seen.add(document.querySelector('#rpm b').innerText); await new Promise(r => setTimeout(r, 200)); }
  return [...seen].filter(x => x !== '--');"""), lambda v: len(v) >= 2 and all(float(x) > 0 for x in v))
step('all sensors', lambda: click('#more', 'km/h'))
shot('7-sensors')
page.run("appBack()")
time.sleep(2)
step('clear asks first', lambda: click('#clear', 'تمسح الأعطال؟'))
step('clear works', lambda: click('dialog button', 'ما في أعطال'))
shot('5-clean')
step('back to home', lambda: click('.back', 'افحص السيارة'))
step('search', lambda: page.run("""document.querySelector('[data-id=search]').click();
  const i = document.querySelector('input'); i.value = 'P0420'; i.dispatchEvent(new Event('input')); return document.querySelector('.found').innerText;"""), lambda v: 'P0420' in v)
page.run("appBack();")
step('clips section', lambda: click('[data-id=clips]', 'اكبس واحكي'))
shot('11-clips')
step('our server answers', lambda: page.run("const { SERVER } = await import('/js/gemini.js'); const r = await fetch(SERVER + '/other', { method: 'POST', body: '{}' }); return [r.status, await r.text()];"), lambda v: v[0] == 404 and 'not found' in v[1])
step('outside pictures open', lambda: page.run("return await new Promise(ok => { const i = new Image(); i.onload = () => ok(i.naturalWidth); i.onerror = () => ok(0); i.src = 'https://madaassi555-bit.github.io/assi-garage/icons/icon-192.png'; })"), lambda v: v == 192)
step('other addresses stay closed', lambda: page.run("try { return (await fetch('https://example.com/')).status; } catch (e) { return 'closed'; }"), lambda v: v in ('closed', 404))
adb('shell', 'pm', 'grant', APP, 'android.permission.RECORD_AUDIO')
step('microphone opens', lambda: page.run("const s = await navigator.mediaDevices.getUserMedia({ audio: true }); const n = s.getAudioTracks().length; s.getTracks().forEach(x => x.stop()); return n;"), lambda v: v == 1)
page.run("appBack();")
step('clip picture', lambda: page.run('''const real = fetch;
  const say = (x) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(x) }] } }] }));
  globalThis.fetch = async (u, o) => { const b = o?.body ?? '';
    if (u.includes('/image')) return real('/icons/icon-192.png');
    if (u.includes('/search')) return new Response(JSON.stringify({ data: b.includes('images') ? { images: [1, 2, 3, 4, 5].map(n => ({ title: 'clip ' + n, imageUrl: 'https://madaassi555-bit.github.io/assi-garage/icons/icon-192.png?' + n, url: 'https://example.com/a' })) } : { web: [{ url: 'https://example.com/b', description: 'W203 cabin filter 200 x 100 x 30 mm' }] } }));
    return say(b.includes('part by part') ? { pictures: ['fins', 'cage', 'other', 'other', 'other'].map((body, i) => ({ i, one: true, metal: false, top: 'round', plates: 2, seal: false, middle: 'plain', body })) } : b.includes('fir-tree') ? { pictures: [4, 0, 1, 2, 3].map(i => ({ i, shows: 'one', fits: 'car', shape: 'shape ' + i, hole: 0, head: 0, length: 0 })) } : b.includes('sizes') ? { sizes: [{ page: 0, a: 200, b: 100, c: 30, number: 'TEST 1' }] } : { understood: true, car: 'Mercedes C240 2003', body: 'W203', part_ar: 'كبسة', part_en: 'door clip', missing: 'none' }); };
  document.querySelector('[data-id=clips]').click(); document.querySelector('input').value = 'x'; document.querySelector('#go').click();
  await new Promise(r => setTimeout(r, 6000)); globalThis.fetch = real; document.querySelector('.drawn').click(); return [[...document.querySelectorAll('.drawing')].map(i => i.naturalWidth > 300), [...document.querySelectorAll('img.real')].map(i => i.naturalWidth), getComputedStyle(document.querySelector('.drawn.large img.real')).display];'''), lambda v: v == [[True, True], [192] * 4, 'block'])
shot('13-picture')
page.run("appBack();")
step('filter answer', lambda: page.run('''const real = fetch;
  const say = (x) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(x) }] } }] }));
  globalThis.fetch = async (u, o) => { const b = o?.body ?? '';
    if (u.includes('/image')) return real('/icons/icon-192.png');
    if (u.includes('/search')) return new Response(JSON.stringify({ data: b.includes('images') ? { images: [1, 2, 3, 4, 5].map(n => ({ title: 'clip ' + n, imageUrl: 'https://madaassi555-bit.github.io/assi-garage/icons/icon-192.png?' + n, url: 'https://example.com/a' })) } : { web: [{ url: 'https://example.com/b', description: 'W203 cabin filter 200 x 100 x 30 mm' }] } }));
    return say(b.includes('fir-tree') ? { pictures: [4, 0, 1, 2, 3].map(i => ({ i, shows: 'one', fits: 'car', shape: 'shape ' + i })) } : b.includes('sizes') ? { sizes: [{ page: 0, a: 200, b: 100, c: 30, number: 'TEST 1' }] } : { understood: true, car: 'Mercedes C240 2003', body: 'W203', part_ar: 'كبسة', part_en: 'door clip', missing: 'none' }); };
  document.querySelector('[data-id=filter]').click(); document.querySelector('input').value = 'x'; document.querySelector('#go').click();
  await new Promise(r => setTimeout(r, 4000)); globalThis.fetch = real; return [document.querySelector('#answer').innerText, document.querySelectorAll('.photos-found img').length];'''), lambda v: '20 × 10 × 3' in v[0] and 'W203' in v[0] and v[1] == 2)
shot('12-filter')
page.run("appBack();")
step('bulbs answer', lambda: page.run('''const real = fetch;
  const say = (x) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(x) }] } }] }));
  globalThis.fetch = async (u, o) => { const b = o?.body ?? '';
    if (u.includes('/image')) return real('/icons/icon-192.png');
    if (u.includes('/search')) return new Response(JSON.stringify({ data: b.includes('images') ? { images: [1, 2, 3, 4, 5].map(n => ({ title: 'clip ' + n, imageUrl: 'https://madaassi555-bit.github.io/assi-garage/icons/icon-192.png?' + n, url: 'https://example.com/a' })) } : { web: [{ url: 'https://example.com/b', description: 'W203 low beam H7 halogen, D2S xenon' }] } }));
    if (b.includes('PY21W')) return say({ bulbs: [{ page: 0, place: 'low', code: 'H7' }, { page: 0, place: 'low', code: 'D2S' }] });
    return say(b.includes('fir-tree') ? { pictures: [4, 0, 1, 2, 3].map(i => ({ i, shows: 'one', fits: 'car', shape: 'shape ' + i })) } : b.includes('sizes') ? { sizes: [{ page: 0, a: 200, b: 100, c: 30, number: 'TEST 1' }] } : { understood: true, car: 'Mercedes C240 2003', body: 'W203', part_ar: 'كبسة', part_en: 'door clip', missing: 'none' }); };
  document.querySelector('[data-id=lamps]').click(); document.querySelector('input').value = 'x'; document.querySelector('#go').click();
  await new Promise(r => setTimeout(r, 4000)); globalThis.fetch = real; return [document.querySelector('#answer').innerText, document.querySelectorAll('.lamp img').length];'''), lambda v: 'H7' in v[0] and 'D2S' in v[0] and v[1] == 2)
shot('14-bulbs')
page.run("appBack();")
step('battery answer', lambda: page.run('''const real = fetch;
  const say = (x) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(x) }] } }] }));
  globalThis.fetch = async (u, o) => { const b = o?.body ?? '';
    if (u.includes('/image')) return real('/icons/icon-192.png');
    if (u.includes('/search')) return new Response(JSON.stringify({ data: b.includes('images') ? { images: [1, 2, 3, 4, 5].map(n => ({ title: 'clip ' + n, imageUrl: 'https://madaassi555-bit.github.io/assi-garage/icons/icon-192.png?' + n, url: 'https://example.com/a' })) } : { web: [{ url: 'https://example.com/b', description: 'W203 battery 74 Ah 680 A H6' }] } }));
    if (b.includes('starter battery fits')) return say({ batteries: [{ page: 0, ah: 74, cca: 680, size: 'H6', kind: 'normal', a: 0, b: 0, c: 0 }] });
    return say(b.includes('fir-tree') ? { pictures: [4, 0, 1, 2, 3].map(i => ({ i, shows: 'one', fits: 'car', shape: 'shape ' + i })) } : b.includes('sizes') ? { sizes: [{ page: 0, a: 200, b: 100, c: 30, number: 'TEST 1' }] } : { understood: true, car: 'Mercedes C240 2003', body: 'W203', part_ar: 'كبسة', part_en: 'door clip', missing: 'none' }); };
  document.querySelector('[data-id=battery]').click(); document.querySelector('input').value = 'x'; document.querySelector('#go').click();
  await new Promise(r => setTimeout(r, 4000)); globalThis.fetch = real; return [document.querySelector('#answer').innerText, document.querySelectorAll('.photos-found img').length];'''), lambda v: '74 Ah' in v[0] and '680 A' in v[0] and v[1] == 2)
shot('15-battery')
page.run("appBack();")
step('belts answer', lambda: page.run('''const real = fetch;
  const say = (x) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(x) }] } }] }));
  globalThis.fetch = async (u, o) => { const b = o?.body ?? '';
    if (u.includes('/image')) return real('/icons/icon-192.png');
    if (u.includes('/search')) return new Response(JSON.stringify({ data: b.includes('images') ? { images: [1, 2, 3, 4, 5].map(n => ({ title: 'clip ' + n, imageUrl: 'https://madaassi555-bit.github.io/assi-garage/icons/icon-192.png?' + n, url: 'https://example.com/a' })) } : { web: [{ url: 'https://example.com/b', description: 'W203 serpentine belt 6PK1230' }] } }));
    if (b.includes('ribbed drive belts')) return say({ belts: [{ page: 0, code: '6PK1230', drives: ['alternator', 'ac'], engine: '1.8' }] });
    return say(b.includes('fir-tree') ? { pictures: [4, 0, 1, 2, 3].map(i => ({ i, shows: 'one', fits: 'car', shape: 'shape ' + i })) } : b.includes('sizes') ? { sizes: [{ page: 0, a: 200, b: 100, c: 30, number: 'TEST 1' }] } : { understood: true, car: 'Mercedes C240 2003', body: 'W203', part_ar: 'كبسة', part_en: 'door clip', missing: 'none' }); };
  document.querySelector('[data-id=belts]').click(); document.querySelector('input').value = 'x'; document.querySelector('#go').click();
  await new Promise(r => setTimeout(r, 4000)); globalThis.fetch = real; return [document.querySelector('#answer').innerText, document.querySelectorAll('.ribs text').length];'''), lambda v: '6PK1230' in v[0] and '123' in v[0] and v[1] == 6)
shot('16-belts')
page.run("appBack();")
step('shop', lambda: click('#shop', 'تعبئة غاز'))
shot('8-shop')
page.run("appBack();")
page.run("setTimeout(() => document.getElementById('lang').click(), 50)")
time.sleep(5)
step('english', lambda: page.run("return [document.documentElement.dir, document.body.innerText]"), lambda v: v[0] == 'ltr' and 'Check the car' in v[1])
shot('9-english')

# General again: closing the app must not lose anything, and there may be no errors at all.
errors = page.errors
adb('shell', 'am', 'force-stop', APP)
page = start()
step('kept after closing', lambda: page.run("return document.documentElement.dir"), lambda v: v == 'ltr')
shot('10-reopened')
step('no errors', lambda: errors + page.errors, lambda v: v == [])
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
time.sleep(2)
step('back button', lambda: adb('shell', 'pidof', APP, check=False), lambda v: v != '')

sys.exit(0 if all(v['ok'] for v in report.values()) else 1)
