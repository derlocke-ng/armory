// Outpost is kiwi-framework's feed app; its browser suite lives in the framework (test/e2e/feed.mjs) and
// runs here against Armory's own site, on Armory's outpost space (its address from the built hub.json).
// Armory's moderator is the owner's own key, so the test site names one of its own in hub.local.json, where a
// host would: reports, marks, the 60-day rule and bans run against the site as it is deployed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run } from 'kiwi-framework/test/e2e/env.mjs';
import { feedSuite } from 'kiwi-framework/test/e2e/feed.mjs';
import { assemble } from 'kiwi-framework/scripts/build-site.mjs';
import { bytesToHex, generateSecretKey, getPublicKey, hexToBytes } from 'kiwi-framework/shared/nostr.mjs';
import { resolveSpaces } from 'kiwi-framework/shared/spaces.js';
import { DISTRIBUTION } from '../../distribution.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const { out: site } = await assemble({ distribution: root, out: fs.mkdtempSync(path.join(os.tmpdir(), 'armory-site-')), legacy: false });
const space = JSON.parse(fs.readFileSync(path.join(site, 'hub.json'), 'utf8')).spaces.find((s) => s.id === 'outpost').address;
const theSpace = resolveSpaces(DISTRIBUTION).find((s) => s.id === 'outpost');
const sk = bytesToHex(generateSecretKey());
const moderator = { sk, pk: getPublicKey(hexToBytes(sk)) };
fs.writeFileSync(path.join(site, 'hub.local.json'), JSON.stringify({ moderators: [moderator.pk] }));

await run('outpost', (env) => feedSuite(env, { app: `${env.base}outpost/`, settings: `${env.base}settings.html`, space, theSpace, moderator }), {
  webRoot: site,
});
