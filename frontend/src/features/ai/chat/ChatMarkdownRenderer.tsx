import React from 'react';

export interface ChatMarkdownRendererProps {
  readonly content: string;
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = pattern.exec(text);
  let partIdx = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${partIdx}`;
    partIdx += 1;

    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key} className="ai-chat-inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else {
      nodes.push(token);
    }
    lastIndex = match.index + token.length;
    match = pattern.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) {
    return false;
  }
  const cells = trimmed.replace(/^\|/, '').replace(/\|$/, '').split('|');
  return cells.length > 0 && cells.every((cell) => /^:?-+:?$/.test(cell.trim()));
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

/**
 * Dependency-free, XSS-safe React Markdown renderer supporting headings, paragraphs, ordered and
 * unordered lists, block quotes, horizontal rules, tables, and fenced code blocks.
 */
export const ChatMarkdownRenderer: React.FC<ChatMarkdownRendererProps> = ({ content }) => {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i += 1;
      }
      blocks.push(
        <pre key={`code-${i}`} className="ai-chat-code-block" data-lang={lang || undefined}>
          <code>{codeLines.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="ai-chat-divider" />);
      i += 1;
      continue;
    }

    // Headings (#..######)
    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const headingClass = level <= 2 ? 'ai-chat-md-h2' : 'ai-chat-md-h3';
      blocks.push(
        <div
          key={`h-${i}`}
          className={headingClass}
          role="heading"
          aria-level={Math.min(level + 2, 6)}
        >
          {renderInline(text, `h-${i}`)}
        </div>,
      );
      i += 1;
      continue;
    }

    // Markdown table
    if (trimmed.startsWith('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
      const headers = parseTableRow(trimmed);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        bodyRows.push(parseTableRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="ai-chat-table-wrap">
          <table className="rj-table ai-chat-table">
            <thead>
              <tr>
                {headers.map((head, colIdx) => (
                  <th key={`th-${colIdx}`}>{renderInline(head, `th-${i}-${colIdx}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, rowIdx) => (
                <tr key={`tr-${rowIdx}`}>
                  {headers.map((_, colIdx) => (
                    <td key={`td-${rowIdx}-${colIdx}`}>
                      {renderInline(row[colIdx] ?? '', `td-${i}-${rowIdx}-${colIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const listItems: string[] = [];
      const startLine = i;
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${startLine}`} className="ai-chat-list">
          {listItems.map((item, idx) => (
            <li key={`li-${startLine}-${idx}`}>{renderInline(item, `ul-${startLine}-${idx}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const listItems: string[] = [];
      const startLine = i;
      // Keep the author's numbering when a list resumes after a code block or blank line.
      const firstNumber = Number.parseInt(trimmed, 10);
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${startLine}`} className="ai-chat-list" start={firstNumber}>
          {listItems.map((item, idx) => (
            <li key={`oli-${startLine}-${idx}`}>{renderInline(item, `ol-${startLine}-${idx}`)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      const startLine = i;
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote key={`bq-${startLine}`} className="ai-chat-quote">
          {renderInline(quoteLines.join(' '), `bq-${startLine}`)}
        </blockquote>,
      );
      continue;
    }

    // Paragraph (consume until blank line or structural marker)
    const paraLines: string[] = [];
    const startLine = i;
    while (i < lines.length) {
      const current = lines[i].trim();
      if (
        !current ||
        current.startsWith('```') ||
        // Only real headings end a paragraph: a bare "#1" or "#tag" line must be consumed here,
        // otherwise no branch advances `i` and the render loops forever.
        /^#{1,6}\s+.+$/.test(current) ||
        current.startsWith('>') ||
        /^[-*]\s+/.test(current) ||
        /^\d+\.\s+/.test(current) ||
        /^(-{3,}|\*{3,})$/.test(current) ||
        (current.startsWith('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(current);
      i += 1;
    }
    blocks.push(
      <p key={`p-${startLine}`} className="ai-chat-paragraph">
        {renderInline(paraLines.join(' '), `p-${startLine}`)}
      </p>,
    );
  }

  return <div className="ai-chat-markdown">{blocks}</div>;
};
