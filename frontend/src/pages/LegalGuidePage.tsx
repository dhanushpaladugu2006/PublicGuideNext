import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  BookOpen,
  PhoneCall,
  ListOrdered,
  ShieldCheck,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import { api } from '../lib/api';
import { Language, LegalResourceItem } from '../types';

interface LegalGuidePageProps {
  language: Language;
  initialCategory?: string;
  onAskAI?: (question: string) => void;
  onRecordActivity?: (lang: Language) => void;
}

export const LegalGuidePage: React.FC<LegalGuidePageProps> = ({
  language,
  initialCategory,
  onAskAI,
  onRecordActivity,
}) => {
  const isTelugu = language === 'te';

  const [resources, setResources] = useState<LegalResourceItem[]>([]);
  const [categories, setCategories] = useState<string[]>(['All']);
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory || 'All');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadLegal = useCallback(
    async (cat: string, search: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await api.searchLegal(
          search.trim() || undefined,
          cat === 'All' ? undefined : cat,
          language
        );
        setResources(res.resources);
        setCategories(res.categories);
        if (res.resources.length > 0) {
          setExpandedId((prev) =>
            prev && res.resources.some((r) => r.id === prev) ? prev : res.resources[0].id
          );
        } else {
          setExpandedId(null);
        }
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isTelugu
              ? 'చట్టపరమైన సమాచారం లోడ్ చేయలేకపోయాము.'
              : 'Failed to load legal guides.'
        );
      } finally {
        setLoading(false);
      }
    },
    [isTelugu, language]
  );

  useEffect(() => {
    const nextCat = initialCategory || 'All';
    let active = true;
    const init = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await api.searchLegal(
          undefined,
          nextCat === 'All' ? undefined : nextCat,
          language
        );
        if (active) {
          setSelectedCategory(nextCat);
          setResources(res.resources);
          setCategories(res.categories);
          setExpandedId(res.resources.length > 0 ? res.resources[0].id : null);
        }
      } catch (err: unknown) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load legal guides.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [initialCategory, language]);

  const handleCategoryClick = (cat: string) => {
    setSelectedCategory(cat);
    onRecordActivity?.(language);
    void loadLegal(cat, searchTerm);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRecordActivity?.(language);
    void loadLegal(selectedCategory, searchTerm);
  };

  const toggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Search & Categories Filter Card */}
      <div className="pg-panel" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <form onSubmit={handleSearchSubmit}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-pill)',
              padding: '4px 6px 4px 14px',
              gap: '8px',
            }}
          >
            <Search size={16} color="var(--warning)" style={{ flexShrink: 0 }} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label={isTelugu ? 'చట్టం లేదా హక్కును శోధించండి' : 'Search legal guides'}
              placeholder={
                isTelugu
                  ? 'చట్టం, హక్కు లేదా సమస్యను శోధించండి (ఉదా. RTI, పోలీస్, వినియోగదారు)...'
                  : 'Search right, procedure, or act (e.g. RTI, FIR, Consumer, Senior)...'
              }
              style={{
                flex: 1,
                minWidth: 0,
                width: '100%',
                border: 'none',
                outline: 'none',
                backgroundColor: 'transparent',
                color: 'var(--text-primary)',
                fontSize: '13.5px',
              }}
            />
            <button type="submit" className="pg-btn-primary" style={{ padding: '7px 16px', fontSize: '12.5px' }}>
              {isTelugu ? 'శోధించండి' : 'Search'}
            </button>
          </div>
        </form>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryClick(cat)}
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  padding: '5px 13px',
                  borderRadius: 'var(--radius-pill)',
                  border: `1px solid ${isSelected ? 'var(--warning)' : 'var(--border-subtle)'}`,
                  backgroundColor: isSelected ? 'var(--warning)' : 'var(--warning-subtle)',
                  color: isSelected ? '#ffffff' : 'var(--warning)',
                  transition: 'all 0.15s ease',
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          style={{
            padding: '12px 16px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--error-subtle)',
            border: '1px solid var(--error-border)',
            color: 'var(--error)',
            fontSize: '13px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <AlertCircle size={15} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Accordion Guides */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="pg-panel" style={{ padding: '20px' }}>
              <div className="pg-skeleton" style={{ height: '20px', width: '48%', marginBottom: '10px' }} />
              <div className="pg-skeleton" style={{ height: '42px', width: '100%' }} />
            </div>
          ))}
        </div>
      ) : resources.length === 0 ? (
        <div className="pg-panel" style={{ padding: '40px', textAlign: 'center' }}>
          <BookOpen size={28} color="var(--warning)" style={{ margin: '0 auto 10px' }} />
          <h3 style={{ fontSize: '15.5px', fontWeight: 700 }}>
            {isTelugu ? 'సమాచారం లభించలేదు' : 'No Legal Guides Found'}
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {isTelugu ? 'దయచేసి వేరే కీవర్డ్‌తో ప్రయత్నించండి.' : 'Try a different keyword or select "All" categories.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {resources.map((item) => {
            const isExpanded = expandedId === item.id;
            const title = isTelugu && item.title_te ? item.title_te : item.title;
            const summary = isTelugu && item.summary_te ? item.summary_te : item.summary;
            const rights =
              isTelugu && item.citizen_rights_te.length > 0 ? item.citizen_rights_te : item.citizen_rights;
            const steps =
              isTelugu && item.step_by_step_procedure_te.length > 0
                ? item.step_by_step_procedure_te
                : item.step_by_step_procedure;

            return (
              <div key={item.id} className="pg-panel pg-panel-interactive" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div
                  onClick={() => toggleExpand(item.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') toggleExpand(item.id);
                  }}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', cursor: 'pointer', gap: '12px', flexWrap: 'wrap' }}
                >
                  <div style={{ flex: '1 1 210px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <h3 style={{ fontSize: '16.5px', fontWeight: 700 }}>{title}</h3>
                      <span className="pg-badge amber">{item.category}</span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      <strong style={{ color: 'var(--text-primary)' }}>Act / Section:</strong> {item.applicable_act}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    <a
                      href={item.source_url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="pg-btn-secondary"
                      style={{ padding: '5px 11px', fontSize: '11.5px', borderColor: 'var(--accent-border)', color: 'var(--accent-primary)' }}
                    >
                      <span>India Code</span>
                      <ExternalLink size={11} />
                    </a>
                    <span style={{ color: 'var(--text-secondary)', display: 'inline-flex', padding: '4px' }}>
                      {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </span>
                  </div>
                </div>

                <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>{summary}</p>

                {isExpanded && (
                  <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '14px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
                    <div style={{ backgroundColor: 'var(--success-subtle)', border: '1px solid var(--success-border)', borderRadius: 'var(--radius-md)', padding: '12px 15px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '13px', color: 'var(--success)', marginBottom: '7px' }}>
                        <ShieldCheck size={15} />
                        <span>{isTelugu ? 'పౌరుల చట్టపరమైన హక్కులు:' : 'Key Statutory Citizen Entitlements:'}</span>
                      </div>
                      <ul style={{ paddingLeft: '20px', fontSize: '13px', color: 'var(--text-primary)', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {rights.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>

                    <div style={{ backgroundColor: 'var(--accent-subtle)', border: '1px solid var(--accent-border)', borderRadius: 'var(--radius-md)', padding: '12px 15px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '13px', color: 'var(--accent-primary)', marginBottom: '7px' }}>
                        <ListOrdered size={15} />
                        <span>{isTelugu ? 'హక్కును వినియోగించుకునే దశలవారీ విధానం:' : 'Actionable Step-by-Step Procedure:'}</span>
                      </div>
                      <ol style={{ paddingLeft: '20px', fontSize: '13px', color: 'var(--text-primary)', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: '5px' }}>
                        {steps.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ol>
                    </div>

                    {item.helplines_and_remedies.length > 0 && (
                      <div style={{ backgroundColor: 'var(--teal-subtle)', border: '1px solid var(--teal-border)', borderRadius: 'var(--radius-md)', padding: '12px 15px', fontSize: '12.5px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: 'var(--teal)', marginBottom: '5px' }}>
                          <PhoneCall size={13} />
                          <span>{isTelugu ? 'అధికారిక హెల్ప్‌లైన్లు & పోర్టల్స్:' : 'Official Helplines & Portals:'}</span>
                        </div>
                        <ul style={{ paddingLeft: '18px', color: 'var(--text-primary)', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          {item.helplines_and_remedies.map((h, i) => (
                            <li key={i}>{h}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {onAskAI && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          onClick={() =>
                            onAskAI(
                              isTelugu
                                ? `${item.title_te || item.title} కింద నా హక్కులు మరియు దరఖాస్తు విధానం వివరించండి`
                                : `Explain my rights and step-by-step procedure under ${item.title}`
                            )
                          }
                          className="pg-btn-secondary"
                          style={{ fontSize: '12px', padding: '6px 13px' }}
                        >
                          <MessageSquare size={12} color="var(--accent-primary)" />
                          <span>{isTelugu ? 'దీనిపై AI ని అడగండి' : 'Ask AI about this right'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
