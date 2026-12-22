# Working on Armory

Armory is a distribution of [kiwi-framework](https://github.com/derlocke-ng/kiwi-framework): this repository holds `distribution.js` (the one file a fork changes), the hub's strings in `locales/`, what is laid over the framework's apps in `apps/<id>/`, and the tests that run the framework's suites against Armory's own site. Everything else comes from `node_modules/kiwi-framework`, pinned to one commit in `package.json`. The framework's `CLAUDE.md` has the conventions (commit messages, strings in eight languages, the pin procedure, the invariants); read it first.

## Commands

```sh
npm ci && npm run build        # assembles _site/ (the hub at the root, apps below, hub.json)
npm test                       # unit tests: the site assembles, registry consistent, strings complete
node test/e2e/hub.mjs          # Armory's own suite: one account for the whole suite
node test/e2e/loadout.mjs && node test/e2e/devboard.mjs && node test/e2e/outpost.mjs && node test/e2e/tradingpost.mjs && node test/e2e/payload.mjs && node test/e2e/pong.mjs && node test/e2e/uplink.mjs && node test/e2e/calendar.mjs && node test/e2e/authenticator.mjs && node test/e2e/vault.mjs && node test/e2e/quantum.mjs
```

The eleven app suites are the framework's, run against Armory's build under Armory's mount names (`quantum.mjs` is the second secret and the post-quantum envelope, with Uplink and Loadout). Run suites one after another. `npm run dev` serves the hub with hot reload.

## Updating the framework

Pin by commit, never by branch: `npm install git+https://github.com/derlocke-ng/kiwi-framework.git#<sha>`, then put the `git+https://…git#<sha>` form back into `package.json` and `package-lock.json` (npm rewrites it to `github:…`), `npm ci`, `npm run build`, `npm test`, the twelve suites, commit (`Pin kiwi-framework <version>; …`), push `main`. `.github/workflows/deploy.yml` builds and deploys GitHub Pages; `https://derlocke-ng.github.io/armory/hub.json` shows the deployed `framework` version. The container image (`ghcr.io/derlocke-ng/armory`, `.github/workflows/image.yml`) builds on the same push.

## What Armory is

A public hub: public relays a person may replace, `purplepag.es` as the directory for relay lists, no public area (its own network is public already). Mounts: Loadout (`boards`), Outpost (`feed`, on the space `outpost`), Trading Post (`market`, on the space `tradingpost`, `requireAccount: true`, the reason in `hub.tradingpost.account`: a hemp-related marketplace; the owner decided no age check; `sellers: { space: 'outpost', posts: 3, likes: 3 }`, the owner's rule: sellers show up in Outpost first or a moderator approves them; since 0.38 `standing: { space: 'outpost', days: 60, posts: 3 }`, the owner's rule against throwaway accounts: likes and reports count only from people a moderator's device first saw posting in Outpost 60 days ago, with three posts there, and a seller has to be that old too, so for the first 60 days after the update sellers are approved by hand; `test/e2e/tradingpost.mjs` names a test moderator in the test site's `hub.local.json`), Payload, pongjs, DevBoard (`notices`, on the space `devboard`), Uplink (`chat`), Calendar (`calendar`: the person's own CalDAV server, Nextcloud first; Armory on GitHub Pages reaches it directly, so the server must allow Armory's origin, CORS; nothing of it on nostr), Vault (`vault`: the password manager, with SSH keys, an SSH CA and an X.509 CA since 0.28, TLS certificates like kiwi-server's ksslgen since 0.29) and Authenticator (`authenticator`: its two-factor codes on their own), one vault per person: each entry its own event sealed with the vault's key, which only the vault's passphrase opens (the owner's choice; a breach check against Have I Been Pwned only when the person turns it on). A new or retired app also changes kiwi-web-catalog's `apps.list`. The card text of a mount is `hub.<mount id>.text` in `locales/*.json`; a new mount needs it in every language.

## Spaces

`moderators` in `distribution.js` names Armory's moderators (npubs): the owner's account (derlocke-ng). They moderate every space Armory defines: a report of theirs folds a post, they mark posts 18+ or as an ad, the feed shows them a Reported tab. They ban people from all of Armory's spaces (a post's menu, the person's page; the list and lifting it in the app's settings), and their devices are what starts the 60 days: one of them has to open Armory now and then. Add or remove one only when the owner says so.

`spaces` in `distribution.js` lists the communities Armory's boards serve; a mount names one with `space`. Armory's spaces have no owner, so their keys derive from Armory's id and theirs and their definitions are published by Armory's own devices (framework `docs/protocol.md` §12). A fork that wants to serve the same space names it by Armory's id and the space's, `{ id: 'outpost', hub: 'armory' }` (framework 0.34.3; `hub.json` lists `hub` with each space); it must never copy the derived key as `owner`, since anyone can compute that key and an owned space's moderators are whatever the newest definition under it says. Since 0.34.3 the derived key moderates nothing: only the moderators named in `distribution.js` (and `HUB_MODERATORS` on a deployment) do. A fork that wants its own spaces lists its own.
