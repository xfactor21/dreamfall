const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { ensureProjectAssetDirectory, resolveProjectAssetPath, copyProjectAssets, createProjectBackup, importProjectAsset } = require('./projectPaths.cjs');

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
  await assert.rejects(resolveProjectAssetPath(projectFile, '../secret.txt'), /Only safe project-relative asset paths/);
  await assert.rejects(resolveProjectAssetPath(projectFile, 'world.json'), /Only safe project-relative asset paths/);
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

test('imports a glTF model with its external buffers and textures as a self-contained bundle', async () => {
  const { root, projectFile } = await fixture();
  const sourceRoot = path.join(root, 'source');
  await fs.mkdir(path.join(sourceRoot, 'buffers'), { recursive: true });
  await fs.mkdir(path.join(sourceRoot, 'textures'), { recursive: true });
  await fs.writeFile(path.join(sourceRoot, 'buffers', 'mesh.bin'), 'buffer-data');
  await fs.writeFile(path.join(sourceRoot, 'textures', 'albedo.png'), 'texture-data');
  await fs.writeFile(path.join(sourceRoot, 'scene.gltf'), JSON.stringify({
    asset: { version: '2.0' },
    buffers: [{ uri: './buffers/mesh.bin', byteLength: 11 }],
    images: [{ uri: 'textures/albedo.png' }]
  }));
  const asset = await importProjectAsset(path.join(sourceRoot, 'scene.gltf'), projectFile);
  assert.equal(asset.mimeType, 'model/gltf+json');
  assert.equal(asset.dependencies.length, 2);
  assert.equal(await fs.readFile(await resolveProjectAssetPath(projectFile, asset.relativePath), 'utf8'), JSON.stringify({
    asset: { version: '2.0' },
    buffers: [{ uri: './buffers/mesh.bin', byteLength: 11 }],
    images: [{ uri: 'textures/albedo.png' }]
  }));
  for (const dependency of asset.dependencies) {
    const copied = await resolveProjectAssetPath(projectFile, dependency.relativePath);
    assert.ok((await fs.stat(copied)).isFile());
  }
  assert.equal(await fs.readFile(await resolveProjectAssetPath(projectFile, asset.dependencies.find(item => item.uri === './buffers/mesh.bin').relativePath), 'utf8'), 'buffer-data');
  assert.equal(await fs.readFile(await resolveProjectAssetPath(projectFile, asset.dependencies.find(item => item.uri === 'textures/albedo.png').relativePath), 'utf8'), 'texture-data');
});

test('imports audio files into the project asset registry with an audio MIME type', async () => {
  const { root, projectFile } = await fixture();
  const sourceRoot = path.join(root, 'source');
  await fs.mkdir(sourceRoot);
  const sourceFile = path.join(sourceRoot, 'ambient.ogg');
  await fs.writeFile(sourceFile, 'fake-audio-bytes');
  const asset = await importProjectAsset(sourceFile, projectFile);
  assert.equal(asset.mimeType, 'audio/ogg');
  assert.deepEqual(asset.dependencies, []);
  assert.equal(await fs.readFile(await resolveProjectAssetPath(projectFile, asset.relativePath), 'utf8'), 'fake-audio-bytes');
});

test('imports image textures into the project asset registry with an image MIME type', async () => {
  const { root, projectFile } = await fixture();
  const sourceRoot = path.join(root, 'source');
  await fs.mkdir(sourceRoot);
  const sourceFile = path.join(sourceRoot, 'terrain-albedo.png');
  await fs.writeFile(sourceFile, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const asset = await importProjectAsset(sourceFile, projectFile);
  assert.equal(asset.mimeType, 'image/png');
  assert.deepEqual(asset.dependencies, []);
  const stored = await fs.readFile(await resolveProjectAssetPath(projectFile, asset.relativePath));
  assert.deepEqual(stored, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
});

test('preserves imported terrain textures and the asset registry through Save As', async () => {
  const { root, projectFile } = await fixture();
  const sourceRoot = path.join(root, 'source');
  await fs.mkdir(sourceRoot);
  const sourceFile = path.join(sourceRoot, 'ground.webp');
  const imageBytes = Buffer.from('terrain-texture-bytes');
  await fs.writeFile(sourceFile, imageBytes);
  const asset = await importProjectAsset(sourceFile, projectFile);
  const copyRoot = path.join(root, 'copy');
  await fs.mkdir(copyRoot);
  const copyFile = path.join(copyRoot, 'world-copy.json');
  await fs.writeFile(copyFile, '{}');
  await copyProjectAssets(projectFile, copyFile);
  const copiedAsset = await resolveProjectAssetPath(copyFile, asset.relativePath);
  assert.deepEqual(await fs.readFile(copiedAsset), imageBytes);
  const registryPath = path.join(copyRoot, 'assets', 'worldx-assets.json');
  assert.ok(await fs.stat(registryPath));
  const registry = JSON.parse(await fs.readFile(registryPath, 'utf8'));
  assert.equal(registry.schema, 'worldx-asset-registry/v1');
  assert.equal(registry.assets.length, 1);
  assert.equal(registry.assets[0].relativePath, asset.relativePath);
  assert.equal(registry.assets[0].mimeType, 'image/webp');
});

test('rejects remote and traversal glTF dependency URIs', async () => {
  const { root, projectFile } = await fixture();
  const sourceRoot = path.join(root, 'source');
  await fs.mkdir(sourceRoot);
  const sourceFile = path.join(sourceRoot, 'unsafe.gltf');
  await fs.writeFile(sourceFile, JSON.stringify({ asset: { version: '2.0' }, buffers: [{ uri: '../outside.bin' }] }));
  await assert.rejects(importProjectAsset(sourceFile, projectFile), /Unsafe glTF dependency URI/);
  await fs.writeFile(sourceFile, JSON.stringify({ asset: { version: '2.0' }, buffers: [{ uri: 'https://example.invalid/model.bin' }] }));
  await assert.rejects(importProjectAsset(sourceFile, projectFile), /Remote glTF dependencies are not supported/);
});

test('rejects glTF dependency symlinks that escape the selected model folder', async () => {
  const { root, projectFile } = await fixture();
  const sourceRoot = path.join(root, 'source');
  const outside = path.join(root, 'outside.bin');
  await fs.mkdir(sourceRoot);
  await fs.writeFile(outside, 'secret');
  await fs.symlink(outside, path.join(sourceRoot, 'escape.bin'), 'file');
  const sourceFile = path.join(sourceRoot, 'unsafe.gltf');
  await fs.writeFile(sourceFile, JSON.stringify({ asset: { version: '2.0' }, buffers: [{ uri: 'escape.bin' }] }));
  await assert.rejects(importProjectAsset(sourceFile, projectFile), /symlink escapes the selected model folder/);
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
