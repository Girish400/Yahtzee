# Yahtzee

[Play on GitHub Pages](https://girish400.github.io/Yahtzee/)

Choose Local for solo or pass-and-play. For separate devices, choose Host online and share the room link, QR code or six-character code. Wait for everyone before starting. Up to six players can play. Opening ties are rerolled automatically. Tied final leaders share the win.

Local play saves in the current tab. Online seats use browser storage. A refresh keeps your seat. In a new tab, enter another name or select Resume as to recover a seat. Anyone using that browser profile can resume its seats. Clearing site data or changing devices loses that seat. A game needs all players to finish.

Online games use the project's existing Firebase Realtime Database under `ytz7/v8-<code>`. Older rooms are separate and cannot resume in this release. Room codes and browser IDs are for casual play with trusted friends. There is no server-side player authentication or anti-cheat protection. Use nicknames. Rooms persist until removed from Firebase.

## Development

Serve this folder over HTTP on localhost (for example, `python -m http.server 8000`). Pages serves the static files directly.

- Run `node --test game.test.js` with Node 24 for offline scoring, turn and match tests.
- For browser integration, install Chrome and Playwright (`npm install --no-save --package-lock playwright`). Run `node browser.cjs`. This starts a temporary loopback server and creates a real Firebase test room. It checks local play and three online players including two in one browser profile, then conditionally removes its test room. Set SITE to the Pages URL to test the deployed version.
- Run `node six-live.cjs` for a full online match in six Chrome processes. It defaults to the public Pages site. Override SITE for a local build. Set REPORT to a JSON path for checkpoint results. It creates and removes its own Firebase room.

Sound is opt-in. System reduced motion preferences disable the dice animation. The score sheet shows the start date and start and finish times in the viewer's local time. On narrow displays swipe the sheet horizontally to see the other columns.
