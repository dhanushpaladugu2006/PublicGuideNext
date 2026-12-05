import React from 'react';
import { ExternalLink, CheckCircle2 } from 'lucide-react';
import { SourceReference } from '../../types';

interface SourceCardProps {
  source: SourceReference;
}

export const SourceCard: React.FC<SourceCardProps> = ({ source }) => {
  return (
    <div className="pg-source-card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <span
          title={source.title}
          style={{
            fontWeight: 700,
            fontSize: '12.5px',
            color: 'var(--text-primary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {source.title}
        </span>
        <span className="pg-badge green" style={{ fontSize: '10.5px', padding: '2px 8px', flexShrink: 0 }}>
          <CheckCircle2 size={10} /> Verified
        </span>
      </div>

      <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
        {source.source_name} · {source.category}
      </div>

      {source.relevance_snippet && (
        <div
          style={{
            fontSize: '11.5px',
            color: 'var(--text-secondary)',
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-subtle)',
            padding: '7px 9px',
            borderRadius: '6px',
            lineHeight: 1.45,
          }}
        >
          &ldquo;{source.relevance_snippet}&rdquo;
        </div>
      )}

      <div>
        <a
          href={source.source_url}
          target="_blank"
          rel="noreferrer"
          style={{
            fontSize: '12px',
            fontWeight: 600,
            color: 'var(--accent-primary)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <span>Visit Official Portal</span>
          <ExternalLink size={11} />
        </a>
      </div>
    </div>
  );
};
