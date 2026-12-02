import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as shared from '@workloop/shared';
import type { ZodTypeAny } from 'zod';
import { GET as getOpenApiRoute } from '../app/api/v1/openapi.json/route.ts';
import { buildOpenApiSpec, zodToOpenApiSchema } from './openapi.ts';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const API_V1_DIR = resolve(CURRENT_DIR, '../app/api/v1');

function collectRouteFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectRouteFiles(fullPath));
    } else if (entry.name === 'route.ts') {
      files.push(fullPath);
    }
  }
  return files;
}

function collectRefs(value: unknown, refs: string[] = []): string[] {
  if (!value || typeof value !== 'object') return refs;
  if (Array.isArray(value)) {
    for (const item of value) collectRefs(item, refs);
    return refs;
  }
  for (const [k, v] of Object.entries(value)) {
    if (k === '$ref' && typeof v === 'string') {
      refs.push(v);
    } else {
      collectRefs(v, refs);
    }
  }
  return refs;
}

test('zodToOpenApiSchema converts every exported Zod schema in @workloop/shared', () => {
  const exportedSchemas = Object.entries(shared).filter(
    ([, value]) =>
      Boolean(value) &&
      typeof value === 'object' &&
      '_def' in (value as Record<string, unknown>),
  );

  assert.ok(exportedSchemas.length >= 25, 'Expected shared Zod schemas to be exported');

  for (const [name, schema] of exportedSchemas) {
    const jsonSchema = zodToOpenApiSchema(schema as ZodTypeAny);
    assert.equal(typeof jsonSchema, 'object', `Expected object schema for ${name}`);
  }

  const createTask = zodToOpenApiSchema(shared.createTaskSchema) as {
    required?: string[];
    properties: Record<string, Record<string, unknown>>;
  };
  assert.deepEqual(createTask.required, ['title']);
  assert.equal(createTask.properties.title.minLength, 1);
  assert.equal(createTask.properties.title.maxLength, 200);
  assert.deepEqual(createTask.properties.description.type, ['string', 'null']);
  assert.equal(createTask.properties.status.default, 'backlog');
  assert.deepEqual(createTask.properties.status.enum, [...shared.TASK_STATUSES]);

  const presign = zodToOpenApiSchema(shared.presignUploadSchema) as {
    required?: string[];
    properties: Record<string, Record<string, unknown>>;
  };
  assert.deepEqual(presign.required, ['taskId', 'filename', 'mimeType', 'sizeBytes']);
  assert.equal(presign.properties.sizeBytes.type, 'integer');
  assert.equal(presign.properties.sizeBytes.exclusiveMinimum, 0);
  assert.equal(presign.properties.sizeBytes.maximum, shared.MAX_ATTACHMENT_SIZE_BYTES);

  const statusUpdate = zodToOpenApiSchema(shared.updateTaskStatusSchema) as {
    properties: Record<string, Record<string, unknown>>;
  };
  assert.equal(statusUpdate.properties.rebalance.type, 'array');
  assert.equal(statusUpdate.properties.rebalance.maxItems, 200);

  const deleteAccount = zodToOpenApiSchema(shared.deleteAccountSchema) as {
    properties: Record<string, Record<string, unknown>>;
  };
  assert.equal(deleteAccount.properties.confirmation.const, 'DELETE');

  const convListQuery = zodToOpenApiSchema(shared.aiConversationListQuerySchema) as {
    properties: Record<string, Record<string, unknown>>;
  };
  assert.equal(convListQuery.properties.limit.type, 'integer');
  assert.equal(convListQuery.properties.limit.default, 25);
});

test('buildOpenApiSpec outputs valid OpenAPI 3.1.0 metadata, scopes, and security schemes', () => {
  const spec = buildOpenApiSpec({ appUrl: 'https://staging.workloop.my.id/app' });

  assert.equal(spec.openapi, '3.1.0');
  assert.equal(spec.info.title, 'Workloop API');
  assert.equal(spec.servers[0]?.url, 'https://staging.workloop.my.id');
  assert.ok(spec.servers.some((s) => s.url === 'https://www.workloop.my.id'));
  assert.deepEqual(
    Object.keys(spec['x-api-key-scopes']).sort(),
    [...shared.API_KEY_SCOPES].sort(),
  );
  assert.deepEqual(Object.keys(spec.components.securitySchemes).sort(), [
    'CronSecret',
    'PersonalApiKey',
    'SharePinCookie',
    'SupabaseCookie',
    'SupabaseJwt',
  ]);
});

test('buildOpenApiSpec maintains 100% route and HTTP method parity with apps/web/src/app/api/v1', () => {
  const spec = buildOpenApiSpec();
  const routeFiles = collectRouteFiles(API_V1_DIR);

  const diskOperations = new Set<string>();
  for (const filePath of routeFiles) {
    const source = readFileSync(filePath, 'utf8');
    const methods = [
      ...source.matchAll(/export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\b/g),
    ].map((match) => match[1].toLowerCase());

    assert.ok(methods.length > 0, `No HTTP handlers found in ${filePath}`);

    const relDir = relative(API_V1_DIR, dirname(filePath)).replaceAll('\\', '/');
    const openApiPath =
      '/api/v1' +
      (relDir ? `/${relDir}` : '').replace(/\[([^\]]+)\]/g, '{$1}');

    for (const method of methods) {
      diskOperations.add(`${method.toUpperCase()} ${openApiPath}`);
    }
  }

  const specOperations = new Set<string>();
  for (const [pathKey, methodsObj] of Object.entries(spec.paths)) {
    for (const method of Object.keys(methodsObj)) {
      specOperations.add(`${method.toUpperCase()} ${pathKey}`);
    }
  }

  const missingInSpec = [...diskOperations].filter((op) => !specOperations.has(op)).sort();
  const extraInSpec = [...specOperations].filter((op) => !diskOperations.has(op)).sort();

  assert.deepEqual(missingInSpec, [], `Missing routes in OpenAPI spec: ${missingInSpec.join(', ')}`);
  assert.deepEqual(extraInSpec, [], `Stale routes in OpenAPI spec: ${extraInSpec.join(', ')}`);
});

test('buildOpenApiSpec has no dangling $refs, duplicate operationIds, or invalid security requirements', () => {
  const spec = buildOpenApiSpec();
  const refs = collectRefs(spec);

  for (const refString of refs) {
    assert.ok(refString.startsWith('#/components/'), `Unexpected $ref format: ${refString}`);
    const [, , section, key] = refString.split('/');
    const componentSection = spec.components[section as keyof typeof spec.components] as
      | Record<string, unknown>
      | undefined;
    assert.ok(
      componentSection && key in componentSection,
      `Dangling $ref target: ${refString}`,
    );
  }

  const operationIds = new Set<string>();
  for (const [pathKey, pathItem] of Object.entries(spec.paths)) {
    for (const [method, operation] of Object.entries(pathItem)) {
      const opId = operation.operationId;
      assert.equal(typeof opId, 'string', `Missing operationId on ${method} ${pathKey}`);
      assert.ok(!operationIds.has(opId as string), `Duplicate operationId: ${opId}`);
      operationIds.add(opId as string);

      const security = operation.security as Array<Record<string, unknown>> | undefined;
      if (security) {
        for (const requirement of security) {
          for (const [schemeName, scopes] of Object.entries(requirement)) {
            assert.ok(
              schemeName in spec.components.securitySchemes,
              `Unknown security scheme ${schemeName} on ${method} ${pathKey}`,
            );
            assert.deepEqual(
              scopes,
              [],
              `OAS 3.1 http/apiKey security scopes must be [] on ${method} ${pathKey}`,
            );
          }
        }
      }
    }
  }
});

test('GET /api/v1/openapi.json returns raw OpenAPI JSON with caching headers and 304 ETag support', async () => {
  const res = await getOpenApiRoute(new Request('http://localhost:3000/api/v1/openapi.json'));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
  assert.match(res.headers.get('cache-control') ?? '', /public, max-age=3600, s-maxage=3600/);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');

  const etag = res.headers.get('etag');
  assert.ok(etag && etag.startsWith('"'), `Expected strong ETag, got ${etag}`);

  const json = (await res.json()) as Record<string, unknown>;
  assert.equal(json.openapi, '3.1.0');
  assert.ok(json.paths && typeof json.paths === 'object');
  assert.ok('/api/v1/openapi.json' in (json.paths as Record<string, unknown>));

  const notModified = await getOpenApiRoute(
    new Request('http://localhost:3000/api/v1/openapi.json', {
      headers: { 'if-none-match': etag },
    }),
  );
  assert.equal(notModified.status, 304);
  assert.equal(notModified.headers.get('etag'), etag);
});
