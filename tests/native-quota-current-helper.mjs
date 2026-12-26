import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadNativeBundle, nativeFunction, presentationHarness, nativeObject, nodes, ownNodes, key, text, prop, callTarget } from './native-bundle-current-helper.mjs';
export { nodes, key, text, prop };

const provenance = JSON.parse(fs.readFileSync(new URL('../docs/native-asar-provenance.json', import.meta.url), 'utf8'));
export const quotaPackageVersion = provenance.packageVersion;
export const quotaArchive = process.env.CODEX_LOCAL_ASAR || path.join(process.env.ProgramFiles || '', 'WindowsApps',
  provenance.packageDirectoryName, provenance.asarRelativePath);
export const quotaNativeSkip = !fs.existsSync(quotaArchive) && 'Requires the audited quota-recovery ASAR';

const jsxImport = (node, imports) => {
  const component = node.arguments[0];
  if (component?.type !== 'MemberExpression' || component.object.type !== 'Identifier') return null;
  const imported = imports[component.object.name];
  return imported && { id: imported.id, exportName: key(component.property) };
};

const recoveryButtonBinding = (bundle, noticeRecord) => {
  // Follow the reset offer's real CTA through its wrapper to the Button.
  // Read the offer and wrapper as source only. Neither account flow executes.
  const offers = bundle.findModules(['codex.rateLimitResetPromptModal.upgradePlan', 'reset_usage', 'customCtas']);
  const actions = offers.flatMap(record => {
    const imports = bundle.imports(record);
    const calls = nodes(record.ast).filter(node => node.type === 'CallExpression');
    if (!calls.some(call => prop(call.arguments[1], 'customCtas') && jsxImport(call, imports)?.id === noticeRecord.id)) return [];
    return calls.filter(call => {
      const kind = prop(call.arguments[1], 'kind');
      return kind?.type === 'ConditionalExpression' && text(kind.consequent) === 'upgrade' && text(kind.alternate) === 'action' &&
        nodes(kind.test).some(node => text(node) === 'open_pricing_dialog');
    }).map(call => jsxImport(call, imports)).filter(Boolean);
  });
  assert.equal(actions.length, 1, 'Native quota reset offer must resolve its action and upgrade CTA wrapper');
  const [action] = actions;
  const actionRecord = bundle.module(action.id), imports = bundle.imports(actionRecord);
  const renderer = nativeFunction(actionRecord, '"recoveryAction"');
  const exportedRenderer = bundle.exports(actionRecord)[action.exportName];
  assert.ok(exportedRenderer === renderer.ast || (renderer.ast.id && exportedRenderer?.name === renderer.ast.id.name),
    'Native recovery CTA must resolve to its imported presentation export');
  const recovery = renderer.nodes.find(node => node.type === 'ConditionalExpression' &&
    nodes(node.test).some(child => text(child) === 'recovery'));
  const recoveryValues = nodes(recovery?.consequent).map(text);
  assert.ok(['recoveryAction', 'full', 'outlineGhost', 'upgrade'].every(value => recoveryValues.includes(value)),
    'Native recovery CTA size, radius and colors changed');
  const buttons = renderer.nodes.filter(node => node.type === 'CallExpression' &&
    ['color', 'size', 'radius'].every(name => prop(node.arguments[1], name)) && !prop(node.arguments[1], 'target'))
    .map(call => jsxImport(call, imports)).filter(Boolean);
  assert.equal(buttons.length, 1, 'Native recovery CTA must resolve its Button import');
  const [button] = buttons;
  const buttonRecord = bundle.module(button.id), buttonNodes = nodes(buttonRecord.ast);
  const recipes = buttonNodes.filter(node => node.type === 'CallExpression' &&
    ['color', 'size', 'radius', 'contentLayout'].every(name => prop(node.arguments[0], name)))
    .map(call => {
      const callee = callTarget(call);
      return callee?.type === 'MemberExpression' && bundle.imports(buttonRecord)[callee.object.name]?.id;
    }).filter(Boolean);
  assert.equal(recipes.length, 1, 'Native Button keeps one style recipe import');
  const recipe = bundle.module(recipes[0]);
  assert.ok(bundle.exports(buttonRecord)[button.exportName] &&
    nodes(recipe.ast).some(node => prop(node, 'recoveryAction') && prop(node, 'composer')) &&
    buttonNodes.some(node => node.type === 'CallExpression' && text(node.arguments[0]) === 'button'),
  'Native Button must retain the quota and composer presentation variants');
  return { ...button, recipe: recipe.id };
};

let cached;
export const loadQuotaNative = () => {
  if (cached) return cached;
  const bundle = loadNativeBundle({ archive: quotaArchive });
  const noticeRecord = bundle.findModules(['"composerContext"', '"recovery"', 'attachedToComposer']).filter(record => record.source.length < 50000);
  assert.equal(noticeRecord.length, 1, 'Native generic notice module changed');
  const notice = nativeFunction(noticeRecord[0], 'attachedToComposer');
  const recoveryCalls = notice.nodes.filter(node => node.type === 'CallExpression' &&
    ['responsive', 'title', 'content', 'actions'].every(name => prop(node.arguments[1], name)))
    .map(call => jsxImport(call, bundle.imports(noticeRecord[0]))).filter(Boolean);
  assert.equal(recoveryCalls.length, 1, 'The native Notice retains one recovery renderer');
  const recovery = recoveryCalls[0];
  const bannerRecord = bundle.module(recovery.id), banner = nativeFunction(bannerRecord, '"aria-live"');
  assert.ok(bundle.exports(bannerRecord)[recovery.exportName], 'The recovery presentation export remains identifiable');
  const valueIncludes = (expression, value) => text(expression) === value ||
    (expression?.type === 'Identifier' && ownNodes(banner.ast).some(node =>
      (node.type === 'AssignmentExpression' && node.left.name === expression.name && text(node.right) === value) ||
      (node.type === 'VariableDeclarator' && node.id.name === expression.name && text(node.init) === value)));
  const aside = banner.nodes.find(node => node.type === 'CallExpression' &&
    valueIncludes(prop(node.arguments[1], 'role'), 'status') &&
    valueIncludes(prop(node.arguments[1], 'aria-live'), 'polite'));
  assert.ok(aside, 'Native Recovery still renders a polite status surface');
  const classes = { banner: banner.nodes.map(text).find(value => /^banner-\S+$/.test(value)),
    description: banner.nodes.map(text).find(value => /^description-\S+$/.test(value)) };
  assert.ok(classes.banner && classes.description, 'Native recovery CSS classes changed');
  const button = recoveryButtonBinding(bundle, noticeRecord[0]);
  const surfaceBinding = ownNodes(banner.ast).find(node => node.type === 'AssignmentExpression' && node.right === aside)?.left.name;
  const placementCall = banner.nodes.find(node => node.type === 'CallExpression' && (
    prop(node.arguments[1], 'children') === aside || (surfaceBinding && prop(node.arguments[1], 'children')?.name === surfaceBinding)
  ));
  const placementJsx = placementCall?.arguments[0];
  const placementModule = placementJsx?.object || ownNodes(banner.ast).find(node => node.type === 'AssignmentExpression' &&
    node.left.name === placementJsx?.name && node.right.type === 'MemberExpression')?.right.object;
  const placementImport = placementModule && bundle.imports(bannerRecord)[placementModule.name];
  assert.ok(placementImport, 'Native quota placement boundary changed');
  const placementRecord = bundle.module(placementImport.id);
  const placement = nativeFunction(placementRecord, 'className:"contents"');
  const composerRecord = bundle.findModules(['"data-composer-surface-variant"', '"data-composer-body"']).filter(record => record.source.length < 50000);
  assert.equal(composerRecord.length, 1, 'Native composer primitives module changed');
  const composerRoot = nativeFunction(composerRecord[0], '"data-composer-surface-variant"');
  const composerBody = nativeFunction(composerRecord[0], '"data-composer-body"');
  const visibleSurface = nodes(composerRecord[0].ast).find(node => node.type === 'Property' && key(node.key) === 'VisibleSurface')?.value;
  const visibilityCall = nodes(visibleSurface).find(node => node.type === 'CallExpression' && prop(node.arguments[1], 'value') &&
    prop(node.arguments[1], 'children') && jsxImport(node, bundle.imports(composerRecord[0])));
  const visibilityImport = visibilityCall && jsxImport(visibilityCall, bundle.imports(composerRecord[0]));
  assert.ok(visibilityImport, 'Native visible-surface context boundary changed');
  const visibilityRecord = bundle.module(visibilityImport.id), visibilityImports = bundle.imports(visibilityRecord);
  const visibilityExports = bundle.exports(visibilityRecord);
  const contextFactories = ownNodes(visibilityRecord.ast).filter(node => node.type === 'VariableDeclarator' &&
    node.init?.type === 'CallExpression' && key(callTarget(node.init)?.property) === 'createContext');
  assert.ok(visibilityExports[visibilityImport.exportName] && contextFactories.length === Object.keys(visibilityExports).length &&
    Object.values(visibilityImports).every(imported => imported.id === 'PsLZ') &&
    Object.values(visibilityExports).every(value => contextFactories.some(factory => factory.id.name === value.name)),
  'Visible-surface dependency must remain a React-context-only presentation module');
  const requireName = visibilityRecord.ast.params[2].name;
  assert.ok(ownNodes(visibilityRecord.ast).filter(node => node.type === 'CallExpression').every(call =>
    call.callee.name === requireName && text(call.arguments[0]) === 'PsLZ' ||
    call.callee.object?.name === requireName && key(call.callee.property) === 'd' ||
    key(callTarget(call)?.property) === 'createContext' &&
    visibilityImports[callTarget(call).object.name]?.id === 'PsLZ' && call.arguments.length === 1 &&
      (call.arguments[0].type === 'Literal' || call.arguments[0].type === 'UnaryExpression' && call.arguments[0].operator === '!' &&
        call.arguments[0].argument.type === 'Literal')),
  'The visible-surface context module must not execute transport or business calls');
  const harness = presentationHarness(bundle, [button.id, button.recipe, visibilityRecord.id, composerRecord[0].id]);
  const defaults = composerRoot.nodes.find(node => node.type === 'MemberExpression' && key(node.property) === 'DefaultsProvider');
  assert.equal(defaults?.object.type, 'MemberExpression', 'Native composer tooltip-defaults boundary changed');
  const defaultsImport = bundle.imports(composerRecord[0])[defaults.object.object.name];
  // The current shell re-exports Tooltip. Audit the actual provider without
  // running either the forwarding module or the tooltip factory.
  const facade = bundle.module(defaultsImport.id), exported = bundle.exports(facade)[key(defaults.object.property)];
  const forwarded = exported?.type === 'MemberExpression' && bundle.imports(facade)[exported.object.name];
  const defaultsRecord = forwarded ? bundle.module(forwarded.id) : facade;
  const defaultsExport = forwarded ? bundle.exports(defaultsRecord)[key(exported.property)] : exported;
  const defaultsProvider = nodes(defaultsRecord.ast).find(node => node.type === 'AssignmentExpression' &&
    node.left.type === 'MemberExpression' && node.left.object.name === defaultsExport?.name && key(node.left.property) === 'DefaultsProvider');
  assert.ok(defaultsProvider && !nodes(defaultsProvider.right).some(node => node.type === 'CallExpression' &&
    typeof node.arguments[0]?.value === 'string'), 'Tooltip defaults must remain a context-only presentation boundary');
  const pass = props => props.children;
  harness.modules[defaultsImport.id] = { [key(defaults.object.property)]: Object.assign(pass, { DefaultsProvider: pass }) };
  const registry = ownNodes(composerRecord[0].ast).find(node => node.type === 'VariableDeclarator' &&
    node.init?.type === 'CallExpression' && key(node.init.callee.property) === 'assign' && node.init.arguments[0] === composerRoot.ast);
  const registryExport = Object.entries(bundle.exports(composerRecord[0])).find(([, expression]) => expression.name === registry?.id.name)?.[0];
  assert.ok(registryExport && prop(registry.init.arguments[1], 'Body') === composerBody.ast,
    'Native composer root/body registry export association changed');
  const adaptiveFooter = prop(registry.init.arguments[1], 'AdaptiveFooter');
  const layoutGroupCalls = nodes(adaptiveFooter).filter(node => node.type === 'CallExpression' &&
    prop(node.arguments[1], 'inherit') && prop(node.arguments[1], 'children') && jsxImport(node, bundle.imports(composerRecord[0])));
  const layoutGroups = layoutGroupCalls.map(call => jsxImport(call, bundle.imports(composerRecord[0])));
  assert.ok(layoutGroups.length && layoutGroups.every(value => value.id === layoutGroups[0].id && value.exportName === layoutGroups[0].exportName),
    'Native adaptive footer must share one transparent layout-group boundary');
  const layoutGroup = layoutGroups[0], groupRecord = bundle.module(layoutGroup.id);
  const groupExport = bundle.exports(groupRecord)[layoutGroup.exportName];
  const groupExpression = groupExport?.type === 'Identifier'
    ? ownNodes(groupRecord.ast).find(node => node.type === 'VariableDeclarator' && node.id.name === groupExport.name)?.init : groupExport;
  const groupChildren = groupExpression?.params[0]?.properties?.find(node => key(node.key) === 'children')?.value;
  const groupJsx = nodes(groupExpression).filter(node => node.type === 'CallExpression' && node.arguments[1]?.type === 'ObjectExpression' &&
    prop(node.arguments[1], 'children'));
  assert.ok(groupExpression && groupChildren?.type === 'Identifier' && groupJsx.length === 1 &&
    key(groupJsx[0].arguments[0]?.property) === 'Provider' && prop(groupJsx[0].arguments[1], 'children')?.name === groupChildren.name &&
    !groupJsx.some(call => call.arguments[0]?.type === 'Literal'),
  'Native layout-group must wrap its unchanged children in a context provider without DOM paint');
  // The real motion layout-group only contributes a Provider. Its observer
  // subscriptions are not needed for this static fixture and never execute.
  harness.modules[layoutGroup.id] = { [layoutGroup.exportName]: pass };
  const cssMapImport = Object.values(bundle.imports(composerRecord[0])).find(imported => {
    const exported = bundle.exports(bundle.module(imported.id));
    return exported.A?.type === 'ObjectExpression' && prop(exported.A, 'ComposerLayoutRoot');
  });
  assert.ok(cssMapImport, 'Native composer CSS module export changed');
  const mapRecord = bundle.module(cssMapImport.id), composerClasses = nativeObject(mapRecord, bundle.exports(mapRecord).A);
  const layoutRecord = bundle.findModules(['layoutState:', 'renderOwnSurface', 'header:', 'footerLayout:']).filter(record => record.source.length < 50000);
  assert.equal(layoutRecord.length, 1, 'Native public composer layout module changed');
  const layoutRenderer = nativeFunction(layoutRecord[0], 'layoutState:');
  const surfaceRenderer = nativeFunction(layoutRecord[0], 'renderOwnSurface:');
  // The transport now reads an optional local drag signal even without a portal.
  const drag = surfaceRenderer.nodes.find(n => n.type === 'CallExpression' && key(callTarget(n)?.property) === 'N' &&
    n.arguments[0]?.type === 'ConditionalExpression' && n.arguments[0].alternate?.operator === '??');
  const dragSignal = bundle.imports(layoutRecord[0])[callTarget(drag).object.name];
  assert.ok(bundle.exports(bundle.module(dragSignal.id)).N, 'Native drag signal reader changed');
  harness.modules[dragSignal.id] = { N: () => null };
  const gateCall = layoutRenderer.nodes.find(node => node.type === 'CallExpression' &&
    key(callTarget(node)?.property) === 'Z' && /^\d+$/.test(text(node.arguments[0])));
  if (gateCall) {
    const member = callTarget(gateCall), imported = bundle.imports(layoutRecord[0])[member.object.name];
    const gateRecord = bundle.module(imported.id), exported = bundle.exports(gateRecord).Z;
    assert.ok(exported && nodes(exported).some(node => node.type === 'MemberExpression' && key(node.property) === 'y' &&
      bundle.imports(gateRecord)[node.object.name]?.id === 'KQsa'),
      'Native layout feature-gate state boundary changed');
    // Fixture feature gates are disabled; no Statsig client or state subscription
    // executes while the actual renderer keeps ownership and class selection.
    harness.modules[imported.id] = { Z: value => typeof value === 'boolean' ? value : false };
  }
  const hostRecord = bundle.findModules(['aboveHomeActionBarInRail', 'bannersRef:', 'className:"contents"']).filter(record => record.source.length < 50000);
  assert.equal(hostRecord.length, 1, 'Native banner/composer placement host changed');
  const host = nativeFunction(hostRecord[0], 'aboveHomeActionBarInRail');
  // Resolve the host's transport imports through its actual calls. Their
  // Rspack IDs can change independently of the pure presentation contract.
  const importedCall = node => {
    const callee = callTarget(node);
    if (callee?.type !== 'MemberExpression' || callee.object.type !== 'Identifier') return null;
    const imported = bundle.imports(hostRecord[0])[callee.object.name];
    return imported && { ...imported, name: key(callee.property) };
  };
  const stateReader = host.nodes.filter(node => node.type === 'CallExpression').map(importedCall).find(call => call?.name === 'y');
  assert.ok(stateReader?.id === 'KQsa' && bundle.exports(bundle.module(stateReader.id)).y,
    'Native host state-read transport export changed');
  harness.modules[stateReader.id] = { y: () => false };
  const lazyCall = ownNodes(hostRecord[0].ast).find(node => node.type === 'CallExpression' &&
    node.arguments[0]?.type === 'ArrowFunctionExpression' && node.arguments[0].async && prop(node.arguments[1], 'errorFallback'));
  const lazyImport = importedCall(lazyCall), lazyRecord = lazyImport && bundle.module(lazyImport.id);
  assert.ok(lazyRecord && bundle.exports(lazyRecord)[lazyImport.name] &&
    nodes(lazyRecord.ast).some(node => node.type === 'MemberExpression' && key(node.property) === 'lazy') &&
    nodes(lazyRecord.ast).some(node => node.type === 'Property' && key(node.key) === 'operation' && text(node.value) === 'lazy-component-load'),
  'Native disclaimer lazy-load transport changed');
  // Never invoke its importer, preload or account-specific disclaimer code.
  harness.modules[lazyImport.id] = { [lazyImport.name]: () => () => null };
  const fallback = nodes(prop(lazyCall.arguments[1], 'errorFallback')).find(node => node.type === 'CallExpression' &&
    text(prop(node.arguments[1], 'id')) === 'composer.home.disclaimerLoadError');
  const message = fallback && jsxImport(fallback, bundle.imports(hostRecord[0]));
  assert.ok(message, 'The disclaimer module retains an inert localized error fallback');
  harness.modules[message.id] = { [message.exportName]: props => props.defaultMessage };
  const exportedName = (record, fn) => {
    const matches = Object.entries(bundle.exports(record)).filter(([, expression]) => expression === fn.ast ||
      expression.type === 'Identifier' && fn.ast.id && expression.name === fn.ast.id.name);
    assert.equal(matches.length, 1, 'Native presentation renderer export association changed');
    return matches[0][0];
  };
  const owners = bundle.findModules([`"${hostRecord[0].id}"`, 'bannersRef:', 'boundsRef:', 'relative w-full flex-col gap-2']);
  assert.equal(owners.length, 1, 'Native composer/banner owner changed');
  const bounds = nativeFunction(owners[0], 'relative w-full flex-col gap-2');
  assert.ok(bounds.nodes.some(n => text(n) === 'hidden') && bounds.nodes.some(n => text(n) === 'flex') &&
    nodes(owners[0].ast).some(n => n.type === 'CallExpression' && n.arguments[0]?.name === bounds.ast.id.name &&
      prop(n.arguments[1], 'boundsRef')), 'Native composer layout must switch between hidden and flex');
  const ownerClass = 'relative w-full flex-col gap-2 flex';
  const messaging = bundle.stylesheetAssets(['.reply-chain-sheet', '.conversation-viewport>.messages-scroll']);
  assert.ok(messaging.length, 'Native Dots layout stylesheet missing');
  const cssEntries = [...new Set([...bundle.baseStylesheets(), ...bundle.stylesheetAssets(classes.banner),
    ...bundle.stylesheetAssets(composerClasses.ComposerLayoutRoot), ...messaging])];
  const css = `${bundle.layerOrder}\n${cssEntries.map(entry => bundle.read(entry)).join('\n')}`;
  const primitiveRegistry = harness.load(composerRecord[0].id)[registryExport];
  const renderLayout = options => {
    harness.contexts.set(harness.load(composerRecord[0].id).k, { isHome: options.surfacePlacement.kind === 'home', expansion: null, homeMode: undefined });
    try { return harness.load(layoutRecord[0].id)[exportedName(layoutRecord[0], layoutRenderer)](options); }
    finally { harness.contexts.delete(harness.load(composerRecord[0].id).k); }
  };
  cached = { bundle, harness, css, classes, banner, bannerRecord, aside, placement, notice,
    renderBanner: harness.load(bannerRecord.id)[exportedName(bannerRecord, banner)], renderButton: harness.load(button.id)[button.exportName],
    composerRoot, composerBody, composerClasses, renderComposerRoot: primitiveRegistry, renderComposerBody: primitiveRegistry.Body,
    host, renderHost: harness.load(hostRecord[0].id)[exportedName(hostRecord[0], host)], renderLayout, layoutRenderer, surfaceRenderer,
    ownerClass, cssEntries, layerOrder: bundle.layerOrder };
  return cached;
};

const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
export const quotaHtml = tree => {
  if (tree == null || tree === false) return '';
  if (typeof tree === 'string' || typeof tree === 'number') return escape(tree);
  if (Array.isArray(tree)) return tree.map(quotaHtml).join('');
  const { tag, props } = tree;
  if (tag === '#fragment') return quotaHtml(props.children);
  const attributes = Object.entries(props).filter(([name, value]) => !['children', 'style', 'ref', 'initial', 'animate', 'transition', 'layoutId', 'layoutCrossfade', 'layout', 'layoutDependency'].includes(name) &&
    !name.startsWith('on') && value !== undefined && value !== false)
    .map(([name, value]) => `${name === 'className' ? 'class' : name}="${escape(value === true ? '' : value)}"`).join(' ');
  const style = props.style ? Object.entries(props.style).filter(([, value]) => value !== undefined).map(([name, value]) => `${name.replace(/[A-Z]/g, char => `-${char.toLowerCase()}`)}:${value}`).join(';') : '';
  return `<${tag} ${attributes}${style ? ` style="${escape(style)}"` : ''}>${quotaHtml(props.children)}</${tag}>`;
};
