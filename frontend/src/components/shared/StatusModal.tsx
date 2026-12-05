import React from 'react';
import { X, CheckCircle2, AlertTriangle, Cpu, Database } from 'lucide-react';
import { SystemHealthResponse } from '../../types';

interface StatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  health: SystemHealthResponse | null;
  lastCheckedAt: string | null;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  isOpen,
  onClose,
  health,
  lastCheckedAt,
}) => {
  if (!isOpen) return null;

  const ai = health?.ai_provider;
  const kb = health?.local_knowledge_base;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Service Health and AI Status"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.42)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 105,
        padding: '20px',
      }}
      onClick={onClose}
    >
      <div
        className="pg-panel fade-in"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '540px',
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: 'var(--shadow-lg)',
          padding: '24px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '10px',
                backgroundColor: 'var(--accent-subtle)',
                color: 'var(--accent-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Cpu size={17} />
            </div>
            <div>
              <h2 style={{ fontSize: '17px', fontWeight: 700 }}>Service Health & AI Status</h2>
              {lastCheckedAt && (
                <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                  Last health check: {lastCheckedAt}
                </div>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            type="button"
            aria-label="Close diagnostics modal"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {health ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13.5px' }}>
            <div
              style={{
                padding: '14px',
                borderRadius: 'var(--radius-md)',
                backgroundColor: health.status === 'healthy' ? 'var(--success-subtle)' : 'var(--warning-subtle)',
                border: `1px solid ${health.status === 'healthy' ? 'var(--success-border)' : 'var(--warning-border)'}`,
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              {health.status === 'healthy' ? (
                <CheckCircle2 color="var(--success)" size={20} />
              ) : (
                <AlertTriangle color="var(--warning)" size={20} />
              )}
              <div>
                <div style={{ fontWeight: 700, textTransform: 'capitalize' }}>
                  Service Status: {health.status}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {health.status === 'healthy'
                    ? 'Cloud AI service is connected. Built-in offline knowledge fallback is ready.'
                    : 'Serving requests reliably via verified offline knowledge retrieval.'}
                </div>
              </div>
            </div>

            <div className="pg-surface-muted" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700, fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Primary AI Service
                </span>
                <span className={`pg-badge ${ai?.is_available ? 'green' : 'amber'}`}>
                  {ai?.is_available ? 'Online' : 'Fallback Active'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Provider:</span>
                <span style={{ fontWeight: 600 }}>{ai?.provider_name}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Model:</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--accent-primary)' }}>{ai?.model_name}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Protection Circuit:</span>
                <span style={{ fontWeight: 600, color: ai?.circuit_breaker_open ? 'var(--warning)' : 'var(--success)' }}>
                  {ai?.circuit_breaker_open ? `Cooldown (${ai?.cooldown_remaining_seconds}s)` : 'Normal'}
                </span>
              </div>
            </div>

            <div className="pg-surface-muted" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700, fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Secondary Backup AI
                </span>
                <span className={`pg-badge ${health.backup_ai_provider?.is_available ? 'teal' : 'gray'}`}>
                  {health.backup_ai_provider?.is_available ? 'Ready' : 'Standby'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Service:</span>
                <span style={{ fontWeight: 600 }}>{health.backup_ai_provider?.provider_name || 'Backup Provider'}</span>
              </div>
            </div>

            <div className="pg-surface-muted" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                <Database size={14} color="var(--teal)" /> Verified Knowledge Catalog
              </div>
              <div className="pg-grid-3" style={{ textAlign: 'center' }}>
                <div style={{ padding: '10px', backgroundColor: '#ffffff', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                  <div className="tabular-nums" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--success)' }}>{kb?.schemes_count ?? 0}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Schemes</div>
                </div>
                <div style={{ padding: '10px', backgroundColor: '#ffffff', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                  <div className="tabular-nums" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--warning)' }}>{kb?.legal_resources_count ?? 0}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Legal Guides</div>
                </div>
                <div style={{ padding: '10px', backgroundColor: '#ffffff', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                  <div className="tabular-nums" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--accent-primary)' }}>{kb?.searchable_documents_count ?? 0}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Indexed Docs</div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>
            Unable to reach backend health endpoint. Please ensure the backend server is running.
          </div>
        )}

        <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="pg-btn-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
