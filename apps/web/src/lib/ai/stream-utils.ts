import type { AiToolCall } from '@workloop/shared';

export const TOOL_CALL_OPEN_TAG = '<tool_call>';
const TOOL_CALL_REGEX = /<tool_call>\s*(\{[\s\S]*?\})\s*<\/tool_call>/g;

export function formatSSE(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export function parseSSEFrames(buffer: string): {
  events: Array<{ event: string; data: string }>;
  remaining: string;
} {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const remaining = blocks.pop() ?? '';
  const events: Array<{ event: string; data: string }> = [];

  for (const block of blocks) {
    if (!block.trim()) continue;
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of block.split('\n')) {
      if (line.startsWith(':')) continue;
      if (line.startsWith('event:')) {
        eventName = line.slice('event:'.length).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice('data:'.length).trim());
      }
    }

    if (dataLines.length > 0) {
      events.push({ event: eventName, data: dataLines.join('\n') });
    }
  }

  return { events, remaining };
}

export function parseToolCalls(rawText: string): AiToolCall[] {
  if (!rawText) return [];
  const calls: AiToolCall[] = [];
  const matches = rawText.matchAll(TOOL_CALL_REGEX);

  for (const match of matches) {
    try {
      const payload = JSON.parse(match[1]) as {
        name?: unknown;
        arguments?: unknown;
      };
      if (typeof payload.name !== 'string' || payload.name.trim().length === 0) {
        continue;
      }

      let args: Record<string, unknown> = {};
      if (typeof payload.arguments === 'string') {
        try {
          const parsedArgs = JSON.parse(payload.arguments) as unknown;
          if (parsedArgs && typeof parsedArgs === 'object' && !Array.isArray(parsedArgs)) {
            args = parsedArgs as Record<string, unknown>;
          }
        } catch {
          args = {};
        }
      } else if (
        payload.arguments &&
        typeof payload.arguments === 'object' &&
        !Array.isArray(payload.arguments)
      ) {
        args = payload.arguments as Record<string, unknown>;
      }

      calls.push({
        id: `call_${calls.length + 1}`,
        type: 'function',
        function: {
          name: payload.name.trim(),
          arguments: args,
        },
      });
    } catch {
      // Ignore malformed JSON tool_call blocks
    }
  }

  return calls;
}

export function stripToolCallBlocks(rawText: string): string {
  return (rawText || '').replace(TOOL_CALL_REGEX, '').trim();
}

export function pendingToolCallPrefixLength(text: string): number {
  const maxCheck = Math.min(text.length, TOOL_CALL_OPEN_TAG.length - 1);
  for (let size = maxCheck; size > 0; size--) {
    if (TOOL_CALL_OPEN_TAG.startsWith(text.slice(-size))) {
      return size;
    }
  }
  return 0;
}

/**
 * Stateful incremental filter that holds back leading whitespace and partial
 * `<tool_call>` prefixes across streamed chunks so raw XML never flickers in UI.
 */
export function createToolCallSuppressionFilter() {
  let buffer = '';
  let suppressing = false;
  let hasEmittedText = false;

  return {
    push(delta: string): string {
      if (!delta || suppressing) return '';
      buffer += delta;

      const idx = buffer.indexOf(TOOL_CALL_OPEN_TAG);
      if (idx !== -1) {
        suppressing = true;
        const before = buffer.slice(0, idx);
        buffer = '';
        if (!hasEmittedText && before.trim().length === 0) {
          return '';
        }
        if (before) hasEmittedText = true;
        return before;
      }

      if (!hasEmittedText) {
        const trimmedStart = buffer.trimStart();
        if (!trimmedStart) {
          return '';
        }
        if (TOOL_CALL_OPEN_TAG.startsWith(trimmedStart)) {
          return '';
        }
      }

      const holdBack = pendingToolCallPrefixLength(buffer);
      const safeEmit = holdBack > 0 ? buffer.slice(0, -holdBack) : buffer;
      buffer = holdBack > 0 ? buffer.slice(-holdBack) : '';
      if (safeEmit) {
        hasEmittedText = true;
      }
      return safeEmit;
    },
    flush(): string {
      if (suppressing || !buffer) {
        buffer = '';
        return '';
      }
      const remaining = buffer;
      buffer = '';
      if (!hasEmittedText && remaining.trim().length === 0) {
        return '';
      }
      hasEmittedText = true;
      return remaining;
    },
    isSuppressing(): boolean {
      return suppressing;
    },
  };
}
