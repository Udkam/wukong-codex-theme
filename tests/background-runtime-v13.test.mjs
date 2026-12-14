import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from '@playwright/test';
import {
  RUNTIME_REVISION,
  ACTIVE_PROBE_EXPRESSION,
  isActiveThemeState,
  isDeferredThemeState,
  isNativeThemeState,
  makeApplyExpression,
  RESTORE_EXPRESSION,
  THEME_STATE_EXPRESSION
} from '../runtime/injection-plan-v13.mjs';
import { cssFor } from '../shared/theme-model.mjs';
import {
  runtimeFixtureHtml,
  installComposerState,
  enterThreadState,
  geometry,
  conversationGeometry,
  conversationText
} from './runtime-fixture.mjs';

const styleSheet = fs.readFileSync(new URL('../runtime/wukong-codex-theme-background-v13.css', import.meta.url), 'utf8');
const rgbMean = value => {
  const channels = String(value).match(/[\d.]+/g)?.slice(0, 3).map(Number) || [];
  return channels.length === 3 ? channels.reduce((sum, channel) => sum + channel, 0) / 765 : NaN;
};
const alphaOf = value => {
  const match = String(value).match(/^rgba?\(([^)]+)\)$/i);
  if (!match) return NaN;
  const channels = match[1].split(',').map(channel => Number.parseFloat(channel.trim()));
  return channels.length >= 4 ? channels[3] : 1;
};
const tinySceneSource = index => {
  const palette = ['8b5e3c', '634e3e', '8a703e', '7b2929', '245868', '243c66', '55463c', '30483d', '365641', '55534f', '75463b'];
  const color = palette[index % palette.length];
  return `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='18'%3E%3Crect width='32' height='18' fill='%23${color}'/%3E%3Ctext x='3' y='13' fill='white'%3E${index}%3C/text%3E%3C/svg%3E`;
};
const tinyScene = index => `url("${tinySceneSource(index)}")`;
const variables = [
  ':root.forge-ink-mountain{',
  '--forge-paper:#101210;',
  '--forge-scene-count:11;',
  '--forge-battle-scenes:0 1 2 3;',
  '--forge-battle-primary-scenes:0 1;',
  '--forge-battle-secondary-scenes:2 3;',
  '--forge-scenery-scenes:6 7 8 9 10;',
  `--forge-ui-composer-main:${tinyScene(0)};`,
  `--forge-ui-composer-strip:${tinyScene(1)};`,
  `--forge-ui-composer-pill:${tinyScene(2)};`,
  `--forge-ui-paper-tile:${tinyScene(3)};`,
  `--forge-ui-sidebar-level1:${tinyScene(4)};`,
  `--forge-ui-sidebar-selected:${tinyScene(5)};`,
  `--forge-ui-sidebar-level2-hover:${tinyScene(6)};`,
  `--forge-ui-landing-mark:${tinyScene(7)};`,
  `--forge-ui-landing-mark-dark:${tinyScene(8)};`,
  ...Array.from({ length: 11 }, (_, index) => (
    `--forge-bg-${index}:${tinyScene(index)};--forge-position-${index}:${index === 0 ? '68% center' : 'center center'};`
  )),
  '}',
  ...Array.from({ length: 11 }, (_, index) => (
    `:root.forge-ink-mountain[data-forge-scene="${index}"]{--forge-scene-brightness:1;` +
    `--forge-scene-veil:linear-gradient(rgba(12,14,13,.3),rgba(12,14,13,.3));}`
  ))
].join('');
const expression = makeApplyExpression({ styleSheet, variables });
const activeTheme = JSON.parse(fs.readFileSync(new URL('../themes/active.json', import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
const orderedAssets = activeTheme.background.gallery.map((scene, index) => ({
  ...scene,
  url: tinySceneSource(index)
}));
const orderedExpression = makeApplyExpression({
  styleSheet,
  // Retain coverage of opt-in page following and custom manifests without a fixed slot.
  variables: cssFor({ ...activeTheme, background: { ...activeTheme.background, fixedSlot: undefined } }, orderedAssets, {}, {})
});
const sequenceFor = mode => activeTheme.background.gallery
  .map((scene, index) => ({ scene, index }))
  .filter(({ scene }) => mode === 'battle' ? scene.mode.startsWith('battle') : scene.mode === 'scenery')
  .sort((left, right) => left.scene.order - right.scene.order)
  .map(({ index }) => String(index));
const sceneThreadVeilFor = scene => activeTheme.background.gallery[Number(scene)].threadVeil;
const threadVeilFor = scene => Math.max(.68, sceneThreadVeilFor(scene));
let browser;
let browserServer;

test.before(async () => {
  browserServer = await chromium.launchServer({ headless: true });
  browser = await chromium.connect(browserServer.wsEndpoint());
});

test.after(async () => {
  await browser?.close();
  await browserServer?.kill();
});

const nativeLayoutStyle = page => page.evaluate(() => {
  const read = selector => {
    const style = getComputedStyle(document.querySelector(selector));
    return {
      clipPath: style.clipPath,
      height: style.height,
      padding: style.padding,
      width: style.width
    };
  };
  return {
    topbar: read('.application-menu'),
    sidebar: read('.app-shell-left-panel'),
    sidebarButton: read('.sidebar-row'),
    composer: read('.composer-surface-chrome'),
    send: read('.send'),
    environment: read('.summary-panel-card')
  };
});

const installLanding = page => page.evaluate(() => {
  document.querySelector('[data-thread-find-target="conversation"]')?.remove();
  if (!document.querySelector('.landing-native')) {
    const landing = document.createElement('section');
    landing.className = 'landing-native';
    landing.innerHTML = `
      <div class="landing-hero">
        <small>新建任务</small>
        <div data-testid="home-icon" aria-hidden="true" style="position:relative;width:56px;height:56px;margin:0 auto 12px">
          <svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="13"/></svg>
        </div>
        <h1 class="heading-xl" data-feature="game-source"><span>今天想处理什么？</span></h1>
        <p>描述目标，Codex 会在当前项目中开始工作。</p>
      </div>`;
    document.querySelector('.route-host').insertBefore(landing, document.querySelector('.thread-summary-layer'));
  }
});

const waitForRuntime = (page, predicate, argument) => page.waitForFunction(
  ({ source, value }) => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    if (!runtime) return false;
    if (source === 'scene') return runtime.currentScene === value && !runtime.transitionInFlight;
    if (source === 'transition') return runtime.currentScene === value && runtime.transitionInFlight;
    if (source === 'surface') return document.documentElement.dataset.forgeSurface === value;
    return false;
  },
  { source: predicate, value: argument },
  { timeout: 5000 }
);

const currentBackground = page => page.evaluate(() => {
  const runtime = window.__wukongCodexThemeRuntimeV13;
  return {
    scene: String(runtime.currentScene),
    mode: runtime.currentMode,
    renderCount: runtime.renderCount,
    preloadInFlight: runtime.preloadRequests.size,
    transitioning: runtime.transitionInFlight
  };
});

const activeVeilOpacity = page => page.evaluate(() => {
  const active = document.querySelector(
    '#wukong-codex-theme-background [data-forge-background-layer][data-forge-active="true"]'
  );
  const veil = active?.querySelector('[data-forge-background-veil]');
  return Number.parseFloat(getComputedStyle(veil).opacity);
});

const waitForSceneChange = async (page, previousScene, expectedMode) => {
  await page.waitForFunction(
    ({ previous, mode }) => {
      const runtime = window.__wukongCodexThemeRuntimeV13;
      return runtime?.currentMode === mode &&
        String(runtime.currentScene) !== previous &&
        !runtime.transitionInFlight &&
        runtime.preloadRequests.size === 0;
    },
    { previous: String(previousScene), mode: expectedMode },
    { timeout: 5000 }
  );
  return currentBackground(page);
};

const advanceBackground = async (page, mode) => {
  const before = await currentBackground(page);
  assert.equal(before.mode, mode);
  assert.equal(
    await page.evaluate(requestedMode => (
      window.__wukongCodexThemeRuntimeV13.nextBackground(requestedMode)
    ), mode),
    true
  );
  return waitForSceneChange(page, before.scene, mode);
};

const backgroundCoverage = page => page.evaluate(() => {
  const overlay = document.getElementById('wukong-codex-theme-background');
  const active = overlay?.querySelector('[data-forge-background-layer][data-forge-active="true"]');
  const image = active?.querySelector('[data-forge-background-image]');
  const veil = active?.querySelector('[data-forge-background-veil]');
  const read = element => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height };
  };
  return {
    viewport: { x: 0, y: 0, width: innerWidth, height: innerHeight },
    overlay: read(overlay),
    active: read(active),
    image: read(image),
    veil: read(veil),
    activeImage: image.dataset.forgeBackgroundSource || '',
    layerCount: overlay.querySelectorAll(':scope > [data-forge-background-layer]').length,
    overflow: getComputedStyle(overlay).overflow,
    contain: getComputedStyle(overlay).contain
  };
});

const composerGeometryKeys = new Set([
  'composer',
  'composer-add',
  'composer-access',
  'composer-model',
  'composer-voice',
  'composer-submit'
]);

const withoutComposerGeometry = value => Object.fromEntries(
  Object.entries(value).filter(([key]) => !composerGeometryKeys.has(key))
);

const assertComposerGeometryContract = (before, after) => {
  assert.equal(after.composer[0], before.composer[0], 'composer x anchor changed');
  assert.equal(after.composer[2], before.composer[2], 'composer width changed');
  assert.equal(
    after.composer[1] + after.composer[3],
    before.composer[1] + before.composer[3],
    'composer bottom anchor changed'
  );
  for (const key of [...composerGeometryKeys].filter(item => item !== 'composer')) {
    assert.deepEqual(after[key].slice(2), before[key].slice(2), `${key} hit-box size changed`);
  }
};

test('V13 migrates the retired Forge runtime, DOM ids, and scene storage once', async () => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 760 } });
  await page.route('http://wukong.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong.test/');
  await page.evaluate(() => {
    window.__wukongCodexForgeRuntimeV13 = {
      dispose() { window.__legacyForgeRuntimeDisposed = true; }
    };
    const legacyStyle = document.createElement('style');
    legacyStyle.id = 'wukong-forge-style';
    document.head.append(legacyStyle);
    const legacyBackground = document.createElement('div');
    legacyBackground.id = 'wukong-forge-background';
    document.body.prepend(legacyBackground);
    localStorage.setItem('wukong-forge-scene-cursors-v13', JSON.stringify({
      selectedBattle: 1,
      selectedScenery: 6
    }));
    sessionStorage.setItem('wukong-forge-scene-cursors-v13', '{"selectedBattle":2}');
  });

  await page.evaluate(expression);
  const migrated = await page.evaluate(() => ({
    legacyRuntime: Boolean(window.__wukongCodexForgeRuntimeV13),
    currentRuntime: Boolean(window.__wukongCodexThemeRuntimeV13),
    disposed: window.__legacyForgeRuntimeDisposed === true,
    legacyStyle: Boolean(document.getElementById('wukong-forge-style')),
    legacyBackground: Boolean(document.getElementById('wukong-forge-background')),
    currentStyle: Boolean(document.getElementById('wukong-codex-theme-style')),
    currentBackground: Boolean(document.getElementById('wukong-codex-theme-background')),
    localLegacyStorage: localStorage.getItem('wukong-forge-scene-cursors-v13'),
    sessionLegacyStorage: sessionStorage.getItem('wukong-forge-scene-cursors-v13'),
    currentSelectedBattle: JSON.parse(
      localStorage.getItem('wukong-codex-theme-scene-cursors-v13') || '{}'
    ).selectedBattle
  }));
  assert.deepEqual(migrated, {
    legacyRuntime: false,
    currentRuntime: true,
    disposed: true,
    legacyStyle: false,
    legacyBackground: false,
    currentStyle: true,
    currentBackground: true,
    localLegacyStorage: null,
    sessionLegacyStorage: null,
    currentSelectedBattle: 1
  });

  await page.evaluate(RESTORE_EXPRESSION);
  await page.close();
});

test('V13 keeps native UI intact, crossfades decoded scenes, repairs its overlay, and reaches refresh quiescence', async () => {
  const page = await browser.newPage({ colorScheme: 'dark', viewport: { width: 1600, height: 900 } });
  await page.route('http://wukong.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong.test/');
  await page.evaluate(() => sessionStorage.setItem(
    'wukong-codex-theme-scene-cursors-v13',
    JSON.stringify({ battle: -6, scenery: 'broken' })
  ));
  await page.evaluate(() => {
    window.__forgePreloadImages = [];
    const nativeDecode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function (...args) {
      if (!window.__forgePreloadImages.includes(this)) window.__forgePreloadImages.push(this);
      return nativeDecode.call(this, ...args);
    };
  });

  const beforeGeometry = await geometry(page);
  const beforeStyle = await nativeLayoutStyle(page);
  const beforeText = await page.locator('body').innerText();
  const beforeBodyChildren = await page.locator('body > *').count();
  const beforeRightRowCount = await page.locator(
    '[data-native-slot="right-card"] [data-slot="thread-summary-panel-item"]'
  ).count();
  assert.ok(beforeRightRowCount > 0, 'fixture must expose native environment rows');
  const beforeLandingGeometry = await page.evaluate(() => {
    const read = selector => {
      const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
      return { x, y, width, height };
    };
    return {
      kicker: read('.landing-hero small'),
      icon: read('[data-testid="home-icon"]'),
      title: read('[data-feature="game-source"]'),
      subtitle: read('.landing-hero p'),
      titleText: document.querySelector('[data-feature="game-source"]').textContent.trim()
    };
  });

  await page.evaluate(expression);
  const activeState = await page.evaluate(THEME_STATE_EXPRESSION);
  assert.equal(isActiveThemeState(activeState), true);
  assert.equal(await page.evaluate(ACTIVE_PROBE_EXPRESSION), true);
  await page.waitForFunction(() => (
    document.querySelector('.forge-landing-kicker') &&
    document.querySelector('.forge-landing-icon') &&
    document.querySelector('.forge-landing-title') &&
    document.querySelector('.forge-landing-subtitle')
  ));
  assert.equal(activeState.surface, 'landing');
  assert.equal(activeState.mode, 'battle');
  assert.equal(activeState.scene, '0');
  assert.equal(activeState.backgroundActiveImage, 'var(--forge-bg-0)');
  assert.equal(activeState.backgroundLoadedLayerCount, 1);
  assert.equal(activeState.backgroundTransitioning, false);
  assert.equal(activeState.preloadInFlight, 0);
  assert.equal(activeState.backgroundReady, true);
  assert.equal(await page.evaluate(() => window.__forgePreloadImages.length), 1);
  const afterGeometry = await geometry(page);
  const afterStyle = await nativeLayoutStyle(page);
  assert.deepEqual(withoutComposerGeometry(afterGeometry), withoutComposerGeometry(beforeGeometry));
  assertComposerGeometryContract(beforeGeometry, afterGeometry);
  const { composer: beforeComposerStyle, ...beforeNonComposerStyle } = beforeStyle;
  const { composer: afterComposerStyle, ...afterNonComposerStyle } = afterStyle;
  assert.deepEqual(afterNonComposerStyle, beforeNonComposerStyle);
  assert.equal(afterComposerStyle.clipPath, 'none');
  assert.equal(afterComposerStyle.width, beforeComposerStyle.width);
  assert.equal(await page.locator('body').innerText(), beforeText);
  assert.equal(await page.locator('body > *').count(), beforeBodyChildren + 1);
  assert.equal(await page.locator('.forge-workspace').count(), 1);
  assert.equal(await page.locator('.forge-landing-kicker').count(), 1);
  assert.equal(await page.locator('.forge-landing-title').count(), 1);
  assert.equal(await page.locator('.forge-landing-icon').count(), 1);
  assert.equal(await page.locator('.forge-landing-subtitle').count(), 1);
  assert.equal(await page.locator('.forge-composer').count(), 1);
  assert.equal(await page.locator('.forge-sidebar').count(), 1);
  assert.equal(await page.locator('.forge-input,.forge-button').count(), 0);
  assert.equal(await page.locator('[data-native-slot="right-card"]').count(), 1);
  assert.equal(await page.locator('[data-native-slot="right-card"] [data-slot="thread-summary-panel-item"]').count(), beforeRightRowCount,
    'native environment rows remain present without requiring obsolete theme markers');

  const background = await page.evaluate(() => {
    const overlay = document.getElementById('wukong-codex-theme-background');
    const active = overlay.querySelector('[data-forge-background-layer][data-forge-active="true"]');
    const image = active.querySelector('[data-forge-background-image]');
    const veil = active.querySelector('[data-forge-background-veil]');
    return {
      position: getComputedStyle(overlay).position,
      inset: getComputedStyle(overlay).inset,
      pointerEvents: getComputedStyle(overlay).pointerEvents,
      transitionDuration: getComputedStyle(active).transitionDuration,
      objectFit: getComputedStyle(image).objectFit,
      objectPosition: getComputedStyle(image).objectPosition,
      imageBackground: getComputedStyle(image).backgroundColor,
      filter: getComputedStyle(image).filter,
      veilOpacity: Number.parseFloat(getComputedStyle(veil).opacity),
      transform: getComputedStyle(image).transform,
      willChange: getComputedStyle(active).willChange,
      bodyIsolation: getComputedStyle(document.body).isolation,
      mainBackground: getComputedStyle(document.querySelector('main.main-surface')).backgroundColor,
      mainBackgroundImage: getComputedStyle(document.querySelector('main.main-surface')).backgroundImage,
      topFadeBackgroundImage: getComputedStyle(document.querySelector('[data-app-shell-main-content-top-fade]')).backgroundImage
    };
  });
  assert.equal(background.position, 'fixed');
  assert.equal(background.inset, '0px');
  assert.equal(background.pointerEvents, 'none');
  assert.equal(background.transitionDuration, '0.42s');
  assert.equal(background.objectFit, 'cover');
  assert.equal(background.objectPosition, '68% 50%');
  assert.equal(background.imageBackground, 'rgba(0, 0, 0, 0)');
  assert.equal(background.filter, 'none');
  assert.ok(Math.abs(background.veilOpacity - 0) < .001);
  assert.equal(background.transform, 'none');
  assert.equal(background.willChange, 'auto');
  assert.equal(background.bodyIsolation, 'auto');
  assert.equal(background.mainBackground, 'rgba(0, 0, 0, 0)');
  assert.equal(background.mainBackgroundImage, 'none');
  assert.equal(background.topFadeBackgroundImage, 'none');

  const landingSkin = await page.evaluate(() => {
    const title = document.querySelector('.forge-landing-title');
    const icon = document.querySelector('.forge-landing-icon');
    const kicker = document.querySelector('.forge-landing-kicker');
    const subtitle = document.querySelector('.forge-landing-subtitle');
    const readRect = element => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    return {
      titleCopy: title.dataset.forgeTitleCopy,
      titleAria: title.getAttribute('aria-label'),
      titlePseudo: getComputedStyle(title, '::after').content,
      iconPseudo: getComputedStyle(icon, '::before').backgroundImage,
      iconPaintWidth: getComputedStyle(icon, '::before').width,
      iconPaintHeight: getComputedStyle(icon, '::before').height,
      iconPaintTransform: getComputedStyle(icon, '::before').transform,
      kickerOpacity: getComputedStyle(kicker).opacity,
      subtitleOpacity: getComputedStyle(subtitle).opacity,
      kickerRect: readRect(kicker),
      iconRect: readRect(icon),
      titleRect: readRect(title),
      subtitleRect: readRect(subtitle),
      nativeText: title.textContent.trim()
    };
  });
  assert.equal(landingSkin.titleCopy, '此去，欲破何局？');
  assert.equal(landingSkin.titleAria, '此去，欲破何局？');
  assert.match(landingSkin.titlePseudo, /此去，欲破何局/);
  assert.match(landingSkin.iconPseudo, /data:image\/svg\+xml/);
  assert.equal(landingSkin.iconPaintWidth, '168px');
  assert.equal(landingSkin.iconPaintHeight, '168px');
  assert.equal(landingSkin.iconPaintTransform, 'matrix(1, 0, 0, 1, -84, -84)');
  assert.equal(landingSkin.kickerOpacity, '0');
  assert.equal(landingSkin.subtitleOpacity, '0');
  assert.deepEqual(landingSkin.kickerRect, beforeLandingGeometry.kicker);
  assert.deepEqual(landingSkin.iconRect, beforeLandingGeometry.icon);
  assert.deepEqual(landingSkin.titleRect, beforeLandingGeometry.title);
  assert.deepEqual(landingSkin.subtitleRect, beforeLandingGeometry.subtitle);
  assert.equal(landingSkin.nativeText, beforeLandingGeometry.titleText);

  const landingMarkMatrix = await page.evaluate(() => {
    const root = document.documentElement;
    const icon = document.querySelector('[data-testid="home-icon"]');
    const originalScene = root.dataset.forgeScene;
    const readRect = () => {
      const { x, y, width, height } = icon.getBoundingClientRect();
      return { x, y, width, height };
    };
    const matrix = {};
    for (const scene of ['0', '1', '4', '8']) {
      root.dataset.forgeScene = scene;
      matrix[scene] = {
        image: getComputedStyle(icon, '::before').backgroundImage,
        rect: readRect()
      };
    }
    root.dataset.forgeScene = originalScene;
    return matrix;
  });
  for (const scene of Object.keys(landingMarkMatrix)) {
    assert.match(landingMarkMatrix[scene].image, /(?:%3E|>)7(?:%3C|<)/);
  }
  for (const scene of Object.values(landingMarkMatrix)) {
    assert.deepEqual(scene.rect, beforeLandingGeometry.icon);
  }

  await page.waitForTimeout(900);
  const settledRefreshCount = await page.evaluate(() => window.__wukongCodexThemeRuntimeV13.refreshCount);
  await page.waitForTimeout(1300);
  assert.equal(
    await page.evaluate(() => window.__wukongCodexThemeRuntimeV13.refreshCount),
    settledRefreshCount,
    'ResizeObserver kept refreshing a stable layout'
  );

  const battleScene = await page.locator('html').getAttribute('data-forge-scene');
  await page.locator('.sidebar-row').nth(1).click();
  await page.waitForTimeout(650);
  assert.equal(await page.locator('html').getAttribute('data-forge-scene'), battleScene);

  const authored = await enterThreadState(page);
  await waitForRuntime(page, 'transition', 6);
  const transitionState = await page.evaluate(THEME_STATE_EXPRESSION);
  assert.equal(transitionState.backgroundLoadedLayerCount, 2);
  assert.equal(transitionState.backgroundTransitioning, true);
  assert.equal(transitionState.preloadInFlight, 0);
  assert.equal(await page.evaluate(() => window.__forgePreloadImages.length), 2);
  const transitionLayers = await page.locator('[data-forge-background-layer]').evaluateAll(layers => (
    layers.map(layer => {
      const style = getComputedStyle(layer);
      return {
        active: layer.dataset.forgeActive,
        opacity: Number.parseFloat(style.opacity),
        zIndex: Number.parseInt(style.zIndex, 10) || 0,
        transitionDuration: style.transitionDuration,
        transitionTimingFunction: style.transitionTimingFunction,
        willChange: style.willChange
      };
    })
  ));
  assert.equal(transitionLayers.filter(layer => layer.willChange === 'opacity').length, 1);
  assert.ok(transitionLayers.every(layer => layer.transitionDuration === '0.42s'));
  assert.ok(transitionLayers.every(layer => layer.transitionTimingFunction === 'cubic-bezier(0.4, 0, 0.6, 1)'));
  await page.waitForTimeout(90);
  const midpoint = await page.locator('[data-forge-background-layer]').evaluateAll(layers => (
    layers.map(layer => ({
      active: layer.dataset.forgeActive,
      opacity: Number.parseFloat(getComputedStyle(layer).opacity),
      zIndex: Number.parseInt(getComputedStyle(layer).zIndex, 10) || 0
    }))
  ));
  const incoming = midpoint.find(layer => layer.active === 'true');
  const outgoing = midpoint.find(layer => layer.active === 'false');
  assert.ok(incoming.opacity > .03 && incoming.opacity < .97, `invalid incoming opacity ${incoming.opacity}`);
  assert.equal(outgoing.opacity, 1);
  assert.ok(incoming.zIndex > outgoing.zIndex);
  const compositeAlpha = incoming.opacity + outgoing.opacity * (1 - incoming.opacity);
  assert.ok(compositeAlpha > .999, `crossfade exposed the backdrop: ${compositeAlpha}`);
  await waitForRuntime(page, 'scene', 6);
  const settledBackgroundState = await page.evaluate(THEME_STATE_EXPRESSION);
  assert.equal(settledBackgroundState.backgroundLoadedLayerCount, 1);
  assert.equal(settledBackgroundState.backgroundTransitioning, false);
  assert.equal(settledBackgroundState.preloadInFlight, 0);
  const settledLayers = await page.locator('[data-forge-background-layer]').evaluateAll(layers => (
    layers.map(layer => ({
      active: layer.dataset.forgeActive,
      background: layer.querySelector('[data-forge-background-image]').dataset.forgeBackgroundSource || '',
      veil: layer.querySelector('[data-forge-background-veil]').style.backgroundImage,
      willChange: getComputedStyle(layer).willChange
    }))
  ));
  assert.deepEqual(
    settledLayers[0],
    { active: 'false', background: '', veil: 'none', willChange: 'auto' }
  );
  assert.equal(settledLayers[1].active, 'true');
  assert.equal(settledLayers[1].background, 'var(--forge-bg-6)');
  assert.match(settledLayers[1].veil, /linear-gradient/);
  assert.equal(settledLayers[1].willChange, 'auto');
  assert.deepEqual(
    await page.evaluate(() => window.__forgePreloadImages.map(image => ({
      onload: image.onload,
      onerror: image.onerror,
      hasSource: Boolean(image.getAttribute('src'))
    }))),
    [
      { onload: null, onerror: null, hasSource: false },
      { onload: null, onerror: null, hasSource: true }
    ]
  );
  assert.equal(await page.locator('html').getAttribute('data-forge-mode'), 'scenery');
  assert.equal(await page.locator('html').getAttribute('data-forge-scene'), '6');
  const threadGeometry = await geometry(page);
  const threadStyle = await nativeLayoutStyle(page);
  assert.deepEqual(withoutComposerGeometry(threadGeometry), withoutComposerGeometry(beforeGeometry));
  assertComposerGeometryContract(beforeGeometry, threadGeometry);
  const { composer: threadComposerStyle, ...threadNonComposerStyle } = threadStyle;
  assert.deepEqual(threadNonComposerStyle, beforeNonComposerStyle);
  assert.equal(threadComposerStyle.clipPath, 'none');
  assert.equal(threadComposerStyle.width, beforeComposerStyle.width);
  assert.deepEqual(await conversationGeometry(page), authored.geometry);
  assert.equal(await conversationText(page), authored.text);
  assert.equal(await page.locator(
    '.forge-landing-kicker,.forge-landing-title,.forge-landing-icon,.forge-landing-subtitle,.forge-landing-hero'
  ).count(), 0);

  await page.locator('#wukong-codex-theme-background').evaluate(element => element.remove());
  await page.waitForFunction(() => {
    const overlay = document.getElementById('wukong-codex-theme-background');
    const active = overlay?.querySelector('[data-forge-background-layer][data-forge-active="true"]');
    return overlay?.querySelectorAll(':scope > [data-forge-background-layer]').length === 2 &&
      Boolean(active?.querySelector('[data-forge-background-image]')?.dataset.forgeBackgroundSource);
  }, null, { timeout: 5000 });
  assert.equal(await page.evaluate(ACTIVE_PROBE_EXPRESSION), true);

  await installLanding(page);
  await page.evaluate(() => {
    const stale = document.createElement('section');
    stale.dataset.threadFindTarget = 'conversation';
    stale.style.opacity = '0';
    stale.innerHTML = '<div data-virtualized-turn-content>stale hidden turn</div>';
    document.querySelector('.route-host').append(stale);
  });
  await waitForRuntime(page, 'surface', 'landing');
  await page.waitForTimeout(700);
  assert.equal(await page.locator('html').getAttribute('data-forge-surface'), 'landing');
  assert.equal(await page.locator('html').getAttribute('data-forge-mode'), 'battle');
  assert.equal((await currentBackground(page)).scene, '0');
  assert.ok(Math.abs((await activeVeilOpacity(page)) - 0) < .001);

  await page.evaluate(RESTORE_EXPRESSION);
  const nativeState = await page.evaluate(THEME_STATE_EXPRESSION);
  assert.equal(isNativeThemeState(nativeState), true);
  assert.equal(await page.locator('#wukong-codex-theme-background').count(), 0);
  assert.deepEqual(await nativeLayoutStyle(page), beforeStyle);
  assert.equal(await page.locator('[data-forge-title-copy],[data-forge-original-aria-label]').count(), 0);
});

test('V13 covers the complete viewport on its first commit and after a window resize', async () => {
  const page = await browser.newPage({ viewport: { width: 1536, height: 864 } });
  await page.route('http://wukong-viewport-cover.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong-viewport-cover.test/');

  await page.evaluate(expression);
  const initial = await backgroundCoverage(page);
  assert.equal(initial.activeImage, 'var(--forge-bg-0)');
  assert.equal(initial.layerCount, 2);
  assert.equal(initial.overflow, 'clip');
  assert.equal(initial.contain, 'strict');
  assert.deepEqual(initial.overlay, initial.viewport);
  assert.deepEqual(initial.active, initial.viewport);
  assert.deepEqual(initial.image, initial.viewport);
  assert.deepEqual(initial.veil, initial.viewport);

  await page.setViewportSize({ width: 1001, height: 733 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const resized = await backgroundCoverage(page);
  assert.equal(resized.activeImage, 'var(--forge-bg-0)');
  assert.equal(resized.layerCount, 2);
  assert.deepEqual(resized.overlay, resized.viewport);
  assert.deepEqual(resized.active, resized.viewport);
  assert.deepEqual(resized.image, resized.viewport);
  assert.deepEqual(resized.veil, resized.viewport);

  await page.evaluate(RESTORE_EXPRESSION);
  assert.equal(await page.locator('#wukong-codex-theme-background').count(), 0);
});

test('V54 clears Plugins and Scheduled Tasks search bands without changing native search chrome', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.route('http://wukong-searchable-pages.test/**', route => route.fulfill({
    body: runtimeFixtureHtml,
    contentType: 'text/html; charset=utf-8'
  }));
  await page.goto('http://wukong-searchable-pages.test/');
  await page.evaluate(() => {
    const nativeStyle = document.createElement('style');
    nativeStyle.textContent = `
      #native-searchable-pages {
        position: absolute;
        inset: 54px 0 auto;
        z-index: 40;
        display: grid;
        gap: 64px;
      }
      #native-searchable-pages .native-search-band {
        position: sticky;
        top: 0;
        z-index: 30;
        height: 64px;
        padding: 16px 256px;
        background-color: rgb(24, 24, 24);
        box-shadow: 0 6px 12px rgba(0, 0, 0, .45);
      }
      #native-searchable-pages .native-search-band::after {
        content: '';
        pointer-events: none;
        position: absolute;
        top: 100%;
        right: 0;
        left: 0;
        height: 32px;
        background-image: linear-gradient(rgb(24, 24, 24), rgba(24, 24, 24, 0));
      }
      #native-searchable-pages .native-search-chrome {
        display: flex;
        width: 100%;
        height: 32px;
        align-items: center;
        border: 1px solid rgb(78, 78, 78);
        border-radius: 16px;
        background-color: rgba(52, 52, 52, .9);
        backdrop-filter: blur(4px);
      }
      #native-searchable-pages input {
        width: 100%;
        height: 30px;
        border: 0;
        padding: 0 12px;
        color: white;
        background: transparent;
      }
    `;
    document.head.append(nativeStyle);
    const fixture = document.createElement('section');
    fixture.id = 'native-searchable-pages';
    fixture.innerHTML = [
      'plugins-page-search',
      'scheduled-page-search',
      'other-page-search'
    ].map(id => `
      <div class="native-search-band sticky top-0 z-30 bg-token-main-surface-primary after:pointer-events-none after:absolute after:top-full after:right-0 after:left-0 after:h-8 after:bg-linear-to-b after:from-token-main-surface-primary after:to-transparent after:content-['']">
        <div class="native-search-chrome">
          <input id="${id}" type="text" aria-label="${id}" placeholder="${id}">
        </div>
      </div>
    `).join('');
    document.querySelector('main.main-surface').append(fixture);
  });

  const readSurfaces = () => page.evaluate(() => (
    [...document.querySelectorAll('#native-searchable-pages .native-search-band')].map(band => {
      const input = band.querySelector('input');
      const chrome = input.parentElement;
      const bandRect = band.getBoundingClientRect();
      const inputRect = input.getBoundingClientRect();
      return {
        id: input.id,
        bandBackground: getComputedStyle(band).backgroundColor,
        bandImage: getComputedStyle(band).backgroundImage,
        bandShadow: getComputedStyle(band).boxShadow,
        fadeBackground: getComputedStyle(band, '::after').backgroundColor,
        fadeImage: getComputedStyle(band, '::after').backgroundImage,
        chromeBackground: getComputedStyle(chrome).backgroundColor,
        chromeBorder: getComputedStyle(chrome).border,
        chromeBackdrop: getComputedStyle(chrome).backdropFilter,
        bandRect: { x: bandRect.x, y: bandRect.y, width: bandRect.width, height: bandRect.height },
        inputRect: { x: inputRect.x, y: inputRect.y, width: inputRect.width, height: inputRect.height },
        disabled: input.disabled,
        readOnly: input.readOnly,
        value: input.value
      };
    })
  ));

  const native = await readSurfaces();
  assert.deepEqual(native.map(surface => surface.id), [
    'plugins-page-search',
    'scheduled-page-search',
    'other-page-search'
  ]);
  assert.ok(native.every(surface => surface.bandBackground === 'rgb(24, 24, 24)'));
  assert.ok(native.every(surface => /linear-gradient/.test(surface.fadeImage)));
  assert.ok(native.every(surface => surface.chromeBackground === 'rgba(52, 52, 52, 0.9)'));

  await page.evaluate(expression);
  await page.waitForFunction(() => document.documentElement.dataset.forgeBackgroundReady === 'true');
  const themed = await readSurfaces();
  for (let index = 0; index < 2; index += 1) {
    const surface = themed[index];
    const baseline = native[index];
    assert.equal(surface.bandBackground, 'rgba(0, 0, 0, 0)');
    assert.equal(surface.bandImage, 'none');
    assert.equal(surface.bandShadow, 'none');
    assert.equal(surface.fadeBackground, 'rgba(0, 0, 0, 0)');
    assert.equal(surface.fadeImage, 'none');
    assert.equal(surface.chromeBackground, baseline.chromeBackground);
    assert.equal(surface.chromeBorder, baseline.chromeBorder);
    assert.equal(surface.chromeBackdrop, baseline.chromeBackdrop);
    assert.deepEqual(surface.bandRect, baseline.bandRect);
    assert.deepEqual(surface.inputRect, baseline.inputRect);
    assert.equal(surface.disabled, false);
    assert.equal(surface.readOnly, false);
  }

  const decoy = themed[2];
  const nativeDecoy = native[2];
  assert.equal(decoy.bandBackground, nativeDecoy.bandBackground);
  assert.equal(decoy.bandImage, nativeDecoy.bandImage);
  assert.equal(decoy.bandShadow, nativeDecoy.bandShadow);
  assert.equal(decoy.fadeBackground, nativeDecoy.fadeBackground);
  assert.equal(decoy.fadeImage, nativeDecoy.fadeImage);
  assert.equal(decoy.chromeBackground, nativeDecoy.chromeBackground);
  assert.equal(decoy.chromeBorder, nativeDecoy.chromeBorder);
  assert.equal(decoy.chromeBackdrop, nativeDecoy.chromeBackdrop);
  assert.deepEqual(decoy.bandRect, nativeDecoy.bandRect);
  assert.deepEqual(decoy.inputRect, nativeDecoy.inputRect);
  assert.equal(decoy.disabled, false);
  assert.equal(decoy.readOnly, false);

  const lateMounted = await page.evaluate(() => new Promise(resolve => {
    const oldBand = document.querySelector('#plugins-page-search').closest('.native-search-band');
    const replacement = oldBand.cloneNode(true);
    oldBand.replaceWith(replacement);
    const readPaint = () => ({
      background: getComputedStyle(replacement).backgroundColor,
      image: getComputedStyle(replacement).backgroundImage,
      shadow: getComputedStyle(replacement).boxShadow,
      fadeBackground: getComputedStyle(replacement, '::after').backgroundColor,
      fadeImage: getComputedStyle(replacement, '::after').backgroundImage
    });
    const immediate = readPaint();
    requestAnimationFrame(() => resolve({ immediate, nextFrame: readPaint() }));
  }));
  assert.deepEqual(lateMounted.immediate, {
    background: 'rgba(0, 0, 0, 0)',
    image: 'none',
    shadow: 'none',
    fadeBackground: 'rgba(0, 0, 0, 0)',
    fadeImage: 'none'
  });
  assert.deepEqual(lateMounted.nextFrame, lateMounted.immediate);

  await page.locator('#plugins-page-search').fill('browser');
  await page.locator('#scheduled-page-search').fill('每日简报');
  assert.deepEqual(
    await page.locator('#native-searchable-pages input').evaluateAll(inputs => inputs.map(input => input.value)),
    ['browser', '每日简报', '']
  );

  await page.evaluate(RESTORE_EXPRESSION);
  const restored = await readSurfaces();
  assert.ok(restored.every(surface => surface.bandBackground === 'rgb(24, 24, 24)'));
  assert.ok(restored.every(surface => /linear-gradient/.test(surface.fadeImage)));
});

test('V54 settles a hidden hot apply as deferred and completes on visibility without reload', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.route('http://wukong-hidden-hot-apply.test/**', route => route.fulfill({
    body: runtimeFixtureHtml,
    contentType: 'text/html; charset=utf-8'
  }));
  await page.goto('http://wukong-hidden-hot-apply.test/');
  await page.evaluate(() => {
    window.__forgeDocumentHidden = true;
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => window.__forgeDocumentHidden
    });
  });

  await page.evaluate(detachedExpression => {
    // Mirrors CDP Runtime.evaluate with awaitPromise:false: synchronous setup
    // runs, while the hidden renderer retains ownership of initial readiness.
    window.__forgeOriginalDocument = document;
    (0, eval)(detachedExpression);
    window.__forgeRuntimeBeforeVisibility = window.__wukongCodexThemeRuntimeV13;
  }, `void ${expression}`);
  const deferredState = await page.evaluate(THEME_STATE_EXPRESSION);
  assert.equal(isDeferredThemeState(deferredState), true);
  assert.equal(isActiveThemeState(deferredState), false);
  assert.equal(deferredState.backgroundLoadedLayerCount, 0);

  await page.evaluate(() => {
    window.__forgeDocumentHidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(() => document.documentElement.dataset.forgeBackgroundReady === 'true');

  assert.equal(await page.evaluate(THEME_STATE_EXPRESSION).then(isActiveThemeState), true);
  assert.equal(await page.evaluate(() => (
    window.__forgeOriginalDocument === document &&
    window.__wukongCodexThemeRuntimeV13 === window.__forgeRuntimeBeforeVisibility
  )), true);
  await page.evaluate(RESTORE_EXPRESSION);
});

test('V76 paints a collapsed-sidebar hover flyout as readable liquid glass before and after marking', async () => {
  const page = await browser.newPage({ colorScheme: 'dark', viewport: { width: 1280, height: 760 } });
  await page.route('http://wukong-floating-sidebar.test/**', route => route.fulfill({
    body: runtimeFixtureHtml,
    contentType: 'text/html; charset=utf-8'
  }));
  await page.goto('http://wukong-floating-sidebar.test/');
  await page.evaluate(expression);

  const firstFrame = await page.evaluate(() => {
    const wrapper = document.createElement('div');
    wrapper.dataset.forgeFloatingSidebarFixture = '';
    wrapper.className = 'pointer-events-auto fixed bottom-0 left-0 z-[42] min-h-0 top-(--height-toolbar-sm)';
    wrapper.innerHTML = `
      <aside data-testid="app-shell-floating-left-panel" data-app-shell-left-panel-appearance="default" class="flex h-full min-h-0 flex-col overflow-hidden rounded-lg bg-token-main-surface-primary electron:elevation-prominent"
        style="width:240px;height:700px;background-color:rgb(30,30,30)">
        <nav class="sidebar-foreground-muted">
          <button data-app-action-sidebar-thread-row>临时任务</button>
        </nav>
      </aside>`;
    document.body.append(wrapper);
    const sidebar = wrapper.querySelector('aside');
    const style = getComputedStyle(sidebar);
    return {
      marked: sidebar.classList.contains('forge-sidebar-shell'),
      backgroundColor: style.backgroundColor,
      backgroundImage: style.backgroundImage,
      backdropFilter: style.backdropFilter
    };
  });
  assert.equal(firstFrame.marked, false, 'first-frame paint must not depend on runtime markers');
  assert.ok(alphaOf(firstFrame.backgroundColor) > 0 && alphaOf(firstFrame.backgroundColor) < 1, 'floating surface must remain translucent');
  assert.match(firstFrame.backgroundImage, /linear-gradient/);
  assert.match(firstFrame.backdropFilter, /blur\(12px\)/);

  await page.waitForFunction(() => {
    const sidebar = document.querySelector('[data-forge-floating-sidebar-fixture] > aside');
    return sidebar?.classList.contains('forge-sidebar') &&
      sidebar.classList.contains('forge-sidebar-shell');
  });
  const marked = await page.locator('[data-forge-floating-sidebar-fixture] > aside').evaluate(sidebar => ({
    shell: sidebar.classList.contains('forge-sidebar-shell'),
    sidebar: sidebar.classList.contains('forge-sidebar'),
    backgroundColor: getComputedStyle(sidebar).backgroundColor,
    backgroundImage: getComputedStyle(sidebar).backgroundImage
  }));
  assert.deepEqual(
    { shell: marked.shell, sidebar: marked.sidebar },
    { shell: true, sidebar: true }
  );
  assert.equal(marked.backgroundColor, firstFrame.backgroundColor);
  assert.equal(marked.backgroundImage, firstFrame.backgroundImage);

  await page.evaluate(RESTORE_EXPRESSION);
});

test('V13 keeps native carriers painted until the first background is decoded', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.route('http://wukong-first-ready.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong-first-ready.test/');
  const nativeMainPaint = await page.locator('main.main-surface').evaluate(element => ({
    color: getComputedStyle(element).backgroundColor,
    image: getComputedStyle(element).backgroundImage
  }));
  await page.evaluate(() => {
    window.__forgeFirstReadyDecodeResolvers = [];
    HTMLImageElement.prototype.decode = function () {
      return new Promise(resolve => window.__forgeFirstReadyDecodeResolvers.push(resolve));
    };
  });

  const applyPromise = page.evaluate(expression);
  await page.waitForFunction(() => window.__forgeFirstReadyDecodeResolvers?.length === 1);
  const pending = await page.evaluate(ACTIVE_PROBE_EXPRESSION);
  assert.equal(pending, false);
  assert.equal(await page.locator('html').getAttribute('data-forge-background-ready'), null);
  assert.deepEqual(
    await page.locator('main.main-surface').evaluate(element => ({
      color: getComputedStyle(element).backgroundColor,
      image: getComputedStyle(element).backgroundImage
    })),
    nativeMainPaint
  );

  await page.evaluate(() => window.__forgeFirstReadyDecodeResolvers.shift()?.());
  assert.equal(await applyPromise, true);
  assert.equal(await page.evaluate(ACTIVE_PROBE_EXPRESSION), true);
  assert.equal(await page.locator('html').getAttribute('data-forge-background-ready'), 'true');
  assert.equal(
    await page.locator('main.main-surface').evaluate(element => getComputedStyle(element).backgroundColor),
    'rgba(0, 0, 0, 0)'
  );

  await page.evaluate(RESTORE_EXPRESSION);
});

test('V13 still waits for decode when a cached background is already complete', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.route('http://wukong-cached-ready.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong-cached-ready.test/');
  const nativeMainPaint = await page.locator('main.main-surface').evaluate(element => ({
    color: getComputedStyle(element).backgroundColor,
    image: getComputedStyle(element).backgroundImage
  }));
  await page.evaluate(() => {
    window.__forgeCachedDecodeResolvers = [];
    HTMLImageElement.prototype.decode = function () {
      return new Promise(resolve => window.__forgeCachedDecodeResolvers.push(resolve));
    };
  });

  const applyPromise = page.evaluate(expression);
  await page.waitForFunction(() => window.__forgeCachedDecodeResolvers?.length === 1);
  assert.equal(await page.evaluate(ACTIVE_PROBE_EXPRESSION), false);
  assert.equal(await page.locator('html').getAttribute('data-forge-background-ready'), null);
  assert.deepEqual(
    await page.locator('main.main-surface').evaluate(element => ({
      color: getComputedStyle(element).backgroundColor,
      image: getComputedStyle(element).backgroundImage
    })),
    nativeMainPaint
  );

  await page.evaluate(() => window.__forgeCachedDecodeResolvers.shift()?.());
  assert.equal(await applyPromise, true);
  assert.equal(await page.evaluate(ACTIVE_PROBE_EXPRESSION), true);
  assert.equal(await page.locator('html').getAttribute('data-forge-background-ready'), 'true');

  await page.evaluate(RESTORE_EXPRESSION);
});

test('decoded background survives overlay removal without decode or replacement', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.setContent(runtimeFixtureHtml);
  await page.evaluate(expression);
  await page.waitForFunction(ACTIVE_PROBE_EXPRESSION);
  await page.evaluate(() => {
    window.savedOverlay = document.getElementById('wukong-codex-theme-background');
    window.savedImage = savedOverlay.querySelector('[data-forge-active="true"] img');
    window.decodeCalls = 0;
    HTMLImageElement.prototype.decode = function () { window.decodeCalls++; return Promise.resolve(); };
    savedOverlay.remove();
  });
  await page.waitForFunction(() => window.savedOverlay.isConnected);
  assert.deepEqual(await page.evaluate(() => ({
    same: document.querySelector('[data-forge-active="true"] img') === savedImage,
    ready: document.documentElement.dataset.forgeBackgroundReady,
    decodes: window.decodeCalls
  })), {same:true, ready:'true', decodes:0});
  await page.evaluate(RESTORE_EXPRESSION);
});

test('V13 skins a delayed animated home hero without waiting for a resize', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.route('http://wukong-delayed-hero.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong-delayed-hero.test/');
  await page.evaluate(() => document.querySelector('.landing-native')?.remove());
  await page.evaluate(expression);
  await page.evaluate(() => {
    window.__forgeDelayedHeroInsertedAt = performance.now();
    const landing = document.createElement('section');
    landing.className = 'landing-native';
    landing.style.opacity = '0';
    landing.innerHTML = `
      <div class="landing-hero">
        <div data-testid="home-icon" aria-hidden="true" style="position:relative;width:56px;height:56px;margin:0 auto 12px">
          <svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="13"/></svg>
        </div>
        <div class="heading-xl" data-feature="game-source">
          <span>我们该构建什么<button style="color:rgb(220,220,220);text-decoration:underline dotted rgb(220,220,220);border-bottom:1px solid rgb(220,220,220)">项目</button>？</span>
        </div>
      </div>`;
    document.querySelector('.route-host').prepend(landing);
  });

  await page.waitForFunction(() => (
    document.querySelector('[data-feature="game-source"]')?.classList.contains('forge-landing-title') &&
    document.querySelector('[data-testid="home-icon"]')?.classList.contains('forge-landing-icon')
  ), null, { timeout: 3000 });

  const skin = await page.evaluate(() => {
    const title = document.querySelector('.forge-landing-title');
    const button = title.querySelector('button');
    return {
      parentOpacity: getComputedStyle(document.querySelector('.landing-native')).opacity,
      mountToSkinMs: performance.now() - window.__forgeDelayedHeroInsertedAt,
      titleCopy: title.dataset.forgeTitleCopy,
      titlePseudo: getComputedStyle(title, '::after').content,
      iconPseudo: getComputedStyle(document.querySelector('.forge-landing-icon'), '::before').backgroundImage,
      nativeDecorationLine: getComputedStyle(button).textDecorationLine,
      nativeDecorationColor: getComputedStyle(button).textDecorationColor,
      nativeBorderBottomColor: getComputedStyle(button).borderBottomColor,
      refreshCount: window.__wukongCodexThemeRuntimeV13.refreshCount
    };
  });
  assert.equal(skin.parentOpacity, '0');
  assert.ok(skin.mountToSkinMs < 300, `delayed hero skin took ${skin.mountToSkinMs.toFixed(1)} ms`);
  assert.equal(skin.titleCopy, '此去，欲破何局？');
  assert.match(skin.titlePseudo, /此去，欲破何局/);
  assert.match(skin.iconPseudo, /data:image\/svg\+xml/);
  assert.equal(skin.nativeDecorationLine, 'none');
  assert.equal(skin.nativeDecorationColor, 'rgba(0, 0, 0, 0)');
  assert.equal(skin.nativeBorderBottomColor, 'rgba(0, 0, 0, 0)');
  assert.ok(skin.refreshCount >= 2);

  /*
   * React may write its own className again after the 280 ms hero animation.
   * Theme paint must stay anchored to owned data attributes, not to classes
   * React can legitimately replace.
   */
  await page.waitForTimeout(900);
  const afterReactClassCommit = await page.evaluate(() => {
    const title = document.querySelector('[data-feature="game-source"]');
    const icon = document.querySelector('[data-testid="home-icon"]');
    title.className = 'heading-xl';
    icon.className = '';
    const button = title.querySelector('button');
    return {
      titleCopy: title.dataset.forgeTitleCopy,
      titlePseudo: getComputedStyle(title, '::after').content,
      iconPseudo: getComputedStyle(icon, '::before').backgroundImage,
      nativeDecorationLine: getComputedStyle(button).textDecorationLine,
      nativeBorderBottomColor: getComputedStyle(button).borderBottomColor
    };
  });
  assert.equal(afterReactClassCommit.titleCopy, '此去，欲破何局？');
  assert.match(afterReactClassCommit.titlePseudo, /此去，欲破何局/);
  assert.match(afterReactClassCommit.iconPseudo, /data:image\/svg\+xml/);
  assert.equal(afterReactClassCommit.nativeDecorationLine, 'none');
  assert.equal(afterReactClassCommit.nativeBorderBottomColor, 'rgba(0, 0, 0, 0)');

  await page.evaluate(() => {
    document.querySelector('.landing-native').style.opacity = '1';
  });
  assert.equal(await page.locator('[data-forge-title-copy]').isVisible(), true);

  await page.evaluate(RESTORE_EXPRESSION);
  const restored = await page.evaluate(() => {
    const title = document.querySelector('[data-feature="game-source"]');
    const icon = document.querySelector('[data-testid="home-icon"]');
    const button = title.querySelector('button');
    return {
      titleCopy: title.dataset.forgeTitleCopy || null,
      titlePseudo: getComputedStyle(title, '::after').content,
      iconPseudo: getComputedStyle(icon, '::before').content,
      nativeDecorationLine: getComputedStyle(button).textDecorationLine,
      nativeBorderBottomColor: getComputedStyle(button).borderBottomColor
    };
  });
  assert.equal(restored.titleCopy, null);
  assert.equal(restored.titlePseudo, 'none');
  assert.equal(restored.iconPseudo, 'none');
  assert.equal(restored.nativeDecorationLine, 'underline');
  assert.equal(restored.nativeBorderBottomColor, 'rgb(220, 220, 220)');
});

test('V13 detects content mounted inside an existing home-title shell after startup probes finish', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.route('http://wukong-late-title-content.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong-late-title-content.test/');
  await page.evaluate(() => {
    document.querySelector('.landing-native')?.remove();
    const landing = document.createElement('section');
    landing.className = 'landing-native';
    landing.innerHTML = `
      <div class="landing-hero">
        <div data-testid="home-icon" aria-hidden="true" style="position:relative;width:56px;height:56px"></div>
        <h1 class="heading-xl" data-feature="game-source"></h1>
      </div>`;
    document.querySelector('.route-host').prepend(landing);
    window.__forgeResizeEvents = 0;
    window.addEventListener('resize', () => { window.__forgeResizeEvents += 1; });
  });
  await page.evaluate(expression);
  await page.waitForTimeout(800);

  await page.evaluate(() => {
    const title = document.querySelector('[data-feature="game-source"]');
    const span = document.createElement('span');
    span.textContent = '随时可以开始。';
    title.append(span);
  });
  await page.waitForFunction(() => (
    document.querySelector('[data-feature="game-source"]')?.dataset.forgeTitleCopy === '此去，欲破何局？'
  ), null, { timeout: 1000 });
  assert.equal(await page.evaluate(() => window.__forgeResizeEvents), 0);
  assert.match(
    await page.locator('[data-feature="game-source"]').evaluate(element => getComputedStyle(element, '::after').content),
    /此去，欲破何局/
  );

  await page.evaluate(RESTORE_EXPRESSION);
});

test('V13 prefers a visible conversation over an opacity-zero retained home hero', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 }, colorScheme: 'dark' });
  await page.route('http://wukong-overlap-route.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong-overlap-route.test/');
  await page.evaluate(expression);
  await enterThreadState(page);
  await page.evaluate(() => {
    const landing = document.createElement('section');
    landing.className = 'landing-native';
    landing.style.opacity = '0';
    landing.innerHTML = `
      <div class="landing-hero">
        <div data-testid="home-icon" aria-hidden="true" style="position:relative;width:56px;height:56px"></div>
        <h1 class="heading-xl" data-feature="game-source"><span>我们该构建什么？</span></h1>
      </div>`;
    document.querySelector('.route-host').prepend(landing);
  });

  await waitForRuntime(page, 'surface', 'thread');
  assert.equal(await page.locator('html').getAttribute('data-forge-mode'), 'scenery');
  await page.waitForFunction(expected => {
    const active = document.querySelector(
      '#wukong-codex-theme-background [data-forge-background-layer][data-forge-active="true"]'
    );
    const veil = active?.querySelector('[data-forge-background-veil]');
    return veil && Math.abs(Number.parseFloat(getComputedStyle(veil).opacity) - expected) < .001;
  }, .68);
  assert.ok(Math.abs((await activeVeilOpacity(page)) - .68) < .001);
  assert.equal(await page.locator('[data-feature="game-source"]').getAttribute('data-forge-title-copy'), null);

  await page.evaluate(RESTORE_EXPRESSION);
});

test('V13 bounds rapid navigation follow-up timers to the latest two probes', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.route('http://wukong-route-timers.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong-route-timers.test/');
  await page.evaluate(expression);

  await page.evaluate(() => {
    const row = document.querySelector('[data-app-action-sidebar-thread-row]');
    for (let index = 0; index < 100; index += 1) {
      row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
  });
  assert.ok(
    await page.evaluate(() => window.__wukongCodexThemeRuntimeV13.routeTimers.size <= 2)
  );

  await page.evaluate(() => {
    for (let index = 0; index < 100; index += 1) {
      history.pushState({}, '', `#rapid-${index}`);
    }
  });
  assert.ok(
    await page.evaluate(() => window.__wukongCodexThemeRuntimeV13.routeTimers.size <= 2)
  );
  await page.waitForTimeout(1400);
  assert.equal(
    await page.evaluate(() => window.__wukongCodexThemeRuntimeV13.routeTimers.size),
    0
  );

  await page.evaluate(RESTORE_EXPRESSION);
});

test('V51.7 keeps ordinary task, history, hash, and streaming churn on one decoded scene', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 }, colorScheme: 'dark' });
  await page.route('http://wukong-low-resource.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong-low-resource.test/');
  await page.evaluate(expression);
  await enterThreadState(page);
  await waitForRuntime(page, 'surface', 'thread');
  await page.waitForTimeout(800);
  assert.equal((await currentBackground(page)).mode, 'scenery');
  assert.ok(Math.abs((await activeVeilOpacity(page)) - .68) < .001);

  const beforeStreaming = await page.evaluate(() => ({
    refreshCount: window.__wukongCodexThemeRuntimeV13.refreshCount,
    renderCount: window.__wukongCodexThemeRuntimeV13.renderCount,
    scene: document.documentElement.dataset.forgeScene,
    decodedSources: window.__wukongCodexThemeRuntimeV13.decodedSources.size
  }));
  await page.evaluate(async () => {
    const paragraph = document.querySelector('[data-local-conversation-final-assistant] p');
    for (let index = 0; index < 200; index += 1) {
      paragraph.append(document.createTextNode(` token-${index}`));
      await Promise.resolve();
    }
  });
  await page.waitForTimeout(700);
  assert.deepEqual(
    await page.evaluate(() => ({
      refreshCount: window.__wukongCodexThemeRuntimeV13.refreshCount,
      renderCount: window.__wukongCodexThemeRuntimeV13.renderCount,
      scene: document.documentElement.dataset.forgeScene,
      decodedSources: window.__wukongCodexThemeRuntimeV13.decodedSources.size
    })),
    beforeStreaming,
    'streaming text inside an established turn scheduled theme work'
  );

  await page.locator('[data-app-action-sidebar-thread-row]').last().click();
  await page.evaluate(() => {
    for (let index = 0; index < 100; index += 1) {
      history.pushState({}, '', `#thread-${index}`);
    }
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  assert.ok(await page.evaluate(() => window.__wukongCodexThemeRuntimeV13.routeTimers.size <= 2));
  await page.waitForTimeout(1100);
  const afterRouting = await page.evaluate(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return {
      renderCount: runtime.renderCount,
      scene: document.documentElement.dataset.forgeScene,
      decodedSources: runtime.decodedSources.size,
      transitioning: runtime.transitionInFlight,
      loadedLayers: [...document.querySelectorAll('[data-forge-background-image]')]
        .filter(image => image.dataset.forgeBackgroundSource && image.getAttribute('src')).length
    };
  });
  assert.equal(afterRouting.renderCount, beforeStreaming.renderCount);
  assert.equal(afterRouting.scene, beforeStreaming.scene);
  assert.equal(afterRouting.decodedSources, beforeStreaming.decodedSources);
  assert.equal(afterRouting.transitioning, false);
  assert.equal(afterRouting.loadedLayers, 1);

  await page.evaluate(RESTORE_EXPRESSION);
});

test('V51.7 merges hidden background requests and resumes with one refresh and one scene change', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.route('http://wukong-hidden-resource.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong-hidden-resource.test/');
  await page.evaluate(expression);
  await page.waitForTimeout(900);
  const before = await currentBackground(page);
  const beforeRefreshCount = await page.evaluate(() => (
    window.__wukongCodexThemeRuntimeV13.refreshCount
  ));

  const hiddenRequests = await page.evaluate(() => {
    window.__forgeTestHidden = true;
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => window.__forgeTestHidden
    });
    document.dispatchEvent(new Event('visibilitychange'));
    const submit = document.querySelector('[data-native-slot="composer-submit"]');
    submit.setAttribute('aria-disabled', 'true');
    history.pushState({}, '', '#hidden-route');
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return [runtime.nextBackground(), runtime.nextBackground()];
  });
  assert.deepEqual(hiddenRequests, [false, false]);
  await page.waitForTimeout(1000);
  assert.deepEqual(
    await page.evaluate(() => ({
      refreshCount: window.__wukongCodexThemeRuntimeV13.refreshCount,
      renderCount: window.__wukongCodexThemeRuntimeV13.renderCount,
      scene: String(window.__wukongCodexThemeRuntimeV13.currentScene),
      hiddenDirty: window.__wukongCodexThemeRuntimeV13.hiddenDirty,
      preloadInFlight: window.__wukongCodexThemeRuntimeV13.preloadRequests.size
    })),
    {
      refreshCount: beforeRefreshCount,
      renderCount: before.renderCount,
      scene: before.scene,
      hiddenDirty: true,
      preloadInFlight: 0
    }
  );

  await page.evaluate(() => {
    window.__forgeTestHidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(expected => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return runtime.refreshCount === expected.refreshCount + 1 &&
      runtime.renderCount === expected.renderCount + 1 &&
      String(runtime.currentScene) !== expected.scene &&
      runtime.hiddenDirty === false &&
      !runtime.transitionInFlight &&
      runtime.preloadRequests.size === 0;
  }, {
    refreshCount: beforeRefreshCount,
    renderCount: before.renderCount,
    scene: before.scene
  });
  await page.waitForTimeout(700);
  const resumed = await page.evaluate(THEME_STATE_EXPRESSION);
  assert.equal(resumed.refreshCount, beforeRefreshCount + 1);
  assert.equal(resumed.renderCount, before.renderCount + 1);
  assert.notEqual(resumed.scene, before.scene);
  assert.equal(resumed.backgroundLoadedLayerCount, 1);
  assert.equal(resumed.backgroundTransitioning, false);
  assert.equal(resumed.preloadInFlight, 0);
  await page.evaluate(() => {
    delete document.hidden;
    delete window.__forgeTestHidden;
  });
  await page.evaluate(RESTORE_EXPRESSION);
});

test('V53 has no timer rotation and automatically selects battle for New Task and scenery for threads', async () => {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 760 },
    colorScheme: 'dark',
    reducedMotion: 'reduce'
  });
  await page.route('http://wukong-auto-rotation.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong-auto-rotation.test/');
  await page.evaluate(() => {
    window.__forgeNow = 24 * 60 * 60 * 1000;
    Date.now = () => window.__forgeNow;
    window.__forgeIntervalCalls = 0;
    window.__forgeLongTimeoutCalls = 0;
    const nativeSetTimeout = window.setTimeout.bind(window);
    window.setInterval = () => {
      window.__forgeIntervalCalls += 1;
      return 1;
    };
    window.setTimeout = (callback, delay, ...args) => {
      if (Number(delay) >= 20 * 60 * 1000) window.__forgeLongTimeoutCalls += 1;
      return nativeSetTimeout(callback, delay, ...args);
    };
  });
  await page.evaluate(expression);
  await waitForRuntime(page, 'scene', 0);
  assert.ok(
    await page.locator('[data-forge-background-layer]').evaluateAll(layers => (
      layers.every(layer => getComputedStyle(layer).transitionDuration === '0s')
    ))
  );

  const initial = await currentBackground(page);
  for (const elapsed of [0, 20 * 60 * 1000 - 1, 1, 24 * 60 * 60 * 1000]) {
    await page.evaluate(delta => { window.__forgeNow += delta; }, elapsed);
    await page.locator('[data-native-slot="new-task"]').click();
    await page.waitForTimeout(650);
    assert.deepEqual(
      await currentBackground(page),
      initial,
      'New Task navigation changed the selected background'
    );
  }

  await enterThreadState(page);
  await waitForRuntime(page, 'scene', 6);
  const threaded = await currentBackground(page);
  assert.equal(threaded.mode, 'scenery');
  assert.equal(threaded.scene, '6');
  assert.equal(threaded.renderCount, initial.renderCount + 1);
  await page.waitForFunction(() => {
    const active = document.querySelector(
      '#wukong-codex-theme-background [data-forge-background-layer][data-forge-active="true"]'
    );
    const veil = active?.querySelector('[data-forge-background-veil]');
    return veil && Math.abs(Number.parseFloat(getComputedStyle(veil).opacity) - .68) < .001;
  });
  assert.ok(Math.abs((await activeVeilOpacity(page)) - .68) < .001);
  assert.equal(await page.evaluate(() => window.__forgeIntervalCalls), 0);
  assert.equal(await page.evaluate(() => window.__forgeLongTimeoutCalls), 0);
  assert.equal((await page.evaluate(THEME_STATE_EXPRESSION)).backgroundLoadedLayerCount, 1);
  await page.evaluate(RESTORE_EXPRESSION);
});

test('reduced motion commits consecutive decoded wallpapers without arming a crossfade', async t => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  t.after(() => page.close());
  await page.route('http://wukong-reduced-motion.test/**', route => route.fulfill({
    body: runtimeFixtureHtml,
    contentType: 'text/html; charset=utf-8'
  }));
  await page.goto('http://wukong-reduced-motion.test/');
  await page.evaluate(orderedExpression);
  const [first, ...nextScenes] = sequenceFor('battle').slice(0, 3).map(Number);
  await waitForRuntime(page, 'scene', first);
  await page.evaluate(() => {
    const nativeDecode = HTMLImageElement.prototype.decode;
    window.wallpaperDecodeGates = [];
    HTMLImageElement.prototype.decode = function (...args) {
      return nativeDecode.apply(this, args).then(() => new Promise(resolve => {
        window.wallpaperDecodeGates.push(resolve);
      }));
    };
  });
  let previous = first;
  for (const [index, scene] of nextScenes.entries()) {
    await page.keyboard.press('Control+Alt+F');
    await page.waitForFunction(count => window.wallpaperDecodeGates.length === count, index + 1);
    assert.equal((await currentBackground(page)).scene, String(previous), 'The previous image remains visible until decode completes');
    const committed = await page.evaluate(async gate => {
      window.wallpaperDecodeGates[gate]();
      // Resolve the decode and its commit without advancing to a paint frame.
      for (let i = 0; i < 8; i++) await Promise.resolve();
      const state = window.__wukongCodexThemeRuntimeV13;
      const overlay = document.getElementById('wukong-codex-theme-background');
      const layers = [...overlay.querySelectorAll('[data-forge-background-layer]')];
      const active = layers.find(layer => layer.dataset.forgeActive === 'true');
      return {
        scene: state.currentScene,
        transitioning: state.transitionInFlight || overlay.hasAttribute('data-forge-transitioning'),
        scheduled: Boolean(state.transitionFrameA || state.transitionFrameB || state.transitionArmTimer || state.transitionTimer),
        queued: Boolean(state.pendingSceneStyle),
        loaded: layers.filter(layer => layer.querySelector('[data-forge-background-image]').hasAttribute('src')).length,
        opacity: getComputedStyle(active).opacity
      };
    }, index);
    assert.deepEqual(committed, {
      scene, transitioning: false, scheduled: false, queued: false, loaded: 1, opacity: '1'
    });
    previous = scene;
  }
});

test('V53 follows all 13 active numbered assets and keeps per-scene thread veils on both crossfade layers', async () => {
  const page = await browser.newPage({ colorScheme: 'dark', viewport: { width: 1280, height: 760 } });
  const expectedBattle = sequenceFor('battle');
  const expectedScenery = sequenceFor('scenery');
  assert.equal(expectedBattle.length, 10);
  assert.equal(expectedScenery.length, 3);
  assert.equal(activeTheme.background.gallery.length, 13);
  await page.route('http://wukong-background-decks.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong-background-decks.test/');
  await page.evaluate(({ battle, scenery }) => {
    localStorage.setItem('wukong-codex-theme-scene-cursors-v13', JSON.stringify({
      version: 2,
      backgroundDecks: {
        battle: { order: [...battle].reverse(), index: battle.length - 1 },
        scenery: { order: [...scenery].reverse(), index: scenery.length - 1 }
      },
      selectedBattle: battle[0],
      selectedScenery: scenery[0]
    }));
  }, {
    battle: expectedBattle.map(Number),
    scenery: expectedScenery.map(Number)
  });
  await page.evaluate(orderedExpression);
  await waitForRuntime(page, 'scene', Number(expectedBattle[0]));

  const initialBattle = await currentBackground(page);
  const battleScenes = [initialBattle.scene];
  await page.keyboard.press('Control+Alt+F');
  await page.waitForFunction(previous => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return String(runtime.currentScene) !== previous && runtime.transitionInFlight;
  }, initialBattle.scene);
  const transitionState = await page.evaluate(THEME_STATE_EXPRESSION);
  assert.equal(transitionState.backgroundLoadedLayerCount, 2);
  assert.equal(transitionState.backgroundTransitioning, true);
  assert.ok(transitionState.preloadInFlight <= 1);
  battleScenes.push((await waitForSceneChange(page, initialBattle.scene, 'battle')).scene);
  while (battleScenes.length < expectedBattle.length) {
    battleScenes.push((await advanceBackground(page, 'battle')).scene);
  }
  assert.deepEqual(battleScenes, expectedBattle);
  assert.equal((await advanceBackground(page, 'battle')).scene, expectedBattle[0]);
  await page.keyboard.press('Control+Alt+B');
  assert.equal(
    (await waitForSceneChange(page, expectedBattle[0], 'battle')).scene,
    expectedBattle.at(-1)
  );
  await page.keyboard.press('Control+Alt+F');
  assert.equal(
    (await waitForSceneChange(page, expectedBattle.at(-1), 'battle')).scene,
    expectedBattle[0]
  );

  await enterThreadState(page);
  await waitForRuntime(page, 'scene', Number(expectedScenery[0]));
  assert.equal((await currentBackground(page)).mode, 'scenery');
  assert.ok(
    Math.abs((await activeVeilOpacity(page)) - threadVeilFor(expectedScenery[0])) < .001
  );
  const sceneryScenes = [(await currentBackground(page)).scene];

  await page.keyboard.press('Control+Alt+F');
  await waitForRuntime(page, 'transition', Number(expectedScenery[1]));
  const transitionVeils = await page.locator('[data-forge-background-layer]').evaluateAll(layers => (
    layers
      .filter(layer => layer.dataset.forgeScene)
      .map(layer => {
        const veil = layer.querySelector('[data-forge-background-veil]');
        return {
          scene: layer.dataset.forgeScene,
          active: layer.dataset.forgeActive,
          inlineThreadVeil: Number.parseFloat(
            veil.style.getPropertyValue('--forge-layer-thread-veil')
          ),
          computedOpacity: Number.parseFloat(getComputedStyle(veil).opacity)
        };
      })
  ));
  assert.deepEqual(
    transitionVeils.map(layer => layer.scene).sort(),
    [expectedScenery[0], expectedScenery[1]].sort()
  );
  for (const layer of transitionVeils) {
    const expectedVeil = sceneThreadVeilFor(layer.scene);
    assert.ok(Math.abs(layer.inlineThreadVeil - expectedVeil) < .001);
    assert.ok(Number.isFinite(layer.computedOpacity));
  }
  sceneryScenes.push((await waitForSceneChange(
    page,
    expectedScenery[0],
    'scenery'
  )).scene);
  await page.waitForFunction(expected => {
    const active = document.querySelector(
      '#wukong-codex-theme-background [data-forge-background-layer][data-forge-active="true"]'
    );
    const veil = active?.querySelector('[data-forge-background-veil]');
    return veil && Math.abs(Number.parseFloat(getComputedStyle(veil).opacity) - expected) < .001;
  }, threadVeilFor(expectedScenery[1]));
  while (sceneryScenes.length < expectedScenery.length) {
    sceneryScenes.push((await advanceBackground(page, 'scenery')).scene);
  }
  assert.deepEqual(sceneryScenes, expectedScenery);
  assert.equal((await advanceBackground(page, 'scenery')).scene, expectedScenery[0]);
  await page.keyboard.press('Control+Alt+B');
  assert.equal(
    (await waitForSceneChange(page, expectedScenery[0], 'scenery')).scene,
    expectedScenery.at(-1)
  );
  await page.keyboard.press('Control+Alt+F');
  assert.equal(
    (await waitForSceneChange(page, expectedScenery.at(-1), 'scenery')).scene,
    expectedScenery[0]
  );

  const persisted = await page.evaluate(() => JSON.parse(
    localStorage.getItem('wukong-codex-theme-scene-cursors-v13')
  ));
  assert.equal(persisted.version, 6);
  assert.equal(Object.hasOwn(persisted, 'backgroundMode'), false);
  assert.equal(persisted.backgroundDecks.battle.strategy, 'ordered-v1');
  assert.equal(persisted.backgroundDecks.scenery.strategy, 'ordered-v1');
  assert.deepEqual(persisted.backgroundDecks.battle.order.map(String), expectedBattle);
  assert.deepEqual(persisted.backgroundDecks.scenery.order.map(String), expectedScenery);

  const settled = await page.evaluate(THEME_STATE_EXPRESSION);
  assert.equal(settled.backgroundLoadedLayerCount, 1);
  assert.equal(settled.backgroundTransitioning, false);
  assert.equal(settled.preloadInFlight, 0);
  await page.evaluate(RESTORE_EXPRESSION);
});

test('default background starts pinned, migrates old cursors, and changes the shared wallpaper only on request', async () => {
  const page = await browser.newPage({ colorScheme: 'dark', reducedMotion: 'reduce' });
  const apply = makeApplyExpression({ styleSheet, variables: cssFor(activeTheme, orderedAssets) });
  const key = 'wukong-codex-theme-scene-cursors-v13';
  const fixed = orderedAssets.findIndex(entry => entry.slot === activeTheme.background.fixedSlot);
  const battle = sequenceFor('battle').map(Number);
  const scenery = Number(sequenceFor('scenery')[0]);
  assert.equal(orderedAssets[fixed].slot, 'B01');
  await page.route('http://fixed-scene.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  try {
    await page.goto('http://fixed-scene.test/');
    await page.evaluate(apply);
    await waitForRuntime(page, 'scene', fixed);
    const first = await currentBackground(page);
    assert.equal((await page.evaluate(THEME_STATE_EXPRESSION)).backgroundLocked, true);
    await enterThreadState(page);
    await waitForRuntime(page, 'surface', 'thread');
    assert.deepEqual(await currentBackground(page), first, 'Entering a thread does not decode or transition to another image');
    await page.evaluate(() => history.replaceState({}, '', '#project'));
    await page.evaluate(() => window.__wukongCodexThemeRuntimeV13.refresh());
    assert.deepEqual(await currentBackground(page), first);
    await page.evaluate(({ key, selectedBattle }) => {
      const old = JSON.parse(localStorage.getItem(key));
      old.backgroundLocked = false;
      delete old.followSurface;
      old.selectedBattle = selectedBattle;
      old.backgroundDecks.battle.index = 0;
      localStorage.setItem(key, JSON.stringify(old));
    }, { key, selectedBattle: battle[0] });
    await page.reload();
    await enterThreadState(page);
    await page.evaluate(apply);
    await waitForRuntime(page, 'scene', fixed);
    await page.keyboard.press('Control+Alt+F');
    const next = battle[(battle.indexOf(fixed) + 1) % battle.length];
    await waitForRuntime(page, 'scene', next);
    await page.reload();
    await page.evaluate(apply);
    await waitForRuntime(page, 'scene', next);
    await page.keyboard.press('Control+Alt+C');
    await waitForRuntime(page, 'scene', scenery);
    await page.evaluate(apply);
    await waitForRuntime(page, 'scene', scenery);
    await page.keyboard.press('Control+Alt+K');
    await waitForRuntime(page, 'scene', next);
    await page.reload();
    await page.evaluate(apply);
    await waitForRuntime(page, 'scene', next);
    assert.equal((await page.evaluate(THEME_STATE_EXPRESSION)).backgroundLocked, false, 'Explicit unlock survives reload');
    await enterThreadState(page);
    await waitForRuntime(page, 'scene', scenery);
  } finally { await page.close(); }
});

test('V53 treats Ctrl+Alt+C as a temporary override cleared by route and page changes', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 }, colorScheme: 'dark' });
  const firstBattle = Number(sequenceFor('battle')[0]);
  const firstScenery = Number(sequenceFor('scenery')[0]);
  await page.route('http://wukong-mode-toggle.test/**', route => route.fulfill({
    body: runtimeFixtureHtml,
    contentType: 'text/html; charset=utf-8'
  }));
  await page.goto('http://wukong-mode-toggle.test/');
  await page.evaluate(orderedExpression);
  await waitForRuntime(page, 'scene', firstBattle);
  const initialBattle = await currentBackground(page);

  await page.keyboard.press('Control+Alt+C');
  await waitForRuntime(page, 'scene', firstScenery);
  const landingScenery = await currentBackground(page);
  assert.equal(landingScenery.mode, 'scenery');
  assert.equal(landingScenery.scene, String(firstScenery));
  assert.equal(landingScenery.renderCount, initialBattle.renderCount + 1);
  assert.ok(Math.abs((await activeVeilOpacity(page)) - 0) < .001);

  await page.evaluate(() => history.replaceState({ routeRefresh: true }, '', '#landing-route'));
  await waitForRuntime(page, 'scene', firstBattle);
  const routeResetBattle = await currentBackground(page);
  assert.equal(routeResetBattle.mode, 'battle');
  assert.equal(routeResetBattle.renderCount, landingScenery.renderCount + 1);
  assert.equal(
    await page.evaluate(() => window.__wukongCodexThemeRuntimeV13.manualBackgroundMode),
    null
  );

  await page.keyboard.press('Control+Alt+C');
  await waitForRuntime(page, 'scene', firstScenery);
  const landingSceneryAgain = await currentBackground(page);

  await enterThreadState(page);
  await waitForRuntime(page, 'surface', 'thread');
  await page.waitForTimeout(700);
  assert.deepEqual(await currentBackground(page), landingSceneryAgain);
  assert.ok(
    Math.abs((await activeVeilOpacity(page)) - threadVeilFor(firstScenery)) < .001
  );
  assert.equal(
    await page.evaluate(() => window.__wukongCodexThemeRuntimeV13.manualBackgroundMode),
    null
  );

  await page.locator('[data-app-action-sidebar-thread-row]').last().click();
  await page.waitForTimeout(700);
  assert.deepEqual(await currentBackground(page), landingSceneryAgain);

  await page.keyboard.press('Control+Alt+C');
  await waitForRuntime(page, 'scene', firstBattle);
  const beforeLanding = await currentBackground(page);
  assert.equal(beforeLanding.mode, 'battle');
  assert.equal(beforeLanding.renderCount, landingSceneryAgain.renderCount + 1);
  await installLanding(page);
  await waitForRuntime(page, 'surface', 'landing');
  await page.waitForTimeout(700);
  assert.deepEqual(await currentBackground(page), beforeLanding);
  assert.ok(Math.abs((await activeVeilOpacity(page)) - 0) < .001);
  assert.equal(
    await page.evaluate(() => window.__wukongCodexThemeRuntimeV13.manualBackgroundMode),
    null
  );

  const persisted = await page.evaluate(() => JSON.parse(
    localStorage.getItem('wukong-codex-theme-scene-cursors-v13')
  ));
  assert.equal(persisted.version, 6);
  assert.equal(Object.hasOwn(persisted, 'backgroundMode'), false);

  await page.evaluate(RESTORE_EXPRESSION);
});

test('V55 locks the exact visible background across surfaces and restores automatic mode on Ctrl+Alt+K', async () => {
  const page = await browser.newPage({ colorScheme: 'dark', viewport: { width: 1280, height: 760 } });
  const battle = sequenceFor('battle').map(Number);
  const scenery = sequenceFor('scenery').map(Number);
  await page.route('http://wukong-background-lock.test/**', route => route.fulfill({
    body: runtimeFixtureHtml,
    contentType: 'text/html; charset=utf-8'
  }));
  await page.goto('http://wukong-background-lock.test/');
  await page.evaluate(orderedExpression);
  await waitForRuntime(page, 'scene', battle[0]);
  await page.waitForTimeout(700);

  const baseline = await page.evaluate(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    window.__forgeBackgroundLockReferences = {
      document,
      runtime,
      style: document.getElementById('wukong-codex-theme-style'),
      overlay: document.getElementById('wukong-codex-theme-background')
    };
    window.__forgeDownstreamBackgroundLockKeys = 0;
    document.addEventListener('keydown', event => {
      if (event.ctrlKey && event.altKey && event.code === 'KeyK') {
        window.__forgeDownstreamBackgroundLockKeys += 1;
      }
    });
    return {
      scene: runtime.currentScene,
      mode: runtime.currentMode,
      refreshCount: runtime.refreshCount,
      renderCount: runtime.renderCount,
      ownedNodeCount: document.querySelectorAll('[data-forge-owned]').length
    };
  });
  assert.equal((await page.evaluate(THEME_STATE_EXPRESSION)).backgroundLocked, false);

  const repeated = await page.evaluate(() => {
    const event = new KeyboardEvent('keydown', {
      key: 'k', code: 'KeyK', ctrlKey: true, altKey: true, repeat: true,
      bubbles: true, cancelable: true
    });
    const accepted = document.dispatchEvent(event);
    return {
      accepted,
      defaultPrevented: event.defaultPrevented,
      locked: window.__wukongCodexThemeRuntimeV13.backgroundLocked,
      downstream: window.__forgeDownstreamBackgroundLockKeys
    };
  });
  assert.deepEqual(repeated, {
    accepted: false,
    defaultPrevented: true,
    locked: false,
    downstream: 0
  });

  const shifted = await page.evaluate(() => {
    const event = new KeyboardEvent('keydown', {
      key: 'K', code: 'KeyK', ctrlKey: true, altKey: true, shiftKey: true,
      bubbles: true, cancelable: true
    });
    const accepted = document.dispatchEvent(event);
    return {
      accepted,
      defaultPrevented: event.defaultPrevented,
      locked: window.__wukongCodexThemeRuntimeV13.backgroundLocked,
      downstream: window.__forgeDownstreamBackgroundLockKeys
    };
  });
  assert.deepEqual(shifted, {
    accepted: true,
    defaultPrevented: false,
    locked: false,
    downstream: 1
  });

  await page.keyboard.press('Control+Alt+K');
  const locked = await page.evaluate(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    const refs = window.__forgeBackgroundLockReferences;
    return {
      sameDocument: refs.document === document,
      sameRuntime: refs.runtime === runtime,
      sameStyle: refs.style === document.getElementById('wukong-codex-theme-style'),
      sameOverlay: refs.overlay === document.getElementById('wukong-codex-theme-background'),
      locked: runtime.backgroundLocked,
      lockedMode: runtime.lockedMode,
      lockedScene: runtime.lockedScene,
      root: document.documentElement.dataset.forgeBackgroundLocked,
      scene: runtime.currentScene,
      mode: runtime.currentMode,
      refreshCount: runtime.refreshCount,
      renderCount: runtime.renderCount,
      ownedNodeCount: document.querySelectorAll('[data-forge-owned]').length,
      downstream: window.__forgeDownstreamBackgroundLockKeys,
      persisted: JSON.parse(localStorage.getItem('wukong-codex-theme-scene-cursors-v13'))
    };
  });
  assert.equal(locked.sameDocument, true);
  assert.equal(locked.sameRuntime, true);
  assert.equal(locked.sameStyle, true);
  assert.equal(locked.sameOverlay, true);
  assert.equal(locked.locked, true);
  assert.equal(locked.lockedMode, baseline.mode);
  assert.equal(locked.lockedScene, baseline.scene);
  assert.equal(locked.root, 'true');
  assert.equal(locked.scene, baseline.scene);
  assert.equal(locked.mode, baseline.mode);
  assert.equal(locked.refreshCount, baseline.refreshCount);
  assert.equal(locked.renderCount, baseline.renderCount);
  assert.equal(locked.ownedNodeCount, baseline.ownedNodeCount);
  assert.equal(locked.downstream, 1);
  assert.equal(locked.persisted.version, 6);
  assert.equal(locked.persisted.backgroundLocked, true);
  assert.equal(locked.persisted.lockedMode, 'battle');
  assert.equal(locked.persisted.lockedScene, battle[0]);

  await enterThreadState(page);
  await waitForRuntime(page, 'surface', 'thread');
  await page.waitForTimeout(700);
  const threadLocked = await currentBackground(page);
  assert.equal(threadLocked.mode, 'battle');
  assert.equal(threadLocked.scene, String(battle[0]));
  assert.equal(threadLocked.renderCount, baseline.renderCount);
  assert.ok(Math.abs((await activeVeilOpacity(page)) - threadVeilFor(battle[0])) < .001);

  await page.keyboard.press('Control+Alt+F');
  await waitForRuntime(page, 'scene', battle[1]);
  const steppedWhileLocked = await page.evaluate(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return {
      mode: runtime.currentMode,
      scene: runtime.currentScene,
      lockedMode: runtime.lockedMode,
      lockedScene: runtime.lockedScene,
      automaticMode: runtime.automaticBackgroundMode,
      locked: runtime.backgroundLocked
    };
  });
  assert.deepEqual(steppedWhileLocked, {
    mode: 'battle',
    scene: battle[1],
    lockedMode: 'battle',
    lockedScene: battle[1],
    automaticMode: 'scenery',
    locked: true
  });

  await page.keyboard.press('Control+Alt+C');
  await waitForRuntime(page, 'scene', scenery[0]);
  assert.deepEqual(
    await page.evaluate(() => {
      const runtime = window.__wukongCodexThemeRuntimeV13;
      return {
        mode: runtime.currentMode,
        scene: runtime.currentScene,
        lockedMode: runtime.lockedMode,
        lockedScene: runtime.lockedScene,
        locked: runtime.backgroundLocked
      };
    }),
    {
      mode: 'scenery',
      scene: scenery[0],
      lockedMode: 'scenery',
      lockedScene: scenery[0],
      locked: true
    }
  );

  await installLanding(page);
  await waitForRuntime(page, 'surface', 'landing');
  await page.waitForTimeout(700);
  assert.equal((await currentBackground(page)).mode, 'scenery');
  assert.equal((await currentBackground(page)).scene, String(scenery[0]));
  await page.keyboard.press('Control+Alt+F');
  await waitForRuntime(page, 'scene', scenery[1]);
  assert.equal((await currentBackground(page)).mode, 'scenery');

  await page.keyboard.press('Control+Alt+K');
  await page.waitForFunction(expected => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return runtime.backgroundLocked === false &&
      runtime.manualBackgroundMode === null &&
      runtime.currentMode === 'battle' &&
      runtime.currentScene === expected &&
      !runtime.transitionInFlight;
  }, battle[1]);
  const unlocked = await page.evaluate(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return {
      locked: runtime.backgroundLocked,
      lockedMode: runtime.lockedMode,
      lockedScene: runtime.lockedScene,
      root: document.documentElement.dataset.forgeBackgroundLocked,
      mode: runtime.currentMode,
      scene: runtime.currentScene,
      manualMode: runtime.manualBackgroundMode,
      persisted: JSON.parse(localStorage.getItem('wukong-codex-theme-scene-cursors-v13'))
    };
  });
  assert.equal(unlocked.locked, false);
  assert.equal(unlocked.lockedMode, null);
  assert.equal(unlocked.lockedScene, null);
  assert.equal(unlocked.root, 'false');
  assert.equal(unlocked.mode, 'battle');
  assert.equal(unlocked.scene, battle[1]);
  assert.equal(unlocked.manualMode, null);
  assert.equal(unlocked.persisted.backgroundLocked, false);
  assert.equal(unlocked.persisted.lockedMode, null);
  assert.equal(unlocked.persisted.lockedScene, null);

  await page.keyboard.press('Control+Alt+C');
  await waitForRuntime(page, 'scene', scenery[1]);
  await page.keyboard.press('Control+Alt+K');
  assert.deepEqual(
    await page.evaluate(() => {
      const runtime = window.__wukongCodexThemeRuntimeV13;
      return {
        locked: runtime.backgroundLocked,
        lockedMode: runtime.lockedMode,
        lockedScene: runtime.lockedScene
      };
    }),
    { locked: true, lockedMode: 'scenery', lockedScene: scenery[1] }
  );
  await page.reload();
  await page.evaluate(orderedExpression);
  await page.waitForFunction(expected => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return runtime?.backgroundLocked === true &&
      runtime.currentMode === 'scenery' &&
      runtime.currentScene === expected &&
      !runtime.transitionInFlight;
  }, scenery[1]);
  assert.deepEqual(
    await page.evaluate(() => {
      const runtime = window.__wukongCodexThemeRuntimeV13;
      return {
        surface: document.documentElement.dataset.forgeSurface,
        locked: runtime.backgroundLocked,
        lockedMode: runtime.lockedMode,
        lockedScene: runtime.lockedScene,
        mode: runtime.currentMode,
        scene: runtime.currentScene
      };
    }),
    {
      surface: 'landing',
      locked: true,
      lockedMode: 'scenery',
      lockedScene: scenery[1],
      mode: 'scenery',
      scene: scenery[1]
    },
    'a fresh renderer should restore the persisted exact lock instead of the landing battle default'
  );

  await page.evaluate(RESTORE_EXPRESSION);
  assert.equal(
    await page.evaluate(() => document.documentElement.hasAttribute('data-forge-background-locked')),
    false
  );
  assert.equal(isNativeThemeState(await page.evaluate(THEME_STATE_EXPRESSION)), true);
});

test('V55 persists a lock through hot apply and cancels a stale decode before it can replace the visible scene', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  const battle = sequenceFor('battle').map(Number);
  await page.route('http://wukong-background-lock-race.test/**', route => route.fulfill({
    body: runtimeFixtureHtml,
    contentType: 'text/html; charset=utf-8'
  }));
  await page.goto('http://wukong-background-lock-race.test/');
  await page.evaluate(orderedExpression);
  await waitForRuntime(page, 'scene', battle[0]);
  const baseline = await currentBackground(page);
  await page.evaluate(() => {
    window.__forgeLockDecodes = [];
    HTMLImageElement.prototype.decode = function () {
      return new Promise(resolve => window.__forgeLockDecodes.push({ image: this, resolve }));
    };
  });

  await page.keyboard.press('Control+Alt+F');
  await page.waitForFunction(() => window.__forgeLockDecodes.length === 1);
  await page.keyboard.press('Control+Alt+K');
  await page.waitForFunction(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return runtime.backgroundLocked && runtime.preloadRequests.size === 0;
  });
  await page.evaluate(() => window.__forgeLockDecodes[0].resolve());
  await page.waitForTimeout(120);
  const cancelled = await page.evaluate(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    const inactive = document.querySelector('[data-forge-background-layer][data-forge-active="false"]');
    return {
      scene: runtime.currentScene,
      mode: runtime.currentMode,
      lockedScene: runtime.lockedScene,
      lockedMode: runtime.lockedMode,
      renderCount: runtime.renderCount,
      requested: runtime.requestedScene,
      pending: runtime.pendingSceneStyle,
      inactiveSource: inactive.querySelector('[data-forge-background-image]').getAttribute('src')
    };
  });
  assert.deepEqual(cancelled, {
    scene: Number(baseline.scene),
    mode: baseline.mode,
    lockedScene: Number(baseline.scene),
    lockedMode: baseline.mode,
    renderCount: baseline.renderCount,
    requested: null,
    pending: null,
    inactiveSource: null
  });

  await page.evaluate(() => {
    HTMLImageElement.prototype.decode = function () { return Promise.resolve(); };
    window.__forgeLockedRuntimeBeforeApply = window.__wukongCodexThemeRuntimeV13;
  });
  await page.evaluate(orderedExpression);
  await page.waitForFunction(expected => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return runtime !== window.__forgeLockedRuntimeBeforeApply &&
      runtime.backgroundLocked &&
      runtime.currentMode === expected.mode &&
      runtime.currentScene === expected.scene &&
      document.documentElement.dataset.forgeBackgroundReady === 'true';
  }, { mode: baseline.mode, scene: Number(baseline.scene) });
  const reapplied = await page.evaluate(THEME_STATE_EXPRESSION);
  assert.equal(reapplied.runtimeRevision, RUNTIME_REVISION);
  assert.equal(reapplied.backgroundLocked, true);
  assert.equal(reapplied.lockedMode, baseline.mode);
  assert.equal(reapplied.lockedScene, baseline.scene);
  assert.equal(reapplied.mode, baseline.mode);
  assert.equal(reapplied.scene, baseline.scene);
  assert.equal(reapplied.backgroundLoadedLayerCount, 1);
  assert.equal(reapplied.preloadInFlight, 0);

  await page.evaluate(RESTORE_EXPRESSION);
});

test('V55 locks an already committed incoming scene without interrupting its crossfade', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  const battle = sequenceFor('battle').map(Number);
  await page.route('http://wukong-background-lock-transition.test/**', route => route.fulfill({
    body: runtimeFixtureHtml,
    contentType: 'text/html; charset=utf-8'
  }));
  await page.goto('http://wukong-background-lock-transition.test/');
  await page.evaluate(orderedExpression);
  await waitForRuntime(page, 'scene', battle[0]);
  const baseline = await currentBackground(page);

  await page.keyboard.press('Control+Alt+F');
  await waitForRuntime(page, 'transition', battle[1]);
  const transitionBeforeLock = await page.evaluate(() => ({
    scene: window.__wukongCodexThemeRuntimeV13.currentScene,
    mode: window.__wukongCodexThemeRuntimeV13.currentMode,
    transitioning: window.__wukongCodexThemeRuntimeV13.transitionInFlight,
    renderCount: window.__wukongCodexThemeRuntimeV13.renderCount,
    loaded: [...document.querySelectorAll('[data-forge-background-image]')].filter(image => (
      image.dataset.forgeDecoded === 'true' && image.getAttribute('src')
    )).length
  }));
  assert.deepEqual(transitionBeforeLock, {
    scene: battle[1],
    mode: 'battle',
    transitioning: true,
    renderCount: baseline.renderCount + 1,
    loaded: 2
  });

  await page.keyboard.press('Control+Alt+K');
  const lockedDuringTransition = await page.evaluate(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return {
      locked: runtime.backgroundLocked,
      lockedMode: runtime.lockedMode,
      lockedScene: runtime.lockedScene,
      scene: runtime.currentScene,
      transitioning: runtime.transitionInFlight,
      renderCount: runtime.renderCount
    };
  });
  assert.deepEqual(lockedDuringTransition, {
    locked: true,
    lockedMode: 'battle',
    lockedScene: battle[1],
    scene: battle[1],
    transitioning: true,
    renderCount: baseline.renderCount + 1
  });

  await page.waitForFunction(() => !window.__wukongCodexThemeRuntimeV13.transitionInFlight);
  const settled = await page.evaluate(THEME_STATE_EXPRESSION);
  assert.equal(settled.backgroundLocked, true);
  assert.equal(settled.lockedScene, String(battle[1]));
  assert.equal(settled.scene, String(battle[1]));
  assert.equal(settled.backgroundLoadedLayerCount, 1);
  assert.equal(settled.preloadInFlight, 0);
  await page.evaluate(RESTORE_EXPRESSION);
});

test('V55 cancels a locked manual decode before unlock can request the surface default', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  const battle = sequenceFor('battle').map(Number);
  const scenery = sequenceFor('scenery').map(Number);
  await page.route('http://wukong-background-unlock-race.test/**', route => route.fulfill({
    body: runtimeFixtureHtml,
    contentType: 'text/html; charset=utf-8'
  }));
  await page.goto('http://wukong-background-unlock-race.test/');
  await page.evaluate(orderedExpression);
  await waitForRuntime(page, 'scene', battle[0]);

  await page.keyboard.press('Control+Alt+C');
  await waitForRuntime(page, 'scene', scenery[0]);
  await page.keyboard.press('Control+Alt+K');
  const lockedBaseline = await currentBackground(page);
  await page.evaluate(() => {
    window.__forgeUnlockRaceDecodes = [];
    HTMLImageElement.prototype.decode = function () {
      return new Promise(resolve => window.__forgeUnlockRaceDecodes.push({ image: this, resolve }));
    };
  });

  await page.keyboard.press('Control+Alt+F');
  await page.waitForFunction(() => window.__forgeUnlockRaceDecodes.length === 1);
  const immediatelyUnlocked = await page.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'k',
      code: 'KeyK',
      ctrlKey: true,
      altKey: true,
      bubbles: true,
      cancelable: true
    }));
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return {
      locked: runtime.backgroundLocked,
      requested: runtime.requestedScene,
      pending: runtime.pendingSceneStyle,
      preload: runtime.preloadRequests.size,
      mode: runtime.currentMode,
      scene: runtime.currentScene,
      renderCount: runtime.renderCount
    };
  });
  assert.deepEqual(immediatelyUnlocked, {
    locked: false,
    requested: null,
    pending: null,
    preload: 0,
    mode: 'scenery',
    scene: scenery[0],
    renderCount: lockedBaseline.renderCount
  });

  await page.evaluate(() => window.__forgeUnlockRaceDecodes[0].resolve());
  await page.waitForTimeout(60);
  const afterStaleResolve = await page.evaluate(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return {
      locked: runtime.backgroundLocked,
      mode: runtime.currentMode,
      scene: runtime.currentScene,
      renderCount: runtime.renderCount,
      requestedMode: runtime.requestedScene?.mode || null,
      requestedScene: runtime.requestedScene?.scene ?? null
    };
  });
  assert.equal(afterStaleResolve.locked, false);
  assert.equal(afterStaleResolve.mode, 'scenery');
  assert.equal(afterStaleResolve.scene, scenery[0]);
  assert.equal(afterStaleResolve.renderCount, lockedBaseline.renderCount);
  if (afterStaleResolve.requestedMode !== null) {
    assert.equal(afterStaleResolve.requestedMode, 'battle');
    assert.equal(afterStaleResolve.requestedScene, battle[0]);
  }

  await page.waitForFunction(() => window.__forgeUnlockRaceDecodes.length === 2);
  await page.evaluate(() => window.__forgeUnlockRaceDecodes[1].resolve());
  await waitForRuntime(page, 'scene', battle[0]);
  const settled = await currentBackground(page);
  assert.equal(settled.mode, 'battle');
  assert.equal(settled.scene, String(battle[0]));
  assert.equal(settled.renderCount, lockedBaseline.renderCount + 1);
  assert.equal(settled.preloadInFlight, 0);
  await page.evaluate(RESTORE_EXPRESSION);
});

test('V54 toggles both landing quote and Wukong mark on Ctrl+Alt+T without hiding the composer', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  const firstBattle = 0;
  await page.route('http://wukong-quote-toggle.test/**', route => route.fulfill({
    body: runtimeFixtureHtml,
    contentType: 'text/html; charset=utf-8'
  }));
  await page.goto('http://wukong-quote-toggle.test/');
  await page.evaluate(expression);
  await waitForRuntime(page, 'scene', firstBattle);
  await page.waitForFunction(() => (
    document.documentElement.dataset.forgeLandingQuoteVisible === 'true' &&
    document.querySelector('[data-feature="game-source"]')?.dataset.forgeTitleCopy === '此去，欲破何局？'
  ));
  await page.waitForTimeout(900);

  const baseline = await page.evaluate(() => {
    const title = document.querySelector('[data-feature="game-source"]');
    const icon = document.querySelector('[data-testid="home-icon"]');
    const composer = document.querySelector('.composer-surface-chrome');
    const runtime = window.__wukongCodexThemeRuntimeV13;
    const rect = title.getBoundingClientRect();
    const iconRect = icon.getBoundingClientRect();
    const composerRect = composer.getBoundingClientRect();
    window.__forgeQuoteReferences = {
      document,
      runtime,
      style: document.getElementById('wukong-codex-theme-style'),
      overlay: document.getElementById('wukong-codex-theme-background'),
      url: location.href,
      historyLength: history.length,
      timeOrigin: performance.timeOrigin
    };
    window.__forgeQuoteLifecycle = {
      beforeunload: 0,
      pagehide: 0,
      unload: 0,
      load: 0,
      pageshow: 0
    };
    for (const name of Object.keys(window.__forgeQuoteLifecycle)) {
      window.addEventListener(name, () => { window.__forgeQuoteLifecycle[name] += 1; });
    }
    window.__forgeDownstreamQuoteKeys = 0;
    document.addEventListener('keydown', event => {
      if (event.ctrlKey && event.altKey && event.code === 'KeyT') {
        window.__forgeDownstreamQuoteKeys += 1;
      }
    });
    return {
      quoteVisible: runtime.landingQuoteVisible,
      rootState: document.documentElement.dataset.forgeLandingQuoteVisible,
      aria: title.getAttribute('aria-label'),
      nativeText: title.textContent,
      pseudoContent: getComputedStyle(title, '::after').content,
      pseudoDisplay: getComputedStyle(title, '::after').display,
      pseudoOpacity: getComputedStyle(title, '::after').opacity,
      pseudoVisibility: getComputedStyle(title, '::after').visibility,
      iconPseudoImage: getComputedStyle(icon, '::before').backgroundImage,
      iconPseudoOpacity: getComputedStyle(icon, '::before').opacity,
      iconPseudoVisibility: getComputedStyle(icon, '::before').visibility,
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      iconRect: {
        x: iconRect.x,
        y: iconRect.y,
        width: iconRect.width,
        height: iconRect.height
      },
      composerRect: {
        x: composerRect.x,
        y: composerRect.y,
        width: composerRect.width,
        height: composerRect.height
      },
      scene: String(runtime.currentScene),
      refreshCount: runtime.refreshCount,
      renderCount: runtime.renderCount
    };
  });
  assert.equal(baseline.quoteVisible, true);
  assert.equal(baseline.rootState, 'true');
  assert.equal(baseline.aria, '此去，欲破何局？');
  assert.match(baseline.pseudoContent, /此去，欲破何局/);
  assert.equal(baseline.pseudoDisplay, 'flex');
  assert.equal(baseline.pseudoOpacity, '0.95');
  assert.equal(baseline.pseudoVisibility, 'visible');
  assert.match(baseline.iconPseudoImage, /data:image\/svg\+xml/);
  assert.equal(baseline.iconPseudoOpacity, '1');
  assert.equal(baseline.iconPseudoVisibility, 'visible');

  const repeated = await page.evaluate(() => {
    const event = new KeyboardEvent('keydown', {
      key: 't',
      code: 'KeyT',
      ctrlKey: true,
      altKey: true,
      repeat: true,
      bubbles: true,
      cancelable: true
    });
    const accepted = document.dispatchEvent(event);
    return {
      accepted,
      defaultPrevented: event.defaultPrevented,
      quoteVisible: window.__wukongCodexThemeRuntimeV13.landingQuoteVisible,
      downstream: window.__forgeDownstreamQuoteKeys
    };
  });
  assert.deepEqual(repeated, {
    accepted: false,
    defaultPrevented: true,
    quoteVisible: true,
    downstream: 0
  });

  await page.keyboard.press('Control+Alt+T');
  await page.waitForFunction(() => (
    document.documentElement.dataset.forgeLandingQuoteVisible === 'false'
  ));
  await page.waitForTimeout(650);
  const hidden = await page.evaluate(() => {
    const references = window.__forgeQuoteReferences;
    const runtime = window.__wukongCodexThemeRuntimeV13;
    const title = document.querySelector('[data-feature="game-source"]');
    const icon = document.querySelector('[data-testid="home-icon"]');
    const composer = document.querySelector('.composer-surface-chrome');
    const rect = title.getBoundingClientRect();
    const iconRect = icon.getBoundingClientRect();
    const composerRect = composer.getBoundingClientRect();
    return {
      sameDocument: references.document === document,
      sameRuntime: references.runtime === runtime,
      sameStyle: references.style === document.getElementById('wukong-codex-theme-style'),
      sameOverlay: references.overlay === document.getElementById('wukong-codex-theme-background'),
      sameUrl: references.url === location.href,
      sameHistoryLength: references.historyLength === history.length,
      sameTimeOrigin: references.timeOrigin === performance.timeOrigin,
      lifecycle: { ...window.__forgeQuoteLifecycle },
      quoteVisible: runtime.landingQuoteVisible,
      rootState: document.documentElement.dataset.forgeLandingQuoteVisible,
      aria: title.getAttribute('aria-label'),
      nativeText: title.textContent,
      titleCopy: title.dataset.forgeTitleCopy,
      pseudoDisplay: getComputedStyle(title, '::after').display,
      pseudoOpacity: getComputedStyle(title, '::after').opacity,
      pseudoVisibility: getComputedStyle(title, '::after').visibility,
      iconPseudoOpacity: getComputedStyle(icon, '::before').opacity,
      iconPseudoVisibility: getComputedStyle(icon, '::before').visibility,
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      iconRect: {
        x: iconRect.x,
        y: iconRect.y,
        width: iconRect.width,
        height: iconRect.height
      },
      composerRect: {
        x: composerRect.x,
        y: composerRect.y,
        width: composerRect.width,
        height: composerRect.height
      },
      scene: String(runtime.currentScene),
      refreshCount: runtime.refreshCount,
      renderCount: runtime.renderCount,
      preloadInFlight: runtime.preloadRequests.size,
      downstream: window.__forgeDownstreamQuoteKeys
    };
  });
  assert.equal(hidden.sameDocument, true);
  assert.equal(hidden.sameRuntime, true);
  assert.equal(hidden.sameStyle, true);
  assert.equal(hidden.sameOverlay, true);
  assert.equal(hidden.sameUrl, true);
  assert.equal(hidden.sameHistoryLength, true);
  assert.equal(hidden.sameTimeOrigin, true);
  assert.deepEqual(hidden.lifecycle, { beforeunload: 0, pagehide: 0, unload: 0, load: 0, pageshow: 0 });
  assert.equal(hidden.quoteVisible, false);
  assert.equal(hidden.rootState, 'false');
  assert.equal(hidden.aria, null);
  assert.equal(hidden.nativeText, baseline.nativeText);
  assert.equal(hidden.titleCopy, '此去，欲破何局？');
  assert.equal(hidden.pseudoDisplay, 'flex');
  assert.equal(hidden.pseudoOpacity, '0');
  assert.equal(hidden.pseudoVisibility, 'hidden');
  assert.equal(hidden.iconPseudoOpacity, '0');
  assert.equal(hidden.iconPseudoVisibility, 'hidden');
  assert.deepEqual(hidden.rect, baseline.rect);
  assert.deepEqual(hidden.iconRect, baseline.iconRect);
  assert.deepEqual(hidden.composerRect, baseline.composerRect);
  assert.equal(hidden.scene, baseline.scene);
  assert.equal(hidden.refreshCount, baseline.refreshCount);
  assert.equal(hidden.renderCount, baseline.renderCount);
  assert.equal(hidden.preloadInFlight, 0);
  assert.equal(hidden.downstream, 0);

  const shifted = await page.evaluate(() => {
    const event = new KeyboardEvent('keydown', {
      key: 'T',
      code: 'KeyT',
      ctrlKey: true,
      altKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true
    });
    const accepted = document.dispatchEvent(event);
    return {
      accepted,
      defaultPrevented: event.defaultPrevented,
      quoteVisible: window.__wukongCodexThemeRuntimeV13.landingQuoteVisible
    };
  });
  assert.deepEqual(shifted, { accepted: true, defaultPrevented: false, quoteVisible: false });

  await enterThreadState(page);
  await waitForRuntime(page, 'surface', 'thread');
  assert.deepEqual(
    await page.evaluate(() => ({
      quoteVisible: window.__wukongCodexThemeRuntimeV13.landingQuoteVisible,
      rootState: document.documentElement.dataset.forgeLandingQuoteVisible
    })),
    { quoteVisible: false, rootState: 'false' }
  );
  await installLanding(page);
  await page.waitForFunction(() => (
    document.documentElement.dataset.forgeSurface === 'landing' &&
    document.querySelector('[data-feature="game-source"]')?.dataset.forgeTitleCopy === '此去，欲破何局？'
  ));
  assert.deepEqual(
    await page.evaluate(() => ({
      titleOpacity: getComputedStyle(
        document.querySelector('[data-feature="game-source"]'),
        '::after'
      ).opacity,
      markOpacity: getComputedStyle(
        document.querySelector('[data-testid="home-icon"]'),
        '::before'
      ).opacity
    })),
    { titleOpacity: '0', markOpacity: '0' }
  );

  await page.evaluate(() => {
    window.__forgeQuoteRuntimeBeforeReapply = window.__wukongCodexThemeRuntimeV13;
  });
  await page.evaluate(expression);
  await page.waitForFunction(() => (
    window.__wukongCodexThemeRuntimeV13 !== window.__forgeQuoteRuntimeBeforeReapply &&
    document.documentElement.dataset.forgeBackgroundReady === 'true' &&
    document.documentElement.dataset.forgeLandingQuoteVisible === 'false'
  ));
  assert.deepEqual(
    await page.evaluate(() => ({
      quoteVisible: window.__wukongCodexThemeRuntimeV13.landingQuoteVisible,
      titleOpacity: getComputedStyle(
        document.querySelector('[data-feature="game-source"]'),
        '::after'
      ).opacity,
      markOpacity: getComputedStyle(
        document.querySelector('[data-testid="home-icon"]'),
        '::before'
      ).opacity
    })),
    {
      quoteVisible: false,
      titleOpacity: '0',
      markOpacity: '0'
    },
    'a no-reload hot apply should retain both hidden landing inscriptions'
  );

  await page.keyboard.press('Control+Alt+T');
  await page.waitForFunction(() => (
    document.documentElement.dataset.forgeLandingQuoteVisible === 'true'
  ));
  const visibleAgain = await page.evaluate(() => {
    const title = document.querySelector('[data-feature="game-source"]');
    const icon = document.querySelector('[data-testid="home-icon"]');
    return {
      quoteVisible: window.__wukongCodexThemeRuntimeV13.landingQuoteVisible,
      aria: title.getAttribute('aria-label'),
      nativeText: title.textContent,
      pseudoContent: getComputedStyle(title, '::after').content,
      pseudoDisplay: getComputedStyle(title, '::after').display,
      pseudoOpacity: getComputedStyle(title, '::after').opacity,
      iconPseudoOpacity: getComputedStyle(icon, '::before').opacity
    };
  });
  assert.equal(visibleAgain.quoteVisible, true);
  assert.equal(visibleAgain.aria, '此去，欲破何局？');
  assert.match(visibleAgain.pseudoContent, /此去，欲破何局/);
  assert.equal(visibleAgain.pseudoDisplay, 'flex');
  assert.equal(visibleAgain.pseudoOpacity, baseline.pseudoOpacity);
  assert.equal(visibleAgain.iconPseudoOpacity, baseline.iconPseudoOpacity);

  await page.evaluate(RESTORE_EXPRESSION);
  const native = await page.evaluate(() => {
    const title = document.querySelector('[data-feature="game-source"]');
    return {
      rootControlPresent: document.documentElement.hasAttribute('data-forge-landing-quote-visible'),
      titleCopyPresent: Object.hasOwn(title.dataset, 'forgeTitleCopy'),
      aria: title.getAttribute('aria-label'),
      nativeText: title.textContent
    };
  });
  assert.deepEqual(native, {
    rootControlPresent: false,
    titleCopyPresent: false,
    aria: null,
    nativeText: visibleAgain.nativeText
  });
  assert.equal(isNativeThemeState(await page.evaluate(THEME_STATE_EXPRESSION)), true);
});

test('V52.0 switches the decoded image in place on Ctrl+Alt+F without reloading the page or theme', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  const firstBattle = Number(sequenceFor('battle')[0]);
  await page.route('http://wukong-switch-in-place.test/**', route => route.fulfill({
    body: runtimeFixtureHtml,
    contentType: 'text/html; charset=utf-8'
  }));
  await page.goto('http://wukong-switch-in-place.test/');
  await page.evaluate(() => {
    const nativeDecode = HTMLImageElement.prototype.decode;
    let decodeCalls = 0;
    window.__forgeDelayedDecodes = [];
    HTMLImageElement.prototype.decode = function (...args) {
      decodeCalls += 1;
      if (decodeCalls === 1) return nativeDecode.call(this, ...args);
      return new Promise(resolve => {
        window.__forgeDelayedDecodes.push({ image: this, resolve });
      });
    };
  });
  await page.evaluate(orderedExpression);
  await waitForRuntime(page, 'scene', firstBattle);
  await page.waitForTimeout(900);

  const baseline = await page.evaluate(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    const style = document.getElementById('wukong-codex-theme-style');
    const overlay = document.getElementById('wukong-codex-theme-background');
    const marks = [...document.querySelectorAll('[data-forge-mark]')];
    window.__forgeSwitchReferences = {
      document,
      runtime,
      style,
      overlay,
      marks,
      styleText: style.textContent,
      url: location.href,
      historyLength: history.length,
      navigationEntries: performance.getEntriesByType('navigation').length,
      timeOrigin: performance.timeOrigin
    };
    window.__forgeSwitchLifecycle = {
      beforeunload: 0,
      pagehide: 0,
      unload: 0,
      load: 0,
      pageshow: 0
    };
    for (const name of Object.keys(window.__forgeSwitchLifecycle)) {
      window.addEventListener(name, () => {
        window.__forgeSwitchLifecycle[name] += 1;
      });
    }
    window.__forgeDownstreamBackgroundKeys = 0;
    document.addEventListener('keydown', event => {
      if (event.ctrlKey && event.altKey && event.code === 'KeyF') {
        window.__forgeDownstreamBackgroundKeys += 1;
      }
    });
    return {
      scene: String(runtime.currentScene),
      refreshCount: runtime.refreshCount,
      renderCount: runtime.renderCount,
      overlayGeneration: runtime.overlayGeneration
    };
  });

  const repeated = await page.evaluate(() => {
    const event = new KeyboardEvent('keydown', {
      key: 'f',
      code: 'KeyF',
      ctrlKey: true,
      altKey: true,
      repeat: true,
      bubbles: true,
      cancelable: true
    });
    const accepted = document.dispatchEvent(event);
    return {
      accepted,
      defaultPrevented: event.defaultPrevented,
      scene: String(window.__wukongCodexThemeRuntimeV13.currentScene),
      renderCount: window.__wukongCodexThemeRuntimeV13.renderCount,
      downstream: window.__forgeDownstreamBackgroundKeys
    };
  });
  assert.deepEqual(repeated, {
    accepted: false,
    defaultPrevented: true,
    scene: baseline.scene,
    renderCount: baseline.renderCount,
    downstream: 0
  });
  await page.evaluate(() => { window.__forgeDownstreamBackgroundKeys = 0; });

  await page.keyboard.press('Control+Alt+F');
  await page.waitForFunction(() => window.__forgeDelayedDecodes.length === 1);
  const waiting = await page.evaluate(() => {
    const references = window.__forgeSwitchReferences;
    const runtime = window.__wukongCodexThemeRuntimeV13;
    const layers = [...document.querySelectorAll('[data-forge-background-layer]')].map(layer => {
      const image = layer.querySelector('[data-forge-background-image]');
      return {
        active: layer.dataset.forgeActive === 'true',
        opacity: Number.parseFloat(getComputedStyle(layer).opacity),
        source: image.dataset.forgeBackgroundSource || '',
        hasSource: Boolean(image.getAttribute('src')),
        decoded: image.dataset.forgeDecoded === 'true',
        imageBackground: getComputedStyle(image).backgroundColor
      };
    });
    return {
      sameDocument: references.document === document,
      sameRuntime: references.runtime === runtime,
      sameStyle: references.style === document.getElementById('wukong-codex-theme-style'),
      sameOverlay: references.overlay === document.getElementById('wukong-codex-theme-background'),
      sameMarks: references.marks.length === document.querySelectorAll('[data-forge-mark]').length &&
        references.marks.every((mark, index) => mark === document.querySelectorAll('[data-forge-mark]')[index]),
      sameStyleText: references.styleText === references.style.textContent,
      sameUrl: references.url === location.href,
      sameHistoryLength: references.historyLength === history.length,
      sameNavigationEntries: references.navigationEntries === performance.getEntriesByType('navigation').length,
      sameTimeOrigin: references.timeOrigin === performance.timeOrigin,
      lifecycle: { ...window.__forgeSwitchLifecycle },
      downstream: window.__forgeDownstreamBackgroundKeys,
      scene: String(runtime.currentScene),
      refreshCount: runtime.refreshCount,
      renderCount: runtime.renderCount,
      overlayGeneration: runtime.overlayGeneration,
      backgroundReady: document.documentElement.dataset.forgeBackgroundReady === 'true',
      preloadInFlight: runtime.preloadRequests.size,
      layers
    };
  });
  assert.equal(waiting.sameDocument, true);
  assert.equal(waiting.sameRuntime, true);
  assert.equal(waiting.sameStyle, true);
  assert.equal(waiting.sameOverlay, true);
  assert.equal(waiting.sameMarks, true);
  assert.equal(waiting.sameStyleText, true);
  assert.equal(waiting.sameUrl, true);
  assert.equal(waiting.sameHistoryLength, true);
  assert.equal(waiting.sameNavigationEntries, true);
  assert.equal(waiting.sameTimeOrigin, true);
  assert.deepEqual(waiting.lifecycle, { beforeunload: 0, pagehide: 0, unload: 0, load: 0, pageshow: 0 });
  assert.equal(waiting.downstream, 0);
  assert.equal(waiting.scene, baseline.scene);
  assert.equal(waiting.refreshCount, baseline.refreshCount);
  assert.equal(waiting.renderCount, baseline.renderCount);
  assert.equal(waiting.overlayGeneration, baseline.overlayGeneration);
  assert.equal(waiting.backgroundReady, true);
  assert.equal(waiting.preloadInFlight, 1);
  assert.equal(waiting.layers.filter(layer => layer.active).length, 1);
  assert.equal(waiting.layers.filter(layer => layer.decoded && layer.hasSource).length, 1);
  const waitingIncoming = waiting.layers.find(layer => !layer.active && layer.hasSource);
  assert.ok(waitingIncoming);
  assert.equal(waitingIncoming.opacity, 0);
  assert.equal(waitingIncoming.decoded, false);
  assert.equal(waitingIncoming.imageBackground, 'rgba(0, 0, 0, 0)');

  const armedBeforePaint = await page.evaluate(async () => {
    window.__forgeDelayedDecodes[0].resolve();
    for (let index = 0; index < 6; index += 1) await Promise.resolve();
    const runtime = window.__wukongCodexThemeRuntimeV13;
    const incoming = document.querySelector('[data-forge-background-layer][data-forge-active="true"]');
    return {
      transitionInFlight: runtime.transitionInFlight,
      firstFrameQueued: Boolean(runtime.transitionFrameA),
      secondFrameQueued: Boolean(runtime.transitionFrameB),
      incomingOpacity: Number.parseFloat(getComputedStyle(incoming).opacity)
    };
  });
  assert.deepEqual(armedBeforePaint, {
    transitionInFlight: true,
    firstFrameQueued: true,
    secondFrameQueued: false,
    incomingOpacity: 0
  }, 'a decoded incoming layer must remain hidden until the first painted frame');
  await page.waitForFunction(previous => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return String(runtime.currentScene) !== previous && runtime.transitionInFlight;
  }, baseline.scene);
  await page.waitForFunction(() => window.__wukongCodexThemeRuntimeV13?.transitionArmed === true);
  await page.waitForTimeout(60);
  const transitioning = await page.evaluate(() => {
    const references = window.__forgeSwitchReferences;
    const runtime = window.__wukongCodexThemeRuntimeV13;
    const layers = [...document.querySelectorAll('[data-forge-background-layer]')].map(layer => ({
      active: layer.dataset.forgeActive === 'true',
      opacity: Number.parseFloat(getComputedStyle(layer).opacity),
      decoded: layer.querySelector('[data-forge-background-image]').dataset.forgeDecoded === 'true',
      hasSource: Boolean(layer.querySelector('[data-forge-background-image]').getAttribute('src')),
      imageBackground: getComputedStyle(layer.querySelector('[data-forge-background-image]')).backgroundColor
    }));
    return {
      sameDocument: references.document === document,
      sameRuntime: references.runtime === runtime,
      sameStyle: references.style === document.getElementById('wukong-codex-theme-style'),
      sameOverlay: references.overlay === document.getElementById('wukong-codex-theme-background'),
      sameStyleText: references.styleText === references.style.textContent,
      lifecycle: { ...window.__forgeSwitchLifecycle },
      refreshCount: runtime.refreshCount,
      renderCount: runtime.renderCount,
      overlayGeneration: runtime.overlayGeneration,
      preloadInFlight: runtime.preloadRequests.size,
      layers
    };
  });
  assert.equal(transitioning.sameDocument, true);
  assert.equal(transitioning.sameRuntime, true);
  assert.equal(transitioning.sameStyle, true);
  assert.equal(transitioning.sameOverlay, true);
  assert.equal(transitioning.sameStyleText, true);
  assert.deepEqual(transitioning.lifecycle, { beforeunload: 0, pagehide: 0, unload: 0, load: 0, pageshow: 0 });
  assert.equal(transitioning.refreshCount, baseline.refreshCount);
  assert.equal(transitioning.renderCount, baseline.renderCount + 1);
  assert.equal(transitioning.overlayGeneration, baseline.overlayGeneration);
  assert.equal(transitioning.preloadInFlight, 0);
  assert.equal(transitioning.layers.filter(layer => layer.decoded && layer.hasSource).length, 2);
  assert.ok(transitioning.layers.every(layer => layer.imageBackground === 'rgba(0, 0, 0, 0)'));
  const incoming = transitioning.layers.find(layer => layer.active);
  const outgoing = transitioning.layers.find(layer => !layer.active);
  assert.ok(incoming.opacity > .03 && incoming.opacity < .97, `invalid incoming opacity ${incoming.opacity}`);
  assert.equal(outgoing.opacity, 1);

  const changed = await waitForSceneChange(page, baseline.scene, 'battle');
  assert.notEqual(changed.scene, baseline.scene);
  await page.waitForTimeout(800);
  const settled = await page.evaluate(() => {
    const references = window.__forgeSwitchReferences;
    const runtime = window.__wukongCodexThemeRuntimeV13;
    const inactive = document.querySelector('[data-forge-background-layer][data-forge-active="false"]');
    const inactiveImage = inactive.querySelector('[data-forge-background-image]');
    return {
      sameDocument: references.document === document,
      sameRuntime: references.runtime === runtime,
      sameStyle: references.style === document.getElementById('wukong-codex-theme-style'),
      sameOverlay: references.overlay === document.getElementById('wukong-codex-theme-background'),
      sameMarks: references.marks.length === document.querySelectorAll('[data-forge-mark]').length &&
        references.marks.every((mark, index) => mark === document.querySelectorAll('[data-forge-mark]')[index]),
      sameStyleText: references.styleText === references.style.textContent,
      sameUrl: references.url === location.href,
      sameHistoryLength: references.historyLength === history.length,
      sameNavigationEntries: references.navigationEntries === performance.getEntriesByType('navigation').length,
      sameTimeOrigin: references.timeOrigin === performance.timeOrigin,
      lifecycle: { ...window.__forgeSwitchLifecycle },
      refreshCount: runtime.refreshCount,
      renderCount: runtime.renderCount,
      overlayGeneration: runtime.overlayGeneration,
      transitionInFlight: runtime.transitionInFlight,
      preloadInFlight: runtime.preloadRequests.size,
      loadedLayers: [...document.querySelectorAll('[data-forge-background-image]')].filter(image => (
        image.dataset.forgeBackgroundSource &&
        image.dataset.forgeDecoded === 'true' &&
        image.getAttribute('src')
      )).length,
      inactiveHasSource: Boolean(inactiveImage.getAttribute('src')),
      inactiveTrackedSource: inactiveImage.dataset.forgeBackgroundSource || ''
    };
  });
  assert.equal(settled.sameDocument, true);
  assert.equal(settled.sameRuntime, true);
  assert.equal(settled.sameStyle, true);
  assert.equal(settled.sameOverlay, true);
  assert.equal(settled.sameMarks, true);
  assert.equal(settled.sameStyleText, true);
  assert.equal(settled.sameUrl, true);
  assert.equal(settled.sameHistoryLength, true);
  assert.equal(settled.sameNavigationEntries, true);
  assert.equal(settled.sameTimeOrigin, true);
  assert.deepEqual(settled.lifecycle, { beforeunload: 0, pagehide: 0, unload: 0, load: 0, pageshow: 0 });
  assert.equal(settled.refreshCount, baseline.refreshCount);
  assert.equal(settled.renderCount, baseline.renderCount + 1);
  assert.equal(settled.overlayGeneration, baseline.overlayGeneration);
  assert.equal(settled.transitionInFlight, false);
  assert.equal(settled.preloadInFlight, 0);
  assert.equal(settled.loadedLayers, 1);
  assert.equal(settled.inactiveHasSource, false);
  assert.equal(settled.inactiveTrackedSource, '');
  await page.evaluate(RESTORE_EXPRESSION);
});

test('V52.0 coalesces rapid manual intent and always reuses a settled layer from zero opacity', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.route('http://wukong-stable-transition.test/**', route => route.fulfill({
    body: runtimeFixtureHtml,
    contentType: 'text/html; charset=utf-8'
  }));
  await page.goto('http://wukong-stable-transition.test/');
  await page.evaluate(expression);
  await waitForRuntime(page, 'scene', 0);
  const baseline = await currentBackground(page);

  await page.keyboard.press('Control+Alt+F');
  await page.waitForFunction(previous => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return runtime.transitionInFlight && String(runtime.currentScene) !== previous;
  }, baseline.scene);
  await page.evaluate(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    runtime.nextBackground('battle');
    runtime.previousBackground('battle');
  });
  await page.waitForFunction(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return !runtime.transitionInFlight && runtime.preloadRequests.size === 0;
  });
  await page.waitForTimeout(700);

  const coalesced = await page.evaluate(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    const inactive = document.querySelector('[data-forge-background-layer][data-forge-active="false"]');
    return {
      scene: String(runtime.currentScene),
      renderCount: runtime.renderCount,
      pending: runtime.pendingSceneStyle,
      inactiveOpacity: Number.parseFloat(getComputedStyle(inactive).opacity),
      inactiveTransition: getComputedStyle(inactive).transitionDuration,
      loaded: [...document.querySelectorAll('[data-forge-background-image]')].filter(image => (
        image.dataset.forgeDecoded === 'true' && image.getAttribute('src')
      )).length
    };
  });
  assert.notEqual(coalesced.scene, baseline.scene);
  assert.equal(coalesced.renderCount, baseline.renderCount + 1);
  assert.equal(coalesced.pending, null);
  assert.equal(coalesced.inactiveOpacity, 0);
  assert.equal(coalesced.inactiveTransition, '0s');
  assert.equal(coalesced.loaded, 1);

  await page.keyboard.press('Control+Alt+F');
  await page.waitForFunction(previous => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return runtime.transitionInFlight && String(runtime.currentScene) !== previous;
  }, coalesced.scene);
  await page.waitForTimeout(140);
  const reused = await page.evaluate(() => {
    const layers = [...document.querySelectorAll('[data-forge-background-layer]')];
    const incoming = layers.find(layer => layer.dataset.forgeActive === 'true');
    const outgoing = layers.find(layer => layer.dataset.forgeActive === 'false');
    return {
      incoming: Number.parseFloat(getComputedStyle(incoming).opacity),
      outgoing: Number.parseFloat(getComputedStyle(outgoing).opacity)
    };
  });
  assert.ok(reused.incoming > .02 && reused.incoming < .98, `invalid reused opacity ${reused.incoming}`);
  assert.equal(reused.outgoing, 1);
  await page.waitForFunction(() => !window.__wukongCodexThemeRuntimeV13.transitionInFlight);
  assert.equal((await page.evaluate(THEME_STATE_EXPRESSION)).backgroundLoadedLayerCount, 1);
  await page.evaluate(RESTORE_EXPRESSION);
});

test('V52.0 cancels a stale decode when manual intent returns to the visible scene', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.route('http://wukong-cancel-stale-decode.test/**', route => route.fulfill({
    body: runtimeFixtureHtml,
    contentType: 'text/html; charset=utf-8'
  }));
  await page.goto('http://wukong-cancel-stale-decode.test/');
  await page.evaluate(expression);
  await waitForRuntime(page, 'scene', 0);
  const baseline = await currentBackground(page);
  await page.evaluate(() => {
    window.__forgeIntentDecodes = [];
    HTMLImageElement.prototype.decode = function () {
      return new Promise(resolve => window.__forgeIntentDecodes.push({ image: this, resolve }));
    };
  });

  assert.equal(await page.evaluate(() => (
    window.__wukongCodexThemeRuntimeV13.nextBackground('battle')
  )), true);
  await page.waitForFunction(() => window.__forgeIntentDecodes.length === 1);
  assert.equal(await page.evaluate(() => (
    window.__wukongCodexThemeRuntimeV13.previousBackground('battle')
  )), true);
  await page.waitForFunction(() => window.__wukongCodexThemeRuntimeV13.preloadRequests.size === 0);
  await page.evaluate(() => window.__forgeIntentDecodes[0].resolve());
  await page.waitForTimeout(120);

  const settled = await page.evaluate(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    const inactive = document.querySelector('[data-forge-background-layer][data-forge-active="false"]');
    const image = inactive.querySelector('[data-forge-background-image]');
    return {
      scene: String(runtime.currentScene),
      renderCount: runtime.renderCount,
      requested: runtime.requestedScene,
      pending: runtime.pendingSceneStyle,
      inactiveSource: image.getAttribute('src'),
      inactiveDecoded: image.dataset.forgeDecoded === 'true'
    };
  });
  assert.deepEqual(settled, {
    scene: baseline.scene,
    renderCount: baseline.renderCount,
    requested: null,
    pending: null,
    inactiveSource: null,
    inactiveDecoded: false
  });
  await page.evaluate(RESTORE_EXPRESSION);
});

test('V52.0 keeps the visible scene when image decode rejects', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.route('http://wukong-rejected-decode.test/**', route => route.fulfill({
    body: runtimeFixtureHtml,
    contentType: 'text/html; charset=utf-8'
  }));
  await page.goto('http://wukong-rejected-decode.test/');
  await page.evaluate(expression);
  await waitForRuntime(page, 'scene', 0);
  const baseline = await currentBackground(page);
  await page.evaluate(() => {
    HTMLImageElement.prototype.decode = () => Promise.reject(new Error('synthetic decode failure'));
  });
  await page.keyboard.press('Control+Alt+F');
  await page.waitForFunction(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    return runtime.preloadRequests.size === 0 && runtime.requestedScene === null;
  });
  await page.waitForTimeout(100);
  const settled = await page.evaluate(() => {
    const runtime = window.__wukongCodexThemeRuntimeV13;
    const inactive = document.querySelector('[data-forge-background-layer][data-forge-active="false"]');
    const image = inactive.querySelector('[data-forge-background-image]');
    return {
      scene: String(runtime.currentScene),
      renderCount: runtime.renderCount,
      transitioning: runtime.transitionInFlight,
      inactiveSource: image.getAttribute('src')
    };
  });
  assert.deepEqual(settled, {
    scene: baseline.scene,
    renderCount: baseline.renderCount,
    transitioning: false,
    inactiveSource: null
  });
  await page.evaluate(RESTORE_EXPRESSION);
});

test('V13 bounds pending background decoding to one request and cancels it on replacement and restore', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.route('http://wukong-loader.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong-loader.test/');
  await page.evaluate(() => {
    window.__forgeDecodeControls = [];
    HTMLImageElement.prototype.decode = function () {
      return new Promise(resolve => window.__forgeDecodeControls.push({ image: this, resolve }));
    };
  });
  const initialApply = page.evaluate(expression);
  await page.waitForFunction(() => window.__forgeDecodeControls?.length === 1);
  await page.evaluate(() => window.__forgeDecodeControls[0].resolve());
  await initialApply;
  assert.equal((await page.evaluate(THEME_STATE_EXPRESSION)).preloadInFlight, 0);

  await enterThreadState(page);
  await waitForRuntime(page, 'surface', 'thread');
  await page.waitForFunction(() => (
    window.__wukongCodexThemeRuntimeV13.preloadRequests.size === 1
  ));
  assert.equal((await page.evaluate(THEME_STATE_EXPRESSION)).preloadInFlight, 1);
  assert.equal(await page.evaluate(() => window.__forgeDecodeControls.length), 2);

  await installLanding(page);
  await waitForRuntime(page, 'surface', 'landing');
  await page.waitForFunction(() => (
    window.__wukongCodexThemeRuntimeV13.preloadRequests.size === 0
  ));
  assert.equal((await page.evaluate(THEME_STATE_EXPRESSION)).preloadInFlight, 0);
  assert.equal(await page.evaluate(() => window.__forgeDecodeControls.length), 2);
  assert.equal(await page.evaluate(() => Boolean(window.__forgeDecodeControls[1].image.getAttribute('src'))), false);

  await enterThreadState(page);
  await page.waitForFunction(() => (
    window.__wukongCodexThemeRuntimeV13.preloadRequests.size === 1
  ));
  assert.equal(await page.evaluate(() => window.__forgeDecodeControls.length), 3);

  await page.keyboard.press('Control+Alt+C');
  await page.waitForFunction(() => (
    window.__wukongCodexThemeRuntimeV13.preloadRequests.size === 0
  ));
  assert.equal(await page.evaluate(() => Boolean(window.__forgeDecodeControls[2].image.getAttribute('src'))), false);

  await page.keyboard.press('Control+Alt+C');
  await page.waitForFunction(() => (
    window.__wukongCodexThemeRuntimeV13.preloadRequests.size === 1
  ));
  assert.equal((await page.evaluate(THEME_STATE_EXPRESSION)).preloadInFlight, 1);
  assert.equal(await page.evaluate(() => window.__forgeDecodeControls.length), 4);

  await page.evaluate(() => {
    window.__retiredForgeRuntime = window.__wukongCodexThemeRuntimeV13;
  });
  await page.evaluate(RESTORE_EXPRESSION);
  assert.deepEqual(
    await page.evaluate(() => ({
      pending: window.__retiredForgeRuntime.preloadRequests.size,
      images: window.__forgeDecodeControls.map(control => ({
        hasSource: Boolean(control.image.getAttribute('src')),
        onload: control.image.onload,
        onerror: control.image.onerror
      }))
    })),
    {
      pending: 0,
      images: [
        { hasSource: false, onload: null, onerror: null },
        { hasSource: false, onload: null, onerror: null },
        { hasSource: false, onload: null, onerror: null },
        { hasSource: false, onload: null, onerror: null }
      ]
    }
  );
});

test('V51.7 keeps its background inert in forced-colors mode and accepts generated per-scene veils', async () => {
  assert.doesNotMatch(styleSheet, /html:root\.forge-ink-mountain\[data-forge-scene="0"\]/);
  const page = await browser.newPage({ viewport: { width: 1024, height: 700 } });
  await page.setContent(runtimeFixtureHtml);
  await page.evaluate(expression);
  const veil = await page.locator('html').evaluate(element => (
    getComputedStyle(element).getPropertyValue('--forge-scene-veil')
  ));
  assert.match(veil, /rgba\(12,14,13,(?:0)?\.3\)/);
  await page.emulateMedia({ forcedColors: 'active' });
  assert.equal(
    await page.locator('#wukong-codex-theme-background').evaluate(element => getComputedStyle(element).display),
    'none'
  );
});


test('settings theme switch and return retain the visible background layer', async () => {
  const page=await browser.newPage();
  await page.route('http://settings-continuity.test/**',r=>r.fulfill({body:runtimeFixtureHtml,contentType:'text/html'}));
  await page.goto('http://settings-continuity.test/');
  await page.evaluate(orderedExpression);
  await page.keyboard.press('Control+Alt+C');
  await waitForRuntime(page,'scene',Number(sequenceFor('scenery')[0]));
  await page.waitForTimeout(600);
  const before=await currentBackground(page);
  await page.evaluate(()=>{
    window.proofLayer=document.querySelector('[data-forge-background-layer][data-forge-active="true"]');
    // Routed settings use the semantic panel shared with the settings window.
    // An inner group/settings can also be an unrelated scheduling form.
    const settings=document.createElement('div');settings.id='settings-proof';settings.setAttribute('data-settings-panel','');settings.style.cssText='width:400px;height:400px';document.body.append(settings);
    history.pushState({},'','/settings');
  });
  await page.waitForTimeout(650);
  assert.equal(await page.evaluate(()=>window.__wukongCodexThemeRuntimeV13.settingsPageActive),true);
  await page.evaluate(()=>document.documentElement.dataset.theme='light');
  await page.waitForTimeout(100);
  await page.evaluate(()=>{document.getElementById('settings-proof').remove();history.pushState({},'','/');});
  await page.waitForTimeout(650);
  const after=await currentBackground(page);
  assert.equal(after.scene,before.scene);
  assert.equal(after.renderCount,before.renderCount);
  assert.equal(await page.evaluate(()=>window.proofLayer===document.querySelector('[data-forge-background-layer][data-forge-active="true"]')),true);
  await page.close();
});


test('health probe tolerates an unmarked composer remount without replacing the background', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.route('http://wukong-composer-remount.test/**', route => route.fulfill({ body: runtimeFixtureHtml, contentType: 'text/html; charset=utf-8' }));
  await page.goto('http://wukong-composer-remount.test/');
  await page.evaluate(expression);
  const result = await page.evaluate(probe => {
    const overlay = document.getElementById('wukong-codex-theme-background');
    const runtime = window.__wukongCodexThemeRuntimeV13;
    const container = document.createElement('div');
    container.dataset.threadFindComposer = 'true';
    container.innerHTML = '<div class="composer-surface-chrome" style="width:400px;height:80px"><div class="ProseMirror" role="textbox">test</div></div>';
    document.body.append(container);
    const healthy = (0, eval)(probe);
    return { healthy, sameRuntime: runtime === window.__wukongCodexThemeRuntimeV13, sameOverlay: overlay === document.getElementById('wukong-codex-theme-background') };
  }, ACTIVE_PROBE_EXPRESSION);
  assert.deepEqual(result, { healthy: true, sameRuntime: true, sameOverlay: true });
  await page.evaluate(RESTORE_EXPRESSION);
  await page.close();
});
