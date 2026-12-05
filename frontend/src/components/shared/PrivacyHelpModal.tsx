import React from 'react';
import { X, ShieldCheck, Lock, Mic, Scale, Trash2 } from 'lucide-react';
import { Language } from '../../types';

interface PrivacyHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  activityCount: number;
  onClearSessionHistory: () => void;
}

export const PrivacyHelpModal: React.FC<PrivacyHelpModalProps> = ({
  isOpen,
  onClose,
  language,
  activityCount,
  onClearSessionHistory,
}) => {
  if (!isOpen) return null;
  const isTe = language === 'te';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Privacy, Legal Notice and Help"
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
          maxWidth: '580px',
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: 'var(--shadow-lg)',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '10px',
                backgroundColor: 'var(--teal-subtle)',
                color: 'var(--teal)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ShieldCheck size={18} />
            </div>
            <h2 style={{ fontSize: '18px', fontWeight: 700 }}>
              {isTe ? 'గోప్యత, చట్టపరమైన నోటీసు & సహాయం' : 'Privacy, Legal Notice & Help'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy and help dialog"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="pg-surface-muted" style={{ padding: '14px 16px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
          <Lock size={17} color="var(--accent-primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: '3px' }}>
              {isTe ? 'గోప్యత రక్షణ (Privacy First)' : 'Privacy-First Session Tracking'}
            </strong>
            {isTe
              ? 'మీ వ్యక్తిగత వివరాలు, ప్రశ్నలు లేదా అప్‌లోడ్ చేసిన పత్రాలను బ్రౌజర్‌లో నిల్వ చేయము. డాష్‌బోర్డ్‌లో కనిపించే కార్యాచరణ వర్గం మరియు సమయాన్ని మాత్రమే స్థానికంగా ఉంచుతుంది.'
              : 'PublicGuide does not store your personal data, chat questions, or uploaded document text in browser storage. Recent Activity logs only generic service category names and timestamps locally in this browser.'}
          </div>
        </div>

        <div className="pg-surface-muted" style={{ padding: '14px 16px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
          <Scale size={17} color="var(--warning)" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: '3px' }}>
              {isTe ? 'సమాచార పరిమితులు & అధికారిక మూలాలు' : 'AI Limitations & Official Verification'}
            </strong>
            {isTe
              ? 'AI సమాధానాలు పౌర అవగాహన కోసం మాత్రమే. న్యాయ సలహా లేదా అధికారిక ఆమోదాల కోసం India Code మరియు సంబంధిత ప్రభుత్వ పోర్టల్స్‌ను నిర్ధారించుకోండి.'
              : 'AI-generated responses provide informational guidance only and do not constitute formal legal advice. Always confirm final eligibility, fees, and deadlines on linked official government portals.'}
          </div>
        </div>

        <div className="pg-surface-muted" style={{ padding: '14px 16px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
          <Mic size={17} color="var(--teal)" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: '3px' }}>
              {isTe ? 'వాయిస్-టు-టెక్స్ట్ & కీబోర్డ్ సహాయం' : 'Voice Input & Accessibility Tips'}
            </strong>
            {isTe
              ? 'AI సహాయకుడిలో మైక్ బటన్ నొక్కి ఇంగ్లీష్ లేదా తెలుగులో మాట్లాడండి. పంపే ముందు టెక్స్ట్‌ను ఎడిట్ చేయవచ్చు. Chrome లేదా Edge బ్రౌజర్‌లు అత్యుత్తమ వాయిస్ మద్దతు అందిస్తాయి.'
              : 'Click the microphone icon inside the AI Assistant input bar to speak in English or Telugu, then review or edit your transcript before pressing Send. Google Chrome and Microsoft Edge provide the best browser speech-recognition support.'}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
          <button
            type="button"
            className="pg-btn-secondary"
            disabled={activityCount === 0}
            onClick={onClearSessionHistory}
            style={{ fontSize: '12.5px', color: activityCount > 0 ? 'var(--error)' : undefined, borderColor: activityCount > 0 ? 'var(--error-border)' : undefined }}
          >
            <Trash2 size={13} />
            <span>
              {isTe
                ? `సెషన్ చరిత్రను క్లియర్ చేయండి (${activityCount})`
                : `Clear My Session History (${activityCount})`}
            </span>
          </button>

          <button type="button" className="pg-btn-primary" onClick={onClose}>
            {isTe ? 'సరే' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
