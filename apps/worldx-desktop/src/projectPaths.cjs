const fs = require('node:fs/promises');
const fsConstants = require('node:fs').constants;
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
  if (typeof relativePath !== 'string' || !/^assets\/[A-Za-z0-9._-]+\.glb$/i.test(relativePath)) {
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

async function copyProjectAssets(sourceProjectFile, destinationProjectFile) {
  const sourceRoot = await fs.realpath(path.dirname(path.resolve(sourceProjectFile)));
  const destinationRootPath = path.resolve(path.dirname(destinationProjectFile));
  await fs.mkdir(destinationRootPath, { recursive: true });
  const destinationRoot = await fs.realpath(destinationRootPath);
  if (sourceRoot === destinationRoot) return false;

  const sourceAssetsPath = path.join(sourceRoot, 'assets');
  let sourceAssets;
  try {
    sourceAssets = await fs.realpath(sourceAssetsPath);
  } catch (error) {
    if (error && error.code === 'ENOENT') return false;
    throw error;
  }
  if (!isWithin(sourceRoot, sourceAssets)) {
    throw new Error('Source project assets resolve outside the project root.');
  }

  const destinationAssets = path.join(destinationRoot, 'assets');
  try {
    await fs.access(destinationAssets);
    throw new Error('Destination already contains an assets directory. Choose an empty project folder to avoid overwriting assets.');
  } catch (error) {
    if (error && error.code !== 'ENOENT') throw error;
  }

  await fs.cp(sourceAssets, destinationAssets, { recursive: true, force: false, errorOnExist: true, dereference: false });
  return true;
}

async function createProjectBackup(projectFile, backupDirectory) {
  const sourceFile = await fs.realpath(projectFile);
  const backupRoot = path.resolve(backupDirectory);
  await fs.mkdir(path.dirname(backupRoot), { recursive: true });
  await fs.mkdir(backupRoot, { recursive: false });
  try {
    const backupFile = path.join(backupRoot, path.basename(sourceFile));
    await fs.copyFile(sourceFile, backupFile, fsConstants.COPYFILE_EXCL);
    await copyProjectAssets(sourceFile, backupFile);
    return backupFile;
  } catch (error) {
    await fs.rm(backupRoot, { recursive: true, force: true });
    throw error;
  }
}

module.exports = { ensureProjectAssetDirectory, resolveProjectAssetPath, copyProjectAssets, createProjectBackup };
