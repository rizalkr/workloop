import { NextResponse } from 'next/server';
import type { ZodError } from 'zod';

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true as const, data }, { status });
}

export function created<T>(data: T) {
  return ok(data, 201);
}

export function fail(code: string, message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    {
      ok: false as const,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status },
  );
}

export function fromZodError(error: ZodError) {
  return fail('VALIDATION_ERROR', 'Request validation failed', 400, error.flatten());
}
