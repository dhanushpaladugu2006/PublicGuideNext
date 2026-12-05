import React from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { Language } from '../../types';

interface FooterProps {
  language: Language;
  onOpenPrivacyModal: () => void;
}

export const Footer: React.FC<FooterProps> = ({ language, onOpenPrivacyModal }) => {
  const isTelugu = language === 'te';

  return (
    <footer
      style={{
        borderTop: '1px solid var(--border-subtle)',
        backgroundColor: 'rgba(255, 255, 255, 0.85)',
        padding: '18px 22px',
        marginTop: 'auto',
        fontSize: '12.5px',
        color: 'var(--text-secondary)',
      }}
    >
      <div
        style={{
          maxWidth: '1480px',
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldCheck size={16} color="var(--accent-primary)" />
            <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>PublicGuide</span>
            <span>·</span>
            <span>{isTelugu ? 'పౌర సేవల సమాచార వేదిక' : 'Bilingual Citizen Rights & Welfare Platform'}</span>
          </div>

          <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', alignItems: 'center' }}>
            <a href="https://www.indiacode.nic.in/" target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--text-secondary)' }}>
              India Code <ExternalLink size={11} />
            </a>
            <a href="https://services.india.gov.in/" target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--text-secondary)' }}>
              National Services Portal <ExternalLink size={11} />
            </a>
            <a href="https://pmkisan.gov.in/" target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--text-secondary)' }}>
              PM-KISAN <ExternalLink size={11} />
            </a>
            <a href="https://nha.gov.in/PM-JAY" target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--text-secondary)' }}>
              PM-JAY <ExternalLink size={11} />
            </a>
            <button
              type="button"
              onClick={onOpenPrivacyModal}
              style={{ fontSize: '12px', fontWeight: 600, color: 'var(--accent-primary)' }}
            >
              {isTelugu ? 'గోప్యత & నిబంధనలు' : 'Privacy & Legal Notice'}
            </button>
          </div>
        </div>

        <div
          style={{
            borderTop: '1px solid var(--border-subtle)',
            paddingTop: '10px',
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            fontSize: '11.5px',
          }}
        >
          <div>
            {isTelugu
              ? 'గమనిక: ఈ వేదిక పౌరులకు సమాచార అవగాహన కోసం మాత్రమే. ఇది అధికారిక ప్రభుత్వ అనుమతి లేదా న్యాయ సలహా కాదు.'
              : 'Disclaimer: Informational guidance only. Does not constitute certified legal counsel or official government sanction.'}
          </div>
          <div>{isTelugu ? 'ఇంగ్లీష్ & తెలుగు పౌర సహాయ సేవ' : 'English & Telugu Citizen Guidance'}</div>
        </div>
      </div>
    </footer>
  );
};
