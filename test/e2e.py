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


class StilleHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    handler = partial(StilleHandler, directory=ROOT)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def shot(page, name):
    if SHOTS:
        page.screenshot(path=os.path.join(SHOTS, name + '.png'))


def answer(page):
    text = page.locator('#stykke').get_attribute('aria-label')
    a, b = [int(x) for x in re.findall(r'\d+', text)]
    return a * b


def launch(p):
    for kwargs in ({'channel': 'chrome'}, {}):
        try:
            return p.chromium.launch(**kwargs)
        except Exception:
            continue
    raise SystemExit('Fant ingen Chromium/Chrome')


def main():
    srv = serve()
    base = f'http://127.0.0.1:{srv.server_address[1]}/'
    errors, external = [], []

    with sync_playwright() as p:
        browser = launch(p)

        # ---------- PC ----------
        ctx = browser.new_context(viewport={'width': 1440, 'height': 900})
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('request', lambda r: external.append(r.url) if not r.url.startswith(base) and not r.url.startswith('data:') else None)
        page.goto(base + '?debug=1')

        # Oppsett
        expect(page.locator('#skjerm-oppsett')).to_be_visible()
        for name in ['Test A', 'Test B']:
            page.fill('#oppsett-navn', name)
            page.click('#oppsett-skjema button[type=submit]')
        page.fill('#oppsett-navn', 'test a')
        page.click('#oppsett-skjema button[type=submit]')
        expect(page.locator('#oppsett-feil')).to_contain_text('finnes allerede')
        page.click('#oppsett-ferdig')

        # Start: tabellvalg oppdaterer teller og highscore-overskrift
        expect(page.locator('#skjerm-start')).to_be_visible()
        expect(page.locator('#antall-stykker')).to_have_text('66 stykker')
        expect(page.locator('#hs-tabeller')).to_have_text('Alle tabeller · Én vei · med Enter')
        page.click('#bryter-begge')
        expect(page.locator('#antall-stykker')).to_have_text('121 stykker')
        expect(page.locator('#hs-tabeller')).to_have_text('Alle tabeller · Begge veier · med Enter')
        page.click('#bryter-begge')
        page.click('.spillerknapp:has-text("Test A")')
        expect(page.locator('#navn')).to_have_value('Test A')
        page.click('.tabellknapp.alle')
        expect(page.locator('#antall-stykker')).to_have_text('0 stykker')
        expect(page.locator('#knapp-start')).to_be_disabled()
        page.click('.tabellknapp[aria-label="Tabell 7"]')
        page.click('.tabellknapp[aria-label="Tabell 6"]')
        expect(page.locator('#antall-stykker')).to_have_text('21 stykker')
        expect(page.locator('#hs-tabeller')).to_have_text('Tabellene 6 og 7 · Én vei · med Enter')
        expect(page.locator('#hs-topp10')).to_contain_text('Ingen tider')

        # Spill med tastatur: én feil, så riktige svar
        page.click('#knapp-start')
        expect(page.locator('#skjerm-spill')).to_be_visible()
        expect(page.locator('#talltastatur')).to_be_hidden()
        expect(page.locator('#klokke')).to_have_text(re.compile(r'^\d\d:\d\d\.\d$'))
        page.wait_for_timeout(1300)
        expect(page.locator('#klokke')).not_to_have_text('00:00.0')
        wrong = answer(page) + 1
        page.keyboard.type(str(wrong))
        page.keyboard.press('Enter')
        expect(page.locator('#spill-melding')).to_have_text('Ikke helt – prøv igjen!')
        expect(page.locator('#svar')).to_have_text('')
        shot(page, '2-spill-feil')
        for _ in range(3):
            page.keyboard.type(str(answer(page)))
            page.keyboard.press('Enter')

        # Resultat
        expect(page.locator('#skjerm-resultat')).to_be_visible()
        expect(page.locator('#res-navn')).to_have_text('Test A')
        expect(page.locator('#res-info')).to_have_text('3 stykker · 1 feil underveis')
        expect(page.locator('#res-merker')).to_contain_text('Plass 1 på topp 10')
        expect(page.locator('#res-merker')).to_contain_text('Plass 1 på din topp 5')
        expect(page.locator('#res-topp10 li.ny')).to_have_count(1)
        expect(page.locator('#res-tabeller')).to_have_text('Tabellene 6 og 7 · Én vei · med Enter')
        shot(page, '3-resultat')

        # Til start: listen for 6 og 7 har nå én tid, "Alle" har ingen
        page.click('#knapp-til-start')
        expect(page.locator('#hs-topp10 li')).to_have_count(1)
        expect(page.locator('#hs-topp10')).to_contain_text('Test A')
        page.click('.tabellknapp.alle')
        expect(page.locator('#hs-topp10')).to_contain_text('Ingen tider')
        page.click('.tabellknapp.alle')
        page.click('.tabellknapp[aria-label="Tabell 6"]')
        page.click('.tabellknapp[aria-label="Tabell 7"]')
        expect(page.locator('#hs-tabeller')).to_have_text('Tabellene 6 og 7 · Én vei · med Enter')

        # Ny spiller via navnefeltet
        page.fill('#navn', 'Test C')
        page.keyboard.press('Enter')
        expect(page.locator('#dialog')).to_be_visible()
        page.click('#dialog-knapper .knapp-start')
        expect(page.locator('#skjerm-spill')).to_be_visible()

        # Avbryt med Esc lagrer ikke
        page.keyboard.press('Escape')
        expect(page.locator('#dialog-tittel')).to_have_text('Avbryte spillet?')
        page.click('#dialog-knapper .knapp-fare')
        expect(page.locator('#skjerm-start')).to_be_visible()
        expect(page.locator('#hs-topp10 li')).to_have_count(1)

        # Lagring overlever ny innlasting
        page.reload()
        expect(page.locator('#skjerm-start')).to_be_visible()
        expect(page.locator('#hs-topp10')).to_contain_text('Test A')
        expect(page.locator('.spillerknapp')).to_have_count(3)

        # Uten Enter: svaret sendes når det har nok siffer, egen highscore-liste
        page.click('.spillerknapp:has-text("Test B")')
        page.click('#bryter-enter')
        expect(page.locator('#hs-tabeller')).to_have_text('Tabellene 6 og 7 · Én vei · uten Enter')
        expect(page.locator('#hs-topp10')).to_contain_text('Ingen tider')
        page.click('#knapp-start')
        expect(page.locator('#spill-melding')).to_have_text('Skriv svaret')
        ans = str(answer(page))
        if len(ans) > 1:
            page.keyboard.type(ans[0])
            expect(page.locator('#spill-melding')).not_to_have_text('Ikke helt – prøv igjen!')
            expect(page.locator('#svar')).to_have_text(ans[0])
            page.keyboard.press('Backspace')
        wrong = ('1' * len(ans)) if ('1' * len(ans)) != ans else ('2' * len(ans))
        page.keyboard.type(wrong)
        expect(page.locator('#spill-melding')).to_have_text('Ikke helt – prøv igjen!')
        expect(page.locator('#svar')).to_have_text('')
        for _ in range(3):
            page.keyboard.type(str(answer(page)))
        expect(page.locator('#skjerm-resultat')).to_be_visible()
        expect(page.locator('#res-tabeller')).to_have_text('Tabellene 6 og 7 · Én vei · uten Enter')
        expect(page.locator('#res-topp10 li')).to_have_count(1)
        expect(page.locator('#res-topp10')).to_contain_text('Test B')
        page.click('#knapp-til-start')
        page.click('#bryter-enter')
        expect(page.locator('#hs-topp10 li')).to_have_count(1)
        expect(page.locator('#hs-topp10')).to_contain_text('Test A')
        page.wait_for_timeout(300)
        knott = page.locator('#bryter-enter .bryter-knott').evaluate('e => getComputedStyle(e).left')
        assert knott == '32px', 'bryteren for Enter skal stå på: ' + knott
        shot(page, '1-start')
        ctx.close()

        # ---------- Nettbrett med berøring ----------
        ctx = browser.new_context(viewport={'width': 1280, 'height': 800}, has_touch=True, is_mobile=False)
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(base + '?debug=1')
        page.fill('#oppsett-navn', 'Test D')
        page.tap('#oppsett-skjema button[type=submit]')
        page.tap('#oppsett-ferdig')
        page.tap('.spillerknapp:has-text("Test D")')
        page.tap('#knapp-start')
        expect(page.locator('#skjerm-spill')).to_be_visible()
        if page.locator('#talltastatur').is_hidden():
            page.tap('#klokke')
        expect(page.locator('#talltastatur')).to_be_visible()
        for _ in range(3):
            for d in str(answer(page)):
                page.tap(f'#talltastatur [data-tast="{d}"]')
            if _ == 0:
                shot(page, '4-nettbrett-spill')
            page.tap('#talltastatur [data-tast="ok"]')
        expect(page.locator('#skjerm-resultat')).to_be_visible()
        expect(page.locator('#res-merker')).to_contain_text('Plass 1 på topp 10')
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
    print('E2E OK: PC-flyt, nettbrett-flyt, lagring, ingen konsollfeil, ingen eksterne kall')


if __name__ == '__main__':
    main()
