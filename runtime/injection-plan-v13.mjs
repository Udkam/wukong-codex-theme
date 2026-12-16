import { NATIVE_UI_SELECTORS, createNativeUiAdapter } from './native-ui-contract.mjs';
import { createPluginSuggestionTheme } from './plugin-suggestion-theme.mjs';

/* Scene lifecycle and theme decoration are independent of native paint mapping. */
export const MARK_CLASSES = [
  'forge-topbar',
  'forge-topbar-menu-item',
  'forge-sidebar',
  'forge-sidebar-action',
  'forge-sidebar-action-active',
  'forge-new-task',
  'forge-project-active',
  'forge-workspace',
  'forge-taskbar',
  'forge-landing-hero',
  'forge-landing-kicker',
  'forge-landing-icon',
  'forge-landing-title',
  'forge-landing-subtitle',
  'forge-composer',
  'forge-composer-frame',
  'forge-composer-input-shell',
  'forge-composer-footer',
  'forge-composer-context',
  'forge-composer-context-above',
  'forge-composer-context-below',
  'forge-composer-panel-stack',
  'forge-composer-panel',
  'forge-composer-queue-item',
  'forge-composer-thread-fade',
  'forge-composer-progress-fade',
  'forge-composer-progress-pill',
  'forge-progress-status-icon',
  'forge-diff-added',
  'forge-diff-removed',
  'forge-plan-pill',
  'forge-diff-summary',
  'forge-composer-submit',
  'forge-composer-button',
  'forge-input',
  'forge-sidebar-shell',
  'forge-sidebar-level1',
  'forge-sidebar-level2',
  'forge-sidebar-selected',
  'forge-turn',
  'forge-user-message',
  'forge-assistant-message',
  'forge-assistant-turn',
  'forge-code-block',
  'forge-right-panel',
  'forge-right-card',
  'forge-right-title',
  'forge-right-title-surface',
  'forge-right-section',
  'forge-right-section-title',
  'forge-right-row',
  'forge-menu',
  'forge-menu-item',
  'forge-overlay-trailing-icon',
  'forge-composer-add-menu',
  'forge-review-card',
  'forge-paper-containing-block',
  'forge-overlay-separator',
  'forge-dialog',
  'forge-image-viewer',
  'forge-image-viewer-backdrop',
  'forge-history-rail',
  'forge-history-row',
  'forge-history-marker',
  'forge-history-preview',
  'forge-page-surface',
  'forge-page-content',
  'forge-page-card',
  'forge-page-search',
  'forge-page-search-band',
  'forge-settings-page',
  'forge-scheduled-page',
  'forge-button'
];

const RUNTIME_KEY = '__wukongCodexThemeRuntimeV13';
export const RUNTIME_REVISION = 'v140-dots-reply-panel';
const RETIRED_RUNTIME_KEYS = [
  '__wukongCodexForgeRuntimeV13',
  '__wukongCodexForgeRuntimeV4',
  '__wukongCodexForgeRuntimeV5',
  '__wukongCodexForgeRuntimeV6',
  '__wukongCodexForgeRuntimeV7',
  '__wukongCodexForgeRuntimeV8',
  '__wukongCodexForgeRuntimeV9',
  '__wukongCodexForgeRuntimeV10',
  '__wukongCodexForgeRuntimeV11',
  '__wukongCodexForgeRuntimeV12'
];

// Mask only the native transcript sibling. The default footer is inside the
// scrollport, so masking that scrollport would also mask its input and controls.
export function createTranscriptOcclusion({ document, getComputedStyle,
  requestAnimationFrame, cancelAnimationFrame }) {
  const disposeEvent = 'wukong-codex-transcript-dispose';
  document.dispatchEvent(new Event(disposeEvent));
  const marker = 'data-forge-transcript-occlusion';
  const properties = ['--forge-transcript-mask', '--forge-transcript-mask-size', '--forge-transcript-mask-y'];
  const bindings = new Map();
  let disposed = false;
  const removePaint = binding => {
    binding.enabled = false;
    binding.wrapper.removeAttribute(marker);
    properties.forEach(property => binding.wrapper.style.removeProperty(property));
  };
  const clear = binding => {
    binding.scroller.removeEventListener('scroll', binding.onScroll);
    if (binding.frame) cancelAnimationFrame(binding.frame);
    removePaint(binding);
  };
  const setProperty = (element, property, value) => {
    if (element.style.getPropertyValue(property) !== value) element.style.setProperty(property, value);
  };
  const number = value => Math.round(value * 100) / 100;
  const paint = binding => {
    if (!binding.enabled) return;
    setProperty(binding.wrapper, properties[2], `${number(binding.base + binding.scroller.scrollTop)}px`);
    if (!binding.wrapper.hasAttribute(marker)) binding.wrapper.setAttribute(marker, 'true');
  };
  const roundedPath = (rect, style, origin) => {
    const left = number(rect.left - origin.left), right = number(rect.right - origin.left);
    const top = number(rect.top - origin.top), bottom = number(rect.bottom - origin.top);
    const radius = value => {
      const parts = value.split(/\s+/);
      const px = (part, size) => Math.max(0,
        parseFloat(part) * (part.includes('%') ? size / 100 : 1) || 0);
      return [px(parts[0], rect.width), px(parts[1] || parts[0], rect.height)];
    };
    const radii = [style.borderTopLeftRadius, style.borderTopRightRadius,
      style.borderBottomRightRadius, style.borderBottomLeftRadius].map(radius);
    const [a, b, c, d] = radii;
    // CSS scales all eight radii together when adjacent corners overlap.
    const scale = Math.min(1, rect.width / (a[0] + b[0] || 1),
      rect.width / (d[0] + c[0] || 1), rect.height / (a[1] + d[1] || 1),
      rect.height / (b[1] + c[1] || 1));
    const [tl, tr, br, bl] = radii.map(pair => pair.map(value => number(value * scale)));
    return `M${left + tl[0]} ${top}H${right - tr[0]}A${tr[0]} ${tr[1]} 0 0 1 ${right} ${top + tr[1]}` +
      `V${bottom - br[1]}A${br[0]} ${br[1]} 0 0 1 ${right - br[0]} ${bottom}` +
      `H${left + bl[0]}A${bl[0]} ${bl[1]} 0 0 1 ${left} ${bottom - bl[1]}` +
      `V${top + tl[1]}A${tl[0]} ${tl[1]} 0 0 1 ${left + tl[0]} ${top}Z`;
  };
  const measure = binding => {
    const viewport = binding.scroller.getBoundingClientRect();
    const content = binding.wrapper.getBoundingClientRect();
    const footer = binding.footer.getBoundingClientRect();
    if (viewport.width <= 0 || viewport.height <= 0 || footer.height <= 0 ||
        getComputedStyle(binding.footer).visibility === 'hidden') {
      removePaint(binding);
      return;
    }
    // Native paint boxes, not the full-width footer, define the cutout. Black
    // paths in a luminance mask form a union even when surfaces overlap.
    const surfaceClass = '[class^="ComposerSurface-"], [class*=" ComposerSurface-"]';
    const surfaces = [...new Set([...binding.layout.querySelectorAll(
      '.composer-surface-chrome, [data-composer-surface-variant], [data-composer-rail-item]')]
      .filter(node => !binding.wrapper.contains(node)).map(node => {
        if (node.matches('.composer-surface-chrome, [data-composer-rail-item]') ||
            node.matches(surfaceClass)) return node;
        // Home uses a layout-only Root and a rounded ComposerSurface Body,
        // directly or inside the native hosted transport. A nested composer
        // owns its own body and must never stand in for this frame.
        return [...node.querySelectorAll('[data-composer-body]')].find(body =>
          body.matches(surfaceClass) && body.closest('[data-composer-surface-variant]') === node);
      }).filter(Boolean))];
    const shapes = [], clips = new Map(), geometry = new Map();
    const origin = { left: content.left, top: viewport.top };
    const read = node => {
      if (!geometry.has(node)) geometry.set(node, {
        rect: node.getBoundingClientRect(), style: getComputedStyle(node)
      });
      return geometry.get(node);
    };
    for (const surface of surfaces) {
      const { rect, style } = read(surface);
      if (rect.width <= 0 || rect.height <= 0 || style.visibility === 'hidden') continue;
      let shape = `<path fill="black" d="${roundedPath(rect, style, origin)}"/>`;
      // Rail.Item is square in an attached rail. Its visible corners belong to
      // the overflow-clipping Rail ancestor, including the native portal target.
      for (let parent = surface.parentElement; parent && parent !== binding.layout; parent = parent.parentElement) {
        const { rect: outer, style: outerStyle } = read(parent);
        if (!['clip', 'hidden', 'auto', 'scroll'].some(value =>
          outerStyle.overflowX === value || outerStyle.overflowY === value)) continue;
        if (!clips.has(parent)) clips.set(parent, {
          id: `c${clips.size}`, path: roundedPath(outer, outerStyle, origin)
        });
        shape = `<g clip-path="url(#${clips.get(parent).id})">${shape}</g>`;
      }
      shapes.push(shape);
    }
    if (!shapes.length) { removePaint(binding); return; }
    binding.targets = [binding.scroller, binding.footer, binding.footer.parentElement, ...surfaces, ...clips.keys()];
    binding.base = viewport.top - content.top - binding.scroller.scrollTop;
    const width = number(content.width), height = number(viewport.height);
    const definitions = [...clips.values()].map(clip =>
      `<clipPath id="${clip.id}"><path d="${clip.path}"/></clipPath>`).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
      `<defs>${definitions}</defs><path fill="white" d="M0 0H${width}V${height}H0Z"/>${shapes.join('')}</svg>`;
    setProperty(binding.wrapper, properties[0], `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
    setProperty(binding.wrapper, properties[1], `${width}px ${height}px`);
    binding.enabled = true;
    paint(binding);
  };
  const refresh = () => {
    if (disposed) return;
    const active = new Set();
    for (const scroller of document.querySelectorAll('.thread-scroll-container')) {
      const wrapper = [...scroller.children].find(child => [...child.children]
        .some(node => node.hasAttribute('data-thread-user-message-navigation-content')));
      const layout = scroller.parentElement;
      if (!wrapper || !layout) continue;
      const footer = [...layout.querySelectorAll('[data-thread-scroll-footer="true"]')]
        .find(node => !wrapper.contains(node) &&
          (!node.closest('.thread-scroll-container') || node.closest('.thread-scroll-container') === scroller) &&
          node.getBoundingClientRect().height > 0);
      if (!footer) continue;
      active.add(scroller);
      let binding = bindings.get(scroller);
      if (binding && (binding.wrapper !== wrapper || binding.footer !== footer)) {
        clear(binding);
        bindings.delete(scroller);
        binding = null;
      }
      if (!binding) {
        binding = { scroller, wrapper, layout, footer, base: 0, frame: 0, targets: [] };
        binding.onScroll = () => {
          if (binding.frame || disposed) return;
          binding.frame = requestAnimationFrame(() => {
            binding.frame = 0;
            if (!disposed) paint(binding);
          });
        };
        scroller.addEventListener('scroll', binding.onScroll, { passive: true });
        bindings.set(scroller, binding);
      }
      measure(binding);
    }
    for (const [scroller, binding] of bindings) {
      if (!active.has(scroller)) { clear(binding); bindings.delete(scroller); }
    }
  };
  const dispose = () => {
    disposed = true;
    document.removeEventListener(disposeEvent, dispose);
    for (const binding of bindings.values()) clear(binding);
    bindings.clear();
  };
  document.addEventListener(disposeEvent, dispose);
  return {
    refresh,
    resizeTargets: () => [...new Set([...bindings.values()].flatMap(binding => binding.targets).filter(Boolean))],
    handleResize: entries => {
      if (disposed) return;
      const targets = new Set(entries.map(entry => entry.target));
      for (const binding of bindings.values()) {
        if (binding.targets.some(target => targets.has(target))) measure(binding);
      }
    },
    dispose
  };
}

function applyRuntime(payload, createAdapter, createPluginTheme, createOcclusion) {
  const root = document.documentElement;
  const runtimeKey = payload.runtimeKey;
  const markClasses = payload.markClasses;
  const selectors = payload.nativeSelectors;
  const nativeUi = createAdapter(document, selectors);
  const detectNativeTheme = () => {
    if (root.classList.contains('electron-light')) return 'light';
    if (root.classList.contains('electron-dark')) return 'dark';
    const explicitTheme = [
      root.dataset.theme,
      root.dataset.colorTheme,
      root.dataset.colorScheme,
      root.getAttribute('data-mode')
    ].find(value => value === 'light' || value === 'dark');
    if (explicitTheme) return explicitTheme;
    const declaredScheme = getComputedStyle(root).colorScheme
      .split(/\s+/)
      .find(value => value === 'light' || value === 'dark');
    if (declaredScheme) return declaredScheme;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  };
  const nativePaletteProperties = [
    ['--forge-native-token-foreground', '--color-token-foreground'],
    ['--forge-native-text-primary', '--color-token-text-primary'],
    ['--forge-native-text-secondary', '--color-token-text-secondary'],
    ['--forge-native-text-tertiary', '--color-token-text-tertiary'],
    ['--forge-native-description', '--color-token-description-foreground']
  ];
  const clearRetiredPalette = () => {
    root.style.removeProperty('--forge-native-foreground');
    root.style.removeProperty('--forge-native-sidebar-foreground');
    for (const [property] of nativePaletteProperties) {
      root.style.removeProperty(property);
      root.style.removeProperty(property.replace('--forge-native-', '--forge-native-sidebar-'));
    }
  };

  for (const retiredKey of payload.retiredRuntimeKeys) {
    const retired = window[retiredKey];
    retired?.observer?.disconnect();
    retired?.resizeObserver?.disconnect();
    retired?.dispose?.();
    if (retired?.timer) clearTimeout(retired.timer);
    delete window[retiredKey];
  }
  const previous = window[runtimeKey];
  const previousLandingQuoteVisible = previous?.landingQuoteVisible !== false;
  try {
    localStorage.removeItem('wukong-codex-theme-journal-tone-v1'); // gitleaks:allow -- retired public localStorage key
  } catch {
    // Sandboxed fixture pages may disable localStorage.
  }
  const initialNativeTheme = detectNativeTheme();
  const previousBackgroundLock = previous?.backgroundLocked === true &&
    (previous.lockedMode === 'battle' || previous.lockedMode === 'scenery') &&
    Number.isInteger(previous.lockedScene) &&
    previous.lockedScene >= 0
      ? { mode: previous.lockedMode, scene: previous.lockedScene }
      : null;
  previous?.observer?.disconnect();
  previous?.nativeThemeObserver?.disconnect();
  previous?.resizeObserver?.disconnect();
  previous?.dispose?.();
  clearRetiredPalette();
  if (previous?.timer) clearTimeout(previous.timer);
  // One migration pass; never scan conversation text or apply foreground repairs.
  document.querySelectorAll('[class*="forge-contrast-"]').forEach(element => {
    element.classList.remove('forge-contrast-status', 'forge-contrast-event', 'forge-contrast-reasoning');
  });

  document.getElementById('wukong-forge-pet-overlay')?.remove();
  document.getElementById('wukong-forge-motif-overlay')?.remove();
  document.getElementById('wukong-forge-style')?.remove();
  document.getElementById('wukong-forge-background')?.remove();
  document.getElementById('wukong-codex-theme-background')?.remove();
  delete root.dataset.forgeBackgroundReady;
  root.dataset.forgeNativeTheme = initialNativeTheme;
  // V75 keeps the original dual-scene runtime but replaces the opaque scroll
  // carrier with one translucent, scene-reactive glass material.  The value is
  // intentionally explicit so a live state read can distinguish it from the
  // historical frosted-paper comparison branch.
  root.dataset.forgePaperMaterial = 'liquid-glass';

  let style = document.getElementById('wukong-codex-theme-style');
  if (!style) {
    style = document.createElement('style');
    style.id = 'wukong-codex-theme-style';
    style.dataset.forgeOwned = 'style';
    document.head.append(style);
  }
  style.textContent = `${payload.styleSheet}\n${payload.variables}`;
  // Scene variables remain available while the material sheet is paused. They
  // use only forge-owned custom properties, so native appearance stays native.
  let sceneVariables = document.getElementById('wukong-codex-theme-scene-variables');
  if (!sceneVariables) {
    sceneVariables = document.createElement('style');
    sceneVariables.id = 'wukong-codex-theme-scene-variables';
    sceneVariables.dataset.forgeOwned = 'scene-variables';
    document.head.append(sceneVariables);
  }
  sceneVariables.textContent = payload.variables;
  root.classList.add('forge-ink-mountain');

  const updateLandingAria = (element, value) => {
    if (!(element instanceof Element)) return;
    if (value === null) {
      if (!element.hasAttribute('aria-label')) return;
      state.selfManagedLandingAria.add(element);
      element.removeAttribute('aria-label');
      return;
    }
    if (element.getAttribute('aria-label') === value) return;
    state.selfManagedLandingAria.add(element);
    element.setAttribute('aria-label', value);
  };
  const restoreLandingCopy = element => {
    if (!(element instanceof Element)) return;
    if (Object.hasOwn(element.dataset, 'forgeOriginalAriaLabel')) {
      const original = element.dataset.forgeOriginalAriaLabel;
      updateLandingAria(element, original === '__forge_absent__' ? null : original);
      delete element.dataset.forgeOriginalAriaLabel;
    }
    delete element.dataset.forgeTitleCopy;
  };
  const landingQuoteCopy = '此去，欲破何局？';
  const applyLandingTitleCopy = element => {
    if (!(element instanceof Element)) return;
    if (!Object.hasOwn(element.dataset, 'forgeOriginalAriaLabel')) {
      element.dataset.forgeOriginalAriaLabel =
        element.hasAttribute('aria-label')
          ? element.getAttribute('aria-label')
          : '__forge_absent__';
    }
    element.dataset.forgeTitleCopy = landingQuoteCopy;
    if (state.landingQuoteVisible !== false) {
      updateLandingAria(element, landingQuoteCopy);
      return;
    }
    const original = element.dataset.forgeOriginalAriaLabel;
    updateLandingAria(element, original === '__forge_absent__' ? null : original);
  };
  let pendingMarkPlan = null;
  const managedMarkClasses = new Set(markClasses);
  const reconcileMarks = planned => {
    const existing = new Set(document.querySelectorAll('[data-forge-mark]'));
    for (const element of existing) {
      const desired = planned.get(element);
      if (!desired) {
        if (element.classList.contains('forge-image-viewer-backdrop')) {
          element.style.removeProperty('--forge-image-viewer-scene');
          element.style.removeProperty('--forge-image-viewer-scene-position');
        }
        restoreLandingCopy(element);
        const obsolete = [...element.classList].filter(name => managedMarkClasses.has(name));
        if (obsolete.length) element.classList.remove(...obsolete);
        delete element.dataset.forgeMark;
        continue;
      }
      const obsolete = [...element.classList].filter(name => managedMarkClasses.has(name) && !desired.has(name));
      if (obsolete.length) element.classList.remove(...obsolete);
    }
    for (const [element, desired] of planned) {
      const missing = [...desired].filter(name => !element.classList.contains(name));
      if (missing.length) element.classList.add(...missing);
      if (element.dataset.forgeMark !== '1') element.dataset.forgeMark = '1';
    }
  };
  const mark = (element, name) => {
    if (!(element instanceof Element)) return null;
    if (pendingMarkPlan) {
      const desired = pendingMarkPlan.get(element) || new Set();
      desired.add(name);
      pendingMarkPlan.set(element, desired);
      return element;
    }
    if (!element.classList.contains(name)) element.classList.add(name);
    if (element.dataset.forgeMark !== '1') element.dataset.forgeMark = '1';
    return element;
  };
  const textOf = element => (element?.textContent || '').replace(/\s+/g, ' ').trim();
  const { visible, layoutPresent, structurallyMounted } = nativeUi;
  const createBackgroundImage = () => {
    const image = document.createElement('img');
    image.dataset.forgeBackgroundImage = '';
    image.alt = '';
    image.draggable = false;
    image.decoding = 'async';
    return image;
  };
  const clearTransitionControls = () => {
    if (state.transitionTimer) clearTimeout(state.transitionTimer);
    state.transitionTimer = 0;
    if (state.transitionArmTimer) clearTimeout(state.transitionArmTimer);
    state.transitionArmTimer = 0;
    state.transitionArmed = false;
    if (state.transitionFrameA) window.cancelAnimationFrame(state.transitionFrameA);
    if (state.transitionFrameB) window.cancelAnimationFrame(state.transitionFrameB);
    state.transitionFrameA = 0;
    state.transitionFrameB = 0;
    if (state.transitionEndLayer && state.transitionEndHandler) {
      state.transitionEndLayer.removeEventListener('transitionend', state.transitionEndHandler);
    }
    state.transitionEndLayer = null;
    state.transitionEndHandler = null;
  };
  const ensureBackground = () => {
    // Full-view tabs use the complete native appearance. Keep decoded images
    // mounted but hidden, and pause only our managed stylesheet so returning to
    // the conversation restores the same theme without a reload or re-decode.
    const nativeFullView = nativeUi.fullViewActive();
    const presentation = nativeFullView ? 'native-full-view' : 'theme';
    const media = nativeFullView ? 'not all' : '';
    // Portal mounts can call this during the native pane transition. Rewriting
    // the same stylesheet media/root state needlessly invalidates its paint
    // immediately before pagePaint() reads layout.
    if (root.dataset.forgePresentation !== presentation) root.dataset.forgePresentation = presentation;
    if (style.media !== media) style.media = media;
    // The client's page paint node owns insets and corner geometry. Mount our
    // inert layer inside it instead of reconstructing that shape from pixels.
    const pageSurface = nativeUi.pagePaint();
    const host = pageSurface || document.body;
    const placement = pageSurface ? 'native-page' : 'viewport';
    if (root.dataset.forgeBackgroundPlacement !== placement) root.dataset.forgeBackgroundPlacement = placement;
    // Keep decoded layers across React shell replacement. A detached native
    // paint host must not force the same large wallpaper through decode again.
    let overlay = document.getElementById('wukong-codex-theme-background') || state.backgroundOverlay;
    if (overlay && overlay.querySelectorAll(':scope > [data-forge-background-layer]').length !== 2) {
      overlay.remove();
      overlay = null;
    }
    if (overlay) {
      if (overlay.hidden !== nativeFullView) overlay.hidden = nativeFullView;
      if (overlay.parentElement !== host) host.prepend(overlay);
      state.backgroundOverlay = overlay;
      const activeImage = overlay.querySelector('[data-forge-active="true"] [data-forge-background-image]');
      if (root.dataset.forgeBackgroundReady !== 'true' && overlay.dataset.forgeReady === 'true' && activeImage?.dataset.forgeDecoded === 'true' && activeImage.naturalWidth > 0) {
        root.dataset.forgeBackgroundReady = 'true';
      }
      return overlay;
    }
    delete root.dataset.forgeBackgroundReady;
    clearTransitionControls();
    state.transitionInFlight = false;
    state.pendingSceneStyle = null;
    state.sceneRequestToken += 1;
    state.requestedSceneKey = null;
    state.requestedScene = null;
    state.preloadRequests.forEach(request => request.cancel());
    state.preloadRequests.clear();
    state.activeLayer = 0;
    overlay = document.createElement('div');
    overlay.hidden = nativeFullView;
    overlay.id = 'wukong-codex-theme-background';
    overlay.dataset.forgeOwned = 'background';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.setAttribute('inert', '');
    overlay.inert = true;
    for (let index = 0; index < 2; index += 1) {
      const layer = document.createElement('div');
      layer.dataset.forgeBackgroundLayer = String(index);
      layer.dataset.forgeActive = 'false';
      const image = createBackgroundImage();
      const veil = document.createElement('i');
      veil.dataset.forgeBackgroundVeil = '';
      layer.append(image, veil);
      overlay.append(layer);
    }
    host.prepend(overlay);
    state.backgroundOverlay = overlay;
    state.overlayGeneration += 1;
    return overlay;
  };

  const sceneStateStorageKey = 'wukong-codex-theme-scene-cursors-v13'; // gitleaks:allow -- public localStorage key, not a credential
  const legacySceneStateStorageKey = 'wukong-forge-scene-cursors-v13'; // gitleaks:allow -- compatibility key, not a credential
  const orderedDeckStrategy = 'ordered-v1';
  const normalizeStoredScene = value => Number.isInteger(value) && value >= 0 ? value : null;
  const normalizeStoredDeck = value => ({
    strategy: value?.strategy === orderedDeckStrategy ? orderedDeckStrategy : null,
    order: Array.isArray(value?.order)
      ? value.order.map(normalizeStoredScene).filter(scene => scene !== null)
      : [],
    index: Number.isInteger(value?.index) && value.index >= 0 ? value.index : -1
  });
  const readSceneState = () => {
    let parsed = null;
    for (const storageName of ['localStorage', 'sessionStorage']) {
      try {
        const storage = window[storageName];
        const currentValue = storage?.getItem(sceneStateStorageKey);
        const legacyValue = currentValue ? null : storage?.getItem(legacySceneStateStorageKey);
        const value = currentValue || legacyValue;
        if (!value) continue;
        const candidate = JSON.parse(value);
        if (candidate && typeof candidate === 'object') {
          if (legacyValue) storage?.setItem(sceneStateStorageKey, value);
          storage?.removeItem(legacySceneStateStorageKey);
          parsed = candidate;
          break;
        }
      } catch {
        // Sandboxed fixture pages may disable either storage implementation.
      }
    }
    for (const storageName of ['localStorage', 'sessionStorage']) {
      try {
        window[storageName]?.removeItem(legacySceneStateStorageKey);
      } catch {
        // Legacy cleanup is best-effort when a storage implementation is disabled.
      }
    }
    parsed ||= {};
    return {
      followSurface: parsed.followSurface === true,
      decks: {
        battle: normalizeStoredDeck(parsed.backgroundDecks?.battle || parsed.decks?.battle),
        scenery: normalizeStoredDeck(parsed.backgroundDecks?.scenery || parsed.decks?.scenery)
      },
      selections: {
        battle: normalizeStoredScene(parsed.selectedBattle ?? parsed.selections?.battle),
        scenery: normalizeStoredScene(parsed.selectedScenery ?? parsed.selections?.scenery)
      },
      lock: parsed.backgroundLocked === true &&
        (parsed.lockedMode === 'battle' || parsed.lockedMode === 'scenery') &&
        normalizeStoredScene(parsed.lockedScene) !== null
        ? {
            mode: parsed.lockedMode,
            scene: normalizeStoredScene(parsed.lockedScene)
          }
        : null
    };
  };
  const writeSceneState = sceneState => {
    const serialized = JSON.stringify({
      version: 6,
      backgroundDecks: sceneState.backgroundDecks,
      selectedBattle: sceneState.selectedScenes.battle,
      selectedScenery: sceneState.selectedScenes.scenery,
      backgroundLocked: sceneState.backgroundLocked,
      followSurface: sceneState.followSurface,
      lockedMode: sceneState.backgroundLocked ? sceneState.lockedMode : null,
      lockedScene: sceneState.backgroundLocked ? sceneState.lockedScene : null
    });
    for (const storageName of ['localStorage', 'sessionStorage']) {
      try {
        window[storageName]?.setItem(sceneStateStorageKey, serialized);
      } catch {
        // Local persistence is preferred; session storage remains a fallback.
      }
    }
  };
  const sceneList = (computed, name, sceneCount) => computed.getPropertyValue(name)
    .trim()
    .split(/\s+/)
    .map(value => Number.parseInt(value, 10))
    .filter(value => Number.isInteger(value) && value >= 0 && value < sceneCount);
  const readSceneChoices = mode => {
    const computed = getComputedStyle(root);
    const sceneCount = Math.max(1, Number.parseInt(computed.getPropertyValue('--forge-scene-count'), 10) || 1);
    const sceneryScenes = sceneList(computed, '--forge-scenery-scenes', sceneCount);
    const combinedBattleScenes = sceneList(computed, '--forge-battle-scenes', sceneCount);
    const legacyBattleScenes = [
      ...sceneList(computed, '--forge-battle-primary-scenes', sceneCount),
      ...sceneList(computed, '--forge-battle-secondary-scenes', sceneCount)
    ];
    const choices = mode === 'battle'
      ? (combinedBattleScenes.length ? combinedBattleScenes : legacyBattleScenes)
      : sceneryScenes;
    const uniqueChoices = [...new Set(choices)];
    return uniqueChoices.length ? uniqueChoices : [0];
  };
  const deckMatchesChoices = (deck, choices) => (
    deck &&
    deck.strategy === orderedDeckStrategy &&
    Array.isArray(deck.order) &&
    deck.order.length === choices.length &&
    deck.order.every((scene, index) => scene === choices[index]) &&
    Number.isInteger(deck.index) &&
    deck.index >= 0 &&
    deck.index < deck.order.length
  );
  const ensureSceneSelection = (mode, choices, persist = true) => {
    let changed = false;
    let deck = state.backgroundDecks[mode];
    if (!deckMatchesChoices(deck, choices)) {
      const storedSelection = choices.includes(state.selectedScenes[mode])
        ? state.selectedScenes[mode]
        : choices[0];
      deck = {
        strategy: orderedDeckStrategy,
        order: [...choices],
        index: choices.indexOf(storedSelection)
      };
      state.backgroundDecks[mode] = deck;
      state.selectedScenes[mode] = storedSelection;
      changed = true;
    } else if (state.selectedScenes[mode] !== deck.order[deck.index]) {
      state.selectedScenes[mode] = deck.order[deck.index];
      changed = true;
    }
    if (changed && persist) persistSceneState();
    return state.selectedScenes[mode];
  };
  const stepSceneSelection = (mode, choices, direction = 1, persist = true) => {
    ensureSceneSelection(mode, choices, false);
    const deck = state.backgroundDecks[mode];
    const step = direction < 0 ? -1 : 1;
    const nextIndex = (deck.index + step + deck.order.length) % deck.order.length;
    deck.index = nextIndex;
    state.selectedScenes[mode] = deck.order[nextIndex];
    if (persist) persistSceneState();
    return state.selectedScenes[mode];
  };
  const sourceFromCssUrl = value => {
    const trimmed = String(value || '').trim();
    if (!trimmed || trimmed === 'none') return '';
    const match = trimmed.match(/^url\((['"]?)(.*)\1\)$/s);
    return match ? match[2] : '';
  };
  const preloadBackground = (image, backgroundImage) => {
    const source = sourceFromCssUrl(backgroundImage);
    if (!(image instanceof HTMLImageElement) || !source) return Promise.resolve(false);
    const existing = state.preloadRequests.get(source);
    if (existing?.image === image) return existing.promise;
    state.preloadRequests.forEach(request => request.cancel());

    let resolvePromise;
    let settled = false;
    let decodeStarted = false;
    let timeout = 0;
    const promise = new Promise(resolve => {
      resolvePromise = resolve;
    });
    const finish = value => {
      if (settled) return;
      settled = true;
      if (timeout) clearTimeout(timeout);
      image.onload = null;
      image.onerror = null;
      if (!value) {
        try { image.removeAttribute('src'); } catch { }
      }
      state.preloadRequests.delete(source);
      resolvePromise(value);
    };
    const request = {
      image,
      promise,
      cancel: () => finish(false)
    };
    state.preloadRequests.set(source, request);
    delete image.dataset.forgeDecoded;
    timeout = window.setTimeout(() => finish(false), 5000);
    const finishLoadedImage = async () => {
      if (settled || decodeStarted) return;
      decodeStarted = true;
      try {
        await image.decode?.();
      } catch {
        finish(false);
        return;
      }
      if (settled) return;
      const decoded = image.naturalWidth > 0;
      if (decoded) {
        image.dataset.forgeDecoded = 'true';
        state.decodedSources.add(source);
      }
      finish(decoded);
    };
    image.onload = () => {
      void finishLoadedImage();
    };
    image.onerror = () => finish(false);
    image.src = source;
    if (image.complete && image.naturalWidth > 0) void finishLoadedImage();
    return promise;
  };
  const readSceneStyle = (scene, mode) => {
    const priorScene = root.dataset.forgeScene;
    const priorMode = root.dataset.forgeMode;
    root.dataset.forgeScene = String(scene);
    root.dataset.forgeMode = mode;
    const computed = getComputedStyle(root);
    const backgroundVariable = `--forge-bg-${scene}`;
    const result = {
      scene,
      mode,
      backgroundImage: `var(${backgroundVariable})`,
      preloadImage: computed.getPropertyValue(backgroundVariable).trim() || 'none',
      backgroundPosition: computed.getPropertyValue(`--forge-position-${scene}`).trim() || 'center center',
      brightness: computed.getPropertyValue('--forge-scene-brightness').trim() || '1',
      threadVeil: computed.getPropertyValue('--forge-scene-thread-veil').trim() || '.25',
      veil: [
        computed.getPropertyValue('--forge-mode-veil').trim(),
        computed.getPropertyValue('--forge-scene-veil').trim()
      ].filter(value => value && value !== 'none').join(',')
    };
    if (priorScene == null) delete root.dataset.forgeScene;
    else root.dataset.forgeScene = priorScene;
    if (priorMode == null) delete root.dataset.forgeMode;
    else root.dataset.forgeMode = priorMode;
    return result;
  };
  const paintLayer = (layer, sceneStyle) => {
    const image = layer.querySelector('[data-forge-background-image]');
    const veil = layer.querySelector('[data-forge-background-veil]');
    layer.dataset.forgeScene = String(sceneStyle.scene);
    layer.dataset.forgeMode = sceneStyle.mode;
    image.dataset.forgeBackgroundSource = sceneStyle.backgroundImage;
    image.style.objectPosition = sceneStyle.backgroundPosition;
    image.style.setProperty('--forge-layer-brightness', sceneStyle.brightness);
    veil.style.backgroundImage = sceneStyle.veil || 'none';
    veil.style.setProperty('--forge-layer-thread-veil', sceneStyle.threadVeil);
  };
  const clearLayer = layer => {
    if (!layer) return;
    const image = layer.querySelector('[data-forge-background-image]');
    const veil = layer.querySelector('[data-forge-background-veil]');
    layer.dataset.forgeActive = 'false';
    layer.style.opacity = '0';
    layer.style.removeProperty('z-index');
    delete layer.dataset.forgeScene;
    delete layer.dataset.forgeMode;
    if (image) {
      image.onload = null;
      image.onerror = null;
      try { image.removeAttribute('src'); } catch { }
      delete image.dataset.forgeBackgroundSource;
      delete image.dataset.forgeDecoded;
      image.style.removeProperty('object-position');
      image.style.removeProperty('--forge-layer-brightness');
    }
    if (veil) {
      veil.style.backgroundImage = 'none';
      veil.style.removeProperty('--forge-layer-thread-veil');
    }
  };
  const transitionDuration = () => {
    const value = getComputedStyle(root).getPropertyValue('--forge-background-transition').trim();
    if (value.endsWith('ms')) return Math.max(0, Number.parseFloat(value) || 0);
    if (value.endsWith('s')) return Math.max(0, (Number.parseFloat(value) || 0) * 1000);
    return 420;
  };
  const adaptShellToImage = image => {
    // Sample only an already decoded incoming image, never clicks or scroll.
    // Match object-fit:cover and the image's actual horizontal crop.
    try {
      if (!image?.naturalWidth || !image.naturalHeight) return;
      const bounds = image.getBoundingClientRect();
      const width = bounds.width, height = bounds.height;
      if (!width || !height) return;
      const sidebar = nativeUi.conversationSidebar();
      const sidebarBounds = sidebar?.getBoundingClientRect();
      const stripLeft = Math.max(0, (sidebarBounds?.left ?? bounds.left) - bounds.left);
      const stripWidth = Math.min(sidebarBounds?.width || width, width - stripLeft);
      if (stripWidth <= 0) return;
      const sampleKey = [image.currentSrc, width, height, stripLeft, stripWidth].join('|');
      if (sampleKey === state.shellSampleKey) return;
      const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
      const position = image.style.objectPosition.split(/\s+/)[0];
      const fraction = position === 'right' ? 1 : position === 'left' ? 0 : position.endsWith('%') ? parseFloat(position) / 100 : .5;
      const sx = Math.max(0, (image.naturalWidth * scale - width) * fraction / scale) + stripLeft / scale;
      const sy = Math.max(0, (image.naturalHeight * scale - height) / 2 / scale);
      const canvas = document.createElement('canvas');
      canvas.width = 24; canvas.height = 64;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, sx, sy, Math.min(stripWidth / scale, image.naturalWidth - sx), height / scale, 0, 0, 24, 64);
      const pixels = ctx.getImageData(0, 0, 24, 64).data, values = [];
      for (let i = 0; i < pixels.length; i += 4) values.push((.2126*pixels[i] + .7152*pixels[i+1] + .0722*pixels[i+2]) / 255);
      values.sort((a,b) => a-b);
      const low = values[Math.floor(values.length * .15)], high = values[Math.floor(values.length * .85)];
      const median = values[Math.floor(values.length * .5)];
      const middleRgb = [0, 0, 0], rawRgb = [0, 0, 0];
      let middleCount = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const brightness = (.2126*pixels[i] + .7152*pixels[i+1] + .0722*pixels[i+2]) / 255;
        for (let channel = 0; channel < 3; channel++) rawRgb[channel] += pixels[i + channel];
        if (brightness < low || brightness > high) continue;
        middleCount++;
        for (let channel = 0; channel < 3; channel++) middleRgb[channel] += pixels[i + channel];
      }
      const rgb = (middleCount ? middleRgb : rawRgb).map(value => Math.round(value / (middleCount || values.length)));
      const dark = Number((.24 + .54 * high).toFixed(3));
      // Use decoded wallpaper brightness in both themes. Do not assume a
      // white veil: landing has none and thread veils vary by scene.
      const light = Number((.10 + .32 * (1-low)).toFixed(3));
      root.style.setProperty('--forge-shell-dark-alpha', String(dark));
      root.style.setProperty('--forge-shell-light-alpha', String(light));
      root.style.setProperty('--forge-sidebar-sampled-color', `rgb(${rgb.join(', ')})`);
      state.shellSample = { dark, light, low, high, median, samples: values.length, rgb };
      state.shellSampleKey = sampleKey;
      state.shellSampleCount = (state.shellSampleCount || 0) + 1;
    } catch { /* CORS or decode failure keeps the readable CSS fallback. */ }
  };
  const commitScene = (sceneStyle, preparedLayer = null) => {
    const overlay = ensureBackground();
    const initial = state.currentScene === null || !overlayReady();
    if (!initial && state.transitionInFlight) {
      state.pendingSceneStyle = sceneStyle;
      if (preparedLayer && preparedLayer.dataset.forgeActive !== 'true') clearLayer(preparedLayer);
      return;
    }
    const nextIndex = initial ? 0 : (state.activeLayer === 0 ? 1 : 0);
    const previousLayer = overlay.querySelector(`[data-forge-background-layer="${state.activeLayer}"]`);
    const nextLayer = overlay.querySelector(`[data-forge-background-layer="${nextIndex}"]`);
    if (preparedLayer && preparedLayer !== nextLayer) {
      clearLayer(preparedLayer);
      return;
    }
    paintLayer(nextLayer, sceneStyle);
    adaptShellToImage(nextLayer.querySelector('[data-forge-background-image]'));
    root.dataset.forgeScene = String(sceneStyle.scene);
    root.dataset.forgeMode = sceneStyle.mode;

    const shouldFade = !initial && transitionDuration() > 0;
    if (!shouldFade) {
      if (initial) nextLayer.style.transition = 'none';
      nextLayer.dataset.forgeActive = 'true';
      nextLayer.style.opacity = '1';
      if (initial) {
        nextLayer.getBoundingClientRect();
        nextLayer.style.removeProperty('transition');
      } else {
        clearLayer(previousLayer);
      }
    } else {
      state.transitionInFlight = true;
      overlay.dataset.forgeTransitioning = 'true';
      previousLayer.style.zIndex = '1';
      previousLayer.style.opacity = '1';
      nextLayer.dataset.forgeActive = 'false';
      nextLayer.style.zIndex = '2';
      nextLayer.style.opacity = '0';
      nextLayer.getBoundingClientRect();
      previousLayer.dataset.forgeActive = 'false';
      nextLayer.dataset.forgeActive = 'true';
    }
    overlay.dataset.forgeActiveLayer = String(nextIndex);
    overlay.dataset.forgeReady = 'true';
    state.activeLayer = nextIndex;
    state.currentScene = sceneStyle.scene;
    state.currentMode = sceneStyle.mode;
    state.renderCount += 1;
    root.dataset.forgeBackgroundReady = 'true';
    state.resolveInitialReady?.(true);
    state.resolveInitialReady = null;

    if (shouldFade) {
      const generation = state.overlayGeneration;
      const finishTransition = () => {
        if (generation !== state.overlayGeneration || !overlay.isConnected) return;
        clearTransitionControls();
        state.transitionInFlight = false;
        delete overlay.dataset.forgeTransitioning;
        clearLayer(previousLayer);
        nextLayer.style.removeProperty('z-index');
        const pending = state.pendingSceneStyle;
        state.pendingSceneStyle = null;
        if (pending && (pending.scene !== state.currentScene || pending.mode !== state.currentMode)) {
          requestScene(pending.scene, pending.mode);
        }
      };
      const beginTransition = () => {
        if (
          state.transitionArmed ||
          generation !== state.overlayGeneration ||
          !overlay.isConnected ||
          !state.transitionInFlight
        ) return;
        state.transitionArmed = true;
        if (state.transitionArmTimer) clearTimeout(state.transitionArmTimer);
        state.transitionArmTimer = 0;
        if (state.transitionFrameA) window.cancelAnimationFrame(state.transitionFrameA);
        state.transitionFrameA = 0;
        state.transitionFrameB = 0;
        const duration = transitionDuration();
        if (duration === 0) {
          nextLayer.style.opacity = '1';
          queueMicrotask(finishTransition);
          return;
        }
        state.transitionEndLayer = nextLayer;
        state.transitionEndHandler = event => {
          if (event.target === nextLayer && event.propertyName === 'opacity') finishTransition();
        };
        nextLayer.addEventListener('transitionend', state.transitionEndHandler);
        nextLayer.style.opacity = '1';
        state.transitionTimer = window.setTimeout(finishTransition, duration + 120);
      };
      /*
       * Two paint frames make the opacity-0 layer observable before its fade.
       * The timer only covers backgrounded Chromium renderers where rAF is
       * paused; the shared arm makes the two paths mutually exclusive.
       */
      state.transitionFrameA = window.requestAnimationFrame(() => {
        state.transitionFrameA = 0;
        state.transitionFrameB = window.requestAnimationFrame(beginTransition);
      });
      state.transitionArmTimer = window.setTimeout(beginTransition, 64);
    }
  };
  const requestScene = (scene, mode, force = false) => {
    if (document.hidden) {
      state.hiddenDirty = true;
      return;
    }
    const overlay = ensureBackground();
    const requestKey = `${mode}:${scene}:${state.overlayGeneration}`;
    if (state.transitionInFlight) {
      state.pendingSceneStyle = state.currentScene === scene && state.currentMode === mode
        ? null
        : readSceneStyle(scene, mode);
      return;
    }
    if (!force && state.requestedSceneKey === requestKey) return;
    if (state.requestedSceneKey && state.requestedSceneKey !== requestKey) {
      state.sceneRequestToken += 1;
      state.requestedSceneKey = null;
      state.requestedScene = null;
      state.preloadRequests.forEach(request => request.cancel());
      state.preloadRequests.clear();
    }
    if (!force && (
      (state.currentScene === scene && state.currentMode === mode) ||
      (state.pendingSceneStyle?.scene === scene && state.pendingSceneStyle?.mode === mode)
    )) return;
    const sceneStyle = readSceneStyle(scene, mode);
    const initial = state.currentScene === null || !overlayReady();
    const nextIndex = initial ? 0 : (state.activeLayer === 0 ? 1 : 0);
    const nextLayer = overlay.querySelector(`[data-forge-background-layer="${nextIndex}"]`);
    clearLayer(nextLayer);
    paintLayer(nextLayer, sceneStyle);
    const nextImage = nextLayer.querySelector('[data-forge-background-image]');
    state.requestedSceneKey = requestKey;
    state.requestedScene = {
      scene,
      mode,
      generation: state.overlayGeneration
    };
    const token = ++state.sceneRequestToken;

    void preloadBackground(nextImage, sceneStyle.preloadImage).then(ready => {
      if (token !== state.sceneRequestToken) {
        if (
          nextLayer.dataset.forgeActive !== 'true' &&
          nextLayer.dataset.forgeScene === String(sceneStyle.scene)
        ) clearLayer(nextLayer);
        return;
      }
      state.requestedSceneKey = null;
      state.requestedScene = null;
      if (document.hidden) {
        clearLayer(nextLayer);
        state.hiddenDirty = true;
        return;
      }
      if (!ready) {
        clearLayer(nextLayer);
        if (state.currentScene === null) {
          state.resolveInitialReady?.(false);
          state.resolveInitialReady = null;
        }
        return;
      }
      commitScene(sceneStyle, nextLayer);
    });
  };
  const overlayReady = () => {
    const overlay = document.getElementById('wukong-codex-theme-background');
    if (!overlay || overlay.querySelectorAll(':scope > [data-forge-background-layer]').length !== 2) return false;
    const active = overlay.querySelector('[data-forge-background-layer][data-forge-active="true"]');
    const image = active?.querySelector('[data-forge-background-image]');
    return Boolean(
      root.dataset.forgeBackgroundReady === 'true' &&
      overlay.dataset.forgeReady === 'true' &&
      active &&
      image instanceof HTMLImageElement &&
      Boolean(image.dataset.forgeBackgroundSource) &&
      Boolean(image.getAttribute('src')) &&
      image.dataset.forgeDecoded === 'true'
    );
  };

  const landingTitlePattern = /我们该构建什么|今天想处理什么|准备好就开始|随时可以开始|从哪里开始|what should we build|what(?:'s| is) on your mind|ready when you are|where should we begin|what (?:do you want|would you like) to (?:work on|do)|how can i help|新建任务/i;
  const landingKickerPattern = /^(?:新建任务|新任务|new task)$/i;
  const landingSubtitlePattern = /^(?:描述目标，?\s*Codex\s*会在当前项目中开始工作。?|describe (?:a )?goal[,，]?\s*and Codex will (?:start|begin) working in (?:the )?current project\.?)$/i;
  const newTaskLabels = [
    '新建任务', '新聊天', '新建对话', '新任务',
    'New task', 'New chat', 'Start a new chat'
  ];
  const exactNewTask = label => newTaskLabels.some(item => label === item || label.startsWith(`${item} `));
  const threadSelectors = selectors.turns;
  const conversationHasTurns = element => {
    if (!(element instanceof Element)) return false;
    if (element.matches(threadSelectors)) return true;
    return Boolean(element.querySelector(threadSelectors));
  };
  const findLandingTitle = workspace => {
    const scope = workspace || document;
    /*
     * The official home hero enters through a 280 ms opacity animation. Its
     * stable node can therefore have a real layout while opacity is still 0.
     * Detect the layout node instead of waiting for paint; otherwise the skin
     * only appears after an unrelated resize schedules another refresh.
     */
    const stable = nativeUi.first(selectors.landing, scope, layoutPresent);
    if (stable) return stable;
    return [...scope.querySelectorAll('h1, h2, .heading-xl')]
      .find(element => layoutPresent(element) && landingTitlePattern.test(textOf(element)));
  };
  const classifySurface = workspace => {
    const landingTitle = findLandingTitle(workspace);
    // Embedded messaging has its own message markup, including empty dot
    // conversations. Only the visible pane counts; retained hidden tabs do not.
    const messagingThread = nativeUi.first(selectors.messaging);
    const threadEvidence = messagingThread || [...document.querySelectorAll([
      selectors.conversation,
      threadSelectors
    ].join(','))].find(element => visible(element) && conversationHasTurns(element));
    /*
     * React can leave the prior home hero in layout at opacity 0 while a
     * conversation is already visible. A visible thread is stronger route
     * evidence than that retained layout node; the opposite case remains safe
     * because hidden stale conversations fail `visible()`.
     */
    const priorSurface = root.dataset.forgeSurface;
    const surface = threadEvidence
      ? 'thread'
      : landingTitle
        ? 'landing'
        : priorSurface === 'thread'
          ? 'thread'
          : 'landing';
    return {
      surface,
      threadEvidence,
      landingTitle: surface === 'landing' ? landingTitle : null
    };
  };
  const settingsPageIsActive = nativeUi.settingsActive;
  const commonAncestor = (first, second) => {
    if (!(first instanceof Element) || !(second instanceof Element)) return null;
    let cursor = first;
    while (cursor && cursor !== document.body) {
      if (cursor.contains(second)) return cursor;
      cursor = cursor.parentElement;
    }
    return null;
  };
  const markLandingHero = (workspace, landingTitle) => {
    if (!(landingTitle instanceof Element)) return;
    applyLandingTitleCopy(landingTitle);
    mark(landingTitle, 'forge-landing-title');

    const icon = [...(workspace || document).querySelectorAll('[data-testid="home-icon"]')]
      .find(layoutPresent);
    if (icon) mark(icon, 'forge-landing-icon');

    const hero = commonAncestor(landingTitle, icon) || landingTitle.parentElement;
    if (hero && hero !== workspace) {
      mark(hero, 'forge-landing-hero');
      const leafMatch = pattern => [...hero.querySelectorAll('*')]
        .filter(element => (
          element !== landingTitle &&
          element !== icon &&
          layoutPresent(element) &&
          pattern.test(textOf(element)) &&
          ![...element.children].some(child => pattern.test(textOf(child)))
        ))
        .sort((left, right) => {
          const leftRect = left.getBoundingClientRect();
          const rightRect = right.getBoundingClientRect();
          return leftRect.width * leftRect.height - rightRect.width * rightRect.height;
        })[0];
      mark(leafMatch(landingKickerPattern), 'forge-landing-kicker');
      mark(leafMatch(landingSubtitlePattern), 'forge-landing-subtitle');
    }
  };
  const findWorkspace = nativeUi.workspace;
  const setResizeTargets = targets => {
    const next = [...new Set(targets.filter(Boolean))];
    if (
      next.length === state.observedResizeTargets.length &&
      next.every((target, index) => target === state.observedResizeTargets[index])
    ) return;
    const old = new Set(state.observedResizeTargets);
    const current = new Set(next);
    old.forEach(target => { if (!current.has(target)) state.resizeObserver?.unobserve(target); });
    state.observedResizeTargets = next;
    next.forEach(target => { if (!old.has(target)) state.resizeObserver?.observe(target); });
  };
  const hasClassTokens = (element, tokens) => (
    Boolean(element) && tokens.every(token => element.classList.contains(token))
  );
  const markTopbarMenus = () => {
    const topbar = [...document.querySelectorAll(
      '[class~="group/application-menu-top-bar"], .application-menu'
    )]
      .find(visible);
    if (!topbar) return [];
    mark(topbar, 'forge-topbar');
    const taskbar = [...document.querySelectorAll(
      'header[data-app-shell-header-edge-scroll="true"], .app-thread-header[data-native-slot="taskbar"]'
    )].find(visible);
    if (taskbar) mark(taskbar, 'forge-taskbar');
    const labelPattern = /^(?:文件|编辑|视图|帮助|file|edit|view|help)$/i;
    const nativeApplicationMenuItems = [
      ...topbar.querySelectorAll('button[aria-haspopup="menu"][aria-expanded]')
    ].filter(visible);
    const fallbackSemanticItems = [
      ...topbar.querySelectorAll(
        '[role="menuitem"], [data-menu-id], button, [role="button"]'
      )
    ];
    const directItems = [...topbar.children].filter(element => (
      !element.matches('.history, .window-controls') &&
      labelPattern.test(textOf(element))
    ));
    const menuItems = nativeApplicationMenuItems.length
      ? nativeApplicationMenuItems
      : [...new Set([...fallbackSemanticItems, ...directItems])]
        .filter(element => visible(element) && labelPattern.test(textOf(element)));
    menuItems
      .forEach(element => mark(element, 'forge-topbar-menu-item'));
    return [topbar, taskbar].filter(Boolean);
  };
  const markComposerSurfaces = () => {
    /*
     * The native adapter owns editability and can temporarily render the
     * ProseMirror textbox with contenteditable="false". Editability is an
     * interaction state, not composer identity. Anchor the paint mapping to
     * the official root, chrome and textbox role so read-only/locked frames
     * keep their material without altering native semantics.
     */
    const editorSelector = [
      '.ProseMirror[role="textbox"]',
      '[role="textbox"]',
      '[contenteditable="true"]',
      '[contenteditable="false"][aria-readonly="true"]',
      'textarea',
      '[data-placeholder]'
    ].join(', ');
    const composerSurfaceSelector = selectors.composerSurface;
    let composerRoot = null;
    let editor = null;
    let surface = null;
    for (const candidateRoot of document.querySelectorAll(
      selectors.composer
    )) {
      if (!visible(candidateRoot)) continue;
      for (const candidateSurface of candidateRoot.querySelectorAll(composerSurfaceSelector)) {
        if (!visible(candidateSurface)) continue;
        const candidateEditor = candidateSurface.matches(editorSelector)
          ? candidateSurface
          : [...candidateSurface.querySelectorAll(editorSelector)].find(visible);
        composerRoot = candidateRoot;
        editor = candidateEditor;
        surface = candidateSurface;
        break;
      }
      if (composerRoot) break;
    }
    if (!surface) {
      surface = [...document.querySelectorAll(composerSurfaceSelector)]
        .filter(visible)
        .sort((
          left,
          right
        ) => right.getBoundingClientRect().bottom - left.getBoundingClientRect().bottom)[0] || null;
      if (surface) {
        composerRoot = surface.closest(
          '[data-codex-composer-root], [data-thread-find-composer="true"]'
        ) || surface.parentElement;
        editor = surface.matches(editorSelector)
          ? surface
          : [...surface.querySelectorAll(editorSelector)].find(visible) || null;
      }
    }
    if (!composerRoot || !surface) return [];

    mark(composerRoot, 'forge-composer');
    if (surface && visible(surface)) mark(surface, 'forge-composer-frame');
    const editorShell = editor?.parentElement?.closest('div') || null;
    if (
      editorShell &&
      editorShell !== surface &&
      surface.contains(editorShell)
    ) mark(editorShell, 'forge-composer-input-shell');

    /*
     * The native composer uses the same navigation-target attribute for both
     * the utility/context row and footer controls. Only the project,
     * environment and branch/run-location controls belong to the upper row.
     * Grouping every navigation target promotes the whole composer root and
     * destroys the native context geometry.
     */
    const context = nativeUi.utilityContext(composerRoot, surface);
    if (context && context !== composerRoot && context !== surface) {
      const contextRect = context.getBoundingClientRect();
      const surfaceRect = surface.getBoundingClientRect();
      /*
       * The home utility component is not a placement contract. Codex mounts
       * the same scrollable utility bar above the new-task composer by using
       * a negative overlap wrapper, while ChatGPT Work places it below. Use
       * the painted vertical order so those two products keep independent
       * upper/lower strip ends even when their component signature is shared.
       */
      const contextIsAbove = (
        contextRect.top + contextRect.height / 2 <
        surfaceRect.top + surfaceRect.height / 2
      );
      mark(context, 'forge-composer-context');
      mark(
        context,
        contextIsAbove
          ? 'forge-composer-context-above'
          : 'forge-composer-context-below'
      );
    }

    /*
     * Codex owns two distinct layers here:
     * 1. one AboveComposerPanelRow for the entire queued-message list;
     * 2. one motion wrapper per queued message inside that list.
     * The active goal is a second AboveComposerPanelRow. Preserve that native
     * topology so several queued messages become joined inner leaves instead
     * of several unrelated outer cards.
     */
    const panelStacks = nativeUi.all(selectors.composerRail, composerRoot)
      .filter(structurallyMounted);
    panelStacks.forEach(stack => mark(stack, 'forge-composer-panel-stack'));
    const panelCandidates = nativeUi.all(selectors.composerRailItem, composerRoot)
      .filter(element => structurallyMounted(element) && element.getAttribute('data-composer-rail-item') !== 'exiting');
    panelCandidates.forEach(panel => mark(panel, 'forge-composer-panel'));
    // Queued rows have no own identity attribute. The native scroll-mask class
    // is used only within a composer rail item, without padding/font tokens.
    const queuedLists = panelCandidates.flatMap(panel => nativeUi.all('.vertical-scroll-fade-mask', panel));
    const queuedItems = queuedLists.flatMap(list => [...list.children]
      .filter(item => structurallyMounted(item) && item.classList.contains('overflow-visible')));
    queuedItems.forEach(item => mark(item, 'forge-composer-queue-item'));

    return [
      composerRoot,
      surface,
      editorShell,
      context,
      ...panelStacks,
      ...panelCandidates
    ];
  };
  const markRightPanelSurfaces = () => {
    // SummaryPanel.Content now renders a FloatingSurface island. The PIP
    // obstacle is an empty sibling, so never use it as a query scope.
    // Static CSS owns first paint; markers only report component coverage.
    const cards = nativeUi.all(selectors.summary)
      .filter(layoutPresent);
    const targets = [];
    for (const card of cards) {
      mark(card, 'forge-right-panel');
      targets.push(card);
      card.querySelectorAll(selectors.summaryRows)
        .forEach(row => { mark(row, 'forge-right-row'); targets.push(row); });
    }
    return targets;
  };
  const markOverlaySurfaces = () => {
    // Diagnostic markers only. Static CSS paints native surface owners on the
    // first frame. Never scan text, decorate icons, or create paper containers.
    const groups = [
      ['[role="menu"][class*="bg-"], [role="listbox"][class*="bg-"]', 'forge-menu'],
      ['[role="dialog"][class*="bg-"], [role="alertdialog"][class*="bg-"]', 'forge-dialog'],
      ['[class*="ComposerTopMenuPanel"], .composer-home-top-menu', 'forge-composer-add-menu'],
      ['[data-thread-user-message-navigation-tooltip-preview]', 'forge-history-preview']
    ];
    const targets = [];
    for (const [selector, className] of groups) {
      for (const surface of document.querySelectorAll(selector)) {
        if (!layoutPresent(surface)) continue;
        mark(surface, className);
        targets.push(surface);
      }
    }
    return targets;
  };
  const markPageSurfaces = () => {
    // These marks report the native region. Static CSS paints its actual
    // material owner on the first frame; no viewport ratios, localized text or
    // guessed rounded/bordered cards participate in page identity.
    const targets = nativeUi.all(selectors.main).filter(layoutPresent);
    for (const pageRoot of targets) {
      mark(pageRoot, 'forge-page-surface');
      const settings = nativeUi.first(selectors.settings, pageRoot, layoutPresent);
      if (settings && !settings.closest(selectors.overlay)) mark(pageRoot, 'forge-settings-page');
    }
    return targets;
  };
  const markPageSearchBands = () => {
    const targets = nativeUi.all(selectors.catalogHeader).filter(layoutPresent);
    targets.forEach(header => mark(header, 'forge-page-search-band'));
    return targets;
  };
  const floatingSidebarShellSelector = [
    'aside[data-testid="app-shell-floating-left-panel"]',
    '[data-testid="app-shell-floating-left-panel"] > aside',
    '[class~="fixed"][class~="left-0"] > aside:has(nav.sidebar-foreground-muted)'
  ].join(',');
  const sidebarShellSelector = [floatingSidebarShellSelector, selectors.sidebar].join(',');
  const markSidebarSurfaces = () => {
    // Native rows own their paint. Only track mounted shells; measuring every
    // button and text Range served the retired selected-row design.
    const sidebar = nativeUi.sidebar();
    if (!sidebar) return [];
    mark(sidebar, 'forge-sidebar');
    mark(sidebar, 'forge-sidebar-shell');
    return [sidebar];
  };
  const regionCache = new Map();
  const refresh = (regions = null) => {
    const refreshStartedAt = performance.now();
    state.lastRefreshAt = performance.now();
    state.refreshCount += 1;
    const nativeTheme = detectNativeTheme();
    if (state.nativeTheme !== nativeTheme) state.nativeTheme = nativeTheme;
    if (root.dataset.forgeNativeTheme !== nativeTheme) root.dataset.forgeNativeTheme = nativeTheme;
    document.getElementById('wukong-forge-pet-overlay')?.remove();
    document.getElementById('wukong-forge-motif-overlay')?.remove();

    const overlayWasReady = overlayReady();
    const workspace = findWorkspace();
    const settingsVeil = settingsPageIsActive();
    const settingsTransition = settingsVeil || state.settingsPageActive === true;
    let { surface, landingTitle } = classifySurface(workspace);
    if (settingsVeil && state.lastSurface) {
      surface = state.lastSurface;
      landingTitle = null;
    }
    state.settingsPageActive = settingsVeil;
    const routeHref = location.href;
    const surfaceChanged = state.lastSurface !== null && state.lastSurface !== surface;
    const routeChanged = state.lastRouteHref !== routeHref;
    if (surfaceChanged || routeChanged) regions = null;
    if (routeChanged) {
      state.routeTimers.forEach(timer => clearTimeout(timer));
      state.routeTimers.clear();
    }
    if ((surfaceChanged || routeChanged) && !settingsTransition && !state.backgroundLocked) state.manualBackgroundMode = null;
    state.lastSurface = surface;
    state.lastRouteHref = routeHref;
    state.automaticBackgroundMode = surface === 'landing' ? 'battle' : 'scenery';
    let mode = state.backgroundLocked
      ? state.lockedMode
      : (state.manualBackgroundMode || state.automaticBackgroundMode);
    if (mode !== 'battle' && mode !== 'scenery') mode = state.automaticBackgroundMode;
    if (root.dataset.forgeSurface !== surface) root.dataset.forgeSurface = surface;
    const settingsVeilValue = settingsVeil ? 'true' : 'false';
    if (root.dataset.forgeSettingsVeil !== settingsVeilValue) root.dataset.forgeSettingsVeil = settingsVeilValue;
    if (root.dataset.forgeMode !== mode) root.dataset.forgeMode = mode;
    // Set initial paint state before mounting images; otherwise the first veil
    // transitions from the browser's default opacity instead of its page state.
    const background = ensureBackground();
    if (!regions || regions.has('all') || regions.has('sidebar')) {
      adaptShellToImage(background.querySelector('[data-forge-active="true"] [data-forge-background-image]'));
    }
    const plannedMarks = new Map();
    const runRegion = (name, collect) => {
      if (!regions || regions.has('all') || regions.has(name) || !regionCache.has(name)) {
        const marks = new Map();
        pendingMarkPlan = marks;
        let targets;
        try { targets = collect(); } finally { pendingMarkPlan = plannedMarks; }
        regionCache.set(name, { marks, targets });
        state.regionRefreshCounts ||= {};
        state.regionRefreshCounts[name] = (state.regionRefreshCounts[name] || 0) + 1;
      }
      const cached = regionCache.get(name);
      for (const [element, names] of cached.marks) {
        if (!element.isConnected) continue;
        const desired = plannedMarks.get(element) || new Set();
        names.forEach(name => desired.add(name));
        plannedMarks.set(element, desired);
      }
      return cached.targets.filter(element => element?.isConnected);
    };
    pendingMarkPlan = plannedMarks;
    let topbarTargets;
    let composerTargets;
    let sidebarTargets;
    let rightPanelTargets;
    let overlayTargets;
    let pageTargets;
    try {
      mark(workspace, 'forge-workspace');
      topbarTargets = runRegion('topbar', markTopbarMenus);
      composerTargets = runRegion('composer', markComposerSurfaces);
      sidebarTargets = runRegion('sidebar', markSidebarSurfaces);
      rightPanelTargets = runRegion('right', markRightPanelSurfaces);
      overlayTargets = runRegion('overlay', markOverlaySurfaces);
      pageTargets = runRegion('page', () => [...markPageSurfaces(), ...markPageSearchBands()]);
      if (surface === 'landing') markLandingHero(workspace, landingTitle);
    } finally {
      pendingMarkPlan = null;
      reconcileMarks(plannedMarks);
    }

    const safeChoices = readSceneChoices(mode);
    ensureSceneSelection(mode, safeChoices);
    if (state.backgroundLocked) {
      const deck = state.backgroundDecks[mode];
      const selected = safeChoices.includes(state.lockedScene) ? state.lockedScene : state.selectedScenes[mode];
      if (state.lockedScene !== selected || deck.order[deck.index] !== selected) {
        state.lockedScene = state.selectedScenes[mode] = selected;
        deck.index = deck.order.indexOf(selected);
        persistSceneState();
      }
    }
    state.sceneKey = `${mode}|renderer`;
    const plannedScene = state.backgroundLocked ? state.lockedScene : state.selectedScenes[mode];
    const requestedSceneIsCurrent = state.requestedScene?.mode === mode &&
      state.requestedScene.scene === plannedScene &&
      state.requestedScene.generation === state.overlayGeneration;
    const pendingSceneIsCurrent = state.pendingSceneStyle?.mode === mode &&
      state.pendingSceneStyle?.scene === plannedScene;
    const activeSceneIsPlanned = state.currentMode === mode &&
      state.currentScene === plannedScene;
    if (overlayWasReady && activeSceneIsPlanned) {
      if (state.requestedScene && !requestedSceneIsCurrent) {
        state.sceneRequestToken += 1;
        state.requestedSceneKey = null;
        state.requestedScene = null;
        state.preloadRequests.forEach(request => request.cancel());
        state.preloadRequests.clear();
      }
      if (state.pendingSceneStyle && !pendingSceneIsCurrent) {
        state.pendingSceneStyle = null;
      }
    }
    if (!overlayWasReady && !requestedSceneIsCurrent && !pendingSceneIsCurrent) {
      requestScene(plannedScene, mode, true);
    } else if (
      overlayWasReady &&
      !requestedSceneIsCurrent &&
      !pendingSceneIsCurrent &&
      !activeSceneIsPlanned
    ) {
      requestScene(plannedScene, mode);
    }

    const landingMountTargets = [...document.querySelectorAll([
      '[data-feature="game-source"]',
      '[data-testid="home-icon"]',
      '[data-vscode-context*="supportsNewChatMenu"] [role="main"]'
    ].join(','))];
    state.transcriptOcclusion.refresh();
    const standardResizeTargets = [
      workspace,
      ...topbarTargets,
      ...composerTargets,
      ...sidebarTargets,
      ...rightPanelTargets,
      ...pageTargets,
      ...landingMountTargets
    ];
    state.standardResizeTargets = new Set(standardResizeTargets);
    setResizeTargets([...standardResizeTargets, ...state.transcriptOcclusion.resizeTargets()]);
    state.lastRefreshDurationMs = performance.now() - refreshStartedAt;
    state.maxRefreshDurationMs = Math.max(state.maxRefreshDurationMs || 0, state.lastRefreshDurationMs);
  };

  let resolveInitialReady;
  const initialReady = new Promise(resolve => {
    resolveInitialReady = resolve;
  });
  const storedSceneState = readSceneState();
  // An explicit lock (including the previous renderer's) has priority.
  // Old unlocked cursors recorded no preference about changing on navigation.
  // Only an explicit Ctrl+Alt+K release opts back into that behavior.
  const followSurface = previous?.followSurface ?? storedSceneState.followSurface;
  let initialLock = previousBackgroundLock ?? storedSceneState.lock;
  if (!initialLock && !followSurface) {
    const theme = getComputedStyle(root);
    const scene = Number.parseInt(theme.getPropertyValue('--forge-fixed-scene'), 10);
    const mode = theme.getPropertyValue('--forge-fixed-mode').trim();
    if ((mode === 'battle' || mode === 'scenery') && readSceneChoices(mode).includes(scene)) {
      initialLock = { mode, scene };
    }
  }
  const state = {
    revision: payload.runtimeRevision,
    sourceFingerprint: payload.sourceFingerprint,
    observer: null,
    resizeObserver: null,
    observedResizeTargets: [],
    standardResizeTargets: new Set(),
    lastRefreshAt: 0,
    timer: 0,
    timerDueAt: 0,
    hiddenDirty: false,
    firstPaintRefreshQueued: false,
    disposed: false,
    routeTimers: new Set(),
    backgroundDecks: storedSceneState.decks,
    selectedScenes: storedSceneState.selections,
    followSurface,
    backgroundLocked: Boolean(initialLock),
    lockedMode: initialLock?.mode ?? null,
    lockedScene: initialLock?.scene ?? null,
    pendingBackgroundMode: null,
    pendingBackgroundDirection: 1,
    manualBackgroundMode: previous?.manualBackgroundMode === 'battle' || previous?.manualBackgroundMode === 'scenery'
      ? previous.manualBackgroundMode
      : null,
    automaticBackgroundMode: null,
    landingQuoteVisible: previousLandingQuoteVisible,
    nativeTheme: initialNativeTheme,
    selfManagedLandingAria: new WeakSet(),
    lastSurface: previous?.lastSurface === 'landing' || previous?.lastSurface === 'thread'
      ? previous.lastSurface
      : null,
    lastRouteHref: typeof previous?.lastRouteHref === 'string'
      ? previous.lastRouteHref
      : location.href,
    sceneKey: null,
    currentScene: null,
    currentMode: null,
    activeLayer: 0,
    transitionInFlight: false,
    transitionTimer: 0,
    transitionArmTimer: 0,
    transitionArmed: false,
    transitionFrameA: 0,
    transitionFrameB: 0,
    transitionEndLayer: null,
    transitionEndHandler: null,
    pendingSceneStyle: null,
    requestedSceneKey: null,
    requestedScene: null,
    sceneRequestToken: 0,
    preloadRequests: new Map(),
    decodedSources: new Set(),
    overlayGeneration: 0,
    refreshCount: 0,
    renderCount: 0,
    resolveInitialReady,
    refresh,
    nextBackground: null,
    previousBackground: null,
    toggleBackgroundMode: null,
    toggleBackgroundLock: null,
    toggleLandingQuote: null,
    nativeThemeObserver: null,
    dispose: null
  };
  root.dataset.forgeLandingQuoteVisible = state.landingQuoteVisible ? 'true' : 'false';
  root.dataset.forgeBackgroundLocked = state.backgroundLocked ? 'true' : 'false';
  root.dataset.forgeNativeTheme = state.nativeTheme;
  const persistSceneState = () => writeSceneState(state);
  const updateLockedScene = (mode, scene) => {
    if (!state.backgroundLocked) return;
    state.lockedMode = mode;
    state.lockedScene = scene;
    persistSceneState();
  };
  const stepBackground = (requestedMode, direction = 1) => {
    const mode = requestedMode === 'battle' || requestedMode === 'scenery'
      ? requestedMode
      : (
          (state.backgroundLocked && state.lockedMode) ||
          state.manualBackgroundMode ||
          state.automaticBackgroundMode ||
          (root.dataset.forgeMode === 'scenery' || state.currentMode === 'scenery' ? 'scenery' : 'battle')
        );
    const step = direction < 0 ? -1 : 1;
    if (document.hidden) {
      if (state.pendingBackgroundMode === null) {
        state.pendingBackgroundMode = mode;
        state.pendingBackgroundDirection = step;
      }
      state.hiddenDirty = true;
      return false;
    }
    const scene = stepSceneSelection(mode, readSceneChoices(mode), step);
    updateLockedScene(mode, scene);
    if (state.backgroundLocked) root.dataset.forgeMode = mode;
    if (root.dataset.forgeMode === mode) requestScene(scene, mode);
    return true;
  };
  const nextBackground = requestedMode => stepBackground(requestedMode, 1);
  const previousBackground = requestedMode => stepBackground(requestedMode, -1);
  const toggleBackgroundMode = () => {
    if (document.hidden) {
      state.hiddenDirty = true;
      return false;
    }
    const visibleMode = root.dataset.forgeMode === 'scenery' || state.currentMode === 'scenery'
      ? 'scenery'
      : 'battle';
    const mode = visibleMode === 'battle' ? 'scenery' : 'battle';
    const safeChoices = readSceneChoices(mode);
    ensureSceneSelection(mode, safeChoices);
    state.manualBackgroundMode = mode === state.automaticBackgroundMode ? null : mode;
    updateLockedScene(mode, state.selectedScenes[mode]);
    root.dataset.forgeMode = mode;
    requestScene(state.selectedScenes[mode], mode);
    return true;
  };
  const toggleBackgroundLock = () => {
    if (state.backgroundLocked) {
      /*
       * A manual F/B/C request may still be decoding under the lock. Invalidate
       * it before exposing the unlocked state, otherwise that stale locked-mode
       * image can commit once and flash before the current surface default wins.
       */
      if (state.requestedScene || state.preloadRequests.size) {
        state.sceneRequestToken += 1;
        state.requestedSceneKey = null;
        state.requestedScene = null;
        state.preloadRequests.forEach(request => request.cancel());
        state.preloadRequests.clear();
      }
      state.pendingSceneStyle = null;
      state.pendingBackgroundMode = null;
      state.pendingBackgroundDirection = 1;
      state.backgroundLocked = false;
      state.followSurface = true;
      state.lockedMode = null;
      state.lockedScene = null;
      state.manualBackgroundMode = null;
      root.dataset.forgeBackgroundLocked = 'false';
      persistSceneState();
      scheduleRefresh(0);
      return false;
    }
    /*
     * Once a scene has committed, currentScene already points at the incoming
     * layer even while its fade is still running. Lock that committed target
     * and let the one in-flight transition finish. Only an uncommitted decode
     * or queued follow-up intent is cancelled below.
     */
    const mode = state.currentMode === 'battle' || state.currentMode === 'scenery'
      ? state.currentMode
      : (root.dataset.forgeMode === 'scenery' ? 'scenery' : 'battle');
    const safeChoices = readSceneChoices(mode);
    ensureSceneSelection(mode, safeChoices);
    const scene = Number.isInteger(state.currentScene) && safeChoices.includes(state.currentScene)
      ? state.currentScene
      : state.selectedScenes[mode];
    if (state.requestedScene || state.preloadRequests.size) {
      state.sceneRequestToken += 1;
      state.requestedSceneKey = null;
      state.requestedScene = null;
      state.preloadRequests.forEach(request => request.cancel());
      state.preloadRequests.clear();
    }
    state.pendingSceneStyle = null;
    state.pendingBackgroundMode = null;
    state.pendingBackgroundDirection = 1;
    state.backgroundLocked = true;
    state.followSurface = false;
    state.lockedMode = mode;
    state.lockedScene = scene;
    state.manualBackgroundMode = mode === state.automaticBackgroundMode ? null : mode;
    state.selectedScenes[mode] = scene;
    root.dataset.forgeMode = mode;
    root.dataset.forgeBackgroundLocked = 'true';
    persistSceneState();
    return true;
  };
  const toggleLandingQuote = () => {
    state.landingQuoteVisible = !state.landingQuoteVisible;
    root.dataset.forgeLandingQuoteVisible = state.landingQuoteVisible ? 'true' : 'false';
    const landingTitle = findLandingTitle(findWorkspace());
    if (landingTitle) applyLandingTitleCopy(landingTitle);
    return state.landingQuoteVisible;
  };
  state.nextBackground = nextBackground;
  state.previousBackground = previousBackground;
  state.toggleBackgroundMode = toggleBackgroundMode;
  state.toggleBackgroundLock = toggleBackgroundLock;
  state.toggleLandingQuote = toggleLandingQuote;
  const pendingRegions = new Set();
  const scheduleRefresh = (maximumDelay, regions = ['all']) => {
    regions.forEach(region => pendingRegions.add(region));
    if (document.hidden) {
      state.hiddenDirty = true;
      return;
    }
    const elapsed = performance.now() - state.lastRefreshAt;
    const naturalDelay = Math.max(140, 520 - elapsed);
    const delay = Number.isFinite(maximumDelay)
      ? Math.min(naturalDelay, Math.max(0, maximumDelay))
      : naturalDelay;
    const dueAt = performance.now() + delay;
    if (state.timer) {
      if (state.timerDueAt <= dueAt + 1) return;
      clearTimeout(state.timer);
    }
    state.timerDueAt = dueAt;
    state.timer = window.setTimeout(() => {
      state.timer = 0;
      state.timerDueAt = 0;
      if (document.hidden) {
        state.hiddenDirty = true;
        return;
      }
      const regions = new Set(pendingRegions);
      pendingRegions.clear();
      refresh(regions);
    }, delay);
  };
  const handleVisibilityChange = () => {
    if (document.hidden) {
      if (state.timer) clearTimeout(state.timer);
      state.timer = 0;
      state.timerDueAt = 0;
      state.hiddenDirty = true;
      if (state.requestedScene || state.preloadRequests.size) {
        state.sceneRequestToken += 1;
        state.requestedSceneKey = null;
        state.requestedScene = null;
        state.preloadRequests.forEach(request => request.cancel());
        state.preloadRequests.clear();
      }
      return;
    }
    const hiddenDirty = state.hiddenDirty;
    const pendingBackgroundMode = state.pendingBackgroundMode;
    const pendingBackgroundDirection = state.pendingBackgroundDirection;
    state.hiddenDirty = false;
    state.pendingBackgroundMode = null;
    state.pendingBackgroundDirection = 1;
    if (pendingBackgroundMode) stepBackground(pendingBackgroundMode, pendingBackgroundDirection);
    if (hiddenDirty || pendingBackgroundMode) scheduleRefresh(0);
  };
  const queueRefreshes = delays => {
    /*
     * Only the newest navigation/submit needs bounded follow-up probes. Rapid
     * clicks must not retain one timer set per event until every old deadline.
     */
    state.routeTimers.forEach(timer => clearTimeout(timer));
    state.routeTimers.clear();
    scheduleRefresh();
    for (const delay of delays) {
      const timer = window.setTimeout(() => {
        state.routeTimers.delete(timer);
        scheduleRefresh(0);
      }, delay);
      state.routeTimers.add(timer);
    }
  };
  const scheduleNavigationRefresh = event => {
    const target = event.target instanceof Element
      ? event.target.closest('button, a, [role="button"], [role="treeitem"]')
      : null;
    if (!target) return;
    const label = textOf(target);
    const newTask = exactNewTask(label);
    const insideComposer = Boolean(target.closest(
      '[data-thread-find-composer="true"], .composer-surface-chrome, [data-composer-surface-variant]'
    ));
    const composerSubmit = insideComposer && (
      target.matches('button[type="submit"], [data-testid="send-button"]') ||
      /^(?:发送|提交|Send(?: message)?|Submit)$/iu.test(target.getAttribute('aria-label') || label)
    );
    const sidebarNavigation = Boolean(target.closest([
      '[data-app-action-sidebar-project-row]',
      '[data-app-action-sidebar-thread-row]',
      '[data-project-row]',
      '[data-sidebar-project-row]',
      '[data-sidebar-thread-row]',
      '[data-root-thread-row]'
    ].join(',')));
    const possibleNavigation = newTask ||
      sidebarNavigation ||
      target.matches('a[href], [role="treeitem"], [aria-current], [aria-selected], [data-sidebar-destination]') ||
      target.closest('a[href], [role="treeitem"]');
    if (!possibleNavigation && !composerSubmit) return;
    queueRefreshes(composerSubmit ? [320, 1100] : [360]);
  };
  const scheduleComposerKeyboardSubmit = event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target?.closest(
      '[data-thread-find-composer="true"], .composer-surface-chrome, [data-composer-surface-variant]'
    )) return;
    queueRefreshes([320, 1100]);
  };
  const handleThemeKeyboardShortcut = event => {
    if (!event.ctrlKey || !event.altKey || event.shiftKey || event.metaKey) return;
    const key = String(event.key || '').toLowerCase();
    const toggleMode = key === 'c' || event.code === 'KeyC';
    const toggleLock = key === 'k' || event.code === 'KeyK';
    const toggleQuote = key === 't' || event.code === 'KeyT';
    const direction = key === 'f' || event.code === 'KeyF'
      ? 1
      : (key === 'b' || event.code === 'KeyB' ? -1 : 0);
    if (!direction && !toggleMode && !toggleLock && !toggleQuote) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (toggleLock) toggleBackgroundLock();
    else if (toggleQuote) toggleLandingQuote();
    else if (toggleMode) toggleBackgroundMode();
    else if (direction < 0) previousBackground();
    else nextBackground();
  };
  const routeEventName = 'wukong-codex-theme-route-v13';
  const scheduleRouteRefresh = () => {
    // Mounted structures are observed directly; keep only one fallback for
    // routes whose content arrives asynchronously without a recognised root.
    queueRefreshes([720]);
  };
  const originalPushState = history.pushState;
  const originalReplaceState = history.replaceState;
  const notifyRoute = () => window.dispatchEvent(new Event(routeEventName));
  history.pushState = function (...args) {
    const previousHref = location.href;
    const result = originalPushState.apply(this, args);
    if (location.href !== previousHref) notifyRoute();
    return result;
  };
  history.replaceState = function (...args) {
    const previousHref = location.href;
    const result = originalReplaceState.apply(this, args);
    if (location.href !== previousHref) notifyRoute();
    return result;
  };

  const surfaceSignalSelector = [
    selectors.landing,
    selectors.homeIcon,
    selectors.messaging,
    selectors.messagingRoot,
    selectors.main,
    selectors.mainContent,
    selectors.pageShell,
    selectors.conversationHost,
    selectors.conversation,
    selectors.turns
  ].join(',');
  const refreshStructureSelector = [
    selectors.fullViewToggle,
    selectors.settings,
    selectors.catalogHeader,
    selectors.sidebar,
    selectors.composerRail,
    selectors.composerRailItem,
    selectors.summary,
    '[class~="group/application-menu-top-bar"]',
    '[class~="group/application-menu-top-bar"] button[aria-haspopup="menu"][aria-expanded]',
    '.application-menu',
    selectors.composerFind,
    selectors.footer,
    selectors.composer,
    selectors.composerPortal,
    selectors.composerSurface,
    selectors.composerNavigation,
    '[data-pip-obstacle="thread-summary-panel"]',
    '[data-slot^="thread-summary-panel-"]',
    '[role="menu"]',
    '[role="listbox"]',
    '[role="tooltip"]',
    '[role="dialog"]',
    '[role="alertdialog"]',
    '[role="menuitem"]',
    '[role="menuitemradio"]',
    '[role="menuitemcheckbox"]',
    '[role="option"]',
    '[data-composer-overlay-floating-ui="true"]',
    '.composer-home-top-menu',
    '#scheduled-page-search',
    '#plugins-store-page-search',
    '.app-shell-left-panel',
    '[data-testid="app-shell-floating-left-panel"]',
    '[data-app-action-sidebar-scroll]',
    '[data-app-action-sidebar-section]',
    '[data-app-action-sidebar-section-heading]',
    '[data-app-action-sidebar-project-row]',
    '[data-app-action-sidebar-project-list-id]',
    '[data-app-action-sidebar-thread-row]',
    '.vertical-scroll-fade-mask',
    '[data-project-row]',
    '[data-sidebar-project-row]',
    '[data-sidebar-thread-row]',
    '[data-root-thread-row]',
    '.app-shell-left-panel button',
    '.app-shell-left-panel a[href]',
    '[role="treeitem"]'
  ].join(',');
  const nodeTouchesSurfaceSignal = node => (
    node.nodeType === Node.ELEMENT_NODE &&
    (node.matches(surfaceSignalSelector) || Boolean(node.querySelector(surfaceSignalSelector)))
  );
  const recordTouchesSurfaceSignal = record => {
    const target = record.target instanceof Element
      ? record.target
      : record.target?.parentElement;
    if (record.type === 'attributes') return Boolean(target?.matches(surfaceSignalSelector));
    return [...record.addedNodes, ...record.removedNodes].some(nodeTouchesSurfaceSignal);
  };
  const nodeTouchesThemeStructure = node => {
    if (node.nodeType !== Node.ELEMENT_NODE) return false;
    if (node.id === 'wukong-codex-theme-background') return true;
    if (node.matches('[data-forge-owned], [data-forge-owned] *')) return false;
    return node.matches(refreshStructureSelector) || Boolean(node.querySelector(refreshStructureSelector));
  };
  const nodeIsWithinThemeStructure = node => {
    if (node.nodeType !== Node.ELEMENT_NODE) return false;
    if (node.matches('[data-forge-owned], [data-forge-owned] *')) return false;
    return node.matches(refreshStructureSelector) || Boolean(node.closest(refreshStructureSelector));
  };
  const composerBoundarySelector = [
    selectors.composer,
    selectors.composerFind,
    selectors.footer,
    selectors.composerSurface,
    selectors.composerPortal
  ].join(',');
  const composerSignalSelector = [
    selectors.composerRail,
    selectors.composerRailItem,
    selectors.composer,
    selectors.footer,
    selectors.composerSurface,
    selectors.composerPortal,
    selectors.utilityScroll,
    selectors.composerNavigation,
    '[data-composer-overlay-floating-ui="true"]',
    '.composer-home-top-menu',
    '[data-composer-rail-item] .vertical-scroll-fade-mask',
    'button.size-token-button-composer'
  ].join(',');
  const nodeTouchesComposerSignal = node => (
    node.nodeType === Node.ELEMENT_NODE &&
    (
      node.matches(composerSignalSelector) ||
      Boolean(node.querySelector(composerSignalSelector))
    )
  );
  const recordTouchesComposerSignal = record => {
    const target = record.target instanceof Element
      ? record.target
      : record.target?.parentElement;
    if (!target?.closest(composerBoundarySelector)) return false;
    if (record.type === 'attributes') return target.matches(composerSignalSelector);
    return (
      target.matches(composerSignalSelector) ||
      [...record.addedNodes, ...record.removedNodes].some(nodeTouchesComposerSignal)
    );
  };
  const firstPaintStructureSelector = [
    selectors.settings,
    selectors.sidebar,
    selectors.composerRail,
    selectors.composerRailItem,
    selectors.summary,
    selectors.composer,
    selectors.composerFind,
    selectors.footer,
    selectors.composerSurface,
    selectors.composerPortal,
    selectors.utilityScroll,
    '[data-composer-navigation-target="workspace-project"]',
    '[data-composer-navigation-target="environment"]',
    '[data-composer-navigation-target="run-location"]',
    '[data-composer-navigation-target="branch"]',
    '[data-composer-navigation-target="starting-state"]',
    '[data-composer-overlay-floating-ui="true"]',
    '.composer-home-top-menu',
    '[data-pip-obstacle="thread-summary-panel"]',
    '.app-shell-left-panel',
    '[data-testid="app-shell-floating-left-panel"]',
    selectors.floatingSidebar
  ].join(',');
  const nodeMountsFirstPaintStructure = node => (
    node.nodeType === Node.ELEMENT_NODE &&
    !node.matches('[data-forge-owned], [data-forge-owned] *') &&
    (
      node.matches(firstPaintStructureSelector) ||
      Boolean(node.querySelector(firstPaintStructureSelector))
    )
  );
  const recordMountsFirstPaintStructure = record => {
    if (record.type !== 'childList') return false;
    const addedElements = [...record.addedNodes].filter(node => (
      node.nodeType === Node.ELEMENT_NODE &&
      !node.matches('[data-forge-owned], [data-forge-owned] *')
    ));
    if (addedElements.some(nodeMountsFirstPaintStructure)) return true;
    if (addedElements.some(nodeTouchesSurfaceSignal)) return true;
    const target = record.target instanceof Element
      ? record.target
      : record.target?.parentElement;
    if (!target?.closest(firstPaintStructureSelector)) return false;
    return (
      addedElements.length > 0 && (
        !target.closest(composerBoundarySelector) ||
        target.matches(composerSignalSelector) ||
        addedElements.some(nodeTouchesComposerSignal)
      )
    );
  };
  const scheduleFirstPaintRefresh = regions => {
    // Native selectors paint composer/portal surfaces immediately. Full geometry
    // reconciliation no longer blocks the click's microtask checkpoint.
    if (!state.disposed) scheduleRefresh(80, regions);
  };
  const changedRegion = node => {
    if (!(node instanceof Element)) node = node?.parentElement;
    if (!node) return null;
    if (node.closest('[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], [role="tooltip"], [class*="ComposerTopMenuPanel"]')) return 'overlay';
    if (node.closest(composerBoundarySelector)) return 'composer';
    if (node.closest(sidebarShellSelector)) return 'sidebar';
    if (node.closest(selectors.summary)) return 'right';
    return null;
  };
  const mutationRegions = records => {
    const regions = new Set();
    for (const record of records) {
      if (recordTouchesSurfaceSignal(record)) {
        // New turns/streaming mounts do not change the surrounding navigation.
        // refresh() still invalidates every region on a route/surface change.
        if (state.lastSurface !== 'thread' || state.lastRouteHref !== location.href) return ['all'];
        regions.add('composer');
        regions.add('right');
        regions.add('page');
        continue;
      }
      if (record.type === 'attributes' && record.attributeName === 'aria-expanded' &&
          record.target.matches('button[aria-haspopup]')) {
        regions.add('overlay');
        if (!record.target.closest(composerBoundarySelector)) regions.add('topbar');
        continue;
      }
      const region = changedRegion(record.target);
      if (region) { regions.add(region); continue; }
      const nodes = [...record.addedNodes, ...record.removedNodes];
      if (!nodes.length) return ['all'];
      for (const node of nodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        const mountedRegion = changedRegion(node);
        if (!mountedRegion) return ['all'];
        regions.add(mountedRegion);
      }
    }
    return regions.size ? [...regions] : ['all'];
  };
  const touchesFullViewToggle = node => node instanceof Element &&
    (node.matches(selectors.fullViewToggle) || Boolean(node.querySelector(selectors.fullViewToggle)));
  const observer = new MutationObserver(records => {
    const fullViewStructureChanged = records.some(record => record.type === 'attributes'
      ? ['aria-pressed', 'hidden', 'aria-hidden', 'inert'].includes(record.attributeName) && touchesFullViewToggle(record.target)
      : record.type === 'childList' && [...record.addedNodes, ...record.removedNodes].some(touchesFullViewToggle));
    // React replaces the page paint host when entering/leaving settings.
    // Reattach decoded layers before the browser paints, not in the delayed
    // region scan (80-520ms later), which exposes an unthemed frame.
    if (!state.disposed && state.backgroundOverlay && (
      !state.backgroundOverlay.isConnected || fullViewStructureChanged || records.some(record => record.type === 'attributes' &&
        (['data-app-shell-active-page', 'data-app-shell-unified-tab-strip', 'data-app-shell-workspace-layout',
          'data-app-shell-header-placement', 'data-app-shell-page-surface'].includes(record.attributeName) ||
          (record.attributeName === 'aria-pressed' && record.target.matches(selectors.fullViewToggle))))
    )) {
      ensureBackground();
    }
    const observedRecords = records.filter(record => {
      // Streaming inline Markdown is entirely owned by React. Its text/span
      // updates cannot change our paint boundaries. Keep structural cards,
      // composers and portals on the regular path, including newly mounted ones.
      const target = record.target instanceof Element ? record.target : record.target?.parentElement;
      if (state.lastSurface === 'thread' && state.lastRouteHref === location.href &&
          target?.closest('[data-markdown-text-style]') &&
          !target.closest('[data-markdown-copy="code-block"]') &&
          record.type === 'childList' &&
          [...record.addedNodes, ...record.removedNodes].every(node =>
            node.nodeType === Node.TEXT_NODE || (node instanceof Element &&
              node.matches('span, strong, em, b, i, a, br, code') &&
              !node.querySelector('div, section, button, input, [role], [data-markdown-copy]')))) return false;
      if (
        record.type === 'attributes' &&
        record.attributeName === 'aria-label' &&
        record.target instanceof Element &&
        state.selfManagedLandingAria.has(record.target)
      ) {
        state.selfManagedLandingAria.delete(record.target);
        return false;
      }
      return true;
    });
    if (!observedRecords.length) return;
    if (observedRecords.some(record => (
      record.target?.id === 'wukong-codex-theme-background' ||
      [...record.removedNodes].some(node => node.nodeType === Node.ELEMENT_NODE && node.id === 'wukong-codex-theme-background')
    )) && !document.getElementById('wukong-codex-theme-background')) delete root.dataset.forgeBackgroundReady;
    const firstPaintStructureMounted = observedRecords.some(recordMountsFirstPaintStructure);
    const composerSignalChanged = observedRecords.some(recordTouchesComposerSignal);
    const otherThemeStructureChanged = observedRecords.some(record => {
      if (recordTouchesSurfaceSignal(record)) return true;
      const target = record.target instanceof Element
        ? record.target
        : record.target?.parentElement;
      if (target?.closest(composerBoundarySelector)) return false;
      return record.type === 'attributes'
        ? (
            nodeTouchesThemeStructure(record.target) ||
            Boolean(record.target.closest?.(sidebarShellSelector))
          )
        : (
            nodeIsWithinThemeStructure(record.target) ||
            [...record.addedNodes, ...record.removedNodes].some(nodeTouchesThemeStructure)
          );
    });
    if (firstPaintStructureMounted) {
      scheduleFirstPaintRefresh(mutationRegions(observedRecords));
    } else if (composerSignalChanged || otherThemeStructureChanged) {
      scheduleRefresh(composerSignalChanged ? 140 : undefined, mutationRegions(observedRecords));
    }
  });
  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(entries => {
    state.transcriptOcclusion.handleResize(entries);
    const standardEntries = entries.filter(entry => state.standardResizeTargets.has(entry.target));
    if (!standardEntries.length) return;
    const regions = standardEntries.map(entry => changedRegion(entry.target));
    scheduleRefresh(undefined, regions.every(Boolean) ? regions : ['all']);
  }) : null;
  const syncNativeTheme = () => {
    const nativeTheme = detectNativeTheme();
    if (nativeTheme === state.nativeTheme && root.dataset.forgeNativeTheme === nativeTheme) return;
    state.nativeTheme = nativeTheme;
    root.dataset.forgeNativeTheme = nativeTheme;
  };
  const nativeThemeObserver = new MutationObserver(syncNativeTheme);
  nativeThemeObserver.observe(root, {
    attributes: true,
    attributeFilter: ['class', 'data-theme', 'data-color-theme', 'data-color-scheme', 'data-mode', 'style']
  });
  const systemThemeMedia = window.matchMedia?.('(prefers-color-scheme: dark)') || null;
  systemThemeMedia?.addEventListener?.('change', syncNativeTheme);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [
      'aria-current',
      'aria-selected',
      'aria-expanded',
      'aria-pressed',
      'aria-label',
      'aria-disabled',
      'aria-hidden',
      'disabled',
      'hidden',
      'inert',
      'title',
      'data-state',
      'data-composer-rail-item',
      'data-composer-rail-placement',
      'data-summary-panel-variant',
      'data-app-shell-active-page',
      'data-app-shell-unified-tab-strip',
      'data-app-shell-workspace-layout',
      'data-app-shell-header-placement',
      'data-app-shell-page-surface',
      'data-disabled',
      'data-app-action-sidebar-thread-active',
      'data-app-action-sidebar-project-collapsed'
    ]
  });
  window.addEventListener('popstate', scheduleRouteRefresh);
  window.addEventListener('hashchange', scheduleRouteRefresh);
  window.addEventListener(routeEventName, scheduleRouteRefresh);
  window.addEventListener('resize', scheduleRefresh);
  window.visualViewport?.addEventListener('resize', scheduleRefresh);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  document.addEventListener('click', scheduleNavigationRefresh, true);
  document.addEventListener('keydown', scheduleComposerKeyboardSubmit, true);
  document.addEventListener('keydown', handleThemeKeyboardShortcut, true);
  state.observer = observer;
  state.nativeThemeObserver = nativeThemeObserver;
  state.resizeObserver = resizeObserver;
  state.dispose = () => {
    state.disposed = true;
    state.transcriptOcclusion.dispose();
    regionCache.clear();
    pendingRegions.clear();
    root.style.removeProperty('--forge-shell-dark-alpha');
    root.style.removeProperty('--forge-shell-light-alpha');
    root.style.removeProperty('--forge-sidebar-sampled-color');
    delete root.dataset.forgeSidebarInk;
    delete root.dataset.forgeBackgroundPlacement;
    state.firstPaintRefreshQueued = false;
    window.removeEventListener('popstate', scheduleRouteRefresh);
    window.removeEventListener('hashchange', scheduleRouteRefresh);
    window.removeEventListener(routeEventName, scheduleRouteRefresh);
    window.removeEventListener('resize', scheduleRefresh);
    window.visualViewport?.removeEventListener('resize', scheduleRefresh);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    document.removeEventListener('click', scheduleNavigationRefresh, true);
    document.removeEventListener('keydown', scheduleComposerKeyboardSubmit, true);
    document.removeEventListener('keydown', handleThemeKeyboardShortcut, true);
    systemThemeMedia?.removeEventListener?.('change', syncNativeTheme);
    observer.disconnect();
    nativeThemeObserver.disconnect();
    resizeObserver?.disconnect();
    if (state.timer) clearTimeout(state.timer);
    clearTransitionControls();
    state.sceneRequestToken += 1;
    state.requestedSceneKey = null;
    state.requestedScene = null;
    state.pendingSceneStyle = null;
    state.resolveInitialReady?.(false);
    state.resolveInitialReady = null;
    state.preloadRequests.forEach(request => request.cancel());
    state.preloadRequests.clear();
    (state.backgroundOverlay || document.getElementById('wukong-codex-theme-background'))
      ?.querySelectorAll(':scope > [data-forge-background-layer]').forEach(clearLayer);
    state.backgroundOverlay?.remove();
    state.backgroundOverlay = null;
    state.routeTimers.forEach(timer => clearTimeout(timer));
    state.routeTimers.clear();
    if (history.pushState === state.patchedPushState) history.pushState = originalPushState;
    if (history.replaceState === state.patchedReplaceState) history.replaceState = originalReplaceState;
    document.getElementById('wukong-forge-pet-overlay')?.remove();
    document.getElementById('wukong-forge-motif-overlay')?.remove();
    document.getElementById('wukong-codex-theme-background')?.remove();
    delete root.dataset.forgeLandingQuoteVisible;
    delete root.dataset.forgeBackgroundLocked;
    delete root.dataset.forgeNativeTheme;
    delete root.dataset.forgePaperMaterial;
    delete root.dataset.forgeSettingsVeil;
    clearRetiredPalette();
    return state.pluginSuggestions?.dispose();
  };
  state.patchedPushState = history.pushState;
  state.patchedReplaceState = history.replaceState;
  window[runtimeKey] = state;
  state.pluginSuggestions = createPluginTheme(document);
  state.transcriptOcclusion = createOcclusion({ document, getComputedStyle,
    requestAnimationFrame: callback => window.requestAnimationFrame(callback),
    cancelAnimationFrame: frame => window.cancelAnimationFrame(frame) });
  refresh();
  /*
   * Bounded startup probes cover React mounting the home hero after the first
   * runtime pass. They stop after 420 ms and do not become a polling loop.
   */
  queueRefreshes([120, 420]);
  return initialReady;
}

// Material-only hot updates keep scene variables and the existing runtime/layers.
// Replacing the style with CSS alone drops wallpaper data and can trigger recovery.
export function makeStyleUpdateExpression({ styleSheet, variables }) {
  if (typeof styleSheet !== 'string' || typeof variables !== 'string' || !variables.trim()) {
    throw new Error('Style updates require both CSS and scene variables');
  }
  return `(() => {
    const style = document.getElementById('wukong-codex-theme-style');
    if (!style || !window.__wukongCodexThemeRuntimeV13) throw Error('Active theme required');
    const next = ${JSON.stringify(`${styleSheet}\n${variables}`)};
    if (style.textContent !== next) style.textContent = next;
    const sceneVariables = document.getElementById('wukong-codex-theme-scene-variables');
    if (sceneVariables) sceneVariables.textContent = ${JSON.stringify(variables)};
    window.__wukongCodexThemeRuntimeV13.pluginSuggestions?.refresh();
    return { updated: true, timeOrigin: performance.timeOrigin };
  })()`;
}

export function makeApplyExpression({ styleSheet, variables, sourceFingerprint = null }) {
  const payload = JSON.stringify({
    styleSheet,
    variables,
    markClasses: MARK_CLASSES,
    runtimeKey: RUNTIME_KEY,
    runtimeRevision: RUNTIME_REVISION,
    sourceFingerprint,
    retiredRuntimeKeys: RETIRED_RUNTIME_KEYS,
    nativeSelectors: NATIVE_UI_SELECTORS
  });
  return `(${applyRuntime.toString()})(${payload}, ${createNativeUiAdapter.toString()}, ${createPluginSuggestionTheme.toString()}, ${createTranscriptOcclusion.toString()})`;
}

export const THEME_STATE_EXPRESSION = `(() => {
  const overlay = document.getElementById('wukong-codex-theme-background');
  const activeLayer = overlay?.querySelector('[data-forge-background-layer][data-forge-active="true"]') || null;
  const activeImage = activeLayer?.querySelector('[data-forge-background-image]') || null;
  const visible = (${createNativeUiAdapter.toString()})(document, ${JSON.stringify(NATIVE_UI_SELECTORS)}).visible;
  const nativeComposerFrames = [
    ...document.querySelectorAll(
      '[data-thread-find-composer="true"] :is(.composer-surface-chrome, [data-composer-surface-variant])'
    )
  ].filter(frame => (
    visible(frame) &&
    Boolean(frame.querySelector('.ProseMirror[role="textbox"]'))
  ));
  return {
    documentHidden: document.hidden,
    presentation: document.documentElement.dataset.forgePresentation || null,
    styleMedia: document.getElementById('wukong-codex-theme-style')?.media || '',
    backgroundHidden: overlay?.hidden === true,
    stylePresent: Boolean(document.getElementById('wukong-codex-theme-style')),
    rootClass: document.documentElement.classList.contains('forge-ink-mountain'),
    markedElements: document.querySelectorAll('[data-forge-mark]').length,
    ownedNodeCount: document.querySelectorAll('[data-forge-owned]').length,
    backgroundLayerPresent: Boolean(overlay),
    backgroundLayerCount: overlay?.querySelectorAll(':scope > [data-forge-background-layer]').length || 0,
    backgroundActiveLayer: overlay?.dataset.forgeActiveLayer || null,
    backgroundActiveScene: activeLayer?.dataset.forgeScene || null,
    backgroundActiveMode: activeLayer?.dataset.forgeMode || null,
    backgroundActiveImage: activeImage?.dataset.forgeBackgroundSource || '',
    backgroundLoadedLayerCount: overlay
      ? [...overlay.querySelectorAll('[data-forge-background-image]')]
        .filter(image => (
          image.dataset.forgeBackgroundSource &&
          image.getAttribute('src') &&
          image.dataset.forgeDecoded === 'true'
        )).length
      : 0,
    backgroundTransitioning: overlay?.dataset.forgeTransitioning === 'true',
    backgroundReady: document.documentElement.dataset.forgeBackgroundReady === 'true' &&
      overlay?.dataset.forgeReady === 'true',
    preloadInFlight: window.__wukongCodexThemeRuntimeV13?.preloadRequests?.size || 0,
    motifLayerPresent: Boolean(document.getElementById('wukong-forge-motif-overlay')),
    visibleNativeComposerCount: nativeComposerFrames.length,
    visibleThemedComposerCount: nativeComposerFrames.filter(
      frame => frame.classList.contains('forge-composer-frame')
    ).length,
    surface: document.documentElement.dataset.forgeSurface || null,
    mode: document.documentElement.dataset.forgeMode || null,
    scene: document.documentElement.dataset.forgeScene || null,
    backgroundLocked: document.documentElement.dataset.forgeBackgroundLocked === 'true',
    lockedMode: window.__wukongCodexThemeRuntimeV13?.lockedMode || null,
    lockedScene: Number.isInteger(window.__wukongCodexThemeRuntimeV13?.lockedScene)
      ? String(window.__wukongCodexThemeRuntimeV13.lockedScene)
      : null,
    landingQuoteVisible: document.documentElement.dataset.forgeLandingQuoteVisible === 'true',
    nativeTheme: document.documentElement.dataset.forgeNativeTheme || null,
    paperMaterial: document.documentElement.dataset.forgePaperMaterial || null,
    settingsVeil: document.documentElement.dataset.forgeSettingsVeil === 'true',
    refreshCount: window.__wukongCodexThemeRuntimeV13?.refreshCount || 0,
    renderCount: window.__wukongCodexThemeRuntimeV13?.renderCount || 0,
    runtimeRevision: window.__wukongCodexThemeRuntimeV13?.revision || null,
    runtimeV4: Boolean(window.__wukongCodexForgeRuntimeV4),
    runtimeV5: Boolean(window.__wukongCodexForgeRuntimeV5),
    runtimeV6: Boolean(window.__wukongCodexForgeRuntimeV6),
    runtimeV7: Boolean(window.__wukongCodexForgeRuntimeV7),
    runtimeV8: Boolean(window.__wukongCodexForgeRuntimeV8),
    runtimeV9: Boolean(window.__wukongCodexForgeRuntimeV9),
    runtimeV10: Boolean(window.__wukongCodexForgeRuntimeV10),
    runtimeV11: Boolean(window.__wukongCodexForgeRuntimeV11),
    runtimeV12: Boolean(window.__wukongCodexForgeRuntimeV12),
    runtimeV13: Boolean(window.__wukongCodexThemeRuntimeV13)
  };
})()`;

export const ACTIVE_PROBE_EXPRESSION = `(() => {
  const style = document.getElementById('wukong-codex-theme-style');
  const overlay = document.getElementById('wukong-codex-theme-background');
  const layers = overlay?.querySelectorAll(':scope > [data-forge-background-layer]') || [];
  const active = overlay?.querySelector('[data-forge-background-layer][data-forge-active="true"]');
  const image = active?.querySelector('[data-forge-background-image]');
  // Composer nodes may remount before the runtime observer tags them.
  // Their transient paint state must not restart a healthy background runtime.
  return Boolean(
    style &&
    (document.documentElement.dataset.forgePresentation === 'native-full-view'
      ? style.media === 'not all' && overlay?.hidden === true
      : !style.media && overlay?.hidden !== true) &&
    document.documentElement.classList.contains('forge-ink-mountain') &&
    window.__wukongCodexThemeRuntimeV13 &&
    document.documentElement.dataset.forgeBackgroundReady === 'true' &&
    overlay?.dataset.forgeReady === 'true' &&
    layers.length === 2 &&
    active &&
    image?.dataset.forgeBackgroundSource &&
    image.getAttribute('src') &&
    image.dataset.forgeDecoded === 'true'
  );
})()`;

const presentationMatchesState = state => state.presentation === 'native-full-view'
  ? state.styleMedia === 'not all' && state.backgroundHidden === true
  : (!state.styleMedia && state.backgroundHidden !== true);

export const isActiveThemeState = state => Boolean(state) &&
  presentationMatchesState(state) &&
  state.stylePresent === true &&
  state.rootClass === true &&
  state.backgroundLayerPresent === true &&
  state.backgroundLayerCount === 2 &&
  state.backgroundReady === true &&
  ['0', '1'].includes(state.backgroundActiveLayer) &&
  ['landing', 'thread'].includes(state.surface) &&
  ['battle', 'scenery'].includes(state.mode) &&
  /^\d+$/.test(String(state.scene || '')) &&
  state.backgroundActiveScene === state.scene &&
  state.backgroundActiveMode === state.mode &&
  Boolean(state.backgroundActiveImage && state.backgroundActiveImage !== 'none') &&
  state.motifLayerPresent === false &&
  Number.isInteger(state.visibleNativeComposerCount) &&
  Number.isInteger(state.visibleThemedComposerCount) &&
  state.visibleThemedComposerCount === state.visibleNativeComposerCount &&
  state.runtimeV12 === false &&
  state.runtimeV13 === true;

export const isDeferredThemeState = state => Boolean(state) &&
  presentationMatchesState(state) &&
  state.documentHidden === true &&
  state.stylePresent === true &&
  state.rootClass === true &&
  state.backgroundLayerPresent === true &&
  state.backgroundLayerCount === 2 &&
  state.backgroundReady === false &&
  ['landing', 'thread'].includes(state.surface) &&
  ['battle', 'scenery'].includes(state.mode) &&
  state.motifLayerPresent === false &&
  Number.isInteger(state.visibleNativeComposerCount) &&
  Number.isInteger(state.visibleThemedComposerCount) &&
  state.visibleThemedComposerCount === state.visibleNativeComposerCount &&
  state.runtimeV12 === false &&
  state.runtimeV13 === true &&
  state.runtimeRevision === RUNTIME_REVISION;

export const isNativeThemeState = state => Boolean(state) &&
  state.stylePresent === false &&
  state.rootClass === false &&
  state.markedElements === 0 &&
  state.ownedNodeCount === 0 &&
  state.backgroundLayerPresent === false &&
  state.backgroundReady === false &&
  state.motifLayerPresent === false &&
  state.runtimeV4 === false &&
  state.runtimeV5 === false &&
  state.runtimeV6 === false &&
  state.runtimeV7 === false &&
  state.runtimeV8 === false &&
  state.runtimeV9 === false &&
  state.runtimeV10 === false &&
  state.runtimeV11 === false &&
  state.runtimeV12 === false &&
  state.runtimeV13 === false;

export const RESTORE_EXPRESSION = `(async () => {
  document.dispatchEvent(new Event('wukong-codex-transcript-dispose'));
  const guestCleanup = [];
  for (const runtimeKey of [${[...RETIRED_RUNTIME_KEYS, RUNTIME_KEY].map(key => `'${key}'`).join(',')}]) {
    const runtime = window[runtimeKey];
    runtime?.observer?.disconnect();
    runtime?.nativeThemeObserver?.disconnect();
    runtime?.resizeObserver?.disconnect();
    guestCleanup.push(runtime?.dispose?.());
    if (runtime?.timer) clearTimeout(runtime.timer);
    delete window[runtimeKey];
  }
  document.getElementById('wukong-codex-theme-style')?.remove();
  document.getElementById('wukong-codex-theme-scene-variables')?.remove();
  document.getElementById('wukong-forge-style')?.remove();
  document.getElementById('wukong-forge-pet-overlay')?.remove();
  document.getElementById('wukong-forge-motif-overlay')?.remove();
  document.getElementById('wukong-codex-theme-background')?.remove();
  document.getElementById('wukong-forge-background')?.remove();
  document.querySelectorAll('[data-forge-mark]').forEach(element => {
    if (Object.hasOwn(element.dataset, 'forgeOriginalAriaLabel')) {
      const original = element.dataset.forgeOriginalAriaLabel;
      if (original === '__forge_absent__') element.removeAttribute('aria-label');
      else element.setAttribute('aria-label', original);
      delete element.dataset.forgeOriginalAriaLabel;
    }
    delete element.dataset.forgeTitleCopy;
    element.style.removeProperty('--forge-image-viewer-scene');
    element.style.removeProperty('--forge-image-viewer-scene-position');
    element.classList.remove(${MARK_CLASSES.map(name => `'${name}'`).join(',')});
    delete element.dataset.forgeMark;
  });
  document.querySelectorAll('[data-forge-transcript-occlusion]').forEach(element => {
    element.removeAttribute('data-forge-transcript-occlusion');
    element.style.removeProperty('--forge-transcript-mask');
    element.style.removeProperty('--forge-transcript-mask-size');
    element.style.removeProperty('--forge-transcript-mask-y');
  });
  document.documentElement.classList.remove('forge-ink-mountain');
  delete document.documentElement.dataset.forgeSurface;
  delete document.documentElement.dataset.forgeScene;
  delete document.documentElement.dataset.forgeMode;
  delete document.documentElement.dataset.forgeBackgroundReady;
  delete document.documentElement.dataset.forgeBackgroundPlacement;
  delete document.documentElement.dataset.forgePresentation;
  delete document.documentElement.dataset.forgeSidebarInk;
  delete document.documentElement.dataset.forgeBackgroundLocked;
  delete document.documentElement.dataset.forgeLandingQuoteVisible;
  delete document.documentElement.dataset.forgeJournalTone;
  delete document.documentElement.dataset.forgeNativeTheme;
  delete document.documentElement.dataset.forgePaperMaterial;
  delete document.documentElement.dataset.forgeSettingsVeil;
  delete document.documentElement.dataset.forgeWukongSafe;
  delete document.documentElement.dataset.forgeBajieSafe;
  delete document.documentElement.dataset.forgeGourdSafe;
  delete document.documentElement.dataset.forgeGourdPlacement;
  for (const property of [
    '--forge-sidebar-sampled-color',
    '--forge-native-foreground',
    '--forge-native-token-foreground',
    '--forge-native-text-primary',
    '--forge-native-text-secondary',
    '--forge-native-text-tertiary',
    '--forge-native-description',
    '--forge-native-sidebar-foreground',
    '--forge-native-sidebar-token-foreground',
    '--forge-native-sidebar-text-primary',
    '--forge-native-sidebar-text-secondary',
    '--forge-native-sidebar-text-tertiary',
    '--forge-native-sidebar-description'
  ]) document.documentElement.style.removeProperty(property);
  await Promise.all(guestCleanup);
  return true;
})()`;
