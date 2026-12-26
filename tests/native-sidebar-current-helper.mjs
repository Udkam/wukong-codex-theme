import assert from 'node:assert/strict';
import { nativeFunction, nodes, ownNodes, key, text, prop } from './native-bundle-current-helper.mjs';

const one = (values, label) => {
  assert.equal(values.length, 1, 'Native sidebar binding changed: ' + label);
  return values[0];
};
const isJsx = n => n.type === 'CallExpression' && n.arguments[1]?.type === 'ObjectExpression';
const cache = new WeakMap();

// Resolve the style provider, its thread consumer and the actual shared row.
export function sidebarThreadRow(bundle) {
  const selectedClass = 'data-[app-action-sidebar-thread-selected=true]:bg-secondary-ghost-hover';
  const styles = one(bundle.findModules([selectedClass, 'py-row-y']).filter(r =>
    Object.values(bundle.exports(r)).some(fn => nodes(fn).some(n => text(n) === selectedClass))), 'Native selected-thread presentation changed');
  const thread = one(bundle.findModules([`"${styles.id}"`, 'flex h-full w-full items-center text-sm leading-4'])
    .filter(r => nodes(r.ast).some(n => n.type === 'CallExpression' && bundle.imports(r)[n.callee.object?.name]?.id === styles.id)),
    'Native thread row must consume the selected style');
  const rowRecord = one(bundle.findModules(['data-sidebar-cycle-item', 'hasNavigationButton', 'isHighlighted', 'sidebar-item'])
    .filter(record => Object.values(bundle.imports(thread)).some(ref => ref.id === record.id)), 'Native sidebar row changed');
  const row = nativeFunction(rowRecord, 'data-sidebar-cycle-item');
  assert.ok(Object.values(bundle.exports(rowRecord)).some(fn => fn === row.ast || fn.name === row.ast.id?.name));
  return { selectedClass, styles, thread, rowRecord, row };
}

// Read native JSX and static classes only. The navigation, account, activity
// and menu factories never run in these tests.
export function sidebarOwners(bundle) {
  if (cache.has(bundle)) return cache.get(bundle);
  const shell = one(bundle.findModules(['"data-sidebar-navigation-root":', '"data-sidebar-flat":', 'app-shell-floating-left-panel']), 'shell');
  const all = nodes(shell.ast);
  const props = one(all.filter(n => prop(n, 'data-sidebar-flat') && prop(n, 'data-sidebar-navigation-root')), 'flat panel props');
  const frame = nativeFunction(shell, props.start);
  assert.ok(frame.source.includes('.sidebar.Frame') && frame.nodes.some(n => isJsx(n) && text(n.arguments[0]) === 'div' &&
    n.arguments[1].properties.some(p => p.type === 'SpreadElement')));
  const navigation = one(all.filter(n => isJsx(n) && n.arguments[0]?.name === frame.ast.id.name &&
    text(prop(n.arguments[1], 'className')).endsWith('overflow-hidden sidebar-navigation')), 'flat panel caller');
  const navigationClass = text(prop(navigation.arguments[1], 'className'));
  const owner = nativeFunction(shell, navigation.start);
  const navClass = one(ownNodes(shell.ast).map(n => text(n.init)).filter(value => /^Navigation-\S+$/.test(value)), 'navigation class');
  assert.ok(owner.nodes.some(n => text(n) === 'sidebar-foreground') && owner.nodes.some(n => text(prop(n, 'role')) === 'navigation'));
  const docked = one(bundle.findModules(['app-shell-left-panel pointer-events-auto ', 'asideClass:']), 'docked layout');
  const dockedClass = one(nodes(docked.ast).map(text).filter(value => value.startsWith('app-shell-left-panel pointer-events-auto ')), 'docked aside');
  assert.ok(all.some(n => isJsx(n) && key(n.arguments[0]?.property) === 'aside' &&
    key(prop(n.arguments[1], 'className')?.property) === 'asideClass'));
  const menuClass = one(all.map(text).filter(value => value.includes('bg-(--header-tint)') &&
    value.includes('-webkit-app-region:drag')), 'application menu');
  const floating = one(all.filter(n => isJsx(n) && text(prop(n.arguments[1], 'data-testid')) === 'app-shell-floating-left-panel'), 'floating host');
  const floatingAside = one(nodes(prop(floating.arguments[1], 'children')).filter(n => isJsx(n) && text(n.arguments[0]) === 'aside' &&
    prop(n.arguments[1], 'data-app-shell-floating-left-panel')), 'floating surface');
  const floatingClass = nodes(prop(floatingAside.arguments[1], 'className')).map(text).filter(Boolean).join(' ');
  assert.ok(floatingClass.split(' ').includes('bg-surface'));

  const activityCall = one(ownNodes(owner.ast).filter(n => isJsx(n) && prop(n.arguments[1], 'showBack') &&
    n.arguments[0]?.type === 'MemberExpression'), 'activity transport');
  const provider = bundle.module(bundle.imports(shell)[activityCall.arguments[0].object.name].id);
  const renderer = bundle.exports(provider)[key(activityCall.arguments[0].property)];
  const branch = one(ownNodes(renderer).filter(n => n.type === 'VariableDeclarator' &&
    n.init?.type === 'ConditionalExpression' && ownNodes(renderer).some(call => isJsx(call) && call.arguments[0]?.name === n.id.name)), 'activity variants');
  const variants = [branch.init.consequent.name, branch.init.alternate.name];
  const lazy = one(ownNodes(provider.ast).filter(n => n.type === 'VariableDeclarator' && variants.includes(n.id.name) &&
    nodes(n.init).some(member => key(member.property) === 'ActivitySidebar')), 'activity export');
  const loader = one(nodes(lazy.init).filter(n => n.type === 'CallExpression' && n.callee.name === provider.ast.params[2].name &&
    text(n.arguments[0])), 'activity import');
  const activity = bundle.module(text(loader.arguments[0]));
  const section = one(nodes(activity.ast).filter(n => isJsx(n) && text(n.arguments[0]) === 'section' &&
    prop(n.arguments[1], 'aria-label')), 'activity section');
  const activityOwner = nativeFunction(activity, section.start);
  const entry = one(ownNodes(activity.ast).filter(n => n.type === 'FunctionDeclaration' &&
    n.id.name === bundle.exports(activity).ActivitySidebar.name), 'activity entry');
  assert.ok(ownNodes(entry).some(n => isJsx(n) && n.arguments[0]?.name === activityOwner.ast.id.name &&
    text(prop(n.arguments[1], 'surface')) === 'sidebar'), 'Activity entry uses the sidebar variant of the shared list');
  const activityClass = one(ownNodes(activityOwner.ast).filter(n => n.type === 'AssignmentExpression' &&
    n.left.name === prop(section.arguments[1], 'className').name).flatMap(n => nodes(n.right).map(text))
    .filter(value => ['flex-col', 'overflow-hidden'].every(token => value.split(' ').includes(token))), 'activity class');
  assert.ok(ownNodes(activityOwner.ast).some(n => isJsx(n) && prop(n.arguments[1], 'data-activity-inline-preview')),
    'The activity section still owns the native preview list');
  const result = { shell, owner, navClass, navigationClass, dockedClass, floatingClass, activityClass, menuClass };
  cache.set(bundle, result);
  return result;
}
