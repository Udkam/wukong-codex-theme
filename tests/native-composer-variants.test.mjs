import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { nativeFunction } from './native-bundle-current-helper.mjs';
import postcss from 'postcss';
import { chromium } from '@playwright/test';
import { loadQuotaNative, quotaNativeSkip, quotaHtml, key, text, prop, nodes } from './native-quota-current-helper.mjs';

const theme = fs.readFileSync(new URL('../runtime/wukong-codex-theme-background-v13.css', import.meta.url), 'utf8');
const element = (tag, props) => ({ tag, props });
const artifacts = fileURLToPath(new URL('../work/codex-update-20261212/native-variants/', import.meta.url));
const descendants = tree => !tree || typeof tree !== 'object' ? [] : Array.isArray(tree) ? tree.flatMap(descendants) : [tree, ...descendants(tree.props?.children)];
const variants = ['default', 'opaque', 'secondary', 'inline'];
const cases = variants.flatMap(variant => ['default', 'home'].flatMap(utility => [false, true].map(drag => ({
  variant, utility, drag, id: `${variant}-${utility}${drag ? '-drag' : ''}`, painted: !drag && ['default','opaque','secondary'].includes(variant)
}))));

const sourceContract = native => {
  const { bundle, composerClasses } = native;
  const asset = bundle.stylesheetAssets([`.${composerClasses.ComposerLayoutRoot}`, 'data-composer-drag-active'])[0];
  assert.ok(asset, 'Native composer stylesheet changed');
  const rules = [];
  postcss.parse(bundle.read(asset)).walkRules(rule => rules.push(rule));
  const declaration = (selector, name, value) => rules.some(rule => rule.selector === selector &&
    rule.nodes.some(node => node.type === 'decl' && node.prop === name && node.value === value));
  const inline = `.${composerClasses.ComposerLayoutRoot}[data-composer-surface-variant=inline]`;
  assert.ok(declaration(inline, '--composer-layout-surface-background', 'transparent'));
  assert.ok(rules.some(rule => rule.selector === `.${composerClasses.ComposerLayoutRoot}[data-composer-drag-active]` &&
    rule.nodes.some(node => node.prop === '--composer-layout-surface-background' && node.value.includes('50%, transparent'))),
  'Native drag feedback must retain its independent translucent material');
};

test('native inline and drag surfaces retain explicit independent paint contracts', { skip: quotaNativeSkip }, () => {
  sourceContract(loadQuotaNative());
});

const legacyTheme = () => {
  const sheet = postcss.parse(theme); let changed = 0;
  sheet.walkRules(rule => {
    if (!rule.selector.includes('data-composer-surface-variant')) return;
    if (rule.nodes.some(node => node.prop === '--composer-layout-surface-background' && node.value === 'var(--forge-glass-fill)')) {
      rule.selector = ':root.forge-ink-mountain [data-composer-surface-variant]:not([data-composer-surface-variant="inline"])'; changed++;
    } else if (rule.nodes.some(node => node.prop === 'background-image' && node.value === 'var(--forge-glass-highlight)')) {
      rule.selector = ':root.forge-ink-mountain :is([data-composer-surface-variant]:not([data-composer-utility-bar-variant="home"]):not([data-composer-surface-variant="inline"]),[data-composer-utility-bar-variant="home"] > [data-composer-body])'; changed++;
    }
  });
  assert.equal(changed, 2, 'The negative control must restore only the two former composer paint selectors');
  return sheet.toString();
};

let homeRenderer;
const actualHome = native => {
  if (homeRenderer) return homeRenderer;
  const records = native.bundle.findModules(['UtilityBarSlot', 'utilityBarVariant:"home"']).filter(record => record.source.length < 10000);
  assert.equal(records.length, 1, 'The installed home layout wrapper remains source-identifiable');
  const record = records[0], call = nodes(record.ast).find(node => node.type === 'CallExpression' && text(prop(node.arguments[1], 'utilityBarVariant')) === 'home');
  const renderer = nativeFunction(record, call.start);
  assert.equal(text(prop(call.arguments[1], 'surfaceOverflow')), 'visible', 'Home Root stays a visible layout carrier');
  homeRenderer = native.harness.compile(renderer);
  return homeRenderer;
};

// The eager presentation harness cannot mount React providers. Capture the
// actual native Root's value first, then use precisely that value for Body.
// This preserves the current radius/layout decisions instead of inventing a
// partial context that would accidentally render a square fixture Body.
const rootContext = (native, render, options) => {
  const context = native.harness.load(native.composerRoot.record.id).k, jsx = native.harness.jsx;
  const original = jsx.jsx; let captured;
  jsx.jsx = (tag, props) => { if (tag === context) captured = props.value; return original(tag, props); };
  try { render({ ...options, children: null }); } finally { jsx.jsx = original; }
  assert.ok(captured && typeof captured.isHome === 'boolean' && captured.radiusVariant, 'Native Root publishes its actual Body ownership and radius');
  return captured;
};

const renderCase = (native, item, { section = true } = {}) => {
  const context = native.harness.load(native.composerRoot.record.id).k;
  const previous = native.harness.contexts.get(context), hadContext = native.harness.contexts.has(context);
  native.harness.contexts.set(context, { expansion: null, homeMode: undefined });
  try {
    const home = item.utility === 'home', layout = item.layout || (home ? 'single-line' : 'multiline');
    const rootOptions = { className: 'fixture-composer', layout: home ? 'multiline' : layout, utilityBarVariant: item.utility,
      surfaceVariant: item.variant, isDragActive: item.drag };
    const renderRoot = home ? actualHome(native) : native.renderComposerRoot;
    if (home) rootOptions.actionBar = null;
    native.harness.contexts.set(context, rootContext(native, renderRoot, rootOptions));
    const input = native.renderComposerRoot.Input({ layout, variant: home ? 'home' : 'default', children: element('input', {
      id: `${item.id}-editor`, type: 'text', value: 'Fixture draft', size: 12, 'aria-label': 'Fixture draft' }) });
    const button = native.renderButton({ id: `${item.id}-send`, children: 'Send', size: 'composer', color: 'ghost' });
    const footer = native.renderComposerRoot.AdaptiveFooter({ layout, input, leadingControls: button });
    const attachments = item.attachments ? native.renderComposerRoot.Attachments({ hasVisibleAttachments: true, spacing: 'default',
      children: element('div', { id: item.id + '-attachment', style: { width: '72px', height: '54px', background: '#6d8798', borderRadius: '10px' }, children: 'Image' }) }) : null;
    const bodyLayout = item.attachments ? 'multiline' : layout;
    const body = native.renderComposerBody({ layout: bodyLayout, footerLayout: layout, children: [attachments, footer] });
    body.props.id = `${item.id}-body`;
    const transport = item.hosted ? native.harness.compile(native.surfaceRenderer)({ renderOwnSurface: false,
      blockReason: null, showShiftOverlay: false, hasDropTargetPortal: false, children: body }) : body;
    const tree = renderRoot({ ...rootOptions, children: transport });
    const root = descendants(tree).find(node => node.props?.['data-composer-surface-variant'] !== undefined);
    assert.ok(root, 'The actual native Root remains rendered'); root.props.id = item.id;
    assert.equal(root.props['data-composer-utility-bar-variant'], undefined, 'The removed home marker must not be reintroduced by the fixture');
    if (item.hosted) {
      assert.equal(transport.tag, 'div'); assert.equal(transport.props.className, 'relative'); transport.props.id = item.id + '-transport';
      assert.ok(!Object.hasOwn(transport.props, 'data-composer-surface-variant'), 'Hosted transport stays an unpainted relative wrapper');
    }
    return section ? `<section data-fixture="${item.id}">${quotaHtml(tree)}</section>` : quotaHtml(tree);
  } finally {
    if (hadContext) native.harness.contexts.set(context, previous); else native.harness.contexts.delete(context);
  }
};

test('only native painted composer variants receive glass while inline and drag keep their own feedback', {
  skip: quotaNativeSkip
}, async () => {
  const native = loadQuotaNative(); sourceContract(native);
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
    await page.setContent(`<html data-theme="dark" data-codex-os="win32" data-codex-window-type="electron"><style>${native.css}</style><style>
      body{margin:0;padding:16px}#fixtures{width:420px}section[data-fixture]{padding-bottom:48px}.fixture-composer{position:relative}
    </style><div id="fixtures">${cases.map(item => renderCase(native, item)).join('')}</div></html>`);
    const style = await page.addStyleTag({ content: legacyTheme() });
    const capture = () => page.locator('#fixtures [id]').evaluateAll(elements => Object.fromEntries(elements.map(e => {
      const s = getComputedStyle(e), r = e.getBoundingClientRect();
      const pseudo = type => { const p = getComputedStyle(e,type); return [p.content,p.backgroundColor,p.backgroundImage,p.borderRadius,p.boxShadow,p.backdropFilter]; };
      return [e.id, { geometry:[r.x,r.y,r.width,r.height,s.borderRadius,s.cornerShape,s.padding,s.margin,s.borderWidth,s.position,s.overflow,
        s.inlineSize,s.maxInlineSize,s.font,s.lineHeight,s.opacity,s.pointerEvents,s.visibility,s.display],
        paint:[s.backgroundColor,s.backgroundImage,s.backdropFilter,s.boxShadow,s.color,s.filter],before:pseudo('::before'),after:pseudo('::after'),
        value:e.value ?? null,tabindex:e.tabIndex,disabled:e.disabled ?? null,inert:e.inert }];
    })));
    const owner = item => item.utility === 'home' ? `${item.id}-body` : item.id;
    const compare = (base, painted, description) => {
      const permitted = new Set(cases.filter(item => item.painted).map(owner));
      for (const id of Object.keys(base)) {
        for (const name of ['geometry','before','after','value','tabindex','disabled','inert']) assert.deepEqual(painted[id][name],base[id][name],`${description}: ${id} ${name}`);
        if (!permitted.has(id)) assert.deepEqual(painted[id].paint,base[id].paint,`${description}: ${id} has no replacement paint owner`);
        else assert.deepEqual(painted[id].paint.slice(4),base[id].paint.slice(4),`${description}: ${id} preserves native ink and filter`);
      }
    };
    for (const mode of ['dark','light']) {
      await page.emulateMedia({ colorScheme:mode });
      await page.evaluate(mode => {
        document.activeElement?.blur(); document.documentElement.classList.remove('forge-ink-mountain');
        document.documentElement.style.colorScheme=mode;
        Object.assign(document.documentElement.dataset,{theme:mode,forgeNativeTheme:mode});
      },mode);
      const baseline = await capture();
      assert.equal(baseline['inline-default'].paint[0], 'rgba(0, 0, 0, 0)', 'Inline surface stays native transparent');
      assert.equal(baseline['inline-default'].paint[2], 'none');
      await style.evaluate((e, css) => e.textContent=css,legacyTheme());
      await page.evaluate(() => document.documentElement.classList.add('forge-ink-mountain'));
      const previous = await capture();
      assert.notDeepEqual(previous['default-default-drag'].paint,baseline['default-default-drag'].paint,'Old CSS must overwrite native drag feedback');
      assert.deepEqual(previous['inline-home-body'].paint,baseline['inline-home-body'].paint,'The retired home marker no longer lets the obsolete selector reach its inline Body');
      await style.evaluate((e, css) => e.textContent=css,theme);
      const after = await capture(); compare(baseline,after,mode);
      for (const item of cases.filter(item => item.painted)) {
        if (item.utility === 'home') {
          assert.equal(previous[item.id].paint[1].includes('linear-gradient('), true, 'The old selector paints the square Home Root');
          assert.deepEqual(after[owner(item)].paint.filter((_, index) => index !== 1),previous[owner(item)].paint.filter((_, index) => index !== 1),`${mode}: ${item.id} keeps its existing glass material`);
        } else assert.deepEqual(after[owner(item)].paint,previous[owner(item)].paint,`${mode}: ${item.id} keeps its existing glass appearance`);
        assert.match(after[owner(item)].paint[1],/linear-gradient\(/);
        assert.match(after[owner(item)].paint[2],/blur\(/);
        if (item.utility === 'home') assert.deepEqual(after[item.id].paint,baseline[item.id].paint,'Home root remains layout only; body owns the glass');
      }
      await page.evaluate(() => document.documentElement.classList.remove('forge-ink-mountain'));
      assert.deepEqual(await capture(),baseline,'Removing the theme restores every native surface');
    }
    await page.locator('#inline-default-editor').fill('Inline editing still works');
    assert.equal(await page.locator('#inline-default-editor').inputValue(),'Inline editing still works');
  } finally { await browser.close(); }
});

test('Dots compositor uses a solid input surface while ordinary and independent inputs retain their paint', { skip: quotaNativeSkip }, async () => {
  const native = loadQuotaNative();
  const dotOwners = native.bundle.findModules(['"composer-wrap"', 'composer-disclaimer-above', 'reply-chain-host-open']);
  assert.equal(dotOwners.length, 1, 'The installed Dots renderer supplies the composer wrapper');
  const prior = postcss.parse(theme);
  let removed = 0;
  prior.walkRules(rule => {
    if (rule.selector.includes('.messaging-root.messaging-embedded .composer-wrap') &&
      rule.nodes.some(node => node.prop === '--composer-layout-surface-background')) {
      rule.remove();
      removed++;
    }
  });
  assert.equal(removed, 1, 'The negative control removes only the Dots material rule');
  const sample = (id, variant = 'default', drag = false) => renderCase(native, {
    id, variant, drag, utility: 'default', layout: 'single-line'
  }, { section: false });
  const ids = ['dot', 'dot-opaque', 'dot-secondary', 'dot-inline', 'dot-drag', 'other', 'thread'];
  const previewDirectory = process.env.WUKONG_DOTS_COMPOSER_PREVIEW_DIRECTORY;
  const wallpaper = previewDirectory && fs.readFileSync(new URL('../themes/backgrounds/scenery-08.jpg', import.meta.url)).toString('base64');
  const browser = await chromium.launch({ headless: true });
  try {
    for (const mode of ['dark', 'light']) {
      const page = await browser.newPage({ viewport: { width: 800, height: 920 }, colorScheme: mode });
      await page.setContent(`<html class="forge-ink-mountain" data-theme="${mode}" data-forge-native-theme="${mode}" data-codex-os="win32" data-codex-window-type="electron" style="color-scheme:${mode}"><style>${native.css}</style><style>
        body{margin:0}#dots-fixture{padding:24px;width:700px;${wallpaper ? `background:center 60%/cover url(data:image/jpeg;base64,${wallpaper})` : ''}}
        .sample-message{margin:0 0 18px;padding:8px 14px;border-radius:22px;color:#fff;background:rgba(24,32,40,.76);width:max-content}
        .fixture-composer{position:relative;margin-bottom:12px} #dots-fixture #dot{margin:0}
      </style><div id="root"><div class="messaging-root messaging-embedded"><div class="composer-wrap">
        <div id="dots-fixture"><p class="sample-message">Example conversation</p>${sample('dot')}</div>
        ${sample('dot-opaque', 'opaque')}${sample('dot-secondary', 'secondary')}${sample('dot-inline', 'inline')}${sample('dot-drag', 'default', true)}
        </div></div>${sample('other')}<div data-thread-composer-backdrop>${sample('thread')}</div></div></html>`);
      const style = await page.addStyleTag({ content: prior.toString() });
      const read = () => page.evaluate(ids => Object.fromEntries(ids.map(id => {
        const element = document.getElementById(id), style = getComputedStyle(element), rect = element.getBoundingClientRect();
        const canvas = document.createElement('canvas');
        const paint = canvas.getContext('2d');
        paint.fillStyle = style.backgroundColor;
        paint.fillRect(0, 0, 1, 1);
        return [id, {
          alpha: paint.getImageData(0, 0, 1, 1).data[3], backdrop: style.backdropFilter,
          geometry: [rect.x, rect.y, rect.width, rect.height, style.borderRadius, style.cornerShape],
          highlight: style.backgroundImage, shadow: style.boxShadow, ink: style.color
        }];
      })), ids);
      const before = await read();
      await style.evaluate((element, css) => { element.textContent = css; }, theme);
      const after = await read();
      for (const id of ['dot', 'dot-opaque', 'dot-secondary']) {
        assert.ok(before[id].alpha < 255, `${mode}/${id}: the prior Dots surface is transparent`);
        assert.match(before[id].backdrop, /^blur\(/);
        assert.deepEqual(after[id], { ...before[id], alpha: 255, backdrop: 'none' }, `${mode}/${id}: only fill opacity and sampling change`);
      }
      for (const id of ['dot-inline', 'dot-drag', 'other', 'thread']) assert.deepEqual(after[id], before[id], `${mode}/${id} keeps its existing color and geometry`);
      if (previewDirectory) await page.locator('#dots-fixture').screenshot({ path: path.join(previewDirectory, `${mode}-dots-composer-paint-fixture-20261214.png`), caret: 'hide' });
      await page.close();
    }
  } finally { await browser.close(); }
});


test('Dots reply panels occlude the parent transcript while preserving the native card and composer', { skip: quotaNativeSkip }, async () => {
  const native = loadQuotaNative();
  const owners = native.bundle.findModules(['reply-chain-host-open', 'reply-chain-composer', 'messages-scroll reply-chain-transcript']);
  assert.equal(owners.length, 1);
  const tokens = new Set(nodes(owners[0].ast).map(text));
  const card = 'reply-chain-sheet border border-default bg-surface-elevated-secondary shadow-2xl';
  const backdrop = 'reply-chain-backdrop pointer-events-auto absolute inset-0 -z-1';
  for (const token of ['reply-chain-host reply-chain-host-open', 'reply-chain-container', 'reply-chain-panel', 'dialog',
    'reply-chain-header', 'reply-chain-focus-panel', 'messages-scroll reply-chain-transcript', 'reply-chain-composer', card, backdrop]) {
    assert.ok(tokens.has(token), `The installed Dots reply owner changed: ${token}`);
  }
  const owner = nativeFunction(owners[0], 'reply-chain-host-open');
  const grid = owner.nodes.find(node => prop(node, 'role') && prop(node, 'data-focus-motion'));
  const slots = prop(grid, 'children').elements;
  const writes = name => owner.nodes.filter(node => node.type === 'AssignmentExpression' && node.left.name === name).map(node => node.right);
  assert.equal(slots.length, 3);
  assert.ok(writes(slots[1].name).some(value => text(prop(value.consequent?.arguments?.[1], 'className')) === card));
  assert.ok(writes(slots[2].name).some(value => prop(value.arguments?.[1], 'className')?.type === 'Identifier'));
  const prior = postcss.parse(theme);
  prior.walkRules(rule => {
    if (rule.selector.includes('.reply-chain-sheet')) rule.selector = ':root.forge-ink-mountain .reply-chain-panel[role="dialog"]:not(.reply-chain-focus-panel)';
  });
  const composer = renderCase(native, { id: 'reply', variant: 'default', utility: 'default', layout: 'single-line' }, { section: false });
  const preview = process.env.WUKONG_DOTS_REPLY_PREVIEW_DIRECTORY;
  const wallpaper = preview && fs.readFileSync(new URL('../themes/backgrounds/scenery-08.jpg', import.meta.url)).toString('base64');
  const browser = await chromium.launch({ headless: true });
  try {
    for (const mode of ['dark', 'light']) {
      const width = mode === 'dark' ? 844 : 680;
      const page = await browser.newPage({ viewport: { width, height: 396 }, colorScheme: mode });
      await page.setContent(`<!doctype html><html class="forge-ink-mountain ${mode}" data-theme="${mode}" data-forge-native-theme="${mode}"
        data-forge-background-ready="true" data-codex-os="win32" data-codex-window-type="electron" style="color-scheme:${mode}">
        <style>${native.css}</style><style>
          #stage{height:100vh;--reply-chain-viewport-height:100vh;--thread-body-inline-padding:24px;--messaging-outgoing-background:#0079be;--messaging-outgoing-foreground:white}
          #parent{position:absolute;inset:0}
          .message-list{padding-inline:24px} .message-bubble{border-radius:var(--message-bubble-radius)}
          .composer-wrap{padding:0 24px var(--thread-composer-bottom-inset)} #close{font-size:20px} .stamp{text-align:center;font-size:13px;margin-bottom:12px}
        </style><div id="root"><div class="messaging-root messaging-embedded"><div id="stage" class="thread-pane">
          <div id="parent"></div><div class="conversation-footer"><div class="reply-chain-host reply-chain-host-open">
            <div role="dialog" class="reply-chain-container reply-chain-panel"><div class="${card}">
              <div class="reply-chain-header"><button id="close" class="pointer-events-auto" aria-label="Close">×</button></div>
              <div class="messages-scroll reply-chain-transcript" data-role="reply-chain-scroll">
                <div class="message-list"><div class="stamp">今天 12:17</div>
                  <div class="message-row"><div class="message-bubble">周末去看日出吧。山顶的观景台早上六点开放。</div></div>
                  <div class="message-row self"><div class="message-bubble">好，我们山脚见。</div></div>
                  <div class="message-row"><div class="message-bubble">记得带件外套，山上风大。</div></div>
                </div>
              </div></div><div class="reply-chain-composer"><div class="composer-wrap" data-has-composer-surface>${composer}</div></div>
            </div></div></div></div></div></div></html>`);
      const sheet = await page.addStyleTag({ content: prior.toString() });
      const panel = page.locator('.reply-chain-panel'), parent = page.locator('#parent');
      const cardSurface = panel.locator(':scope > .reply-chain-sheet');
      const geometry = await cardSurface.boundingBox();
      const radius = await cardSurface.evaluate(el => getComputedStyle(el).borderRadius);
      assert.ok(geometry.width > 500 && geometry.height > 200 && parseFloat(radius) > 0);
      const sample = async color => {
        await parent.evaluate((el, value) => { el.style.background = value; }, color);
        const { x, y, width, height } = await cardSurface.count() ? await cardSurface.boundingBox() : await panel.boundingBox();
        // Compare every pixel inside the rounded edges, including the header, rows and input.
        const clip = { x: x + 16, y: y + 16, width: width - 32, height: height - 32 };
        return PNG.sync.read(await page.screenshot({ clip, caret: 'hide' })).data;
      };
      const backgroundDelta = async () => {
        const black = await sample('black'), white = await sample('white');
        assert.equal(black.length, white.length);
        return white.reduce((max, channel, index) => Math.max(max, Math.abs(channel - black[index])), 0);
      };
      const checkCover = async surface => {
        const paint = await surface.evaluate(el => {
          const style = getComputedStyle(el), canvas = document.createElement('canvas').getContext('2d');
          canvas.fillStyle = style.backgroundColor;
          canvas.fillRect(0, 0, 1, 1);
          return [canvas.getImageData(0, 0, 1, 1).data[3], style.opacity, style.backdropFilter];
        });
        assert.deepEqual(paint, [255, '1', 'none']);
        // Chromium can round the text input by one channel level even on two identical black frames.
        const delta = await backgroundDelta();
        assert.ok(delta <= 1, `${mode}: parent transcript changed the reply panel by ${delta} levels`);
      };
      const corner = async color => {
        await parent.evaluate((el, value) => { el.style.background = value; }, color);
        return PNG.sync.read(await page.screenshot({ clip: { x: geometry.x + 1, y: geometry.y + 1, width: 1, height: 1 } })).data[0];
      };
      assert.ok(Math.abs(await corner('black') - await corner('white')) <= 1, 'Old grid paint covers the outside corner');
      await sheet.evaluate((el, css) => { el.textContent = css; }, theme);
      assert.deepEqual(await cardSurface.boundingBox(), geometry);
      assert.equal(await cardSurface.evaluate(el => getComputedStyle(el).borderRadius), radius);
      assert.equal(await panel.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
      assert.ok(await corner('white') - await corner('black') > 100, 'Wallpaper is visible outside the rounded sheet');
      await checkCover(cardSurface);
      await page.locator('#close').click({ trial: true });
      await page.locator('#reply-editor').fill('明早见。');
      assert.equal(await page.locator('#reply-editor').inputValue(), '明早见。');
      await page.locator('#reply-editor').blur();
      if (preview) {
        await parent.evaluate((el, image) => { el.style.background = `center 60%/cover url(data:image/jpeg;base64,${image})`; }, wallpaper);
        await page.locator('#reply-send').evaluate(button => { button.textContent = '发送'; });
        await page.screenshot({ path: path.join(preview, `${mode}-dots-reply-paint-fixture-20261219.png`) });
      }
      const scrolled = await panel.locator('.reply-chain-transcript').evaluate(el => {
        const row = el.querySelector('.message-row');
        for (let i = 0; i < 10; i++) row.parentNode.append(row.cloneNode(true));
        el.scrollTop = el.scrollHeight;
        return el.scrollTop > 0;
      });
      assert.ok(scrolled);
      await checkCover(cardSurface);
      await panel.evaluate((el, backdrop) => {
        el.className = 'reply-chain-container reply-chain-panel reply-chain-focus-panel';
        const sheet = el.querySelector('.reply-chain-sheet');
        sheet.replaceWith(...sheet.children);
        el.prepend(Object.assign(document.createElement('div'), { className: backdrop }));
      }, backdrop);
      for (const redesign of [false, true]) {
        await panel.evaluate((el, active) => el.toggleAttribute('data-activity-redesign', active), redesign);
        await checkCover(panel.locator('.reply-chain-backdrop'));
      }
      await page.close();
    }
  } finally { await browser.close(); }
});

test('Dots clips the parent transcript only in the reserved gap below the fixed input', { skip: quotaNativeSkip }, async () => {
  const native = loadQuotaNative();
  const [room] = native.bundle.findModules(['reply-chain-host-open', 'conversation-viewport', 'conversation-footer']);
  const owner = nativeFunction(room, '"conversation-footer"');
  const tokens = owner.nodes.map(text);
  assert.ok(tokens.includes('main') && tokens.some(t => t.startsWith('conversation-viewport ')) &&
    tokens.some(t => t.startsWith('messages-scroll peer/transcript')) && tokens.some(t => t.startsWith('thread-pane ')));
  assert.match(native.css, /--thread-composer-bottom-inset:calc\(var\(--spacing\)/);
  const composer = renderCase(native, { id: 'dot', variant: 'default', utility: 'default', layout: 'single-line' }, { section: false });
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 420 } });
    await page.setContent(`<!doctype html><html data-theme="dark" data-forge-native-theme="dark" data-forge-background-ready="true"
        data-codex-os="win32" data-codex-window-type="electron"><style>${native.css}</style><style>
      #root { background:black } main { height:100vh } #dots-log { background:white }
      .composer-wrap { padding:0 24px var(--thread-composer-bottom-inset) }
    </style><div id="root"><div class="messaging-root messaging-embedded"><main class="thread-pane">
      <div class="thread-pane flex-1"><div class="conversation-viewport relative flex flex-1">
        <div class="messages-scroll peer/transcript outline-none" id="dots-log"><div style="height:1200px"></div></div>
      </div></div>
      <div class="conversation-footer"><div class="reply-chain-host"><div class="reply-chain-container">
        <div class="composer-wrap" data-has-composer-surface>${composer}</div>
      </div></div></div>
    </main></div></div></html>`);
    await page.addStyleTag({ content: theme });
    const read = () => page.evaluate(() => {
      const log = document.getElementById('dots-log'), box = document.getElementById('dot').getBoundingClientRect();
      return { geometry: [log.clientHeight, log.scrollHeight, log.scrollTop, box.bottom, box.width],
        clip: getComputedStyle(log).clipPath, mask: getComputedStyle(log).maskImage };
    });
    const pixel = async y => PNG.sync.read(await page.screenshot({ clip: { x: 380, y, width: 1, height: 1 } })).data[0];
    for (const inset of [null, '24px']) {
      await page.evaluate(value => {
        document.documentElement.classList.remove('forge-ink-mountain');
        document.documentElement.style.setProperty('--thread-composer-bottom-inset', value);
        document.getElementById('dots-log').scrollTop = 200;
      }, inset);
      const before = await read();
      assert.ok(before.geometry[2] > 0 && before.geometry[3] < 420);
      assert.equal(await pixel(419), 255, 'The parent scroll area originally extends to the window edge');
      await page.evaluate(() => document.documentElement.classList.add('forge-ink-mountain'));
      const after = await read();
      assert.deepEqual(after.geometry, before.geometry);
      assert.equal(after.mask, before.mask);
      const gap = await pixel(419);
      assert.equal(await pixel(135), 255, 'The rest of the transcript stays visible');
      const log = page.locator('#dots-log');
      await log.evaluate(el => el.style.background = 'black');
      assert.equal(await pixel(419), gap, 'The last line cannot reappear below the input');
      assert.equal(await pixel(135), 0, 'The change is visible only above the input');
      await log.evaluate(el => el.style.removeProperty('background'));
      await page.locator('.conversation-footer').evaluate(el => el.className = 'relative');
      assert.equal((await read()).clip, before.clip, 'A non-overlapping footer requires no clipping');
      await page.locator('.reply-chain-host').evaluate(el => el.parentElement.className = 'conversation-footer');
    }
  } finally { await browser.close(); }
});

// Restore only the last release's obsolete home-marker highlight selector.
// All native DOM, radius decisions, material variables and filters remain.
const withoutComposerHighlights = current => {
  const sheet = postcss.parse(current); let removed = 0;
  sheet.walkRules(rule => {
    if (rule.selector.includes('data-composer-surface-variant') && rule.nodes.some(node =>
      node.type === 'decl' && node.prop === 'background-image' && node.value === 'var(--forge-glass-highlight)')) {
      rule.remove(); removed++;
    }
  });
  assert.ok(removed > 0, 'The current actual-owner highlight mapping must exist');
  return sheet;
};
const previousHomeHighlightTheme = () => {
  const sheet = withoutComposerHighlights(theme);
  sheet.append({ selector: ':root.forge-ink-mountain :is(:is([data-composer-surface-variant="default"],[data-composer-surface-variant="opaque"],[data-composer-surface-variant="secondary"]):not([data-composer-drag-active]):not([data-composer-utility-bar-variant="home"]),:is([data-composer-surface-variant="default"],[data-composer-surface-variant="opaque"],[data-composer-surface-variant="secondary"])[data-composer-utility-bar-variant="home"]:not([data-composer-drag-active]) > [data-composer-body])',
    nodes: [{ prop: 'background-image', value: 'var(--forge-glass-highlight)', important: true }] });
  return sheet.toString();
};
const homeCases = [
  { id: 'direct-single', layout: 'single-line' },
  { id: 'direct-multiline', layout: 'multiline' },
  { id: 'direct-attachment', layout: 'single-line', attachments: true },
  { id: 'hosted-single', layout: 'single-line', hosted: true },
  { id: 'hosted-multiline', layout: 'multiline', hosted: true },
  { id: 'hosted-attachment', layout: 'single-line', hosted: true, attachments: true }
].map(item => ({ ...item, utility: 'home', variant: 'default', drag: false }));
const homeFixture = (native, item, mode) => `<html data-theme="${mode}" data-forge-native-theme="${mode}" data-codex-window-type="electron" data-codex-os="win32" style="color-scheme:${mode}"><head>
  <style>${native.css}</style><style>
    body{margin:0;font-family:system-ui}#fixture-wallpaper{position:fixed;inset:0;background:repeating-linear-gradient(115deg,#244151 0 24px,#617e8b 24px 48px)}
    #root{position:relative;padding:48px 28px}#home-example{width:min(720px,calc(100vw - 56px));margin:auto}
    .fixture-composer{width:100%}#home-example input{background:transparent;color:inherit;border:0;outline:0;max-width:100%;min-height:var(--composer-editor-min-height,2.5rem)}
  </style></head><body><div id="fixture-wallpaper" aria-hidden="true"></div><div id="root"><main id="home-example" data-codex-composer-root data-composer-placement="home">${renderCase(native,item,{section:false})}</main></div></body></html>`;
const homeSnapshot = page => page.locator('#home-example [id]').evaluateAll(elements => Object.fromEntries(elements.map(node => {
  const rect = node.getBoundingClientRect(), style = getComputedStyle(node);
  return [node.id, { geometry: [rect.x,rect.y,rect.width,rect.height,style.padding,style.margin,style.borderWidth,style.borderRadius,
    style.cornerShape,style.overflow,style.position,style.font,style.lineHeight,style.opacity,style.pointerEvents,style.visibility,style.display],
    paint: [style.backgroundColor,style.backgroundImage,style.boxShadow,style.backdropFilter,style.color,style.filter],
    state: [node.getAttribute('data-composer-layout'),node.getAttribute('data-composer-radius-variant'),node.getAttribute('data-composer-surface-variant'),
      node.getAttribute('data-visible-attachments'),node.inert,node.tabIndex,node.disabled ?? null,node.value ?? null] }];
})));
const cornerProbe = (page, id) => page.evaluate(id => {
  const root = document.getElementById(id), body = document.getElementById(id + '-body');
  const outer = root.getBoundingClientRect(), rect = body.getBoundingClientRect(), style = getComputedStyle(body);
  const points = [];
  // Probe fully outside the actual native 22px-or-larger home curve, away
  // from antialiasing and editor text, without adding a guessed native radius.
  for (let y = 1; y <= 3; y++) for (let x = 1; x <= 3; x++) points.push([Math.round(rect.x - outer.x) + x, Math.round(rect.y - outer.y) + y]);
  return { points, nativeRadius: style.borderTopLeftRadius, nativeCorner: style.cornerShape,
    rootRadius: getComputedStyle(root).borderTopLeftRadius,
    rootOwner: root.className, bodyOwner: body.className,
    removedMarker: root.getAttribute('data-composer-utility-bar-variant') };
}, id);
const pixelDifferenceAt = (leftBuffer, rightBuffer, points) => {
  const left = PNG.sync.read(leftBuffer), right = PNG.sync.read(rightBuffer); let changed = 0;
  assert.deepEqual([left.width,left.height],[right.width,right.height]);
  for (const [x,y] of points) {
    assert.ok(x >= 0 && x < left.width && y >= 0 && y < left.height);
    const offset = (y * left.width + x) * 4;
    if ([0,1,2].some(channel => Math.abs(left.data[offset+channel] - right.data[offset+channel]) > 1)) changed++;
  }
  return changed;
};
const saveHomePreview = async (page, mode) => {
  const directory = process.env.WUKONG_COMPOSER_CORNERS_PREVIEW_DIRECTORY;
  if (!directory) return;
  assert.ok(path.isAbsolute(directory), 'Fixture preview output must be an explicit absolute path');
  fs.mkdirSync(directory,{recursive:true});
  const background = fs.readFileSync(new URL('../themes/backgrounds/scenery-01.jpg',import.meta.url)).toString('base64');
  const preview = await page.addStyleTag({content:`#fixture-wallpaper{background-image:url("data:image/jpeg;base64,${background}");background-size:cover;background-position:center}`});
  const editor=page.locator('#home-example input'), value=await editor.inputValue();
  try {
    await editor.fill('示例输入');
    await page.screenshot({path:path.join(directory,`${mode}-native-composer-corners-fixture-20261204.png`),animations:'disabled',caret:'hide'});
  } finally {
    await editor.fill(value);
    await preview.evaluate(node=>node.remove());
  }
};

test('current home Root and Body use native paint ownership through direct, hosted and attachment layouts', {skip:quotaNativeSkip}, async t => {
  const native = loadQuotaNative(), browser = await chromium.launch({headless:true});
  const report = [];
  try {
    for (const mode of ['dark','light']) for (const item of homeCases) {
      const page = await browser.newPage({viewport:{width:900,height:400},colorScheme:mode,reducedMotion:'reduce'});
      try {
        await page.setContent(homeFixture(native,item,mode));
        const style = await page.addStyleTag({content:withoutComposerHighlights(theme).toString()});
        await page.evaluate(()=>document.documentElement.classList.add('forge-ink-mountain'));
        const baseline = await homeSnapshot(page), probe = await cornerProbe(page,item.id);
        assert.equal(probe.removedMarker,null,'The actual updated client no longer emits the retired home marker');
        assert.equal(probe.rootRadius,'0px','Home Root is genuinely square layout, not a forced rounded fixture');
        assert.ok(parseFloat(probe.nativeRadius) >= 16,'The real native Body owns its rounded surface');
        assert.ok(!probe.rootOwner.split(/\s+/).includes(native.composerClasses.ComposerSurface));
        assert.ok(probe.bodyOwner.split(/\s+/).includes(native.composerClasses.ComposerSurface));
        const reference = await page.locator('#'+item.id).screenshot({animations:'disabled',caret:'hide'});
        await style.evaluate((node,css)=>node.textContent=css,previousHomeHighlightTheme());
        const oldState = await homeSnapshot(page), oldPixels = await page.locator('#'+item.id).screenshot({animations:'disabled',caret:'hide'});
        assert.match(oldState[item.id].paint[1],/linear-gradient\(/,'The previous selector must reproduce highlight on the square Home Root');
        assert.equal(oldState[item.id+'-body'].paint[1],'none','The retired selector misses the actual rounded Body');
        const oldCornerPixels = pixelDifferenceAt(oldPixels,reference,probe.points);
        assert.ok(oldCornerPixels >= 3,'The negative control must visibly paint outside the native input corner');
        await style.evaluate((node,css)=>node.textContent=css,theme);
        const current = await homeSnapshot(page), pixels = await page.locator('#'+item.id).screenshot({animations:'disabled',caret:'hide'});
        assert.equal(current[item.id].paint[1],'none','The square layout Root no longer paints a highlight');
        assert.match(current[item.id+'-body'].paint[1],/linear-gradient\(/,'Only the actual rounded Body receives its existing glass highlight');
        const cornerPixels = pixelDifferenceAt(pixels,reference,probe.points);
        assert.equal(cornerPixels,0,'The corrected input exterior returns exactly to wallpaper and the native unchanged shadow');
        for (const id of Object.keys(baseline)) {
          assert.deepEqual(current[id].geometry,baseline[id].geometry,`${mode}/${item.id}/${id}: preserve geometry, four corners, native corner-shape and font`);
          assert.deepEqual(current[id].state,baseline[id].state,`${mode}/${item.id}/${id}: preserve editor, attachment and control state`);
          assert.deepEqual(current[id].paint.filter((_,index)=>index!==1),oldState[id].paint.filter((_,index)=>index!==1),`${mode}/${item.id}/${id}: preserve fill, filter, shadow and ink`);
          if (![item.id,item.id+'-body'].includes(id)) assert.deepEqual(current[id].paint,baseline[id].paint,`${id}: leave inner input, controls and hosted transport unpainted`);
        }
        if (item.hosted) assert.equal(current[item.id+'-transport'].paint[1],'none','The audited single relative transport stays unpainted');
        if (item.attachments) assert.equal(current[item.id+'-body'].state[0],'multiline','Visible attachments retain the native multiline surface contour');
        await page.locator('#'+item.id+'-editor').fill('Input remains editable');
        assert.equal(await page.locator('#'+item.id+'-editor').inputValue(),'Input remains editable');
        if (item.id==='direct-multiline') await saveHomePreview(page,mode);
        await style.evaluate((node,css)=>node.textContent=css,withoutComposerHighlights(theme).toString());
        await page.locator('#'+item.id+'-editor').fill('Fixture draft');
        await page.locator('#'+item.id+'-editor').evaluate(node=>node.blur());
        assert.deepEqual(await homeSnapshot(page),baseline,'Removing only the new highlight mapping restores the exact same native material and state');
        report.push({mode,layout:item.id,oldCornerPixels,cornerPixels});
      } catch(error) {
        fs.mkdirSync(artifacts,{recursive:true});
        await page.screenshot({path:path.join(artifacts,`${mode}-${item.id}-failure.png`),fullPage:true}).catch(()=>{});
        throw error;
      } finally {await page.close();}
    }
    t.diagnostic(JSON.stringify(report));
  } finally {await browser.close();}
});
