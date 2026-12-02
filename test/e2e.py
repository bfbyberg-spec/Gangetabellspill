"""Røyktest av hele flyten i en ekte nettleser (valgfri).

Krever Python-pakken playwright og Chrome/Chromium:
    pip install playwright && python -m playwright install chromium
Kjør fra repo-roten etter `node build.mjs`:
    python test/e2e.py [--skjermbilder mappe]
"""
import http.server
import os
import re
import sys
import threading
from functools import partial

from playwright.sync_api import sync_playwright, expect

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = None
if '--skjermbilder' in sys.argv:
    SHOTS = sys.argv[sys.argv.index('--skjermbilder') + 1]
    os.makedirs(SHOTS, exist_ok=True)

# Skjermstørrelser som må få plass uten rulling (navn, bredde, høyde, berøring)
SKJERMER = [
    ('pc-1440x900', 1440, 900, False),
    ('pc-1366x768', 1366, 768, False),
    ('nettbrett-liggende-1280x800', 1280, 800, True),
    ('nettbrett-liggende-1024x600', 1024, 600, True),
    ('nettbrett-staende-800x1280', 800, 1280, True),
    ('nettbrett-staende-600x960', 600, 960, True),
]


class StilleHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), partial(StilleHandler, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def shot(page, name):
    if SHOTS:
        page.screenshot(path=os.path.join(SHOTS, name + '.png'))


def answer(page):
    a, b = [int(x) for x in re.findall(r'\d+', page.locator('#stykke').get_attribute('aria-label'))]
    return a * b


def wrong_answer(ans):
    s = str(ans)
    w = '1' * len(s)
    return w if w != s else '2' * len(s)


def launch(p):
    for kwargs in ({'channel': 'chrome'}, {}):
        try:
            return p.chromium.launch(**kwargs)
        except Exception:
            continue
    raise SystemExit('Fant ingen Chromium/Chrome')


def no_scroll(page, what):
    sh, ih, sw, iw = page.evaluate('[document.documentElement.scrollHeight, innerHeight, document.documentElement.scrollWidth, innerWidth]')
    assert sh <= ih + 1 and sw <= iw + 1, f'{what}: siden ruller ({sw}x{sh} i vindu {iw}x{ih})'


def box(page, sel):
    b = page.locator(sel).bounding_box()
    return (round(b['x']), round(b['y']), round(b['width']), round(b['height']))


def add_players(page, names, tap=False):
    for name in names:
        page.fill('#oppsett-navn', name)
        (page.tap if tap else page.click)('#oppsett-skjema button[type=submit]')
    (page.tap if tap else page.click)('#oppsett-ferdig')


def main():
    srv = serve()
    base = f'http://127.0.0.1:{srv.server_address[1]}/'
    errors, external = [], []

    def watch(page):
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('request', lambda r: external.append(r.url) if not r.url.startswith(base) and not r.url.startswith('data:') else None)

    with sync_playwright() as p:
        browser = launch(p)

        # ---------- PC: hele flyten med tastatur ----------
        ctx = browser.new_context(viewport={'width': 1440, 'height': 900})
        page = ctx.new_page()
        watch(page)
        page.goto(base + '?debug=1')

        expect(page.locator('#skjerm-oppsett')).to_be_visible()
        for name in ['Test A', 'Test B']:
            page.fill('#oppsett-navn', name)
            page.click('#oppsett-skjema button[type=submit]')
        page.fill('#oppsett-navn', 'test a')
        page.click('#oppsett-skjema button[type=submit]')
        expect(page.locator('#oppsett-feil')).to_contain_text('finnes allerede')
        page.click('#oppsett-ferdig')

        expect(page.locator('#skjerm-start')).to_be_visible()
        expect(page.locator('#bryter-enter')).to_have_count(0)
        expect(page.locator('#antall-stykker')).to_have_text('66 stykker')
        expect(page.locator('#hs-tabeller')).to_have_text('Alle tabeller · Én vei')
        page.click('#bryter-begge')
        expect(page.locator('#antall-stykker')).to_have_text('121 stykker')
        expect(page.locator('#hs-tabeller')).to_have_text('Alle tabeller · Begge veier')
        page.click('#bryter-begge')

        # Spillerfarge på startknapp og valgte tabeller
        page.click('.spillerknapp:has-text("Test A")')
        bg_start = page.locator('#knapp-start').evaluate('e => getComputedStyle(e).backgroundColor')
        bg_tabell = page.locator('.tabellknapp[aria-pressed="true"]').first.evaluate('e => getComputedStyle(e).backgroundColor')
        assert bg_start == bg_tabell, (bg_start, bg_tabell)
        page.click('.spillerknapp:has-text("Test B")')
        assert page.locator('#knapp-start').evaluate('e => getComputedStyle(e).backgroundColor') != bg_start, 'startknappen skal skifte farge med spilleren'
        page.click('.spillerknapp:has-text("Test A")')

        page.click('.tabellknapp.alle')
        expect(page.locator('#antall-stykker')).to_have_text('0 stykker')
        expect(page.locator('#knapp-start')).to_be_disabled()
        page.click('.tabellknapp[aria-label="Tabell 7"]')
        page.click('.tabellknapp[aria-label="Tabell 6"]')
        expect(page.locator('#antall-stykker')).to_have_text('21 stykker')
        expect(page.locator('#hs-tabeller')).to_have_text('Tabellene 6 og 7 · Én vei')

        # Spill: svaret sendes når det har nok siffer
        page.click('#knapp-start')
        expect(page.locator('#skjerm-spill')).to_be_visible()
        expect(page.locator('#talltastatur')).to_be_hidden()
        expect(page.locator('#spill-melding')).to_have_text('Skriv svaret')
        assert page.locator('#fremdrift-strek').evaluate('e => e.getBoundingClientRect().width') == 0
        page.wait_for_timeout(1300)
        expect(page.locator('#klokke')).not_to_have_text('00:00.0')
        ans = str(answer(page))
        if len(ans) > 1:
            page.keyboard.type(ans[0])
            expect(page.locator('#svar')).to_have_text(ans[0])
            expect(page.locator('#spill-melding')).to_have_text('Skriv svaret')
            page.keyboard.press('Backspace')
        page.keyboard.type(wrong_answer(ans))
        expect(page.locator('#spill-melding')).to_have_text('Ikke helt – prøv igjen!')
        expect(page.locator('#svar')).to_have_text('')
        shot(page, 'spill-pc-feil')
        page.keyboard.type(str(answer(page)))
        page.wait_for_timeout(400)
        w = page.locator('#fremdrift-strek').evaluate('e => e.getBoundingClientRect().width')
        assert abs(w - 1440 / 3) < 3, f'fremdriftsstreken skal være en tredjedel: {w}'
        for _ in range(2):
            page.keyboard.type(str(answer(page)))

        expect(page.locator('#skjerm-resultat')).to_be_visible()
        expect(page.locator('#res-navn')).to_have_text('Test A')
        expect(page.locator('#res-info')).to_have_text('3 stykker · 1 feil underveis')
        expect(page.locator('#res-merker')).to_contain_text('Plass 1 på topp 10')
        expect(page.locator('#res-merker')).to_contain_text('Plass 1 på din topp 5')
        expect(page.locator('#res-topp10 li.ny')).to_have_count(1)
        expect(page.locator('#res-tabeller')).to_have_text('Tabellene 6 og 7 · Én vei')
        no_scroll(page, 'resultat 1440x900')

        page.click('#knapp-til-start')
        expect(page.locator('#hs-topp10 li')).to_have_count(1)
        expect(page.locator('#hs-topp10')).to_contain_text('Test A')
        page.click('#bryter-begge')
        expect(page.locator('#hs-topp10')).to_contain_text('Ingen tider')
        page.click('#bryter-begge')

        # Ny spiller via navnefeltet, og avbryt med Esc
        page.fill('#navn', 'Test C')
        page.keyboard.press('Enter')
        expect(page.locator('#dialog')).to_be_visible()
        page.click('#dialog-knapper .knapp-start')
        expect(page.locator('#skjerm-spill')).to_be_visible()
        page.keyboard.press('Escape')
        expect(page.locator('#dialog-tittel')).to_have_text('Avbryte spillet?')
        page.click('#dialog-knapper .knapp-fare')
        expect(page.locator('#skjerm-start')).to_be_visible()
        expect(page.locator('#hs-topp10 li')).to_have_count(1)

        page.reload()
        expect(page.locator('#hs-topp10')).to_contain_text('Test A')
        expect(page.locator('.spillerknapp')).to_have_count(3)
        ctx.close()

        # ---------- Alle skjermstørrelser: ingen rulling, fast tastatur ----------
        for name, w, h, touch in SKJERMER:
            ctx = browser.new_context(viewport={'width': w, 'height': h}, has_touch=touch)
            page = ctx.new_page()
            watch(page)
            page.goto(base + '?debug=1')
            add_players(page, ['Test D', 'Test E', 'Test F', 'Test G'], tap=touch)
            (page.tap if touch else page.click)('.spillerknapp:has-text("Test D")')
            # Fyll highscore-listene så de er fulle, for realistisk høyde
            page.evaluate("""() => {
                const d = JSON.parse(localStorage.getItem('gangetabell.v1'));
                const key = '0,1,2,3,4,5,6,7,8,9,10#b0e0';
                d.spillere.forEach((p, i) => { for (let k = 0; k < 5; k++) d.resultater.push({ id: 'x' + i + k, spillerId: p.id, tabellNokkel: '0,1,2,3,4,5,6,7,8,9,10', liste: key, tidMs: 150000 + i * 7000 + k * 9000, feil: k, dato: '2026-12-01T10:00:00.000Z' }); });
                localStorage.setItem('gangetabell.v1', JSON.stringify(d));
            }""")
            page.reload()
            expect(page.locator('#hs-topp10 li')).to_have_count(10)
            shot(page, f'start-{name}')
            no_scroll(page, f'start {name}')
            sb = page.locator('#knapp-start').bounding_box()
            assert sb['y'] + sb['height'] <= h, f'startknappen er utenfor skjermen på {name}'
            shot(page, f'start-{name}')

            (page.tap if touch else page.click)('#knapp-start')
            expect(page.locator('#skjerm-spill')).to_be_visible()
            if touch:
                if page.locator('#talltastatur').is_hidden():
                    page.tap('#klokke')
                expect(page.locator('#talltastatur')).to_be_visible()
            kp = None
            for i in range(3):
                no_scroll(page, f'spill {name}')
                st = page.locator('#stykke').bounding_box()
                assert st['x'] >= 0 and st['x'] + st['width'] <= w, f'stykket går utenfor skjermen på {name}'
                if touch:
                    b = box(page, '#talltastatur')
                    if kp is None:
                        kp = b
                    assert b == kp, f'tastaturet flyttet seg på {name}: {kp} -> {b}'
                    if h > w:
                        assert b[1] >= st['y'] + st['height'], f'tastaturet skal ligge under stykket i stående ({name})'
                    else:
                        assert b[0] >= st['x'] + st['width'], f'tastaturet skal ligge til høyre i liggende ({name})'
                if i == 1:
                    shot(page, f'spill-{name}')
                for d in str(answer(page)):
                    if touch:
                        page.tap(f'#talltastatur [data-tast="{d}"]')
                    else:
                        page.keyboard.type(d)
            expect(page.locator('#skjerm-resultat')).to_be_visible()
            no_scroll(page, f'resultat {name}')
            shot(page, f'resultat-{name}')
            ctx.close()

        browser.close()

    srv.shutdown()
    problems = []
    if errors:
        problems.append('Feil i konsollen: ' + '; '.join(errors))
    if external:
        problems.append('Eksterne kall: ' + ', '.join(external))
    if problems:
        raise SystemExit('\n'.join(problems))
    print('E2E OK: PC-flyt, ' + str(len(SKJERMER)) + ' skjermstørrelser uten rulling, fast tastatur, ingen konsollfeil, ingen eksterne kall')


if __name__ == '__main__':
    main()
