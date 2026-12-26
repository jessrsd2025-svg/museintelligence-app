import React, { useMemo } from 'react';
import { marked, Token, Tokens } from 'marked';

export interface ParsedFrontmatter {
  entries: Array<{ key: string; value: string }>;
  body: string;
}

export function extractFrontmatter(markdown: string): ParsedFrontmatter {
  const normalized = markdown.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { entries: [], body: normalized };
  }
  const endIdx = normalized.indexOf('\n---\n', 4);
  if (endIdx === -1) {
    return { entries: [], body: normalized };
  }
  const fmBlock = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 5);
  const entries: Array<{ key: string; value: string }> = [];
  for (const line of fmBlock.split('\n')) {
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0) {
      const key = line.slice(0, colonIdx).trim();
      const rawVal = line.slice(colonIdx + 1).trim();
      const value = rawVal.replace(/^["']|["']$/g, '');
      if (key && value) {
        entries.push({ key, value });
      }
    }
  }
  return { entries, body };
}

interface LinkRenderContext {
  onNavigate?: (path: string) => void;
  docRepo?: 'app' | 'library';
  docPath?: string;
}

function resolveRelativePath(baseDocPath: string | undefined, relativeHref: string): string | null {
  const baseDir = baseDocPath && baseDocPath.includes('/')
    ? baseDocPath.slice(0, baseDocPath.lastIndexOf('/'))
    : '';
  const parts = baseDir ? baseDir.split('/').filter(Boolean) : [];
  for (const seg of relativeHref.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return parts.length > 0 ? parts.join('/') : null;
}

function resolveMarkdownHref(
  href: string | undefined,
  ctx?: LinkRenderContext
): { kind: 'external' | 'hash' | 'spa' | 'unsafe'; target: string } {
  if (!href) return { kind: 'unsafe', target: '' };
  const trimmed = href.trim();
  const lower = trimmed.toLowerCase();

  if (lower.startsWith('https://') || lower.startsWith('http://') || lower.startsWith('mailto:')) {
    return { kind: 'external', target: trimmed };
  }
  if (trimmed.startsWith('#')) {
    return { kind: 'hash', target: trimmed };
  }
  // Root-relative in-app link (reject protocol-relative //)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return { kind: 'spa', target: trimmed };
  }
  // Reject any other URI scheme (javascript:, data:, vbscript:, etc.)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return { kind: 'unsafe', target: '' };
  }
  // Relative .md link -> resolve against current doc directory into /library/doc?id=...
  const hashIdx = trimmed.indexOf('#');
  const rawPathPart = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
  const hashPart = hashIdx >= 0 ? trimmed.slice(hashIdx) : '';
  const pathWithoutQuery = rawPathPart.split('?')[0];
  if (pathWithoutQuery.toLowerCase().endsWith('.md')) {
    const resolvedPath = resolveRelativePath(ctx?.docPath, pathWithoutQuery);
    if (resolvedPath) {
      const repoPrefix = ctx?.docRepo || 'app';
      const docId = `${repoPrefix}:${resolvedPath}`;
      return {
        kind: 'spa',
        target: `/library/doc?id=${encodeURIComponent(docId)}${hashPart}`,
      };
    }
  }
  return { kind: 'unsafe', target: '' };
}

function renderInlineTokens(
  tokens: Token[] | undefined,
  keyPrefix: string,
  ctx?: LinkRenderContext
): React.ReactNode {
  if (!tokens || tokens.length === 0) return null;
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case 'text': {
        const t = token as Tokens.Text;
        if (t.tokens && t.tokens.length > 0) {
          return (
            <React.Fragment key={key}>{renderInlineTokens(t.tokens, key, ctx)}</React.Fragment>
          );
        }
        return <React.Fragment key={key}>{t.text}</React.Fragment>;
      }
      case 'escape':
        return <React.Fragment key={key}>{(token as Tokens.Escape).text}</React.Fragment>;
      case 'strong':
        return (
          <strong key={key}>
            {renderInlineTokens((token as Tokens.Strong).tokens, key, ctx)}
          </strong>
        );
      case 'em':
        return <em key={key}>{renderInlineTokens((token as Tokens.Em).tokens, key, ctx)}</em>;
      case 'del':
        return <del key={key}>{renderInlineTokens((token as Tokens.Del).tokens, key, ctx)}</del>;
      case 'codespan':
        return (
          <code key={key} className="muse-code-inline">
            {(token as Tokens.Codespan).text}
          </code>
        );
      case 'br':
        return <br key={key} />;
      case 'link': {
        const link = token as Tokens.Link;
        const resolved = resolveMarkdownHref(link.href, ctx);
        if (resolved.kind === 'unsafe') {
          return <span key={key}>{renderInlineTokens(link.tokens, key, ctx)}</span>;
        }
        if (resolved.kind === 'spa' && ctx?.onNavigate) {
          const spaTarget = resolved.target;
          const nav = ctx.onNavigate;
          return (
            <a
              key={key}
              href={spaTarget}
              onClick={(e) => {
                e.preventDefault();
                nav(spaTarget);
              }}
              className="break-words text-[#0f4c81] underline underline-offset-2"
            >
              {renderInlineTokens(link.tokens, key, ctx)}
            </a>
          );
        }
        const isExternal = resolved.kind === 'external' && !resolved.target.toLowerCase().startsWith('mailto:');
        return (
          <a
            key={key}
            href={resolved.target}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="break-words text-[#0f4c81] underline underline-offset-2"
          >
            {renderInlineTokens(link.tokens, key, ctx)}
          </a>
        );
      }
      case 'image': {
        const img = token as Tokens.Image;
        return (
          <span key={key} className="block text-sm italic text-[#555]">
            [Image: {img.text || img.href}]
          </span>
        );
      }
      case 'html':
        return (
          <span key={key} className="break-words">
            {(token as Tokens.HTML).text}
          </span>
        );
      default:
        return (
          <React.Fragment key={key}>
            {'raw' in token ? String(token.raw) : ''}
          </React.Fragment>
        );
    }
  });
}

function renderBlockToken(token: Token, key: string, ctx?: LinkRenderContext): React.ReactNode {
  switch (token.type) {
    case 'space':
      return null;
    case 'heading': {
      const h = token as Tokens.Heading;
      const content = renderInlineTokens(h.tokens, key, ctx);
      const slug = h.text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      if (h.depth === 1) {
        return (
          <h1 key={key} id={slug} className="muse-h1 mt-5 break-words first:mt-0">
            {content}
          </h1>
        );
      }
      if (h.depth === 2) {
        return (
          <h2 key={key} id={slug} className="muse-h2 mt-5 break-words border-b border-[#ddd] pb-1">
            {content}
          </h2>
        );
      }
      if (h.depth === 3) {
        return (
          <h3 key={key} id={slug} className="mt-4 mb-2 break-words text-[1.05em] font-bold text-[#1a1a2e]">
            {content}
          </h3>
        );
      }
      return (
        <h4 key={key} id={slug} className="mt-3 mb-1.5 break-words text-base font-bold text-[#1a1a2e]">
          {content}
        </h4>
      );
    }
    case 'paragraph': {
      const p = token as Tokens.Paragraph;
      return (
        <p key={key} className="my-2.5 break-words text-base leading-relaxed text-[#1a1a1a]">
          {renderInlineTokens(p.tokens, key, ctx)}
        </p>
      );
    }
    case 'blockquote': {
      const bq = token as Tokens.Blockquote;
      return (
        <blockquote
          key={key}
          className="my-3 border-l-4 border-[#1a1a2e] bg-[#f4f4ee] px-3 py-2 text-[#1a1a1a]"
        >
          {bq.tokens.map((t, i) => renderBlockToken(t, `${key}-bq-${i}`, ctx))}
        </blockquote>
      );
    }
    case 'code': {
      const c = token as Tokens.Code;
      return (
        <div key={key} className="my-3 max-w-full">
          {c.lang && (
            <div className="rounded-t-[6px] border border-b-0 border-[#ccc] bg-[#e6e6de] px-3 py-1 font-mono text-xs font-semibold text-[#1a1a2e]">
              {c.lang}
            </div>
          )}
          <pre
            className={`muse-pre m-0 ${c.lang ? 'rounded-t-none' : ''}`}
            tabIndex={0}
          >
            <code>{c.text}</code>
          </pre>
        </div>
      );
    }
    case 'list': {
      const list = token as Tokens.List;
      const ListTag = list.ordered ? 'ol' : 'ul';
      return (
        <ListTag
          key={key}
          className={`my-2.5 space-y-1.5 pl-5 ${list.ordered ? 'list-decimal' : 'list-disc'}`}
        >
          {list.items.map((item, idx) => (
            <li key={`${key}-li-${idx}`} className="break-words text-base leading-relaxed">
              {item.tokens.map((sub, subIdx) =>
                sub.type === 'text' ? (
                  <React.Fragment key={`${key}-li-${idx}-${subIdx}`}>
                    {renderInlineTokens((sub as Tokens.Text).tokens, `${key}-li-${idx}-${subIdx}`, ctx) ||
                      (sub as Tokens.Text).text}
                  </React.Fragment>
                ) : (
                  renderBlockToken(sub, `${key}-li-${idx}-${subIdx}`, ctx)
                )
              )}
            </li>
          ))}
        </ListTag>
      );
    }
    case 'hr':
      return <hr key={key} className="my-4 border-[#ccc]" />;
    case 'table': {
      const table = token as Tokens.Table;
      const headers = table.header.map((cell) => cell.text);
      return (
        <div key={key} className="my-3 max-w-full">
          {/* Mobile stacked cards (<640px) — zero horizontal overflow */}
          <div className="space-y-2.5 sm:hidden">
            {table.rows.map((row, rIdx) => (
              <div key={`${key}-mcard-${rIdx}`} className="muse-card space-y-1.5 bg-[#fdfdf8]">
                {row.map((cell, cIdx) => (
                  <div key={`${key}-mcard-${rIdx}-${cIdx}`} className="border-b border-[#eee] pb-1.5 last:border-b-0 last:pb-0">
                    <div className="text-xs font-bold uppercase tracking-wide text-[#555]">
                      {headers[cIdx] || `Column ${cIdx + 1}`}
                    </div>
                    <div className="mt-0.5 break-words text-sm text-[#1a1a1a]">
                      {renderInlineTokens(cell.tokens, `${key}-mc-${rIdx}-${cIdx}`, ctx)}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Desktop/tablet table (>=640px) inside safe scroll wrapper */}
          <div className="hidden max-w-full overflow-x-auto sm:block">
            <table className="muse-table">
              <thead>
                <tr>
                  {table.header.map((cell, cIdx) => (
                    <th key={`${key}-th-${cIdx}`}>
                      {renderInlineTokens(cell.tokens, `${key}-th-${cIdx}`, ctx)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, rIdx) => (
                  <tr key={`${key}-tr-${rIdx}`}>
                    {row.map((cell, cIdx) => (
                      <td key={`${key}-td-${rIdx}-${cIdx}`} className="break-words">
                        {renderInlineTokens(cell.tokens, `${key}-td-${rIdx}-${cIdx}`, ctx)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }
    case 'html': {
      const htmlToken = token as Tokens.HTML;
      const plain = htmlToken.text.replace(/<[^>]+>/g, '').trim();
      if (!plain) return null;
      return (
        <p key={key} className="my-2 break-words text-sm text-[#333]">
          {plain}
        </p>
      );
    }
    default:
      return null;
  }
}

interface MarkdownRendererProps {
  markdown: string;
  showFrontmatter?: boolean;
  onNavigate?: (path: string) => void;
  docRepo?: 'app' | 'library';
  docPath?: string;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  markdown,
  showFrontmatter = true,
  onNavigate,
  docRepo,
  docPath,
}) => {
  const { frontmatter, tokens } = useMemo(() => {
    const extracted = extractFrontmatter(markdown);
    const lexed = marked.lexer(extracted.body, { gfm: true, breaks: false });
    return { frontmatter: extracted.entries, tokens: lexed };
  }, [markdown]);

  const linkCtx: LinkRenderContext = { onNavigate, docRepo, docPath };

  return (
    <div className="max-w-full overflow-x-clip">
      {showFrontmatter && frontmatter.length > 0 && (
        <div className="muse-card mb-4 bg-[#f7f7f0]">
          <div className="mb-2 text-xs font-bold uppercase tracking-wide text-[#555]">
            Document Frontmatter Metadata
          </div>
          <dl className="m-0 space-y-1.5 text-sm">
            {frontmatter.map((entry, idx) => (
              <div key={`${entry.key}-${idx}`} className="flex flex-col gap-0.5 sm:flex-row sm:gap-2">
                <dt className="shrink-0 font-semibold text-[#1a1a2e]">{entry.key}:</dt>
                <dd className="m-0 break-words text-[#1a1a1a]">{entry.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div>{tokens.map((tok, idx) => renderBlockToken(tok, `md-${idx}`, linkCtx))}</div>
    </div>
  );
};
