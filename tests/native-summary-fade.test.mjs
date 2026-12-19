import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';
import { loadNativeBundle, nativeFunction, presentationHarness } from './native-bundle-current-helper.mjs';
import { chromium } from '@playwright/test';

const theme = fs.readFileSync(new URL('../runtime/wukong-codex-theme-background-v13.css', import.meta.url), 'utf8');
const lock = JSON.parse(fs.readFileSync(new URL('../docs/native-asar-provenance.json', import.meta.url), 'utf8'));
const archive = process.env.CODEX_LOCAL_ASAR || path.join(process.env.ProgramFiles || '', 'WindowsApps', lock.packageDirectoryName, lock.asarRelativePath);
const skip = !fs.existsSync(archive) && 'Requires the audited installed ASAR';
const key = node => node?.name ?? node?.value;
const text = node => node?.type === 'TemplateLiteral' ? node.quasis.map(part => part.value.cooked).join(' ') : node?.type === 'Literal' ? String(node.value) : '';
const prop = (node, name) => node?.type === 'ObjectExpression' ? node.properties.find(item => item.type === 'Property' && key(item.key) === name)?.value : undefined;
const nodes = tree => {
  const result = [];
  const visit = node => {
    if (!node || typeof node !== 'object') return;
    if (typeof node.type === 'string') result.push(node);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === 'object') visit(value);
    }
  };
  visit(tree);
  return result;
};
const ownerFunction = (ast, target) => nodes(ast).filter(node => ['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(node.type) && node.start <= target.start && node.end >= target.end)
  .sort((left, right) => (left.end - left.start) - (right.end - right.start))[0];
const ownNodes = fn => {
  const nested = nodes(fn).filter(node => node !== fn && /^(?:Function|ArrowFunction)/.test(node.type));
  return nodes(fn).filter(node => !nested.some(child => child.start <= node.start && child.end >= node.end));
};
const aliasResolver = fn => {
  const values = new Map();
  for (const node of ownNodes(fn)) {
    const name = node.type === 'VariableDeclarator' && node.id.type === 'Identifier' ? node.id.name
      : node.type === 'AssignmentExpression' && node.left.type === 'Identifier' ? node.left.name : null;
    if (name) values.set(name, [...(values.get(name) || []), node.init || node.right]);
  }
  // Follow compiler-cache aliases only. In particular, do not look through a
  // newly inserted JSX wrapper: the CSS depends on this direct-child relation.
  const matches = (expression, predicate, visited = new Set()) => {
    if (predicate(expression)) return true;
    if (expression?.type !== 'Identifier' || visited.has(expression.name)) return false;
    return (values.get(expression.name) || []).some(value => matches(value, predicate, new Set([...visited, expression.name])));
  };
  return { matches, resolves: (expression, target) => matches(expression, value => value === target) };
};

let cachedNative;
const loadNative = () => {
  if (cachedNative) return cachedNative;
  const bundle = loadNativeBundle({ archive }), harness = presentationHarness(bundle);
  const drift = 'Native summary header paint ownership changed; inspect its renderer and side-panel consumers';
  const records = bundle.findModules(['pointer-events-none sticky top-0 isolate z-10 shrink-0 select-none', 'from-surface-elevated-secondary']);
  assert.equal(records.length, 1, drift);
  const record = records[0], renderer = nativeFunction(record, 'pointer-events-none sticky top-0 isolate z-10 shrink-0 select-none');
  const exported = Object.entries(bundle.exports(record)).find(([, node]) => node === renderer.ast ||
    (renderer.ast.id && node.name === renderer.ast.id.name))?.[0];
  assert.ok(exported, drift);
  const consumers = bundle.findModules([`"${record.id}"`]).map(record => {
    const imported = bundle.imports(record);
    const calls = nodes(record.ast).filter(node => node.type === 'CallExpression' && node.arguments[0]?.type === 'MemberExpression' &&
      imported[node.arguments[0].object.name]?.id === records[0].id && key(node.arguments[0].property) === exported && node.arguments[1]?.type === 'ObjectExpression');
    return { ast: record.ast, calls, record };
  }).filter(record => record.calls.length);
  const summaryRecords = bundle.findModules(['group/summary-panel', '"data-summary-panel-variant"']);
  assert.equal(summaryRecords.length, 1, drift);
  const summary = summaryRecords[0], summaryClasses = nodes(summary.ast).map(text).find(value => value.split(' ').includes('group/summary-panel'));
  assert.ok(summaryClasses, drift);
  const controlMaps = bundle.findModules('controlSurface-').flatMap(record => Object.values(bundle.exports(record))
    .filter(expression => text(prop(expression, 'controlSurface')).startsWith('controlSurface-')));
  assert.equal(controlMaps.length, 1, `${drift}: viewer control CSS map changed`);
  const controlClass = text(prop(controlMaps[0], 'controlSurface')), css = bundle.css(controlClass);
  let nativeMaterial = false;
  postcss.parse(css).walkRules(rule => {
    if (!rule.selector.split(',').some(selector => selector.trim() === '.' + controlClass)) return;
    rule.walkDecls('background', declaration => {
      if (/^linear-gradient\(var\(--color-background-viewer-control\)/.test(declaration.value)) nativeMaterial = true;
    });
  });
  assert.ok(nativeMaterial, `${drift}: viewer control material changed`);
  cachedNative = { bundle, css, render: harness.load(record.id)[exported], consumers, summaryAst: summary.ast, summaryRecord: summary, summaryClasses, controlClass, drift };
  return cachedNative;
};

test('native summary fade retains default, solid and portal branches and the current profile consumer', { skip }, () => {
  const native = loadNative();
  for (const variant of [undefined, 'solid']) for (const fadeOpacity of [undefined, 0, .4, 1]) {
    const direct = native.render({ variant, fadeOpacity, children: null });
    const fade = direct.props.children[0];
    assert.equal(direct.tag, 'div');
    assert.equal(fade.tag, 'div');
    assert.equal(fade.props['aria-hidden'], true);
    assert.equal(fade.props.children, undefined, `${native.drift}: fade must remain decorative and empty`);
    assert.equal(fade.props.style.opacity, fadeOpacity ?? 1);
    assert.match(fade.props.className, /\bfrom-surface-elevated-secondary\b/);
    assert.ok(direct.props.className.includes(variant === 'solid' ? 'h-12 bg-surface-elevated-secondary' : 'h-16'), native.drift);
    const portaled = native.render({ variant, fadeOpacity, children: null, portalContainer: 'header-portal' });
    assert.equal(portaled.tag, '#fragment');
    assert.equal(portaled.props.children[0].props['aria-hidden'], true);
    assert.equal(portaled.props.children[1].tag, '#portal');
    assert.deepEqual(portaled.props.children[1].props.children, direct);
  }
  const calls = native.consumers.flatMap(consumer => consumer.calls);
  assert.equal(calls.length, 1, `${native.drift}: re-audit all consumers when count changes`);
  assert.ok(calls.some(call => text(prop(call.arguments[1], 'variant')) === 'solid' && prop(call.arguments[1], 'children')?.value === null), `${native.drift}: profile identity solid plate missing`);
});

test('native docked summaries and collapsed identity paint remain bound to the current layout', { skip }, () => {
  const native = loadNative();
  const consumer = native.consumers.find(item => item.calls.some(call => text(prop(call.arguments[1], 'variant')) === 'solid'));
  assert.ok(consumer, native.drift);
  const summaryImport = Object.entries(native.bundle.imports(consumer.record)).find(([, imported]) => imported.id === native.summaryRecord.id);
  assert.ok(summaryImport, `${native.drift}: summary Content import/export mapping changed`);
  const registry = nodes(native.summaryAst).find(node => node.type === 'VariableDeclarator' && prop(node.init, 'Content'));
  const summaryExport = Object.entries(native.bundle.exports(native.summaryRecord)).find(([, expression]) => expression.name === registry?.id.name)?.[0];
  const summaryName = summaryImport[0];
  assert.ok(registry && summaryExport, `${native.drift}: summary Content registry changed`);
  const contentFunction = prop(registry.init, 'Content');
  const contentNodes = ownNodes(contentFunction), contentAliases = aliasResolver(contentFunction);
  const contentPaint = contentNodes.find(node => node.type === 'CallExpression' && prop(node.arguments[1], 'data-summary-panel-variant'));
  const variantDefault = contentNodes.find(node => node.type === 'VariableDeclarator' && node.init?.type === 'ConditionalExpression' && text(node.init.consequent) === 'summary');
  assert.ok(contentPaint && variantDefault && contentAliases.resolves(prop(contentPaint.arguments[1], 'data-summary-panel-variant'), variantDefault.init),
    `${native.drift}: Content must retain the semantic owner and default summary variant`);
  const contentParameters = contentNodes.find(node => node.type === 'ObjectPattern' && node.properties.some(property => key(property.key) === 'scrollable'));
  const parameter = name => contentParameters?.properties.find(property => key(property.key) === name)?.value;
  const childrenParameter = parameter('children'), scrollableParameter = parameter('scrollable');
  const scrollableDefault = contentNodes.find(node => node.type === 'VariableDeclarator' && node.init?.type === 'LogicalExpression' &&
    node.init.operator === '||' && node.init.right.name === scrollableParameter?.name && node.init.left.type === 'BinaryExpression' &&
    node.init.left.operator === '===' && [node.init.left.left, node.init.left.right].some(value => value.name === scrollableParameter?.name) && [node.init.left.left, node.init.left.right].some(value => value.type === 'UnaryExpression' && value.operator === 'void'));
  const forwardedChildren = contentNodes.find(node => node.type === 'ConditionalExpression' && node.test?.name === scrollableDefault?.id.name && node.alternate?.name === childrenParameter?.name);
  assert.ok(scrollableDefault && forwardedChildren && contentAliases.resolves(prop(contentPaint.arguments[1], 'children'), forwardedChildren),
    `${native.drift}: non-scrolling Content must forward its children directly inside the semantic summary owner`);
  const isContentTag = tag => tag?.type === 'MemberExpression' && tag.object.type === 'MemberExpression' &&
    tag.object.object.name === summaryName && key(tag.object.property) === summaryExport && key(tag.property) === 'Content';
  const directChild = (call, target, resolves) => {
    const child = prop(call.arguments[1], 'children');
    return child?.type === 'ArrayExpression' ? child.elements.some(element => resolves(element, target)) : resolves(child, target);
  };

  // In docked mode the shell supplies a separate full-height portal host.
  // The card is explicitly unstyled; the rounded island still owns floating paint.
  const unstyled = prop(contentPaint.arguments[1], 'unstyled');
  assert.ok(contentAliases.matches(unstyled, expr => expr?.operator === '||' &&
    expr.right?.operator === '===' && text(expr.right.left) === 'docked'));
  const standalone = nodes(native.summaryAst).find(node => node.type === 'CallExpression' &&
    text(prop(node.arguments[1], 'presentation')) === 'standalone' &&
    text(prop(prop(node.arguments[1], 'paneWidth'), 'storageKey')) === 'app-shell:summary-panel-width');
  assert.ok(standalone && prop(standalone.arguments[1], 'header') && prop(standalone.arguments[1], 'resizeLabel'));
  const host = prop(standalone.arguments[1], 'children');
  assert.equal(text(prop(host.arguments[1], 'className')), 'h-full');
  assert.ok(prop(host.arguments[1], 'ref'));
  const [pane] = native.bundle.findModules(['"data-app-shell-main-pane"', '"data-app-shell-focus-area":"right-panel"']);
  const aside = nodes(pane.ast).find(n => n.type === 'CallExpression' && key(n.arguments[0]?.property) === 'aside' &&
    text(prop(n.arguments[1], 'data-app-shell-focus-area')) === 'right-panel');
  assert.ok(aside && prop(aside.arguments[1], 'inert') && prop(aside.arguments[1], 'aria-hidden') &&
    prop(aside.arguments[1], 'children'), native.drift);

  const solid = consumer.calls.find(call => text(prop(call.arguments[1], 'variant')) === 'solid');
  const profile = ownerFunction(consumer.ast, solid), profileNodes = ownNodes(profile), profileAliases = aliasResolver(profile);
  const hiddenWrapper = profileNodes.find(node => node.type === 'CallExpression' && prop(node.arguments[1], 'aria-hidden')?.type === 'UnaryExpression' &&
    prop(node.arguments[1], 'aria-hidden').operator === '!' && prop(node.arguments[1], 'aria-hidden').argument.value === 0 &&
    directChild(node, solid, profileAliases.resolves));
  assert.ok(hiddenWrapper, `${native.drift}: solid plate must remain a direct child of its aria-hidden wrapper`);
  const stickyOwner = profileNodes.find(node => node.type === 'CallExpression' && profileAliases.matches(prop(node.arguments[1], 'className'), value => {
    const tokens = text(value).split(/\s+/);
    return tokens.includes('pointer-events-none') && tokens.includes('sticky');
  }) &&
    directChild(node, hiddenWrapper, profileAliases.resolves));
  const identity = profileNodes.find(node => node.type === 'CallExpression' && prop(node.arguments[1], 'data-orbit-profile-identity'));
  assert.ok(stickyOwner && identity && directChild(stickyOwner, identity, profileAliases.resolves), `${native.drift}: native profile identity must remain a sibling of decorative paint`);
  const profileContent = profileNodes.find(node => node.type === 'CallExpression' && profileAliases.matches(node.arguments[0], isContentTag) &&
    profileAliases.matches(prop(node.arguments[1], 'variant'), value => text(value) === 'dynamic-isle') &&
    directChild(node, stickyOwner, profileAliases.resolves));
  assert.ok(profileContent, `${native.drift}: collapsed plate must remain inside dynamic-isle Content`);
});

test('docked summary fills the entire pane while viewers and floating islands retain their native shell', { skip }, async () => {
  const { css, summaryClasses } = loadNative();
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 990, height: 480 } });
    await page.setContent(`<html data-forge-background-ready="true"><style>${css}</style><style>
      #root{display:flex} aside{width:330px;height:480px} [data-summary-panel-variant]{height:112px}
    </style><div id="root">
      <aside data-app-shell-focus-area="right-panel"><div class="h-full"><div class="flex h-full min-h-0 flex-col gap-3">
        <div data-summary-panel-variant="summary" class="${summaryClasses}"><button>Example</button></div>
      </div></div></aside>
      <aside data-app-shell-focus-area="right-panel"><div data-summary-panel-variant="summary" class="${summaryClasses} bg-surface-elevated-secondary rounded-2xl"></div></aside>
      <aside data-app-shell-focus-area="right-panel"><div data-viewer-content-fade></div></aside>
    </div></html>`);
    await page.addStyleTag({ content: theme });
    const snapshot = () => page.locator('aside').evaluateAll(els => els.map(el => {
      const rect = el.getBoundingClientRect();
      return { fill: getComputedStyle(el).backgroundColor, geometry: [rect.x, rect.y, rect.width, rect.height] };
    }));
    for (const mode of ['dark', 'light']) {
      await page.evaluate(mode => {
        document.documentElement.classList.remove('forge-ink-mountain');
        Object.assign(document.documentElement.dataset, { theme: mode, forgeNativeTheme: mode });
      }, mode);
      const before = await snapshot();
      await page.evaluate(() => document.documentElement.classList.add('forge-ink-mountain'));
      const after = await snapshot();
      const card = page.locator('[data-summary-panel-variant]').first();
      const tint = await card.evaluate(el => getComputedStyle(el).backgroundColor);
      assert.notEqual(tint, before[0].fill);
      assert.deepEqual(after, [{ ...before[0], fill: tint }, before[1], before[2]]);
      await page.locator('button').click({ trial: true });
      await card.evaluate(el => el.dataset.summaryPanelVariant = 'dynamic-isle');
      assert.deepEqual(await snapshot(), after);
      await card.evaluate(el => el.dataset.summaryPanelVariant = 'summary');
      const dock = page.locator('aside').first();
      await dock.evaluate(el => el.inert = true);
      assert.deepEqual(await snapshot(), before);
      await dock.evaluate(el => el.inert = false);
    }
  } finally { await browser.close(); }
});

const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
const renderedHeader = (native, id, options = {}) => {
  const portals = [];
  const serialize = tree => {
    if (tree == null || tree === false) return '';
    if (Array.isArray(tree)) return tree.map(serialize).join('');
    if (typeof tree !== 'object') return escape(tree);
    const { tag, props } = tree;
    if (tag === '#fragment') return serialize(props.children);
    if (tag === '#portal') { portals.push(serialize(props.children)); return ''; }
    const marker = props.className?.includes('bg-linear-to-b') ? 'fade' : props.className?.includes('sticky') ? 'header' : props['aria-hidden'] ? 'placeholder' : 'control';
    const attributes = Object.entries(props).filter(([name]) => !['children', 'ref', 'style'].includes(name))
      .map(([name, value]) => `${name === 'className' ? 'class' : name}="${escape(value)}"`).join(' ');
    const style = props.style ? ` style="${Object.entries(props.style).map(([name, value]) => `${name}:${value}`).join(';')}"` : '';
    return `<${tag} id="${id}-${marker}" ${attributes}${style}>${serialize(props.children)}</${tag}>`;
  };
  const result = serialize(native.render({ ...options, children: { tag: 'button', props: { className: `pointer-events-auto ${native.controlClass} bg-surface-elevated-secondary`, children: 'Back to profile' } } }));
  return `${result}${portals.length ? `<div class="pointer-events-none absolute inset-x-0 top-0 z-10 px-6">${portals.join('')}</div>` : ''}`;
};

test('summary header fades match their card in both modes while preserving native gradients, opacity, portals and controls', { skip }, async () => {
  const native = loadNative();
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
    const fadeClasses = native.render({}).props.children[0].props.className;
    const nonDecorative = `<div id="preview-fade" aria-hidden="true" class="${fadeClasses}"><img alt="Native image preview"></div><button id="interactive-fade" class="${fadeClasses}">Native action</button>`;
    const panel = (id, children, variant = 'summary') => `<section id="${id}" data-summary-panel-variant="${variant}" class="${native.summaryClasses} bg-surface-elevated-secondary rounded-2xl">${children}<div data-scroll class="min-h-0 flex-1 overflow-y-auto"><div class="fixture-content"><p class="native-message bg-primary-soft-alpha">Native message</p><div class="bg-surface-elevated-secondary" data-preview>Native preview</div></div></div></section>`;
    await page.setContent(`<html data-theme="dark"><head><style>${native.css}</style><style>
      body{margin:0;padding:12px}#fixtures{display:flex;align-items:start;gap:12px}section{width:var(--fixture-width,350px);height:320px;flex-shrink:0}
      #profile{height:590px}.fixture-content{min-height:900px;padding-top:90px}#profile>section{height:320px}.unrelated{width:250px;height:180px;position:relative}
    </style></head><body><div id="fixtures">
      <div data-orbit-profile="true">${panel('profile', `<div aria-hidden="true" style="opacity:1">${renderedHeader(native, 'identity', { variant: 'solid' })}</div>${panel('nested-task', renderedHeader(native, 'task', { portalContainer: 'task-portal', fadeOpacity: .4 }))}`, 'dynamic-isle')}</div>
      ${panel('standalone-task', renderedHeader(native, 'compact', { portalContainer: 'compact-portal' }) + nonDecorative)}
      <div class="unrelated">${renderedHeader(native, 'unrelated')}</div>
    </div></body></html>`);
    await page.addStyleTag({ content: theme });
    const read = () => page.locator('[id],.native-message,[data-preview]').evaluateAll(elements => Object.fromEntries(elements.map((element, index) => {
      const style = getComputedStyle(element), rect = element.getBoundingClientRect();
      return [element.id || `probe-${index}`, { geometry: [rect.x, rect.y, rect.width, rect.height, style.position, style.padding, style.margin, style.borderWidth, style.borderRadius, style.font, style.opacity, style.pointerEvents],
        paint: [style.backgroundColor, style.backgroundImage, style.boxShadow, style.backdropFilter], token: style.getPropertyValue('--color-surface-elevated-secondary').trim(),
        gradient: ['--tw-gradient-position', '--tw-gradient-from-position', '--tw-gradient-to-position', '--tw-gradient-to'].map(name => style.getPropertyValue(name).trim()) }];
    })));
    // Chromium may omit the interpolation-space spelling when replacing the
    // native oklab token with a resolved relative RGB color. Stops and direction
    // remain comparable; the actual native utility stays installed unchanged.
    const gradientShape = value => value.replace(/in oklab,\s*/g, '').replace(/(?:rgba?|color)\([^)]*\)/g, '<color>');
    const fades = ['identity-fade', 'task-fade', 'compact-fade'];
    for (const mode of ['dark', 'light']) for (const width of [300, 390]) for (const scroll of [0, 160]) for (const opacity of [0, .4, 1]) {
      const label = `${mode}/width${width}/scroll${scroll}/opacity${opacity}`;
      await page.evaluate(({ mode, width, scroll, opacity }) => {
        const root = document.documentElement;
        root.classList.remove('forge-ink-mountain');
        Object.assign(root.dataset, { theme: mode, forgeNativeTheme: mode, forgeBackgroundReady: 'true' });
        root.style.setProperty('--fixture-width', `${width}px`);
        for (const scroller of document.querySelectorAll('[data-scroll]')) scroller.scrollTop = scroll;
        for (const id of ['identity-fade', 'task-fade', 'compact-fade']) document.getElementById(id).style.opacity = String(opacity);
      }, { mode, width, scroll, opacity });
      const before = await read();
      await page.evaluate(() => document.documentElement.classList.add('forge-ink-mountain'));
      const after = await read();
      for (const id of Object.keys(before)) assert.deepEqual(after[id].geometry, before[id].geometry, `${label}: ${id} native geometry and alpha`);
      for (const id of fades) {
        assert.notEqual(before[id].paint[1], 'none', `${label}: ${id} must own a real native gradient`);
        assert.notEqual(after[id].paint[1], before[id].paint[1], `${label}: ${id} adopts the summary fill`);
        assert.equal(gradientShape(after[id].paint[1]), gradientShape(before[id].paint[1]), `${label}: ${id} keeps native gradient direction, stops and alpha`);
        assert.deepEqual(after[id].gradient, before[id].gradient, `${label}: ${id} native interpolation, stop positions and transparent end remain intact`);
        assert.deepEqual(after[id].paint.filter((_, index) => index !== 1), before[id].paint.filter((_, index) => index !== 1), `${label}: ${id} changes gradient colors only`);
      }
      const expected = mode === 'dark' ? [64, 76, 88, 255] : [247, 249, 251, 255];
      for (const id of ['identity-header', ...fades]) {
        const rgba = await page.locator(`#${id}`).evaluate(element => {
          const style = getComputedStyle(element), canvas = document.createElement('canvas');
          canvas.width = canvas.height = 1;
          const context = canvas.getContext('2d');
          const probe = document.createElement('span');
          probe.style.backgroundColor = element.id.endsWith('-fade') ? style.getPropertyValue('--color-surface-elevated-secondary') : style.backgroundColor;
          document.body.append(probe);
          context.fillStyle = getComputedStyle(probe).backgroundColor;
          probe.remove();
          context.fillRect(0, 0, 1, 1);
          return [...context.getImageData(0, 0, 1, 1).data];
        });
        assert.deepEqual(rgba, expected, `${label}: ${id} uses the opaque card tint`);
      }
      const preserved = Object.keys(before).filter(id => id.endsWith('-control') || id.startsWith('unrelated') || id.startsWith('probe-') || ['preview-fade', 'interactive-fade'].includes(id));
      for (const id of preserved) assert.deepEqual(after[id].paint, before[id].paint, `${label}: ${id} native control/message/preview material is unchanged`);
      assert.equal(after['identity-header'].token, before['identity-header'].token, `${label}: solid plate must not leak a token override to controls`);
      assert.ok(await page.locator('#standalone-task>[data-scroll]').evaluate(element => element.scrollTop) === scroll, `${label}: native scrolling remains available`);
    }
    await page.locator('#compact-control').click();
    assert.equal(await page.locator('#compact-control').evaluate(element => element === document.activeElement), true);
  } finally { await browser.close(); }
});
