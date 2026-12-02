import { statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC_ROOT = fileURLToPath(new URL('../src/', import.meta.url));
const CANDIDATE_SUFFIXES = ['', '.ts', '.tsx', '.mts', '.js', '.mjs', '/index.ts', '/index.tsx', '/index.js'];

function resolveCandidateFile(basePath) {
  for (const suffix of CANDIDATE_SUFFIXES) {
    const candidate = `${basePath}${suffix}`;
    try {
      if (statSync(candidate).isFile()) {
        return pathToFileURL(candidate).href;
      }
    } catch {
      // Try next candidate suffix.
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const target = resolvePath(SRC_ROOT, specifier.slice(2));
      const resolvedUrl = resolveCandidateFile(target);
      if (resolvedUrl) {
        return { url: resolvedUrl, shortCircuit: true };
      }
    }

    const parentUrl = context.parentURL;
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      parentUrl?.startsWith('file://') &&
      (!parentUrl.includes('/node_modules/') || parentUrl.includes('/node_modules/@workloop/'))
    ) {
      try {
        return nextResolve(specifier, context);
      } catch (err) {
        const code = err && typeof err === 'object' && 'code' in err ? err.code : undefined;
        if (code === 'ERR_MODULE_NOT_FOUND' || code === 'ERR_UNSUPPORTED_DIR_IMPORT') {
          const parentDir = dirname(fileURLToPath(parentUrl));
          const resolvedUrl = resolveCandidateFile(resolvePath(parentDir, specifier));
          if (resolvedUrl) {
            return { url: resolvedUrl, shortCircuit: true };
          }
        }
        throw err;
      }
    }

    return nextResolve(specifier, context);
  },
});
