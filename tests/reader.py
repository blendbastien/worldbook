"""Parcours en navigateur sans serveur. Exécuter avec Playwright et Chromium."""
import os
from urllib.parse import urlsplit
from host import STUB, ROOT, HOST
from playwright.sync_api import sync_playwright

base = HOST + 'modules/last-horizon-worldbook/'
url = base + 'app/worldbook.html'
ids = ['eos','andromeda','clockwork','cordelia','eryndor','hyperion','inertia','nova','triangulum']


def assets(route):
    href = route.request.url
    if href == HOST + 'game':
        return route.fulfill(content_type='text/html', body='<!doctype html><body></body>')
    if href.startswith(base):
        path = (ROOT / urlsplit(href[len(base):]).path).resolve()
        if path.is_relative_to(ROOT) and path.is_file():
            return route.fulfill(path=path)
    return route.fulfill(status=404, body='')


def walkthrough(p):
    p.goto(url + '?v=2.0.0')
    p.wait_for_selector(".sleeve")
    assert p.locator('.sleeve').count() == 9
    p.wait_for_function('Array.from(document.querySelectorAll(".sleeve img")).every(el=>el.naturalWidth)')
    assert not p.is_visible('[data-action=images]')
    assert p.evaluate("document.getAnimations().every(a => a.effect.getTiming().iterations !== Infinity)")
    p.click('[data-action=art]')
    assert p.is_visible('#gallery img')
    p.keyboard.press('Escape')
    p.keyboard.press('ArrowRight')
    assert p.inner_text('h1') == 'Andromeda'
    p.click('[data-action=read]')
    assert p.inner_text('article h2') == 'Une civilisation à flot'
    p.click('aside [data-key="andromeda/places/4"]')
    assert 'Vael' in p.inner_text('.target summary')
    p.click('.target [data-mark]')
    p.reload()
    p.click('[data-action=marks]')
    p.click('#results [data-key]')
    assert 'Vael' in p.inner_text('.target summary')
    p.click('.target [data-mark]')
    p.keyboard.press('/')
    p.fill('#query','cite des larmes')
    p.keyboard.press('Enter')
    assert 'Larmes' in p.inner_text('.target summary')
    p.click('[data-action=find]')
    p.fill('#query','Millionbell')
    p.check('#legacy')
    p.click('#results [data-key*="/archive/"]')
    assert p.is_visible('section.target details[open] p')
    p.click('[data-action=fold]')
    assert not p.locator('.notice details[open]').count()
    p.click('[data-action=fold]')
    assert p.locator('.notice details[open]').count() == p.locator('.notice').count()
    p.click('nav [data-section=origins]')
    p.check('#playable')
    assert p.locator('.notice:visible').count()
    assert not p.locator('.notice:visible .npc').count()
    p.keyboard.press('Escape')
    assert p.is_visible('.cover')
    p.click('[data-action=full]')
    p.wait_for_function('!!document.fullscreenElement')
    p.click('[data-action=full]')
    p.wait_for_function('!document.fullscreenElement')
    for w in ids:
        p.goto(url + '?w=' + w)
        p.wait_for_selector('article h2')
        assert p.locator('img[src]').count() == 1
        assert p.locator('img[src]').get_attribute('data-art') == w
        for tab in p.locator('nav button').all():
            tab.evaluate('node=>node.click()')
            assert p.inner_text('article h2')
            assert not p.locator('article .notice summary:empty').count()
    for width, height in [(320,550),(390,770),(768,600),(1080,620),(1390,810),(1920,1020)]:
        p.set_viewport_size(dict(width=width,height=height))
        p.click('.brand')
        if p.get_attribute('[aria-pressed=true]', 'data-world') != 'triangulum':
            p.click('[data-world=triangulum]')
        for sel in ['.cover','.reading']:
            p.wait_for_selector(sel)
            assert p.evaluate('stage.scrollWidth <= stage.clientWidth + 1'), (width, sel)
            if sel == '.cover':
                p.click('[data-action=read]')
        p.click('nav [data-section=timeline]')
        assert p.evaluate('stage.scrollWidth <= stage.clientWidth + 1'), width
    print('OK — 9 mondes, 74 rubriques, recherche, signets, filtre, plein écran et 6 tailles')


def integrated(p):
    p.goto(HOST+'game')
    p.add_script_tag(content=STUB)
    p.add_script_tag(path=ROOT/'scripts/main.js', type='module')
    p.wait_for_function("callbacks.has('init')")
    p.evaluate("callbacks.get('init')()")
    p.evaluate("callbacks.get('ready')()")
    p.evaluate("() => { module.api.open('inertia'); }")
    p.wait_for_selector("iframe")
    frame = p.frame_locator('iframe')
    frame.locator('[data-action=images]').wait_for()
    assert frame.locator('h1').inner_text() == 'Inertia'
    p.evaluate("() => { module.api.open('eos'); }")
    p.wait_for_function("notices.length===1")
    assert frame.locator('h1').inner_text() == 'Éos'
    p.wait_for_function("document.querySelector('iframe').contentDocument.querySelector('.banner img').naturalWidth===1024")
    frame.locator('[data-action=images]').click()
    p.click('button[name=cancel]')
    p.evaluate("() => { module.api.open('nova'); }")
    frame.locator('.banner img[data-art=nova]').wait_for()
    p.evaluate("game.user.isGM=false; game.settings.set('', 'playersCanOpen', false)")
    assert not p.locator('iframe').count()
    print('OK — lecteur et hôte simulé ensemble, image manquante, MJ et Carte Stellaire')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        for test in (walkthrough, integrated):
            page = browser.new_page(reduced_motion='reduce')
            page.set_default_timeout(5000)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route('**/*', assets)
            test(page)
            assert not errors, errors
            page.close()
        browser.close()
