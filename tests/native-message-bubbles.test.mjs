import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { PNG } from 'pngjs';
import { cssFor } from '../shared/theme-model.mjs';
import { makeApplyExpression, RESTORE_EXPRESSION } from '../runtime/injection-plan-v13.mjs';
import { loadNativeBundle, nativeFunction, nodes, prop, text } from './native-bundle-current-helper.mjs';

const theme = fs.readFileSync(new URL('../runtime/wukong-codex-theme-background-v13.css', import.meta.url), 'utf8');
const active = JSON.parse(fs.readFileSync(new URL('../themes/active.json', import.meta.url), 'utf8'));
const preview = process.env.WUKONG_BUBBLE_PREVIEW_DIRECTORY;
const dot = (id, side, content) => `<article class="message-row ${side}"><div class="message-surface message-bubble-surface"><div class="message-bubble" id="${id}"><div class="message-text" data-dot-selectable-message="true">${content}</div></div></div></article>`;
const luminance = channels => channels.reduce((sum, c, i) => {
  const s = c / 255;
  return sum + [.2126,.7152,.0722][i] * (s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4);
}, 0);

test('message surfaces follow the scene without moving native text, painting wrappers or covering special messages', async () => {
  const bundle = loadNativeBundle();
  const [owner] = bundle.findModules(['"data-user-message-bubble"', 'bg-user-message text-user-message']);
  const user = nativeFunction(owner, '"data-user-message-bubble"');
  const base = user.nodes.map(text).find(value => value.startsWith('bg-user-message '));
  assert.ok(base && user.nodes.some(n => text(n) === 'rounded-2xl'));
  const field = user.nodes.find(n => n.type === 'MemberExpression' && n.property.name === 'bubble');
  const map = bundle.module(bundle.imports(owner)[field.object.object.name].id);
  const bubble = text(prop(bundle.exports(map).A, 'bubble'));
  assert.ok(bubble);
  const [row] = bundle.findModules(['"message-bubble-surface"', '"message-row"', '"message-text"']);
  assert.ok(row && nodes(row.ast).some(n => prop(n, 'self')), 'Native message row must still indicate the sender');
  const dots = bundle.stylesheetAssets(['.message-row.self:not(.assistant) .message-bubble', '.message-bubble:has([data-orbit-message-parts])']);
  assert.ok(dots.length, 'Native Dots paint and split content boundaries changed');
  const css = [bundle.layerOrder, ...new Set([...bundle.baseStylesheets(), ...bundle.stylesheetAssets('.' + bubble), ...dots].map(a => bundle.read(a)))].join('\n');
  const browser = await chromium.launch({ headless: true });
  try {
    for (const mode of ['dark', 'light']) {
      const page = await browser.newPage({ colorScheme: mode, reducedMotion: 'reduce', viewport: {width: 960, height: 448} });
      await page.setContent(`<!doctype html><html data-theme="${mode}" class="electron-${mode} ${mode}" data-codex-window-type="electron" style="color-scheme:${mode}">
        <style>${css}</style><style>
          body{margin:0}#root{--thread-content-margin:16px;--user-chat-width:78%;font:16px/1.55 "Microsoft YaHei",sans-serif}
          main{padding:44px 64px}#regular{display:flex;justify-content:end}
          #root .messaging-root{--messaging-outgoing-background:#0099e0;--messaging-outgoing-foreground:white;display:block;position:relative;background:none;height:auto;margin-top:34px}
          #root .message-row{display:flex;justify-content:flex-start;position:relative;margin-block:12px}
          #root .message-row.self{justify-content:flex-end}#root .message-surface{max-width:80%}
          #root .message-bubble{padding:8px 16px}#root .message-text{font:inherit}
          #root code{padding:2px 5px;border-radius:5px;background:color-mix(in srgb,currentColor 10%,transparent)}
          #root .timestamp{text-align:center;font-size:13px;opacity:.78;margin-block:18px}
        </style><body><div id="root"><main data-app-shell-main-surface="default" class="text-default">
          <div id="regular" data-virtualized-turn-content><div id="user" data-user-message-bubble="true" class="${base} ${bubble} py-2.5 rounded-2xl relative text-start"><span>明早去湖边拍日出，几点出发合适？</span></div></div>
          <div class="messaging-root messaging-embedded">
            <div class="timestamp">今天　19:24</div>
            ${dot('received', '', '日出在六点半左右。想拍到山顶的第一缕光，最好提前半小时到湖边。')}
            ${dot('sent', 'self', '那就走东岸的小路吧。')}
            ${dot('long', '', '<strong>东岸有两个合适的机位。</strong><br>先在湖畔的石阶拍倒影，再沿山径走到亭子。记得带上 <code>35 mm</code> 镜头。')}
            <div hidden>${dot('plain', 'self', '<span data-orbit-message-parts>Parts</span>')}${dot('emoji', '', '<span class="big-emoji">Emoji</span>')}</div>
          </div></main></div></body></html>`);
      const read = () => page.evaluate(() => Object.fromEntries(['user','sent','received','long','plain','emoji'].map(id => {
        const e = document.getElementById(id), s = getComputedStyle(e), box = e.getBoundingClientRect();
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.fillStyle = getComputedStyle(e.firstElementChild).color;
        ctx.fillRect(0,0,1,1);
        return [id, { geometry:[box.x,box.y,box.width,box.height,s.font,s.padding,s.borderRadius,s.cornerShape,s.backdropFilter,s.boxShadow,getComputedStyle(e.parentElement).backgroundColor],
          bg:s.backgroundColor, image:s.backgroundImage, ink:Array.from(ctx.getImageData(0,0,1,1).data.slice(0,3)) }];
      })));
      const settle = () => page.evaluate(async () => {
        // The desktop animates native background colors even on theme removal.
        await Promise.all(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished.catch(() => {})));
      });
      const native = await read();
      const predecode = await page.addStyleTag({ content: theme });
      await page.evaluate(value => {
        document.documentElement.classList.add('forge-ink-mountain');
        Object.assign(document.documentElement.dataset, { forgeNativeTheme: value, forgeBackgroundReady: 'false' });
      }, mode);
      await settle();
      assert.deepEqual(await read(), native, 'Retain native fills until the wallpaper is ready');
      await predecode.evaluate(e => e.remove());
      await page.evaluate(() => {
        document.documentElement.classList.remove('forge-ink-mountain');
        delete document.documentElement.dataset.forgeBackgroundReady;
        delete document.documentElement.dataset.forgeNativeTheme;
      });
      let previous;
      for (const slot of ['S08','S05']) {
        const scene = active.background.gallery.find(s => s.slot === slot);
        const url = 'data:image/jpeg;base64,' + fs.readFileSync(new URL('../themes/' + scene.asset, import.meta.url)).toString('base64');
        const variables = cssFor({ ...active, background:{...active.background, fixedSlot:slot} }, [{...scene,url}]);
        await page.evaluate(makeApplyExpression({styleSheet:theme, variables}));
        await page.waitForSelector('html[data-forge-background-ready=true][data-forge-surface=thread]');
        await settle();
        const result = await read();
        for (const id of ['plain','emoji']) assert.deepEqual(result[id], native[id], id);
        const buffer = await page.screenshot(), png = PNG.sync.read(buffer);
        for (const id of ['user','sent','received','long']) {
          const { geometry, bg, ink, image } = result[id];
          assert.deepEqual(geometry, native[id].geometry, id);
          assert.notEqual(bg, native[id].bg);
          assert.match(image, /linear-gradient/);
          if (id !== 'sent') assert.deepEqual(ink, native[id].ink);
          const [x,y,w,h] = geometry;
          assert.ok(w > 20 && h > 20 && y + h <= png.height);
          const at = (Math.floor(y+h/2)*png.width + Math.floor(x+8))*4;
          const colors = [luminance(ink), luminance(Array.from(png.data.subarray(at,at+3)))];
          const contrast = (Math.max(...colors)+.05)/(Math.min(...colors)+.05);
          assert.ok(contrast >= 4.5, `${mode} ${slot} ${id}: ${contrast.toFixed(2)}`);
        }
        assert.notEqual(result.sent.bg, result.received.bg);
        assert.equal(result.sent.bg, result.user.bg);
        if (previous) assert.notEqual(result.sent.bg, previous);
        previous = result.sent.bg;
        if (preview) fs.writeFileSync(path.join(preview, `${mode}-${slot}-bubbles-20261226.png`),buffer);
        await page.evaluate(RESTORE_EXPRESSION);
        await settle();
        assert.deepEqual(await read(), native);
      }
      await page.close();
    }
  } finally { await browser.close(); }
});
