const fs = require('node:fs/promises');
const fsConstants = require('node:fs').constants;
const path = require('node:path');
const { randomUUID } = require('node:crypto');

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

function isSafeAssetRelativePath(relativePath) {
  if (typeof relativePath !== 'string' || !relativePath.startsWith('assets/') || relativePath.includes('\\') || relativePath.includes('\0') || path.posix.isAbsolute(relativePath)) return false;
  const parts = relativePath.split('/');
  if (parts.length < 2) return false;
  return parts.every(part => part && part !== '.' && part !== '..' && /^[\p{L}\p{N}._ ()-]+$/u.test(part) && !/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(part));
}
async function resolveProjectAssetPath(projectFile, relativePath) {
  if (!isSafeAssetRelativePath(relativePath)) {
    throw new Error('Only safe project-relative asset paths can be read.');
  }
  const projectRoot = path.dirname(path.resolve(projectFile));
  const realRoot = await fs.realpath(projectRoot);
  const candidate = path.resolve(realRoot, ...relativePath.split('/'));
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

function assetMimeType(filename) {
  const extension = path.extname(filename).toLowerCase();
  return ({ '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.m4a': 'audio/mp4', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.tif': 'image/tiff', '.tiff': 'image/tiff', '.bmp': 'image/bmp', '.ktx2': 'image/ktx2' })[extension] || 'application/octet-stream';
}

function dependencyMimeType(filename) {
  const extension = path.extname(filename).toLowerCase();
  return ({ '.bin': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.basis': 'image/basis' })[extension] || 'application/octet-stream';
}

async function importProjectAsset(sourceFile, projectFile) {
  const extension = path.extname(sourceFile).toLowerCase();
  if (!['.glb', '.gltf', '.mp3', '.wav', '.ogg', '.flac', '.m4a', '.png', '.jpg', '.jpeg', '.webp'].includes(extension)) throw new Error('Choose a supported GLB, glTF, audio or image file.');
  const sourcePath = path.resolve(sourceFile);
  const sourceDirectory = await fs.realpath(path.dirname(sourcePath));
  const realSource = await fs.realpath(sourcePath);
  if (!isWithin(sourceDirectory, realSource)) throw new Error('Source model resolves outside its selected folder.');
  const sourceStat = await fs.stat(realSource);
  if (!sourceStat.isFile()) throw new Error('Source model is not a regular file.');
  const assetDirectory = await ensureProjectAssetDirectory(projectFile);
  const safeBase = path.basename(sourcePath, extension).replace(/[^a-zA-Z0-9._ -]+/g, '-').replace(/^[-. ]+|[-. ]+$/g, '') || 'asset';
  const bundleName = safeBase + '-' + randomUUID().slice(0, 8);
  const bundleRoot = path.join(assetDirectory, bundleName);
  await fs.mkdir(bundleRoot, { recursive: false });
  try {
    const filename = safeBase + extension;
    const destination = path.join(bundleRoot, filename);
    const dependencies = [];
    if (extension === '.gltf') {
      let document;
      try { document = JSON.parse(await fs.readFile(realSource, 'utf8')); }
      catch (error) { throw new Error('Could not parse glTF JSON: ' + String(error)); }
      if (!document || typeof document !== 'object' || Array.isArray(document)) throw new Error('glTF document must be a JSON object.');
      const uris = new Set();
      for (const collection of [document.buffers, document.images]) {
        if (!Array.isArray(collection)) continue;
        for (const item of collection) if (item && typeof item.uri === 'string' && item.uri) uris.add(item.uri);
      }
      for (const uri of uris) {
        if (/^data:/i.test(uri)) continue;
        if (/^[a-z][a-z0-9+.-]*:/i.test(uri) || uri.startsWith('//')) throw new Error('Remote glTF dependencies are not supported. Download them into the model folder first.');
        let decoded;
        try { decoded = decodeURIComponent(uri); } catch { throw new Error('glTF dependency URI is not valid percent-encoding: ' + uri); }
        if (decoded.includes('?') || decoded.includes('#') || decoded.includes('\\') || path.isAbsolute(decoded) || path.win32.isAbsolute(decoded)) throw new Error('Unsafe glTF dependency URI: ' + uri);
        const rawSegments = decoded.split('/');
        if (rawSegments.some(part => !part || part === '..')) throw new Error('Unsafe glTF dependency URI: ' + uri);
        const segments = rawSegments.filter(part => part !== '.');
        if (!segments.length || segments.some(part => !/^[\p{L}\p{N}._ ()-]+$/u.test(part))) throw new Error('Unsafe glTF dependency URI: ' + uri);
        const dependencySource = path.resolve(path.dirname(realSource), ...segments);
        if (!isWithin(sourceDirectory, dependencySource)) throw new Error('glTF dependency escapes the selected model folder: ' + uri);
        const realDependency = await fs.realpath(dependencySource);
        if (!isWithin(sourceDirectory, realDependency)) throw new Error('glTF dependency symlink escapes the selected model folder: ' + uri);
        const dependencyStat = await fs.stat(realDependency);
        if (!dependencyStat.isFile()) throw new Error('glTF dependency is not a regular file: ' + uri);
        const dependencyDestination = path.resolve(bundleRoot, ...segments);
        if (!isWithin(bundleRoot, dependencyDestination)) throw new Error('glTF dependency destination escapes the project asset bundle.');
        await fs.mkdir(path.dirname(dependencyDestination), { recursive: true });
        await fs.copyFile(realDependency, dependencyDestination);
        dependencies.push({ uri, relativePath: 'assets/' + bundleName + '/' + segments.join('/'), mimeType: dependencyMimeType(dependencyDestination) });
      }
    }
    await fs.copyFile(realSource, destination);
    const stat = await fs.stat(destination);
    const asset = { id: randomUUID(), filename, relativePath: 'assets/' + bundleName + '/' + filename, mimeType: assetMimeType(destination), size: stat.size, dependencies, importedAt: new Date().toISOString() };
    const manifestPath = path.join(assetDirectory, 'worldx-assets.json');
    let manifest = { schema: 'worldx-asset-registry/v1', assets: [] };
    try {
      manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
      if (!manifest || manifest.schema !== 'worldx-asset-registry/v1' || !Array.isArray(manifest.assets)) throw new Error('Asset registry has an unsupported or invalid format.');
    } catch (error) {
      if (error && error.code !== 'ENOENT') throw error;
    }
    manifest.assets.push(asset);
    const temporaryManifest = manifestPath + '.' + randomUUID() + '.tmp';
    try {
      await fs.writeFile(temporaryManifest, JSON.stringify(manifest, null, 2), { flag: 'wx' });
      await fs.rename(temporaryManifest, manifestPath);
    } catch (error) {
      await fs.rm(temporaryManifest, { force: true });
      throw error;
    }
    return asset;
  } catch (error) {
    await fs.rm(bundleRoot, { recursive: true, force: true });
    throw error;
  }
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

module.exports = { ensureProjectAssetDirectory, resolveProjectAssetPath, copyProjectAssets, createProjectBackup, importProjectAsset, isSafeAssetRelativePath };
