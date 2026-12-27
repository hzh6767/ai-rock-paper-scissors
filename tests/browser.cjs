// Run a throwaway copy of the real static page in Chrome. No npm dependencies.
'use strict';

const { spawnSync } = require('node:child_process');
const { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

const chrome = process.env.CHROME_BIN ||
  (process.env.GITHUB_ACTIONS && process.platform === 'linux' ? 'google-chrome' : '');
if (!chrome) {
  console.log('Browser tests skipped. Set CHROME_BIN to a Chrome or Chromium executable to run them.');
  process.exit(0);
}

function exercise() {
  const $ = (selector) => {
    const element = document.querySelector(selector);
    if (!element) throw new Error('Missing element ' + selector);
    return element;
  };
  const click = (selector) => $(selector).click();
  const enter = (selector, value, event = 'input') => {
    const el = $(selector);
    el.value = value;
    el.dispatchEvent(new Event(event, { bubbles: true }));
  };
  let passed = 0;
  const check = (ok, message) => {
    if (!ok) throw new Error('Check ' + (passed + 1) + ' failed. ' + message);
    passed++;
  };
  const move = name => click('[data-move="' + name + '"]');
  const rock = $('[data-move="rock"]');
  const target = $('#target');
  const text = id => $(id).textContent;
  const saved = Math.random;
  Math.random = () => 0;
  try {
    check(target.value === '0' && !target.disabled, 'default free play');
    check($('#decision').hidden, 'no prediction before a choice');
    enter('#target', '3', 'change');
    move('rock');
    check(target.disabled && !$('#decision').hidden, 'lock goal after first move');
    check(text('#draws') === 'Draws: 1' && text('#ai-score') === '0', 'draw scores no point');
    check(text('#analysis').includes('random') && text('#accuracy').includes('excluded'), 'honest opening');
    click('summary');
    move('rock');
    check(text('#ai-choice') === 'PAPER', 'counter previous rock');
    check(text('#accuracy').endsWith('1 of 1.'), 'one correct prediction');
    check(text('#evidence').includes('Before this round: ROCK.'), 'exclude the current move');
    move('rock');
    move('rock');
    check(text('#round-label') === 'FINAL · ROUND 4', 'completed round');
    check(text('#status').includes('AI wins the match') && text('#status').includes('0 to 3'), 'announce score');
    check(rock.disabled && document.activeElement === $('#reset'), 'focus moves to rematch');
    move('rock');
    check(text('#ai-score') === '3' && text('#draws') === 'Draws: 1', 'frozen after finish');
    click('#reset');
    check(!target.disabled && target.value === '3', 'retain mode');
    check(document.activeElement === rock && !rock.disabled, 'keyboard restart');
    check($('#decision').hidden && !$('#decision').open && !text('#accuracy'), 'forget evidence');
    check(text('#recent-moves') === 'None yet' && text('#draws') === 'Draws: 0', 'clear counts');
    enter('#target', '5', 'change');
    move('paper');
    move('rock');
    move('scissors');
    check(text('#evidence').includes('Random tiebreak between ROCK, PAPER.'), 'explain a tie');
    check(text('#recent-moves') === 'PAPER → ROCK → SCISSORS', 'current window is separate');
    move('scissors');
    check(text('#evidence').includes('ROCK, PAPER, SCISSORS.'), 'three-way tie');
    check(!rock.disabled && text('#player-score') === '4', 'one more point needed');
    move('paper');
    check(text('#status').includes('You win the match') && text('#status').includes('5 to 0'), 'player wins');
    check(text('#accuracy') === 'Correct predictions: 0 of 4.', 'accuracy counts attempts');
    check(rock.disabled && text('#streak') === 'Streak: 5', 'final streak');
    click('#reset');
    enter('#target', '0', 'change');
    for (let i = 0; i < 21; i++) move('rock');
    check(!rock.disabled && text('#ai-score') === '20', 'free play has no finish');
    check(text('#round-label') === 'ROUND 22', 'next round stays visible in free play');
    move('scissors');
    check(text('#player-choice') === 'SCISSORS', 'longest move label renders');
  } finally {
    Math.random = saved;
  }
  return passed;
}

function report() {
  try {
    const n = exercise();
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth + 1) {
      throw new Error('Page overflow. Width ' + root.clientWidth + ' content ' + root.scrollWidth);
    }
    if (window.firstPageError) throw new Error(window.firstPageError);
    window.parent.document.body.textContent = 'Checks passed ' + n + ' at ' + window.innerWidth;
  } catch (err) {
    window.parent.document.body.textContent = 'Check failure ' + encodeURIComponent(err.stack || err.message);
  }
}

const root = join(__dirname, '..');
const temp = mkdtempSync(join(tmpdir(), 'static-ui-'));
try {
  for (const file of ["game.js","app.js","style.css"]) {
    copyFileSync(join(root, file), join(temp, file));
  }
  const entry = join(temp, 'index.html');
  const html = readFileSync(join(root, 'index.html'), 'utf8')
    .replace('<head>', () => '<head><script>addEventListener("error", e => { window.firstPageError ||= e.message || "Script error"; });</script>')
    .replace('</body>', () => '<script>' + exercise + '\nwindow.addEventListener(\'load\', ' + report + ', { once: true });</script></body>');
  for (const width of [320,768,1280]) {
    // A desktop Chrome window may silently clamp 320px to 500px. A same-origin
    // inline frame gives the page the requested CSS viewport, even on a laptop.
    const escaped = html.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
    const frame = '<!doctype html><meta charset="utf-8"><body><iframe width="' +
      width + '" height="900" srcdoc="' + escaped + '"></iframe></body>';
    writeFileSync(entry, width < 500 ? frame : html);
    const result = spawnSync(chrome, [
      '--headless', '--window-size=' + width + ',900', '--no-first-run', '--disable-background-networking', '--disable-sync',
      '--user-data-dir=' + join(temp, 'profile-' + width), '--dump-dom', pathToFileURL(entry).href,
    ], { encoding: 'utf8', timeout: 45000, maxBuffer: 8 * 1024 * 1024 });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error('Chrome exited early. ' + result.stderr.slice(-800));
    const output = result.stdout.match(/<body[^>]*>Checks passed (\d+) at (\d+)\s*<\/body>/);
    if (!output) {
      const error = result.stdout.match(/<body[^>]*>Check failure ([^<]*)<\/body>/);
      throw new Error(error ? decodeURIComponent(error[1].trim()) : 'No test result from Chrome');
    }
    if (Number(output[2]) !== width) {
      throw new Error('Expected viewport ' + width + 'px but got ' + output[2] + 'px');
    }
    console.log('Browser checks passed ' + output[1] + ' at ' + output[2] + 'px');
  }
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
}
