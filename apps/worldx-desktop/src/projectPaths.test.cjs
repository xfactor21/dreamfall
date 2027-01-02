const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { ensureProjectAssetDirectory, resolveProjectAssetPath } = require('./projectPaths.cjs');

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
