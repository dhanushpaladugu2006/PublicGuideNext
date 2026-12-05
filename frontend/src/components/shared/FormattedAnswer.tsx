import React from 'react';
import { ExternalLink } from 'lucide-react';

interface FormattedAnswerProps {
  content: string;
}

function renderInline(text: string): React.ReactNode[] {
  // Parse [label](https://...) links and **bold** safely without dangerouslySetInnerHTML
  const tokenRegex = /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*\*[^*]+\*\*)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
    if (linkMatch) {
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            color: 'var(--accent-primary)',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
            textDecoration: 'underline',
            textUnderlineOffset: '2px',
          }}
        >
          <span>{linkMatch[1]}</span>
          <ExternalLink size={11} />
        </a>
      );
    }

    const boldMatch = /^\*\*([^*]+)\*\*$/.exec(part);
    if (boldMatch) {
      return (
        <strong key={idx} style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
          {boldMatch[1]}
        </strong>
      );
    }

    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const FormattedAnswer: React.FC<FormattedAnswerProps> = ({ content }) => {
  const lines = content.split(/\r?\n/);
  const elements: React.ReactNode[] = [];
  let listBuffer: Array<{ ordered: boolean; text: string; num?: string }> = [];

  const flushList = (keyPrefix: string) => {
    if (listBuffer.length === 0) return;
    const isOrdered = listBuffer[0].ordered;
    elements.push(
      <div
        key={keyPrefix}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '5px',
          paddingLeft: '4px',
        }}
      >
        {listBuffer.map((item, idx) => (
          <div
            key={`${keyPrefix}-${idx}`}
            style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', lineHeight: 1.55 }}
          >
            {isOrdered ? (
              <span
                style={{
                  minWidth: '20px',
                  height: '20px',
                  borderRadius: '50%',
                  backgroundColor: 'var(--accent-subtle)',
                  color: 'var(--accent-primary)',
                  fontSize: '11px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginTop: '2px',
                  flexShrink: 0,
                }}
              >
                {item.num || idx + 1}
              </span>
            ) : (
              <span
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  backgroundColor: 'var(--teal)',
                  marginTop: '8px',
                  flexShrink: 0,
                }}
              />
            )}
            <div style={{ flex: 1 }}>{renderInline(item.text)}</div>
          </div>
        ))}
      </div>
    );
    listBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`list-${idx}`);
      return;
    }

    if (line.startsWith('### ')) {
      flushList(`list-${idx}`);
      elements.push(
        <h4
          key={`h4-${idx}`}
          style={{
            fontSize: '13.5px',
            fontWeight: 700,
            color: 'var(--text-primary)',
            marginTop: elements.length > 0 ? '6px' : '0',
            paddingBottom: '4px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          {renderInline(line.slice(4))}
        </h4>
      );
      return;
    }

    if (line.startsWith('## ')) {
      flushList(`list-${idx}`);
      elements.push(
        <h3
          key={`h3-${idx}`}
          style={{
            fontSize: '15.5px',
            fontWeight: 800,
            color: 'var(--text-primary)',
            marginTop: elements.length > 0 ? '4px' : '0',
          }}
        >
          {renderInline(line.slice(3))}
        </h3>
      );
      return;
    }

    const bulletMatch = /^[-*•]\s+(.+)$/.exec(line);
    if (bulletMatch) {
      listBuffer.push({ ordered: false, text: bulletMatch[1] });
      return;
    }

    const numMatch = /^(\d+)\.\s+(.+)$/.exec(line);
    if (numMatch) {
      listBuffer.push({ ordered: true, num: numMatch[1], text: numMatch[2] });
      return;
    }

    flushList(`list-${idx}`);
    elements.push(
      <p key={`p-${idx}`} style={{ lineHeight: 1.6, color: 'var(--text-primary)' }}>
        {renderInline(line)}
      </p>
    );
  });

  flushList('list-end');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '14px' }}>
      {elements}
    </div>
  );
};
