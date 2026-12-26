import assert from 'node:assert/strict';
import postcss from 'postcss';
import { loadNativeBundle, nodes, key, text, prop, nativeFunction } from './native-bundle-current-helper.mjs';

// These are presentation expressions from the installed renderer, not a shell
// implementation. Resolve only its literal class/boolean/offset operations;
// account state, navigation stores and the application factory never execute.
const evaluate = (node, values) => {
  if (node?.type === 'Literal') return node.value;
  if (node?.type === 'Identifier' && Object.hasOwn(values, node.name)) return values[node.name];
  if (node?.type === 'UnaryExpression' && node.operator === '!') return !evaluate(node.argument, values);
  if (node?.type === 'LogicalExpression' && node.operator === '&&') return evaluate(node.left, values) && evaluate(node.right, values);
  if (node?.type === 'LogicalExpression' && node.operator === '||') return evaluate(node.left, values) || evaluate(node.right, values);
  if (node?.type === 'ConditionalExpression') return evaluate(node.test, values) ? evaluate(node.consequent, values) : evaluate(node.alternate, values);
  if (node?.type === 'ObjectExpression') return node.properties.filter(item => evaluate(item.value, values)).map(item => key(item.key)).join(' ');
  if (node?.type === 'CallExpression') return node.arguments.map(value => evaluate(value, values)).filter(value => typeof value === 'string' && value).join(' ');
  assert.fail(`Native shell presentation expression changed: ${node?.type}`);
};
const one = (values, message) => { assert.equal(values.length, 1, message); return values[0]; };
const isTrue = node => node?.type === 'UnaryExpression' && node.operator === '!' && node.argument?.value === 0 || node?.value === true;
const assignment = (owner, name, predicate = () => true) => one(owner.nodes.filter(node =>
  (node.type === 'AssignmentExpression' && node.left.type === 'Identifier' && node.left.name === name ||
   node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.id.name === name) &&
  predicate(node.type === 'VariableDeclarator' ? node.init : node.right)), `Native shell binding ${name} changed`);
const value = node => node.type === 'VariableDeclarator' ? node.init : node.right;

export const catalogHeaderClasses = bundle => {
  const record = one(bundle.findModules(['--app-shell-titlebar-left-inset', '"data-expand-search":', '"data-sticky":']),
    'Native catalog header changed');
  const renderer = nativeFunction(record, '"data-expand-search":');
  assert.ok(renderer.nodes.some(n => prop(n, 'data-sticky') && prop(n, 'data-expand-search')));
  const field = one(renderer.nodes.filter(n => n.type === 'MemberExpression' && key(n.property) === 'shell'),
    'Native catalog header CSS module changed');
  const map = bundle.module(bundle.imports(record)[field.object.object.name].id);
  assert.ok(renderer.nodes.some(n => key(n.property) === 'content' && n.object?.object?.name === field.object.object.name));
  const classes = bundle.exports(map).A;
  const shell = text(prop(classes, 'shell')), content = text(prop(classes, 'content'));
  assert.match(shell, /^shell-[\w-]+$/);
  assert.match(content, /^content-[\w-]+$/);
  return { shell, content };
};

export const loadNativeShell = (options = {}) => {
  const bundle = options.bundle || loadNativeBundle(options);
  const record = one(bundle.findModules(['"data-app-shell-surface-backing"']), 'Native shell backing module changed');
  const call = one(nodes(record.ast).filter(node => node.type === 'CallExpression' && prop(node.arguments[1], 'data-app-shell-surface-backing')),
    'Native shell backing renderer changed');
  const props = call.arguments[1], owner = nativeFunction(record, call.start);
  assert.ok(isTrue(prop(props, 'aria-hidden')) && isTrue(prop(props, 'data-app-shell-surface-backing')) && !prop(props, 'children'),
    'Native shell backing must remain an empty decorative leaf');
  const classExpression = prop(props, 'className');
  const [moduleField, utility] = classExpression.arguments;
  assert.equal(key(moduleField.property), 'backing');
  const map = bundle.module(bundle.imports(record)[moduleField.object.object.name].id);
  const backingClass = text(prop(bundle.exports(map).A, 'backing'));
  assert.match(backingClass, /^backing-[\w-]+$/);
  const backingClasses = backingClass + ' ' + text(utility);
  assert.ok(['pointer-events-none', 'rounded-s-xl-base'].every(name => backingClasses.split(' ').includes(name)));
  const field = (pattern, name) => pattern.properties.find(p => key(p.key) === name)?.value;
  const nav = one(owner.nodes.filter(n => n.type === 'ObjectPattern' && field(n, 'leftPanelViewportWidth')),
    'Page backing must track the native sidebar width');
  assert.equal(prop(prop(props, 'style'), 'insetInlineStart').name, field(nav, 'leftPanelViewportWidth').name);
  const page = one(owner.nodes.filter(n => n.type === 'ObjectExpression' && prop(n, 'data-app-shell-page-surface')),
    'Native page surface changed');
  const gate = prop(page, 'data-app-shell-page-surface').name;
  assert.equal(gate, field(nav, 'hasPageSurface').name);
  const branch = one(owner.nodes.filter(n => n.operator === '&&' && n.left.name === gate &&
    prop(n.right.arguments?.[1], 'children')?.elements?.[0] === call), 'Backing must be the first page decoration');
  assert.equal(key(branch.right.arguments[0].property), 'Fragment');
  const frameRecord = one(bundle.findModules(['"data-app-shell-frame":', '"data-app-shell-workspace":']), 'Native frame module changed');
  const frameProps = one(nodes(frameRecord.ast).filter(node => node.type === 'ObjectExpression' && isTrue(prop(node, 'data-app-shell-frame'))),
    'Native window frame attributes changed');
  const frameOwner = nativeFunction(frameRecord, frameProps.start);
  const workspaceCall = one(frameOwner.nodes.filter(node => node.type === 'CallExpression' && isTrue(prop(node.arguments[1], 'data-app-shell-workspace'))),
    'Native frame workspace changed');
  const frameClass = prop(frameProps, 'className');
  const frameClassExpression = value(assignment(frameOwner, frameClass.name, node => node?.type === 'CallExpression'));
  const frameBinding = one(frameOwner.nodes.filter(node => node.type === 'AssignmentExpression' && node.right === frameProps),
    'Native frame props binding changed');
  const frameAlias = one(frameOwner.nodes.filter(node => node.type === 'VariableDeclarator' && node.init?.name === frameBinding.left.name),
    'Native frame props transport changed');
  const frameCall = one(frameOwner.nodes.filter(node => node.type === 'CallExpression' && node.arguments[1]?.type === 'ObjectExpression' &&
    node.arguments[1].properties.some(item => item.type === 'SpreadElement' && item.argument.name === frameAlias.id.name)),
  'Native frame render association changed');
  const frameTransport = one(nodes(frameRecord.ast).filter(node => node.type === 'FunctionDeclaration' && node.id.name === frameCall.arguments[0]?.name),
    'Native frame transport renderer changed');
  const frameElements = nodes(frameTransport);
  const frameHost = one(frameElements.filter(node => node.type === 'VariableDeclarator' && node.init?.operator === '??' &&
    key(node.init.left?.expression?.property) === 'Frame' && key(node.init.right?.property) === 'div'),
  'Native frame must retain its motion div fallback');
  assert.ok(frameElements.some(node => node.type === 'CallExpression' && node.arguments[0]?.name === frameHost.id.name &&
    node.arguments[1]?.properties.some(item => item.type === 'SpreadElement')), 'Native frame props must reach the layout host');
  const menuInset = value(assignment(frameOwner, frameClassExpression.arguments[1].properties[1].value.name,
    node => node?.type === 'LogicalExpression' && node.operator === '&&'));
  assert.equal(menuInset.left.name, prop(frameProps, 'data-app-shell-page-surface').name);
  assert.equal(menuInset.right.name, prop(frameProps, 'data-app-shell-application-menu-bar').name);
  const renderFrame = ({ hasPageSurface = true, applicationMenuBar = false, sidebarOpen = true, children = null } = {}) => {
    const values = {
      [prop(frameProps, 'data-app-shell-page-surface').name]: hasPageSurface,
      [prop(frameProps, 'data-app-shell-application-menu-bar').name]: applicationMenuBar,
      [frameClassExpression.arguments[1].properties[1].value.name]: hasPageSurface && applicationMenuBar
    };
    // The third dynamic input sets only the application-menu header inset.
    for (const node of nodes(frameClassExpression).filter(node => node.type === 'Identifier')) {
      if (!Object.hasOwn(values, node.name)) values[node.name] = false;
    }
    return { tag: 'div', props: {
      className: evaluate(frameClassExpression, values),
      'data-app-shell-frame': true, 'data-app-shell-page-surface': hasPageSurface,
      'data-app-shell-application-menu-bar': applicationMenuBar, 'data-app-shell-responsive-sidebar': false,
      'data-app-shell-sidebar-open': sidebarOpen, children
    } };
  };
  const renderBacking = ({ sidebarOpen = true, leftInset = 308 } = {}) => ({ tag: 'div', props: {
    'aria-hidden': true, 'data-app-shell-surface-backing': true,
    className: backingClasses,
    style: { insetInlineStart: sidebarOpen ? `${leftInset}px` : '0px' }
  } });

  const workspaceRecord = one(bundle.findModules(['"data-app-shell-main-pane"']), 'Native main pane module changed');
  const mainCall = one(nodes(workspaceRecord.ast).filter(node => node.type === 'CallExpression' && prop(node.arguments[1], 'data-app-shell-main-pane')),
    'Native main pane renderer changed');
  const layout = nativeFunction(workspaceRecord, mainCall.start);
  // The pane is now inlined into the workspace. The desktop renderer gets
  // workspace, pane and main classes from one shared layout function.
  const wrapperCall = one(layout.nodes.filter(node => node.type === 'CallExpression' && text(node.arguments[0]) === 'div' &&
    prop(node.arguments[1], 'children')?.elements?.[0] === mainCall), 'Native main-content direct wrapper changed');
  const paintedMain = one(layout.nodes.filter(node => node.type === 'CallExpression' &&
    text(prop(node.arguments[1], 'data-app-shell-main-surface')) === 'default'), 'Native painted main renderer changed');
  const wrapperClass = prop(wrapperCall.arguments[1], 'className');
  for (const [call, member] of [[wrapperCall, 'workspaceClass'], [mainCall, 'paneClass'], [paintedMain, 'surfaceClass']]) {
    const field = prop(call.arguments[1], 'className');
    assert.equal(key(field.property), member);
    assert.equal(field.object.name, wrapperClass.object.name);
  }
  const generator = value(assignment(layout, wrapperClass.object.name, node => node?.type === 'ConditionalExpression' &&
    node.alternate.type === 'CallExpression')).alternate;
  const desktop = value(assignment(layout, generator.arguments[0].name, node => !!prop(node, 'hasWorkspaceTabChrome')));
  const browserFlag = prop(desktop, 'isBrowserWindow');
  assert.ok(browserFlag?.operator === '!' && browserFlag.argument.value === 1);
  const classModule = bundle.module(bundle.imports(workspaceRecord)[generator.callee.object.name].id);
  const factory = bundle.exports(classModule)[key(generator.callee.property)];
  const body = { nodes: nodes(factory) };
  const result = one(body.nodes.filter(node => prop(node, 'workspaceClass') && prop(node, 'paneClass')), 'Native layout return changed');
  const classes = field => value(assignment(body, prop(result, field).name, node => node?.type === 'CallExpression'));
  const wrapperClasses = classes('workspaceClass');
  const base = text(wrapperClasses.arguments[0]);
  assert.ok(base.split(' ').includes('isolate') && base.split(' ').includes('overflow-hidden'), 'Native main wrapper geometry changed');
  const before = one(wrapperClasses.arguments.filter(node => text(node.right).includes('electron:before:bg-surface')),
    'Native main wrapper pseudo paint branch changed');
  const flags = name => one(factory.body.body.filter(n => n.type === 'VariableDeclaration').flatMap(n => n.declarations)
    .filter(n => n.id.type === 'ObjectPattern').flatMap(n => n.id.properties).filter(p => key(p.key) === name).map(p => p.value.name), 'Native layout flag changed: ' + name);
  const browser = flags('isBrowserWindow'), surface = flags('hasPageSurface'), tabs = flags('hasWorkspaceTabChrome');
  const beforeClasses = text(before.right);
  for (const isBrowser of [true, false]) for (const page of [true, false]) for (const unified of [true, false]) {
    assert.equal(Boolean(evaluate(before, { [browser]: isBrowser, [surface]: page, [tabs]: unified })), !isBrowser && !page && unified);
  }
  const mainClasses = text(classes('paneClass').arguments[0]);
  const mainPaint = one(body.nodes.filter(node => prop(node, 'surfaceClass')), 'Native main paint map changed');
  const paintedMainClasses = prop(mainPaint, 'surfaceClass').arguments.map(text).filter(Boolean).join(' ');
  assert.ok(paintedMainClasses.includes('relative isolate flex'));
  const renderWrapper = ({ hasPageSurface = false, unifiedTabs = true, children = null } = {}) => ({ tag: 'div', props: {
    className: [base, evaluate(before, { [browser]: false, [surface]: hasPageSurface, [tabs]: unifiedTabs })].filter(Boolean).join(' '),
    children: { tag: 'div', props: { 'data-app-shell-main-pane': true, className: mainClasses, children } }
  } });
  const cssAssets = [...new Set([...bundle.baseStylesheets(), ...bundle.stylesheetAssets(['electron\\:before\\:bg-surface']),
    ...bundle.stylesheetAssets(['rounded-s-xl-base']), ...bundle.stylesheetAssets(['.' + backingClass + ':before'])])];
  assert.ok(cssAssets.length && cssAssets.some(asset => bundle.read(asset).includes('electron\\:before\\:bg-surface')),
    'Native main wrapper pseudo CSS changed');
  const css = `${bundle.layerOrder}\n${cssAssets.map(asset => bundle.read(asset)).join('\n')}`;
  const framePaint = { dockedFill: [], windowFill: [], gradient: [], hairline: [] };
  postcss.parse(css).walkDecls(declaration => {
    if (declaration.prop === '--app-shell-sidebar-docked-background') framePaint.dockedFill.push(declaration.value);
    if (declaration.prop === '--app-shell-page-window-fill') framePaint.windowFill.push(declaration.value);
    const selector = declaration.parent.selector || '';
    if (selector.includes('[data-app-shell-frame]') && selector.includes('[data-app-shell-page-surface=true]')) {
      if (declaration.prop === 'background-image' && declaration.value.startsWith('linear-gradient(var(--app-shell-sidebar-docked-background)')) framePaint.gradient.push(selector);
    }
    if (selector === '.' + backingClass + ':after' && declaration.prop === 'outline') framePaint.hairline.push(declaration.value);
  });
  assert.ok(framePaint.dockedFill.some(value => value.includes('var(--color-surface) 65%')), 'Native frame docked gradient tint changed');
  assert.ok(framePaint.windowFill.some(value => value.includes('var(--color-surface-secondary) 85%') &&
    value.includes('var(--color-surface-tertiary) 80%')), 'Native frame light/dark window fill changed');
  assert.ok(framePaint.gradient.length && framePaint.hairline.some(value => value.includes('var(--border-width-hairline)')),
    'Native frame background and backing hairline ownership changed');
  const fadeOwner = nativeFunction(workspaceRecord, '--app-shell-content-fade-height');
  const fadeCall = one(fadeOwner.nodes.filter(node => node.type === 'CallExpression' && text(node.arguments[0]) === 'div' &&
    isTrue(prop(node.arguments[1], 'data-app-shell-fade')) && isTrue(prop(node.arguments[1], 'aria-hidden')) &&
    !prop(node.arguments[1], 'children')), 'Native content top fade leaf changed');
  const fadeClasses = text(prop(fadeCall.arguments[1], 'className'));
  assert.ok(fadeClasses.split(' ').includes('bg-[image:var(--app-shell-content-fade)]'),
    'Native top fade must read its own workspace gradient');
  const fadeFactory = one(Object.entries(bundle.exports(classModule)).filter(([,fn]) =>
    nodes(fn).some(n => text(n) === '[&_[data-app-shell-fade]]:hidden')), 'Native fade class factory changed');
  assert.ok(layout.nodes.some(n => n.type === 'CallExpression' && n.callee.object?.name === generator.callee.object.name &&
    key(n.callee.property) === fadeFactory[0]), 'Native page must use the shared fade classes');
  const fadeTokens = nodes(fadeFactory[1]).map(text);
  const fadeParentClasses = one(fadeTokens.filter(name =>
    name.includes('[--app-shell-content-fade-height:--spacing(4)]') && name.includes('[--app-shell-content-fade:linear-gradient(')),
  'Native main layout must configure the top fade gradient on its parent');
  const fadeInactiveClass = one(fadeTokens.filter(name => name === '[&_[data-app-shell-fade]]:hidden'),
  'Native main layout must hide its inactive fade');
  assert.ok(layout.nodes.some(node => node.type === 'CallExpression' && node.arguments[0]?.name === fadeOwner.ast.id.name &&
    prop(node.arguments[1], 'hidden')),
    'Native main layout no longer consumes the top fade renderer');
  const viewerRecord = one(bundle.findModules(['"data-viewer-content-fade"', '--app-shell-content-fade']), 'Native viewer header fade owner changed');
  const viewerCall = one(nodes(viewerRecord.ast).filter(node => node.type === 'CallExpression' &&
    isTrue(prop(node.arguments[1], 'aria-hidden')) && nodes(prop(node.arguments[1], 'className')).some(n => text(n).includes('--app-shell-content-fade'))),
  'Native viewer header decorative fade changed');
  const viewerOwner = nativeFunction(viewerRecord, viewerCall.start);
  const viewerHeader = one(viewerOwner.nodes.filter(node => node.type === 'CallExpression' && text(node.arguments[0]) === 'header' &&
    prop(node.arguments[1], 'data-viewer-content-fade')), 'Native viewer header semantic owner changed');
  const viewerBinding = one(viewerOwner.nodes.filter(node => node.type === 'AssignmentExpression' &&
    node.right.type === 'ConditionalExpression' && node.right.consequent === viewerCall), 'Native viewer contentFade gate changed');
  assert.ok(prop(viewerHeader.arguments[1], 'children').elements.some(node => node?.name === viewerBinding.left.name),
    'Native viewer header no longer directly owns its fade leaf');
  const renderMainFade = ({ hidden = false } = {}) => ({ tag: 'div', props: {
    'aria-hidden': true, 'data-app-shell-fade': true, hidden, className: fadeClasses
  } });
  const [viewerBase, variant] = prop(viewerCall.arguments[1], 'className').arguments;
  assert.equal(text(variant.test.left), 'artifact');
  assert.ok(text(variant.consequent).includes('viewer-header-fade') && text(variant.alternate).includes('--app-shell-content-fade'));
  const renderViewerFade = ({ artifact = false } = {}) => ({ tag: 'div', props: { 'aria-hidden': true,
    className: [text(viewerBase), text(artifact ? variant.consequent : variant.alternate)].join(' ') } });
  return { bundle, css, cssAssets,
    frame: { record: frameRecord, props: frameProps, transport: frameTransport, paint: framePaint, render: renderFrame },
    backing: { record, owner, call, classes: backingClasses, backingClass, render: renderBacking, workspaceCall },
    workspace: { record: workspaceRecord, owner: layout, call: wrapperCall, classes: base,
      wrapperClasses: base, mainClasses, paintedMainClasses, beforeClasses, renderWrapper, mainCall },
    fades: { main: { record: workspaceRecord, owner: fadeOwner, classes: fadeClasses,
      parentClasses: fadeParentClasses, inactiveClass: fadeInactiveClass, render: renderMainFade },
      viewer: { record: viewerRecord, owner: viewerOwner, render: renderViewerFade } } };
};

const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
export const shellHtml = tree => {
  if (tree == null || tree === false) return '';
  if (Array.isArray(tree)) return tree.map(shellHtml).join('');
  if (typeof tree !== 'object') return escape(tree);
  const { tag, props } = tree;
  const attributes = Object.entries(props).filter(([name, value]) => !['children', 'style'].includes(name) && value !== undefined &&
    (value !== false || /^(?:data-|aria-)/.test(name)))
    .map(([name, value]) => `${name === 'className' ? 'class' : name}="${escape(value === true ? 'true' : value)}"`).join(' ');
  const style = Object.entries(props.style || {}).map(([name, value]) => `${name.replace(/[A-Z]/g, char => `-${char.toLowerCase()}`)}:${value}`).join(';');
  return `<${tag} ${attributes}${style ? ` style="${escape(style)}"` : ''}>${shellHtml(props.children)}</${tag}>`;
};
