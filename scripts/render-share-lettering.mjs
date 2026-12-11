// Draws the lettering laid over the photo in the link preview picture
// (app/lib/shareCard.ts) and saves it as assets/share-card/lettering.png.
// The server cannot draw text in the site's own fonts, so Chrome draws it once.
// Run again after changing the words or the look:
//
//   node scripts/render-share-lettering.mjs
//
// Needs Google Chrome. Set CHROME to its path if it is somewhere unusual.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const chrome = process.env.CHROME ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const font = (name) => pathToFileURL(resolve('app/fonts/google', name)).href

const page = `<!doctype html>
<meta charset="utf-8">
<style>
  @font-face { font-family: Display; font-weight: 300; src: url('${font('cormorant-garamond-300-normal.woff2')}'); }
  @font-face { font-family: Display; font-style: italic; font-weight: 400; src: url('${font('cormorant-garamond-400-italic.woff2')}'); }
  @font-face { font-family: Label; font-weight: 500; src: url('${font('barlow-500-normal.woff2')}'); }
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: transparent; }
  /* Shade only behind the words, so a bright photo stays bright everywhere else. */
  .shade {
    position: absolute; inset: 0;
    background: radial-gradient(760px 620px at 0% 100%, rgba(16, 15, 11, 0.72) 0%, rgba(16, 15, 11, 0.46) 48%, rgba(16, 15, 11, 0) 100%);
  }
  .words { position: absolute; left: 76px; bottom: 64px; color: #f4f1e9; text-shadow: 0 1px 20px rgba(0, 0, 0, 0.45); }
  .name { font: 300 112px/0.94 Display, serif; }
  .kind { font: 500 25px/1 Label, sans-serif; letter-spacing: 0.52em; text-transform: uppercase; margin-top: 26px; }
  .rule { width: 64px; height: 1px; background: #f4f1e9; opacity: 0.7; margin: 28px 0 22px; }
  .line { font: italic 400 37px/1 Display, serif; }
</style>
<div class="shade"></div>
<div class="words">
  <div class="name">Tynnell<br>Hollins</div>
  <div class="kind">Photography</div>
  <div class="rule"></div>
  <div class="line">Lost in the moment, found in forever</div>
</div>`

const work = mkdtempSync(join(tmpdir(), 'share-lettering-'))
try {
  const source = join(work, 'lettering.html')
  writeFileSync(source, page)
  execFileSync(chrome, [
    '--headless=new',
    `--user-data-dir=${join(work, 'profile')}`,
    '--allow-file-access-from-files',
    '--default-background-color=00000000',
    '--force-device-scale-factor=1',
    '--window-size=1200,630',
    '--virtual-time-budget=3000',
    `--screenshot=${resolve('assets/share-card/lettering.png')}`,
    pathToFileURL(source).href,
  ], { stdio: 'inherit' })
} finally {
  try {
    rmSync(work, { recursive: true, force: true })
  } catch {
    // Chrome can still hold a file in its throwaway profile. The system clears it later.
  }
}
