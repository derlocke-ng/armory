// End-to-end test for the hub: one account for the whole suite. The site is
// assembled the way GitHub Pages serves it (hub at the root, apps below).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { device, run, startBoard, until } from 'kiwi-framework/test/e2e/env.mjs';
import { assemble } from 'kiwi-framework/scripts/build-site.mjs';

const step = (s) => console.log(`• ${s}`);
const texts = (page, sel) => page.$$eval(sel, (els) => els.map((e) => e.textContent.trim()));

// The site as GitHub Pages serves it: the hub at the root, apps below, the framework's library in shared/.
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const { out: site } = await assemble({ distribution: root, out: fs.mkdtempSync(path.join(os.tmpdir(), 'armory-site-')), legacy: false });

await run(
  'hub',
  async (env) => {
    const init = (relay) => {
      localStorage.setItem('wjs.relays', JSON.stringify([relay]));
      localStorage.setItem('wjs.debug', '1'); // the sync layer logs every publish and answer: printed when a step fails
    };
    const syncLogs = (page) => page.logs.filter((l) => l.startsWith('[sync]')).slice(-30).join('\n');
    const dev = (name, options) => device(env, name, init, env.nostrUrl, options);
    const alias = `hub${Date.now().toString(36)}`;
    const pass = 'river candle orbit velvet';

    async function newBoard(page, title) {
      await startBoard(page, 'check');
      await page.fill('#newBoard input[name=title]', title);
      await page.click('#newBoard [type=submit]');
      await page.waitForSelector('#boardName', { timeout: 15000 });
      await until(async () => (await page.textContent('#boardName')) === title, 'board title');
    }

    step('the start page points to sign-in and shows the relay status');
    const A = await dev('A');
    await A.goto(env.base);
    await A.waitForSelector('#accountCta:not([hidden])');
    assert.equal(await A.getAttribute('#accountLink', 'title'), 'Sign in');
    await until(async () => (await A.$$('#relayList li.up')).length === 1, 'the test relay is up', 15000);

    step('creating an account in the settings signs the whole suite in');
    await A.click('#accountLink');
    await A.waitForSelector('#authForm');
    await A.check('input[name=authTab][value=create]', { force: true });
    await A.fill('#authForm [name=alias]', alias);
    await A.fill('#authForm [name=pass]', pass);
    await A.fill('#authForm [name=pass2]', pass);
    await A.click('#authBtn');
    await until(async () => (await A.textContent('#accountBody')).includes(alias), 'signed in on the settings page', 60000);
    assert.equal(await A.evaluate(() => JSON.parse(localStorage.getItem('wjs.identity')).alias), alias);
    await A.goto(env.base);
    await A.waitForSelector('#accountLink .wjs-avatar');
    assert.equal(await A.textContent('#accountLink .wjs-avatar'), alias[0].toUpperCase());
    assert.ok((await A.getAttribute('#accountLink', 'title')).includes(alias));
    assert.equal(await A.$('#accountCta:not([hidden])'), null, 'no sign-in nudge once signed in');
    await A.goto(`${env.base}loadout/`);
    await A.waitForSelector('.home');
    await until(async () => (await A.getAttribute('#accountLink', 'title'))?.includes(alias), 'Loadout knows the account');
    await newBoard(A, 'Hub board');

    step('a device with boards of its own signs in on the hub and keeps them');
    const B = await dev('B');
    await B.goto(`${env.base}loadout/`);
    await B.waitForSelector('.home');
    await newBoard(B, 'Device board');
    await B.goto(`${env.base}settings.html`);
    await B.waitForSelector('#authForm');
    await B.fill('#authForm [name=alias]', alias);
    await B.fill('#authForm [name=pass]', pass);
    await B.click('#authBtn');
    await until(async () => (await B.textContent('#accountBody')).includes(alias), 'B signed in on the settings page', 60000);
    await B.goto(`${env.base}loadout/`);
    await B.waitForSelector('.home');
    await until(async () => (await texts(B, '.board-title')).sort().join('|') === 'Device board|Hub board', 'account boards plus the carried board', 20000);
    await A.goto(`${env.base}loadout/`);
    await A.waitForSelector('.home');
    await until(async () => (await texts(A, '.board-title')).sort().join('|') === 'Device board|Hub board', 'the carried board reaches A', 20000);

    step('language and hidden apps are set once and follow the account; appearance stays on the device');
    const SETTINGS = `${env.base}settings.html`;
    await A.goto(`${SETTINGS}#general`);
    await A.waitForSelector('#themeSeg');
    await A.check('#themeSeg input[value=dark]', { force: true });
    await A.check('#accentSeg input[value=sky]', { force: true });
    assert.equal(await A.getAttribute('html', 'data-accent'), 'sky', 'the accent palette applies at once');
    await A.selectOption('#langSelect', 'fr');
    await until(async () => (await A.getAttribute('html', 'lang')) === 'fr', 'settings page in French');
    await A.uncheck('#appToggles input[data-app=pongjs]', { force: true });
    await A.selectOption('#coresSelect', '1');
    assert.equal(await A.evaluate(() => localStorage.getItem('wjs.pow.cores')), '1', 'proof-of-work cores are a site setting for this device');
    await A.goto(env.base);
    await A.waitForSelector('#accountLink');
    assert.equal(await A.getAttribute('html', 'data-theme'), 'dark', 'the start page follows the theme');
    assert.equal(await A.getAttribute('html', 'lang'), 'fr', 'the start page follows the language');
    await until(async () => await A.$eval('li[data-app=pongjs]', (el) => el.hidden), 'hidden app gone from the start page');
    await A.goto(`${env.base}loadout/`);
    await A.waitForSelector('.home');
    assert.equal(await A.getAttribute('html', 'data-theme'), 'dark', 'Loadout follows the theme');
    assert.equal(await A.getAttribute('html', 'data-accent'), 'sky', 'Loadout follows the accent');
    assert.notEqual(await A.$eval('html', (el) => getComputedStyle(el).getPropertyValue('--accent').trim()), '#a3e635', 'the accent is no longer the default lime');
    assert.equal(await A.getAttribute('html', 'lang'), 'fr', 'Loadout follows the language');
    // Another device of the same account gets the language from the account, and keeps its own appearance.
    await until(async () => (await B.getAttribute('html', 'lang')) === 'fr', 'B follows the account language', 40000);
    assert.equal(await B.getAttribute('html', 'data-theme'), null, 'B keeps its own appearance');
    assert.equal(await B.getAttribute('html', 'data-accent'), null, 'B keeps its own accent');
    await A.goto(`${SETTINGS}#device`);
    await A.waitForSelector('#langSelect');
    await A.selectOption('#langSelect', 'en');
    await A.check('#themeSeg input[value=system]', { force: true });
    await A.check('#accentSeg input[value=lime]', { force: true });
    await A.check('#appToggles input[data-app=pongjs]', { force: true });
    await until(async () => (await B.getAttribute('html', 'lang')) === 'en', 'B back to English', 40000);

    step('the app switcher reaches every page from every page, and the back button closes it');
    await A.goto(`${SETTINGS}#apps`);
    await A.waitForSelector('#appToggles input[data-app=pongjs]');
    await A.uncheck('#appToggles input[data-app=pongjs]', { force: true });
    await A.goto(`${env.base}loadout/`);
    await A.waitForSelector('.home');
    await A.click('#switcher');
    await A.waitForSelector('.switcher.open .switcher-apps a');
    const links = await texts(A, '.switcher-apps a');
    assert.ok(links.some((x) => /Start page/.test(x)) && links.some((x) => /Settings/.test(x)) && links.some((x) => /Payload/.test(x)), `switcher lists the pages: ${links.join(', ')}`);
    assert.ok(!links.some((x) => /pongjs/.test(x)), 'hidden apps stay out of the switcher');
    await A.goBack();
    await until(async () => !(await A.$('.switcher.open')), 'the back button closes the sheet');
    assert.ok(A.url().endsWith('/loadout/') || A.url().includes('/loadout/#'), 'still in Loadout after closing');
    await A.click('#switcher');
    await A.waitForSelector('.switcher.open');
    await A.click('.switcher-apps a[href$="settings.html"]');
    await A.waitForSelector('#accountBody');
    assert.ok(A.url().endsWith('settings.html'), 'the switcher opened the settings page, on its first tab');
    await A.click('[data-tab=general]');
    await A.waitForSelector('#appToggles');
    assert.ok(A.url().endsWith('settings.html#general'), 'a tab is a link of its own');
    await A.check('#appToggles input[data-app=pongjs]', { force: true });

    step('the start page has the same switcher: back button and Escape close it');
    await A.goto(env.base);
    await A.waitForSelector('#switcher');
    await A.click('#switcher');
    await A.waitForSelector('.switcher.open .switcher-apps a');
    const hubLinks = await texts(A, '.switcher-apps a');
    assert.ok(hubLinks.some((x) => /Settings/.test(x)) && hubLinks.some((x) => /Loadout/.test(x)), `the start page's switcher lists the pages: ${hubLinks.join(', ')}`);
    await A.goBack();
    await until(async () => !(await A.$('.switcher.open')), 'the back button closes the sheet on the start page');
    assert.ok(!A.url().includes('settings.html'), 'still on the start page after closing');
    await A.click('#switcher');
    await A.waitForSelector('.switcher.open');
    await A.keyboard.press('Escape');
    await until(async () => !(await A.$('.switcher.open')), 'Escape closes the sheet');

    step('the apps can be put in any order: the first is the large card, every switcher follows, so does the account');
    await A.goto(`${SETTINGS}#apps`);
    await A.waitForSelector('#appToggles li[data-id=pongjs] .grip');
    const appRows = () => A.$$eval('#appToggles li', (els) => els.map((e) => e.dataset.id));
    assert.equal((await appRows())[0], 'loadout', 'the hub’s own order to begin with');
    await A.$eval('#appToggles', (el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 200));
    const pg = await (await A.$('#appToggles li[data-id=pongjs] .grip')).boundingBox();
    const firstRow = await (await A.$('#appToggles li:first-child')).boundingBox();
    await A.mouse.move(pg.x + pg.width / 2, pg.y + pg.height / 2);
    await A.mouse.down();
    for (let y = pg.y + pg.height / 2; y > firstRow.y; y -= 8) await A.mouse.move(pg.x + pg.width / 2, y);
    await A.mouse.move(pg.x + pg.width / 2, firstRow.y - 4);
    await A.mouse.up();
    await until(async () => (await appRows())[0] === 'pongjs', 'pongjs dragged to the top');
    await A.waitForSelector('[data-act=apps-reset]');
    await A.goto(env.base);
    await A.waitForSelector('a.feature[data-app=pongjs]');
    await A.goto(`${env.base}loadout/`);
    await A.waitForSelector('.home');
    await A.click('#switcher');
    await A.waitForSelector('.switcher.open .switcher-apps a');
    assert.match((await texts(A, '.switcher-apps a'))[1], /pongjs/, 'Loadout’s switcher lists pongjs first after the start page');
    await A.goBack();
    await B.goto(env.base);
    await until(
      async () => {
        await B.reload();
        await B.waitForSelector('#apps');
        return Boolean(await B.$('a.feature[data-app=pongjs]'));
      },
      'the other device has the same order',
      40000,
    );
    await A.goto(`${SETTINGS}#apps`);
    await A.click('[data-act=apps-reset]');
    await until(async () => (await appRows())[0] === 'loadout', 'back to the hub’s order');
    await A.goto(env.base);
    await A.waitForSelector('a.feature[data-app=loadout]');

    step('blocking someone keeps an encrypted list on the account');
    await A.goto(SETTINGS);
    await A.waitForSelector('#blockForm');
    await A.fill('#blockForm [name=who]', 'not a key');
    await A.click('#blockForm .btn');
    await A.waitForSelector('.toast-error');
    const stranger = 'f'.repeat(63) + '0';
    await A.fill('#blockForm [name=who]', stranger);
    await A.click('#blockForm .btn');
    await until(async () => (await texts(A, '#blockedList li')).some((x) => /ffff/.test(x)), 'blocked entry listed');
    // the list shows the entry before the publish lands: give the relay a moment
    await until(async () => (await env.relayEvents([{ kinds: [10000] }])).length === 1, 'one mute list on the relay', 10000).catch((err) => {
      console.log(`A's sync log:\n${syncLogs(A)}`);
      throw err;
    });
    const muteEvents = await env.relayEvents([{ kinds: [10000] }]);
    assert.ok(!JSON.stringify(muteEvents[0]).includes(stranger), 'the relay cannot see who is blocked');
    await A.click('#blockedList [data-unblock]');
    await until(async () => !(await texts(A, '#blockedList li')).some((x) => /ffff/.test(x)), 'entry removed');

    step('friends are mutual: E asks, A accepts, both hold each other; circles group friends; removing drops both');
    const E = await dev('E');
    await A.goto(SETTINGS);
    await A.waitForSelector('#myNpub');
    const aKey = await A.textContent('#myNpub');
    assert.match(aKey, /^npub1/);
    await E.goto(SETTINGS);
    await E.waitForSelector('#nameForm');
    await E.fill('#nameForm [name=name]', 'Eve');
    await E.click('#nameForm .btn');
    await until(async () => (await E.textContent('#accountBody')).includes('Eve'), 'E’s key has a name now');
    await E.waitForSelector('#friendForm');
    await E.fill('#friendForm [name=who]', aKey);
    await E.click('#friendForm .btn');
    await until(async () => (await texts(E, '#requestList li')).some((x) => /request sent/.test(x)), 'E shows the request as sent', 20000);
    await until(async () => (await texts(A, '#requestList li')).some((x) => /wants to be friends/.test(x)), 'A gets the request', 30000);
    assert.ok((await texts(A, '#requestList li')).some((x) => x.includes('Eve')), 'by name: the name travels with the key');
    await A.click('#requestList [data-accept]');
    await until(async () => (await texts(A, '#friendList li')).some((x) => /Remove/.test(x)), 'A lists E as a friend', 20000);
    await until(async () => (await texts(E, '#friendList li')).some((x) => x.includes(alias)), 'E lists A by name', 30000);
    assert.equal(await E.$('#requestList:not([hidden])'), null, 'nothing pending on E');
    const wraps = await env.relayEvents([{ kinds: [1059] }]);
    assert.ok(wraps.length >= 2, 'request and accept travelled as gift wraps');
    assert.ok(!JSON.stringify(wraps).includes(alias), 'the relay never sees who is involved');
    await A.fill('#circleForm [name=name]', 'Crew');
    await A.click('#circleForm .btn');
    await A.waitForSelector('.circle [data-circle-member]');
    await A.check('.circle [data-circle-member]', { force: true });
    await A.reload();
    await A.waitForSelector('.circle [data-circle-member]');
    assert.ok(await A.isChecked('.circle [data-circle-member]'), 'circle membership is kept in the account');
    await A.click('#friendList [data-remove]');
    await until(async () => (await texts(A, '#friendList li')).some((x) => x.startsWith('No friends yet')), 'A removed E');
    await until(async () => (await texts(E, '#friendList li')).some((x) => x.startsWith('No friends yet')), 'E lost A too: friends are mutual', 30000);

    step('wiping a device forgets the key and the cached data');
    await B.goto(`${SETTINGS}#thisDevice`);
    await B.waitForSelector('[data-act=wipe]');
    B.removeAllListeners('dialog');
    B.on('dialog', (d) => d.accept());
    await Promise.all([B.waitForEvent('load', { timeout: 30000 }), B.click('[data-act=wipe]')]);
    await B.waitForSelector('#accountCta:not([hidden])', { timeout: 30000 });
    assert.equal(await B.getAttribute('#accountLink', 'title'), 'Sign in');

    step('a wrong password shows the error inline');
    const C = await dev('C');
    await C.goto(`${env.base}settings.html`);
    await C.waitForSelector('#authForm');
    await C.fill('#authForm [name=alias]', alias);
    await C.fill('#authForm [name=pass]', 'definitely not it');
    await C.click('#authBtn');
    await C.waitForSelector('#authError:not([hidden])', { timeout: 60000 });
    assert.match(await C.textContent('#authError'), /wrong username or password/i);

    step('a German browser gets the hub in German');
    const D = await dev('D', { locale: 'de-DE' });
    await D.goto(env.base);
    await D.waitForSelector('#accountCta:not([hidden])');
    assert.equal(await D.getAttribute('html', 'lang'), 'de');
    await D.waitForSelector('#langBanner .lang-banner');
    const english = JSON.parse(fs.readFileSync(path.join(site, 'locales/en.json'), 'utf8'));
    assert.notEqual(await D.textContent('.hero p'), english['hub.lead'], 'hero text is translated');
  },
  { webRoot: site },
);
