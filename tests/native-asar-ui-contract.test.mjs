import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import postcss from 'postcss';
import { loadNativeBundle, key, text, prop, nodes, ownNodes, nativeFunction } from './native-bundle-current-helper.mjs';
import { loadNativeShell } from './native-shell-current-helper.mjs';
const provenance = JSON.parse(fs.readFileSync(
  new URL('../docs/native-asar-provenance.json', import.meta.url),
  'utf8'
));

const sha256FileBounded = filePath => {
  const hash = createHash('sha256');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  const handle = fs.openSync(filePath, 'r');
  try {
    let bytesRead = 0;
    do {
      bytesRead = fs.readSync(handle, buffer, 0, buffer.length, null);
      if (bytesRead > 0) hash.update(buffer.subarray(0, bytesRead));
    } while (bytesRead > 0);
  } finally {
    fs.closeSync(handle);
  }
  return hash.digest('hex').toUpperCase();
};

const bundle = loadNativeBundle();
const { archive } = bundle;

test('installed renderer ASAR remains the authoritative native geometry contract, separate from the shell', () => {
  const packageDirectory = path.dirname(path.dirname(path.dirname(archive)));
  const packageDirectoryName = path.basename(packageDirectory);
  assert.equal(provenance.schemaVersion, 1);
  assert.equal(
    path.relative(packageDirectory, archive).replaceAll('\\', '/'),
    provenance.asarRelativePath,
    'native Codex renderer ASAR relative path drifted; re-audit the installed package layout'
  );
  assert.equal(
    packageDirectoryName,
    provenance.packageDirectoryName,
    'native Codex package drifted; re-audit the renderer ASAR before changing theme selectors or geometry'
  );
  assert.equal(
    fs.statSync(archive).size,
    provenance.sizeBytes,
    'native Codex renderer ASAR size drifted; re-audit before updating the provenance lock'
  );
  assert.equal(
    sha256FileBounded(archive),
    provenance.sha256,
    'native Codex renderer ASAR hash drifted; do not reuse the previous UI baseline'
  );

  // The Electron shell and its package.json no longer share an archive with
  // the renderer. Check both identities without treating the shell as UI input.
  assert.equal(provenance.asarRelativePath, 'app/resources/webview.asar');
  assert.equal(provenance.shellArchive.asarRelativePath, 'app/resources/app.asar');
  const shellArchive = path.join(packageDirectory, provenance.shellArchive.asarRelativePath);
  assert.notEqual(shellArchive, archive, 'renderer and shell must have distinct provenance');
  assert.equal(fs.statSync(shellArchive).size, provenance.shellArchive.sizeBytes,
    'native shell size drifted; re-audit installed package identity');
  assert.equal(sha256FileBounded(shellArchive), provenance.shellArchive.sha256,
    'native shell hash drifted; re-audit installed package identity');
  const require = createRequire(import.meta.url);
  const asar = require(path.join(process.env.APPDATA || '', 'npm/node_modules/asar'));
  assert.equal(JSON.parse(asar.extractFile(shellArchive, 'package.json').toString('utf8')).version,
    provenance.shellArchive.internalPackageVersion, 'native shell package version drifted');

  // The installed client now splits Rspack modules across numbered chunks.
  // Select actual interface-bearing CSS, retaining its native layer prelude.
  const cssAssets = new Set(['--composer-layout-surface-background',
    '--app-shell-navigation-rail-width', '[data-sticky]:before']
    .flatMap(token => bundle.stylesheetAssets([token])));
  const css = [bundle.layerOrder, ...bundle.baseStylesheets().map(asset => bundle.read(asset)),
    ...[...cssAssets].map(asset => bundle.read(asset))].join('\n');
  // Native dimensions may change without breaking paint replacement. Protect
  // the available interfaces, not a frozen copy of the client's pixel values.
  for (const token of ['--height-toolbar:', '--height-toolbar-sm:',
    '--sidebar-row-label-inset:', '--radius-token-composer-single-line:',
    '--composer-layout-surface-background', '--composer-layout-surface-backdrop-filter',
    'data-composer-surface-variant', '.ComposerLayoutRoot-', '.ComposerLayoutBody-',
    '--app-shell-navigation-rail-width',
    '[data-sticky]:before', '.sidebar-navigation{']) {
    assert.ok(css.includes(token), 'native CSS contract drift: '+token);
  }
  // The new frame replaced PageSurface's CSS-module leaf with an explicit
  // decorative workspace sibling and a utility-based alternate ::before.
  // Bind their renderer relationships rather than accepting a renamed hash.
  const shell = loadNativeShell({ bundle });
  assert.equal(shell.backing.render({ sidebarOpen: true, leftInset: 308 }).props.style.insetInlineStart, '308px');
  assert.equal(shell.backing.render({ sidebarOpen: false }).props.style.insetInlineStart, '0px');
  assert.ok(shell.workspace.renderWrapper({ hasPageSurface: false, unifiedTabs: true }).props.className.includes('electron:before:bg-surface'));
  assert.ok(!shell.workspace.renderWrapper({ hasPageSurface: true, unifiedTabs: true }).props.className.includes('electron:before:bg-surface'));
  assert.ok(!shell.workspace.renderWrapper({ hasPageSurface: false, unifiedTabs: false }).props.className.includes('electron:before:bg-surface'));
  assert.ok(bundle.findModules(['data-user-message-bubble']).some(record => nodes(record.ast)
    .some(node => node.type === 'Property' && key(node.key) === 'data-user-message-bubble')),
  'native user-message paint owner must remain explicit');
  assert.ok(bundle.findModules(['group/settings']).some(record => nodes(record.ast)
    .some(node => text(node).split(/\s+/).includes('group/settings'))),
  'native settings layout contract must remain explicit');
  // Pixel/geometry/semantic colour equivalence is checked by the browser-based
  // native-paint-boundary test against this same installed CSS, at two widths.
});

test('native Dots header exposes an empty decorative anchor surface separate from controls', () => {
  const headers = bundle.findModules(['--orbit-messaging-header-']);
  const drift = 'native Dots header contract drifted; re-audit its anchor, portal and paint ownership';
  assert.equal(headers.length, 1, drift);
  const header = headers[0];

  // Use the parser already supplied by Vite to inspect actual JSX calls. This
  // survives minified variable names and property ordering; a hand-written DOM
  // fixture alone cannot detect a native background/floating-header variant.
  const headerNodes = nodes(header.ast);
  const anchors = new Set(headerNodes.filter(node => node.type === 'VariableDeclarator' &&
    text(node.init).startsWith('--orbit-messaging-header-')).map(node => node.id.name));
  assert.ok(anchors.size, drift);
  const jsxCalls = headerNodes.filter(node => node.type === 'CallExpression' &&
    ['jsx', 'jsxs'].includes(key(node.callee.expressions?.at(-1)?.property)) && node.arguments[1]?.type === 'ObjectExpression');
  const resolveLocal = (props, expression, isMatch) => {
    if (!expression) return;
    const scope = ownNodes(nativeFunction(header, props.start).ast);
    const follow = (value, seen) => {
      if (isMatch(value)) return [value];
      if (value?.type === 'ConditionalExpression') {
        return [...follow(value.consequent, seen), ...follow(value.alternate, seen)];
      }
      if (value?.type !== 'Identifier' || seen.has(value.name)) return [];
      const visited = new Set([...seen, value.name]);
      return scope.flatMap(node => {
        if (node.type === 'VariableDeclarator' && node.id.name === value.name) return follow(node.init, visited);
        if (node.type === 'AssignmentExpression' && node.left.type === 'Identifier' &&
          node.left.name === value.name) return follow(node.right, visited);
        return [];
      });
    };
    const matches = [...new Set(follow(expression, new Set()))];
    assert.ok(matches.length <= 1, `${drift}: ambiguous memoized header value`);
    return matches[0];
  };
  const anchored = jsxCalls.filter(call => {
    const props = call.arguments[1];
    return resolveLocal(props, prop(props, 'style'), value => anchors.has(prop(value, 'positionAnchor')?.name));
  });
  const isTrue = node => node?.type === 'Literal' && node.value === true ||
    node?.type === 'UnaryExpression' && node.operator === '!' && node.argument?.value === 0;
  const decorative = anchored.filter(call => text(call.arguments[0]) === 'div').map(call => call.arguments[1])
    .filter(props => isTrue(prop(props, 'aria-hidden')) &&
    !prop(props, 'children'));
  assert.equal(decorative.length, 1, drift);
  assert.ok(anchored.some(call => prop(call.arguments[1], 'children')), `${drift}: interactive header siblings missing`);
  assert.ok(headerNodes.some(node => text(node) === '[data-app-shell-main-pane]') &&
    headerNodes.some(node => node.type === 'MemberExpression' && key(node.property) === 'createPortal'),
    `${drift}: header decoration may leave the messaging-root subtree`);

  const [props] = decorative;
  const classCall = resolveLocal(props, prop(props, 'className'), value => value?.type === 'CallExpression' &&
    value.arguments.some(argument => text(argument).split(/\s+/).includes('pointer-events-none')));
  assert.ok(classCall, `${drift}: decoration must remain pointer-inert`);
  const utility = classCall.arguments.flatMap(argument => text(argument).split(/\s+/))
    .find(name => name.startsWith('bg-[image:var(--app-shell-content-fade,'));
  assert.ok(utility, `${drift}: empty anchor surface no longer owns the native gradient`);
  const cssSelector = `.${utility.replace(/[^\w-]/g, character => `\\${character}`)}`;
  const nativeRules = bundle.stylesheetAssets([cssSelector]).flatMap(asset => {
    const matches = [];
    postcss.parse(bundle.read(asset)).walkRules(cssSelector, rule => {
      rule.walkDecls('background-image', declaration => matches.push(declaration.value));
    });
    return matches;
  });
  assert.ok(nativeRules.some(value => /^var\(--app-shell-content-fade,linear-gradient\(/.test(value)),
    `${drift}: background utility must draw the native fallback gradient`);
});
