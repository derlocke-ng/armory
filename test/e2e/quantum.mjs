// The second secret and the post-quantum envelope on Armory's site: the framework's suite with Uplink and Loadout.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run } from 'kiwi-framework/test/e2e/env.mjs';
import { quantumSuite } from 'kiwi-framework/test/e2e/quantum.mjs';
import { assemble } from 'kiwi-framework/scripts/build-site.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const { out: site } = await assemble({ distribution: root, out: fs.mkdtempSync(path.join(os.tmpdir(), 'armory-site-')), legacy: false });
await run('quantum', (env) => quantumSuite(env, { chat: `${env.base}uplink/`, boards: `${env.base}loadout/`, settings: `${env.base}settings.html` }), { webRoot: site });
