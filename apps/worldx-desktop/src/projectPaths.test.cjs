const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { ensureProjectAssetDirectory, resolveProjectAssetPath, copyProjectAssets, createProjectBackup } = require('./projectPaths.cjs');

async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'worldx-paths-'));
  const projectFile = path.join(root, 'world.json');
  await fs.writeFile(projectFile, '{}');
  return { root, projectFile };
}

test('creates an assets directory inside the project root', async () => {
  const { root, projectFile } = await fixture();
  const assets = await ensureProjectAssetDirectory(projectFile);
  assert.equal(assets, path.join(root, 'assets'));
});

test('resolves an existing project-relative GLB asset', async () => {
  const { root, projectFile } = await fixture();
  await fs.mkdir(path.join(root, 'assets'));
  await fs.writeFile(path.join(root, 'assets', 'castle.glb'), 'glb');
  assert.equal(await resolveProjectAssetPath(projectFile, 'assets/castle.glb'), path.join(root, 'assets', 'castle.glb'));
});

test('rejects paths outside the asset registry shape', async () => {
  const { projectFile } = await fixture();
  await assert.rejects(resolveProjectAssetPath(projectFile, '../secret.txt'), /Only registered project-relative GLB assets/);
  await assert.rejects(resolveProjectAssetPath(projectFile, 'world.json'), /Only registered project-relative GLB assets/);
});

test('rejects an assets symlink that points outside the project', async () => {
  const { root, projectFile } = await fixture();
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'worldx-outside-'));
  await fs.writeFile(path.join(outside, 'escape.glb'), 'glb');
  await fs.symlink(outside, path.join(root, 'assets'), 'dir');
  await assert.rejects(ensureProjectAssetDirectory(projectFile), /outside the project root/);
  await assert.rejects(resolveProjectAssetPath(projectFile, 'assets/escape.glb'), /resolves outside the current project/);
});

test('copies project assets into a new project folder without changing relative paths', async () => {
  const { root, projectFile } = await fixture();
  const sourceAssets = path.join(root, 'assets');
  await fs.mkdir(sourceAssets);
  await fs.writeFile(path.join(sourceAssets, 'castle.glb'), 'glb-data');
  await fs.writeFile(path.join(sourceAssets, 'worldx-assets.json'), JSON.stringify({ schema: 'worldx-asset-registry/v1', assets: [{ relativePath: 'assets/castle.glb' }] }));
  const destinationRoot = path.join(root, 'copy');
  const destinationFile = path.join(destinationRoot, 'world-copy.json');
  assert.equal(await copyProjectAssets(projectFile, destinationFile), true);
  assert.equal(await fs.readFile(path.join(destinationRoot, 'assets', 'castle.glb'), 'utf8'), 'glb-data');
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(destinationRoot, 'assets', 'worldx-assets.json'), 'utf8')).assets[0].relativePath, 'assets/castle.glb');
});

test('refuses Save As into a destination that already has project assets', async () => {
  const { root, projectFile } = await fixture();
  await fs.mkdir(path.join(root, 'assets'));
  await fs.writeFile(path.join(root, 'assets', 'castle.glb'), 'source');
  const destinationRoot = path.join(root, 'copy');
  await fs.mkdir(path.join(destinationRoot, 'assets'), { recursive: true });
  await fs.writeFile(path.join(destinationRoot, 'assets', 'castle.glb'), 'destination');
  await assert.rejects(copyProjectAssets(projectFile, path.join(destinationRoot, 'world-copy.json')), /already contains an assets directory/);
});

test('does not copy assets when Save As stays in the same project folder', async () => {
  const { root, projectFile } = await fixture();
  await fs.mkdir(path.join(root, 'assets'));
  assert.equal(await copyProjectAssets(projectFile, path.join(root, 'world-copy.json')), false);
});

test('refuses to copy a project assets symlink that escapes the source folder', async () => {
  const { root, projectFile } = await fixture();
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'worldx-copy-outside-'));
  await fs.writeFile(path.join(outside, 'escape.glb'), 'glb');
  await fs.symlink(outside, path.join(root, 'assets'), 'dir');
  await assert.rejects(copyProjectAssets(projectFile, path.join(root, 'copy', 'world-copy.json')), /outside the project root/);
});

test('creates a self-contained backup with the project JSON and assets', async () => {
  const { root, projectFile } = await fixture();
  await fs.mkdir(path.join(root, 'assets'));
  await fs.writeFile(path.join(root, 'assets', 'castle.glb'), 'glb-data');
  const backupDirectory = path.join(root, 'backups', 'backup-001');
  const backupFile = await createProjectBackup(projectFile, backupDirectory);
  assert.equal(await fs.readFile(backupFile, 'utf8'), '{}');
  assert.equal(await fs.readFile(path.join(backupDirectory, 'assets', 'castle.glb'), 'utf8'), 'glb-data');
});
