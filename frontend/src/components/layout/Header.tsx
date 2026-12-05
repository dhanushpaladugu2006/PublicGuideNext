import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  Globe,
  Languages,
  Menu,
  Wifi,
  WifiOff,
  Search,
  HelpCircle,
  ArrowUpRight,
  MessageSquare,
  X,
} from 'lucide-react';
import {
  AppSection,
  Language,
  LegalResourceItem,
  SchemeItem,
  SystemHealthResponse,
} from '../../types';

interface HeaderProps {
  onSelectHome: () => void;
  language: Language;
  onSelectLanguage: (lang: Language) => void;
  health: SystemHealthResponse | null;
  backendReachable: boolean;
  onOpenStatusModal: () => void;
  onOpenPrivacyModal: () => void;
  onOpenMobileMenu: () => void;
  schemes: SchemeItem[];
  legalResources: LegalResourceItem[];
  onQuickNavigate: (section: AppSection, query?: string, legalCategory?: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  onSelectHome,
  language,
  onSelectLanguage,
  health,
  backendReachable,
  onOpenStatusModal,
  onOpenPrivacyModal,
  onOpenMobileMenu,
  schemes,
  legalResources,
  onQuickNavigate,
}) => {
  const isTelugu = language === 'te';
  const [searchText, setSearchText] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isGeminiOnline = Boolean(
    health?.ai_provider?.is_available && health?.ai_provider?.is_configured
  );
  const isBackupReady = Boolean(
    health?.backup_ai_provider?.is_available && health?.backup_ai_provider?.is_configured
  );

  let statusLabel = isTelugu ? 'తనిఖీ చేస్తోంది...' : 'Checking...';
  let dotClass = 'degraded';
  let pillBg = 'var(--bg-card)';
  let pillBorder = 'var(--border-subtle)';
  let pillColor = 'var(--text-primary)';

  if (!backendReachable && !health) {
    statusLabel = isTelugu ? 'సర్వర్ ఆఫ్‌లైన్' : 'Service Offline';
    dotClass = 'unhealthy';
    pillBg = 'var(--error-subtle)';
    pillBorder = 'var(--error-border)';
    pillColor = 'var(--error)';
  } else if (health) {
    if (isGeminiOnline) {
      statusLabel = isTelugu ? 'AI ఆన్‌లైన్' : 'AI Online';
      dotClass = 'healthy';
      pillBg = 'var(--success-subtle)';
      pillBorder = 'var(--success-border)';
      pillColor = 'var(--success)';
    } else if (isBackupReady) {
      statusLabel = isTelugu ? 'AI సిద్ధం' : 'AI Ready';
      dotClass = 'healthy';
      pillBg = 'var(--accent-subtle)';
      pillBorder = 'var(--accent-border)';
      pillColor = 'var(--accent-primary)';
    } else {
      statusLabel = isTelugu ? 'ఆఫ్‌లైన్ నాలెడ్జ్' : 'Offline Knowledge';
      dotClass = 'degraded';
      pillBg = 'var(--warning-subtle)';
      pillBorder = 'var(--warning-border)';
      pillColor = 'var(--warning)';
    }
  }

  const matchedItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return [];
    interface SearchMatchItem {
      id: string;
      title: string;
      tag: string;
      section: AppSection;
      legalCategory?: string;
    }
    const schemeMatches: SearchMatchItem[] = schemes
      .filter((s) =>
        `${s.title} ${s.title_te || ''} ${s.category} ${s.short_description}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 3)
      .map((s) => ({
        id: s.id,
        title: isTelugu && s.title_te ? s.title_te : s.title,
        tag: isTelugu ? 'పథకం' : 'Scheme',
        section: 'schemes',
      }));

    const legalMatches: SearchMatchItem[] = legalResources
      .filter((r) =>
        `${r.title} ${r.title_te || ''} ${r.category} ${r.applicable_act}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 3)
      .map((r) => ({
        id: r.id,
        title: isTelugu && r.title_te ? r.title_te : r.title,
        tag: isTelugu ? 'చట్టం' : 'Legal Guide',
        section: 'legal',
        legalCategory: r.category,
      }));

    return [...schemeMatches, ...legalMatches];
  }, [isTelugu, legalResources, schemes, searchText]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) return;
    setDropdownOpen(false);
    setSearchText('');
    onQuickNavigate('assistant', q);
  };

  return (
    <header className="pg-topbar">
      {/* Left: Mobile Menu + Brand */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
        <button
          type="button"
          className="pg-mobile-menu-btn"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu size={18} />
        </button>

        <div
          className="pg-brand"
          onClick={onSelectHome}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onSelectHome();
          }}
        >
          <div className="pg-brand-mark" aria-hidden="true">
            PG
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="pg-brand-title">PublicGuide</span>
              <span className="pg-badge blue" style={{ fontSize: '10.5px', padding: '1px 7px' }}>
                AI
              </span>
            </div>
            <p className="pg-brand-sub">
              {isTelugu ? 'పౌర హక్కులు · సంక్షేమ పథకాలు' : 'Citizen Rights & Welfare'}
            </p>
          </div>
        </div>
      </div>

      {/* Center: Global Search */}
      <div className="pg-global-search-wrap" ref={searchWrapRef}>
        <form onSubmit={handleSearchSubmit} className="pg-global-search-box">
          <Search size={15} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
          <input
            type="text"
            className="pg-global-search-input"
            value={searchText}
            onFocus={() => setDropdownOpen(true)}
            onChange={(e) => {
              setSearchText(e.target.value);
              setDropdownOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setDropdownOpen(false);
              }
            }}
            aria-label={isTelugu ? 'పథకాలు, చట్టాలు లేదా AI ప్రశ్న శోధించండి' : 'Search schemes, legal rights, or ask AI'}
            placeholder={
              isTelugu
                ? 'పథకాలు, చట్టాలు వెతకండి లేదా AI ని అడగండి...'
                : 'Search schemes, legal rights, or ask AI...'
            }
          />
          {searchText && (
            <button
              type="button"
              onClick={() => {
                setSearchText('');
                setDropdownOpen(false);
              }}
              aria-label="Clear search"
              style={{ color: 'var(--text-tertiary)', display: 'inline-flex', padding: '2px' }}
            >
              <X size={13} />
            </button>
          )}
        </form>

        {dropdownOpen && searchText.trim().length > 0 && (
          <div className="pg-search-dropdown" role="listbox">
            <button
              type="button"
              className="pg-search-option"
              onClick={() => {
                const q = searchText.trim();
                setDropdownOpen(false);
                setSearchText('');
                onQuickNavigate('assistant', q);
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, color: 'var(--accent-primary)' }}>
                <MessageSquare size={14} />
                <span>
                  {isTelugu ? `AI ని అడగండి: "${searchText.trim()}"` : `Ask AI Assistant: "${searchText.trim()}"`}
                </span>
              </span>
              <ArrowUpRight size={13} color="var(--accent-primary)" />
            </button>

            {matchedItems.map((item) => (
              <button
                key={`${item.section}-${item.id}`}
                type="button"
                className="pg-search-option"
                onClick={() => {
                  setDropdownOpen(false);
                  setSearchText('');
                  onQuickNavigate(
                    item.section,
                    undefined,
                    item.legalCategory
                  );
                }}
              >
                <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{item.title}</span>
                <span className={`pg-badge ${item.section === 'schemes' ? 'green' : 'amber'}`} style={{ fontSize: '10.5px' }}>
                  {item.tag}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right: Service Status + Language Selector + Privacy/Help */}
      <div className="pg-topbar-controls">
        <button
          type="button"
          className="pg-status-pill"
          onClick={onOpenStatusModal}
          style={{
            backgroundColor: pillBg,
            borderColor: pillBorder,
            color: pillColor,
          }}
          title={isTelugu ? 'సిస్టమ్ & AI స్థితి చూడండి' : 'View AI & Service Health'}
        >
          {isGeminiOnline ? (
            <Wifi size={13} color="var(--success)" />
          ) : (
            <WifiOff size={13} color={backendReachable ? 'var(--warning)' : 'var(--error)'} />
          )}
          <span className={`pg-status-dot ${dotClass}`} />
          <span>{statusLabel}</span>
        </button>

        <div className="pg-segmented" role="group" aria-label="Language selector">
          <button
            type="button"
            onClick={() => onSelectLanguage('en')}
            className={`pg-segmented-btn ${language === 'en' ? 'active' : ''}`}
          >
            <Globe size={12} />
            <span>EN</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectLanguage('te')}
            className={`pg-segmented-btn ${language === 'te' ? 'active' : ''}`}
          >
            <Languages size={12} />
            <span>తెలుగు</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenPrivacyModal}
          aria-label={isTelugu ? 'గోప్యత & సహాయం' : 'Privacy and Help'}
          title={isTelugu ? 'గోప్యత, చట్టపరమైన నోటీసు & సహాయం' : 'Privacy, Legal Notice & Help'}
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            border: '1px solid var(--border-subtle)',
            backgroundColor: '#ffffff',
            color: 'var(--text-secondary)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: 'var(--shadow-xs)',
          }}
        >
          <HelpCircle size={16} />
        </button>
      </div>
    </header>
  );
};
