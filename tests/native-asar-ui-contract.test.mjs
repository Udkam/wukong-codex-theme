import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import postcss from 'postcss';
import { dotsHeaderPaintClass, loadNativeBundle, key, text, prop, nodes, ownNodes, nativeFunction } from './native-bundle-current-helper.mjs';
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
    '--sidebar-navigation-header-gap', '[data-sticky]:before']
    .flatMap(token => bundle.stylesheetAssets([token])));
  const css = [bundle.layerOrder, ...bundle.baseStylesheets().map(asset => bundle.read(asset)),
    ...[...cssAssets].map(asset => bundle.read(asset))].join('\n');
  // Native dimensions may change without breaking paint replacement. Protect
  // the available interfaces, not a frozen copy of the client's pixel values.
  for (const token of ['--height-toolbar:', '--height-toolbar-sm:',
    '--sidebar-row-label-inset:', '--radius-token-composer-single-line:',
    '--composer-layout-surface-background', '--composer-layout-surface-backdrop-filter',
    'data-composer-surface-variant', '.ComposerLayoutRoot-', '.ComposerLayoutBody-',
    '--sidebar-navigation-header-gap:',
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
  const drift = 'native Dots header contract drifted';
  const utility = dotsHeaderPaintClass(bundle);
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
