import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKSPACE_SHARED_SRC = path.resolve(APP_ROOT, '../../packages/shared/src');

function resolveWithExtension(candidatePath) {
  if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
    return candidatePath;
  }

  for (const ext of ['.ts', '.tsx', '.js', '.mjs']) {
    if (fs.existsSync(candidatePath + ext)) {
      return candidatePath + ext;
    }
  }

  for (const indexFile of ['index.ts', 'index.tsx', 'index.js', 'index.mjs']) {
    const joined = path.join(candidatePath, indexFile);
    if (fs.existsSync(joined)) {
      return joined;
    }
  }

  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@workloop/shared') {
      const target = resolveWithExtension(WORKSPACE_SHARED_SRC);
      if (target) {
        return { url: new URL(`file://${target}`).href, shortCircuit: true };
      }
    }

    if (specifier.startsWith('@workloop/shared/')) {
      const subpath = specifier.slice('@workloop/shared/'.length);
      const target = resolveWithExtension(path.join(WORKSPACE_SHARED_SRC, subpath));
      if (target) {
        return { url: new URL(`file://${target}`).href, shortCircuit: true };
      }
    }

    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file:')) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const target = resolveWithExtension(path.resolve(parentDir, specifier));
      if (target) {
        return { url: new URL(`file://${target}`).href, shortCircuit: true };
      }
    }

    return nextResolve(specifier, context);
  },
});
