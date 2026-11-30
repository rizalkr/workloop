'use client';

import React from 'react';

interface ChatMarkdownProps {
  content: string;
  isStreaming?: boolean;
}

function isSafeLinkUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  return /^https?:\/\//i.test(trimmed);
}

/**
 * Strip a trailing unclosed markdown marker while tokens are still streaming
 * so raw `**`, `*`, or `` ` `` markers do not flicker at the end of a line.
 */
export function sanitizeStreamingMarkdown(text: string, isStreaming: boolean): string {
  if (!isStreaming) return text;

  const fenceCount = (text.match(/^```/gm) || []).length;
  if (fenceCount % 2 === 1) {
    return text;
  }

  let cleaned = text;
  const lastNewline = cleaned.lastIndexOf('\n');
  const tail = cleaned.slice(lastNewline + 1);

  const boldCount = (tail.match(/\*\*/g) || []).length;
  if (boldCount % 2 === 1 && tail.endsWith('**')) {
    cleaned = cleaned.slice(0, -2);
  } else if (tail.endsWith('*') && !tail.endsWith('**')) {
    const singleStars = tail.replace(/\*\*/g, '').match(/\*/g) || [];
    if (singleStars.length % 2 === 1) {
      cleaned = cleaned.slice(0, -1);
    }
  } else if (tail.endsWith('`') && !tail.endsWith('```')) {
    const backticks = (tail.match(/`/g) || []).length;
    if (backticks % 2 === 1) {
      cleaned = cleaned.slice(0, -1);
    }
  }

  return cleaned;
}

/**
 * Render inline markdown (`**bold**`, `*italic*`, `` `code` ``, `[label](url)`)
 * safely into React nodes without using dangerouslySetInnerHTML.
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex =
    /(\*\*[^*\n]+?\*\*|`[^`\n]+?`|\[[^\]\n]+?\]\([^\s)\n]+\)|\*[^*\n]+?\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-[var(--wl-text)]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="mono-num break-all rounded border border-[var(--wl-border)] bg-[var(--wl-elevated)] px-1 py-0.5 text-[11px] text-[var(--wl-text)]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]\n]+?)\]\(([^\s)\n]+)\)$/);
      if (linkMatch && isSafeLinkUrl(linkMatch[2])) {
        const [, label, href] = linkMatch;
        const isExternal = /^https?:\/\//i.test(href);
        nodes.push(
          <a
            key={`${keyPrefix}-a-${idx}`}
            href={href}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="text-indigo-600 underline underline-offset-2 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
          >
            {label}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`${keyPrefix}-i-${idx}`} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
    idx += 1;
  }

  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex).replace(/\*\*/g, '');
    if (tail) nodes.push(tail);
  }

  return nodes;
}

const HEADING_RE = /^#{1,4}\s+(.+)$/;
const ORDERED_RE = /^(\d+)\.\s+(.+)$/;
const BULLET_RE = /^[-*•]\s+(.+)$/;
const BLOCKQUOTE_RE = /^>\s?(.*)$/;
const FENCE_RE = /^```/;

export const ChatMarkdown = React.memo(function ChatMarkdown({
  content,
  isStreaming = false,
}: ChatMarkdownProps) {
  const displayText = sanitizeStreamingMarkdown(content, isStreaming);
  const lines = displayText.split('\n');
  const blocks: React.ReactNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (FENCE_RE.test(trimmed)) {
      const startIdx = i;
      i += 1;
      const codeLines: string[] = [];
      while (i < lines.length && !FENCE_RE.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && FENCE_RE.test(lines[i].trim())) {
        i += 1;
      }
      blocks.push(
        <pre
          key={`pre-${startIdx}`}
          className="my-1.5 overflow-x-auto rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--wl-text)]"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    const headingMatch = trimmed.match(HEADING_RE);
    if (headingMatch) {
      blocks.push(
        <h4
          key={`h-${i}`}
          className="pt-1 text-xs font-semibold text-[var(--wl-text)] first:pt-0"
        >
          {renderInline(headingMatch[1], `h-${i}`)}
        </h4>,
      );
      i += 1;
      continue;
    }

    if (BLOCKQUOTE_RE.test(trimmed)) {
      const startIdx = i;
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const qm = lines[i].trim().match(BLOCKQUOTE_RE);
        if (!qm) break;
        quoteLines.push(qm[1]);
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${startIdx}`}
          className="border-l-2 border-indigo-500/50 pl-2.5 text-[var(--wl-muted)]"
        >
          {renderInline(quoteLines.join(' '), `bq-${startIdx}`)}
        </blockquote>,
      );
      continue;
    }

    const orderedMatch = trimmed.match(ORDERED_RE);
    if (orderedMatch) {
      const listItems: Array<{ num: string; title: string; subBullets: string[]; key: number }> =
        [];
      while (i < lines.length) {
        const curTrimmed = lines[i].trim();
        const om = curTrimmed.match(ORDERED_RE);
        if (!om) break;
        listItems.push({ num: om[1], title: om[2], subBullets: [], key: i });
        i += 1;
        while (i < lines.length) {
          const subLine = lines[i];
          const subTrimmed = subLine.trim();
          const subBulletMatch = subTrimmed.match(BULLET_RE);
          if (subBulletMatch && (/^\s+/.test(subLine) || listItems.length > 0)) {
            listItems[listItems.length - 1].subBullets.push(subBulletMatch[1]);
            i += 1;
          } else {
            break;
          }
        }
      }

      blocks.push(
        <ol key={`ol-${listItems[0].key}`} className="my-1 space-y-2">
          {listItems.map((item) => (
            <li key={`oli-${item.key}`} className="space-y-1">
              <div className="flex items-start gap-1.5">
                <span className="mono-num shrink-0 font-semibold text-indigo-600 dark:text-indigo-400">
                  {item.num}.
                </span>
                <span className="flex-1">{renderInline(item.title, `oli-${item.key}`)}</span>
              </div>
              {item.subBullets.length > 0 && (
                <ul className="space-y-0.5 pl-4 text-[11.5px] text-[var(--wl-muted)]">
                  {item.subBullets.map((sub, sIdx) => (
                    <li key={`sub-${item.key}-${sIdx}`} className="flex items-start gap-1.5">
                      <span className="mt-1.5 size-1 shrink-0 rounded-full bg-[var(--wl-muted)]/70" />
                      <span className="flex-1">{renderInline(sub, `sub-${item.key}-${sIdx}`)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    if (BULLET_RE.test(trimmed)) {
      const bullets: Array<{ text: string; key: number }> = [];
      while (i < lines.length) {
        const bm = lines[i].trim().match(BULLET_RE);
        if (!bm) break;
        bullets.push({ text: bm[1], key: i });
        i += 1;
      }

      blocks.push(
        <ul key={`ul-${bullets[0].key}`} className="my-1 space-y-1 pl-1">
          {bullets.map((b) => (
            <li key={`uli-${b.key}`} className="flex items-start gap-1.5">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-indigo-500/70" />
              <span className="flex-1">{renderInline(b.text, `uli-${b.key}`)}</span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    const paraLines: string[] = [];
    const startIdx = i;
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        FENCE_RE.test(cur) ||
        HEADING_RE.test(cur) ||
        BLOCKQUOTE_RE.test(cur) ||
        ORDERED_RE.test(cur) ||
        BULLET_RE.test(cur)
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }

    blocks.push(
      <p key={`p-${startIdx}`} className="leading-relaxed">
        {renderInline(paraLines.join(' '), `p-${startIdx}`)}
      </p>,
    );
  }

  return (
    <div className="space-y-1.5 break-words text-xs leading-relaxed">
      {blocks}
      {isStreaming && (
        <span
          aria-hidden="true"
          className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse rounded-[1px] bg-indigo-500 align-middle"
        />
      )}
    </div>
  );
});

export default ChatMarkdown;
