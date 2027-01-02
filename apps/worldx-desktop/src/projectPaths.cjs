const fs = require('node:fs/promises');
const path = require('node:path');

function isWithin(parent, child) {
  const relative = path.relative(parent, child);
  return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

async function ensureProjectAssetDirectory(projectFile) {
  const projectRoot = path.dirname(path.resolve(projectFile));
  const realRoot = await fs.realpath(projectRoot);
  const assetDirectory = path.join(projectRoot, 'assets');
  await fs.mkdir(assetDirectory, { recursive: true });
  const realAssets = await fs.realpath(assetDirectory);
  if (!isWithin(realRoot, realAssets)) {
    throw new Error('Project assets directory resolves outside the project root.');
  }
  return realAssets;
}

async function resolveProjectAssetPath(projectFile, relativePath) {
  if (typeof relativePath !== 'string' || !/^assets\\/[A-Za-z0-9._-]+\\.glb$/i.test(relativePath)) {
    throw new Error('Only registered project-relative GLB assets can be read.');
  }
  const projectRoot = path.dirname(path.resolve(projectFile));
  const realRoot = await fs.realpath(projectRoot);
  const candidate = path.resolve(realRoot, relativePath);
  if (!isWithin(realRoot, candidate)) {
    throw new Error('Asset path is outside the current project.');
  }
  const realTarget = await fs.realpath(candidate);
  if (!isWithin(realRoot, realTarget)) {
    throw new Error('Asset target resolves outside the current project.');
  }
  const stat = await fs.stat(realTarget);
  if (!stat.isFile()) {
    throw new Error('Project asset is not a regular file.');
  }
  return realTarget;
}

module.exports = { ensureProjectAssetDirectory, resolveProjectAssetPath };
