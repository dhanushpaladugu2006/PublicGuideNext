import React from 'react';
import {
  BarChart3,
  MessageSquare,
  LayoutGrid,
  Scale,
  FileText,
  Languages,
  Mic,
  ShieldCheck,
  Activity,
  X,
} from 'lucide-react';
import { AppSection, Language } from '../../types';

interface SidebarProps {
  activeSection: AppSection;
  onSelect: (section: AppSection) => void;
  language: Language;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenStatusModal: () => void;
  onOpenPrivacyModal: () => void;
}

interface NavGroup {
  groupLabel: string;
  groupLabelTe: string;
  items: Array<{
    id: AppSection;
    icon: React.FC<{ size?: number }>;
    title: string;
    titleTe: string;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    groupLabel: 'Overview',
    groupLabelTe: 'అవలోకనం',
    items: [
      {
        id: 'dashboard',
        icon: BarChart3,
        title: 'Dashboard',
        titleTe: 'డాష్‌బోర్డ్',
      },
    ],
  },
  {
    groupLabel: 'Citizen Services',
    groupLabelTe: 'పౌర సేవలు',
    items: [
      {
        id: 'assistant',
        icon: MessageSquare,
        title: 'AI Assistant',
        titleTe: 'AI సహాయకుడు',
      },
      {
        id: 'schemes',
        icon: LayoutGrid,
        title: 'Scheme Finder',
        titleTe: 'పథకాల అన్వేషణ',
      },
      {
        id: 'legal',
        icon: Scale,
        title: 'Legal Guides',
        titleTe: 'చట్టపరమైన గైడ్లు',
      },
      {
        id: 'documents',
        icon: FileText,
        title: 'Document Desk',
        titleTe: 'పత్రాల డెస్క్',
      },
      {
        id: 'translate',
        icon: Languages,
        title: 'Translation',
        titleTe: 'అనువాదం',
      },
    ],
  },
  {
    groupLabel: 'Voice & Accessibility',
    groupLabelTe: 'వాయిస్ & సౌలభ్యం',
    items: [
      {
        id: 'voice',
        icon: Mic,
        title: 'Voice Mode',
        titleTe: 'వాయిస్ మోడ్',
      },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelect,
  language,
  isMobileOpen,
  onCloseMobile,
  onOpenStatusModal,
  onOpenPrivacyModal,
}) => {
  const isTe = language === 'te';

  const handleNavClick = (id: AppSection) => {
    onSelect(id);
    onCloseMobile();
  };

  return (
    <>
      <div
        className={`pg-sidebar-backdrop ${isMobileOpen ? 'open' : ''}`}
        onClick={onCloseMobile}
      />

      <aside
        className={`pg-panel pg-sidebar-desktop ${isMobileOpen ? 'open' : ''}`}
        style={{
          padding: '14px',
          display: isMobileOpen ? 'flex' : undefined,
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        {isMobileOpen && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 4px 6px', borderBottom: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div className="pg-brand-mark" style={{ width: '30px', height: '30px', fontSize: '11px' }}>
                PG
              </div>
              <span style={{ fontWeight: 700, fontSize: '14px' }}>PublicGuide AI</span>
            </div>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={16} />
            </button>
          </div>
        )}

        <nav aria-label="Main navigation" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {NAV_GROUPS.map((group) => (
            <div key={group.groupLabel} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
              <div className="pg-sidebar-group-label">
                {isTe ? group.groupLabelTe : group.groupLabel}
              </div>
              {group.items.map((item) => {
                const active = activeSection === item.id;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`pg-nav-item ${active ? 'active' : ''}`}
                    onClick={() => handleNavClick(item.id)}
                    aria-current={active ? 'page' : undefined}
                  >
                    <span className="pg-nav-icon">
                      <Icon size={15} />
                    </span>
                    <span className="pg-nav-title">
                      {isTe ? item.titleTe : item.title}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <hr className="pg-divider" />

        {/* Citizen Trust & Offline Reliability Summary */}
        <div
          style={{
            padding: '12px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--teal-subtle)',
            border: '1px solid var(--teal-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '5px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 700, color: 'var(--teal)' }}>
            <ShieldCheck size={14} />
            <span>{isTe ? 'నమ్మకమైన సమాచారం' : 'Always Available'}</span>
          </div>
          <p style={{ fontSize: '11.5px', lineHeight: 1.45, color: 'var(--text-secondary)' }}>
            {isTe
              ? 'ఇంటర్నెట్/AI లేనప్పుడు కూడా ధృవీకరించబడిన ప్రభుత్వ సమాచారం పనిచేస్తుంది.'
              : 'Backed by verified government sources with built-in offline knowledge support.'}
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <button
            type="button"
            className="pg-btn-secondary"
            style={{ width: '100%', borderRadius: 'var(--radius-md)', fontSize: '12.5px', justifyContent: 'flex-start' }}
            onClick={() => {
              onOpenStatusModal();
              onCloseMobile();
            }}
          >
            <Activity size={14} color="var(--accent-primary)" />
            <span>{isTe ? 'సేవా ఆరోగ్య స్థితి' : 'Service Health'}</span>
          </button>

          <button
            type="button"
            className="pg-btn-secondary"
            style={{ width: '100%', borderRadius: 'var(--radius-md)', fontSize: '12.5px', justifyContent: 'flex-start' }}
            onClick={() => {
              onOpenPrivacyModal();
              onCloseMobile();
            }}
          >
            <ShieldCheck size={14} color="var(--teal)" />
            <span>{isTe ? 'గోప్యత & సహాయం' : 'Privacy & Help'}</span>
          </button>
        </div>
      </aside>
    </>
  );
};
