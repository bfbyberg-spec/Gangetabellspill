// Bygger index.html (med CSS, JavaScript og skrifttyper lagt inn) og sw.js.
// Kjør: node build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const les = (f) => readFileSync(new URL(f, import.meta.url));
const font = (fil, familie, vekt) =>
  `@font-face{font-family:'${familie}';font-style:normal;font-weight:${vekt};font-display:swap;` +
  `src:url(data:font/woff2;base64,${les('fonts/' + fil).toString('base64')}) format('woff2');}`;

const fonter = [
  font('press-start-2p-latin-400-normal.woff2', 'Press Start 2P', 400),
  font('space-grotesk-latin-400-normal.woff2', 'Space Grotesk', 400),
  font('space-grotesk-latin-600-normal.woff2', 'Space Grotesk', 600),
  font('space-grotesk-latin-700-normal.woff2', 'Space Grotesk', 700),
  font('space-mono-latin-400-normal.woff2', 'Space Mono', 400),
  font('space-mono-latin-700-normal.woff2', 'Space Mono', 700)
].join('\n');

const css = les('src/style.css').toString();
const js = les('src/logic.js').toString() + '\n' + les('src/app.js').toString();
const mal = les('src/index.html').toString();

const safeJs = js.replace(/<\/script/gi, '<\\/script');
const html = mal
  .replace('<!--STYLE-->', () => `<style>\n${fonter}\n${css}</style>`)
  .replace('<!--SCRIPT-->', () => `<script>\n${safeJs}</script>`);

writeFileSync(new URL('index.html', import.meta.url), html);

const versjon = createHash('sha256').update(html).update(les('manifest.webmanifest')).digest('hex').slice(0, 10);
writeFileSync(new URL('sw.js', import.meta.url), les('src/sw.js').toString().replace('__VERSION__', versjon));

console.log(`index.html: ${(html.length / 1024).toFixed(0)} kB, versjon ${versjon}`);
