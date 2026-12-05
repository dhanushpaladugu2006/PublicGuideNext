import React, { useState, useEffect, useCallback } from 'react';
import {
  Sparkles,
  Filter,
  CheckCircle2,
  AlertCircle,
  Clock,
  ExternalLink,
  Search,
  RotateCcw,
  Building2,
  FileCheck,
  MessageSquare,
} from 'lucide-react';
import { api } from '../lib/api';
import { Language, SchemeFilterRequest, SchemeRecommendation } from '../types';

interface SchemesPageProps {
  language: Language;
  onAskAI?: (question: string) => void;
  onRecordActivity?: (lang: Language) => void;
}

const PERSONA_PRESETS = [
  { label: 'Farmer', labelTe: 'రైతు', occupation: 'Farmer', age: 35, gender: 'all', search: '' },
  { label: 'Girl Child', labelTe: 'బాలిక', occupation: 'Girl Child', age: 8, gender: 'female', search: '' },
  { label: 'Senior Citizen', labelTe: 'వృద్ధులు', occupation: 'Senior Citizen', age: 65, gender: 'all', search: '' },
  { label: 'Street Vendor', labelTe: 'వీధి వ్యాపారి', occupation: 'Street Vendor', age: 32, gender: 'all', search: '' },
  { label: 'Small Business', labelTe: 'చిరు వ్యాపారి', occupation: 'Micro Entrepreneur', age: 30, gender: 'all', search: '' },
];

export const SchemesPage: React.FC<SchemesPageProps> = ({
  language,
  onAskAI,
  onRecordActivity,
}) => {
  const isTelugu = language === 'te';

  const [recommendations, setRecommendations] = useState<SchemeRecommendation[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [state, setState] = useState('All India');
  const [age, setAge] = useState<number | ''>('');
  const [gender, setGender] = useState('all');
  const [occupation, setOccupation] = useState('');
  const [income, setIncome] = useState<number | ''>('');
  const [disclaimer, setDisclaimer] = useState('');

  const runEvaluation = useCallback(
    async (payload: SchemeFilterRequest) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await api.recommendSchemes(payload);
        setRecommendations(res.recommendations);
        setDisclaimer(res.disclaimer);
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isTelugu
              ? 'పథకాల సమాచారం లోడ్ చేయలేకపోయాము.'
              : 'Failed to load scheme recommendations.'
        );
      } finally {
        setLoading(false);
      }
    },
    [isTelugu]
  );

  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await api.recommendSchemes({
          state: 'All India',
          language,
        });
        if (active) {
          setRecommendations(res.recommendations);
          setDisclaimer(res.disclaimer);
        }
      } catch (err: unknown) {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Failed to evaluate schemes.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [language]);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRecordActivity?.(language);
    void runEvaluation({
      search_term: searchTerm.trim() || undefined,
      state: state === 'All' ? undefined : state,
      age: typeof age === 'number' ? age : undefined,
      gender: gender === 'all' ? undefined : gender,
      occupation: occupation || undefined,
      annual_income: typeof income === 'number' ? income : undefined,
      language,
    });
  };

  const handleApplyPersona = (preset: (typeof PERSONA_PRESETS)[number]) => {
    setOccupation(preset.occupation);
    setAge(preset.age);
    setGender(preset.gender);
    setSearchTerm(preset.search);
    onRecordActivity?.(language);
    void runEvaluation({
      state: state === 'All' ? undefined : state,
      age: preset.age,
      gender: preset.gender === 'all' ? undefined : preset.gender,
      occupation: preset.occupation,
      annual_income: typeof income === 'number' ? income : undefined,
      language,
    });
  };

  const handleReset = () => {
    setSearchTerm('');
    setState('All India');
    setAge('');
    setGender('all');
    setOccupation('');
    setIncome('');
    void runEvaluation({ language });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PROVISIONALLY_ELIGIBLE':
        return (
          <span className="pg-badge green">
            <CheckCircle2 size={11} /> {isTelugu ? 'ప్రాథమికంగా అర్హులు' : 'Provisionally Eligible'}
          </span>
        );
      case 'POTENTIALLY_RELEVANT':
        return (
          <span className="pg-badge blue">
            <Sparkles size={11} /> {isTelugu ? 'సంభావ్య సంబంధిత పథకం' : 'Potentially Relevant'}
          </span>
        );
      default:
        return (
          <span className="pg-badge amber">
            <Clock size={11} /> {isTelugu ? 'ధృవీకరణ అవసరం' : 'Needs Verification'}
          </span>
        );
    }
  };

  const getScoreColor = (pct: number) => {
    if (pct >= 75) return 'var(--success)';
    if (pct >= 50) return 'var(--accent-primary)';
    return 'var(--warning)';
  };

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Eligibility Filter Card */}
      <form onSubmit={handleFilterSubmit} className="pg-panel" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
            <div
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '8px',
                backgroundColor: 'var(--success-subtle)',
                color: 'var(--success)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Filter size={15} />
            </div>
            <span style={{ fontWeight: 700, fontSize: '15px' }}>
              {isTelugu ? 'పౌర అర్హత ప్రొఫైల్ ఫిల్టర్లు' : 'Citizen Eligibility Criteria'}
            </span>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="pg-btn-secondary"
            style={{ padding: '6px 12px', fontSize: '12px' }}
          >
            <RotateCcw size={12} />
            <span>{isTelugu ? 'రీసెట్' : 'Reset filters'}</span>
          </button>
        </div>

        {/* Quick Citizen Persona Chips */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '7px', marginBottom: '14px' }}>
          <span style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
            {isTelugu ? 'త్వరిత ప్రొఫైల్:' : 'Quick profile:'}
          </span>
          {PERSONA_PRESETS.map((p) => {
            const active = occupation === p.occupation;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => handleApplyPersona(p)}
                className={`pg-badge ${active ? 'green' : 'gray'}`}
                style={{ cursor: 'pointer', padding: '4px 11px' }}
              >
                {isTelugu ? p.labelTe : p.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px' }}>
          <div>
            <label htmlFor="scheme-search" className="pg-label">
              {isTelugu ? 'కీవర్డ్ లేదా పథకం పేరు' : 'Search Term / Scheme Name'}
            </label>
            <input
              id="scheme-search"
              type="text"
              className="pg-input"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={isTelugu ? 'ఉదా. రైతు, ఆవాస్, ఆరోగ్యం' : 'e.g. Farmer, Awas, Health'}
            />
          </div>

          <div>
            <label htmlFor="scheme-state" className="pg-label">
              {isTelugu ? 'రాష్ట్రం' : 'State / Region'}
            </label>
            <select
              id="scheme-state"
              className="pg-input"
              value={state}
              onChange={(e) => setState(e.target.value)}
            >
              <option value="All India">All India</option>
              <option value="Andhra Pradesh">Andhra Pradesh</option>
              <option value="Telangana">Telangana</option>
              <option value="Karnataka">Karnataka</option>
              <option value="Tamil Nadu">Tamil Nadu</option>
              <option value="Maharashtra">Maharashtra</option>
            </select>
          </div>

          <div>
            <label htmlFor="scheme-age" className="pg-label">
              {isTelugu ? 'వయస్సు (సంవత్సరాలు)' : 'Age (Years)'}
            </label>
            <input
              id="scheme-age"
              type="number"
              className="pg-input"
              min={0}
              max={120}
              value={age}
              onChange={(e) => setAge(e.target.value ? parseInt(e.target.value, 10) : '')}
              placeholder={isTelugu ? 'వయస్సు నమోదు చేయండి' : 'Enter age'}
            />
          </div>

          <div>
            <label htmlFor="scheme-gender" className="pg-label">
              {isTelugu ? 'లింగం' : 'Gender'}
            </label>
            <select
              id="scheme-gender"
              className="pg-input"
              value={gender}
              onChange={(e) => setGender(e.target.value)}
            >
              <option value="all">{isTelugu ? 'అన్ని' : 'All Genders'}</option>
              <option value="female">{isTelugu ? 'మహిళ' : 'Female'}</option>
              <option value="male">{isTelugu ? 'పురుషుడు' : 'Male'}</option>
            </select>
          </div>

          <div>
            <label htmlFor="scheme-occ" className="pg-label">
              {isTelugu ? 'వృత్తి' : 'Occupation'}
            </label>
            <select
              id="scheme-occ"
              className="pg-input"
              value={occupation}
              onChange={(e) => setOccupation(e.target.value)}
            >
              <option value="">{isTelugu ? 'అన్ని వృత్తులు' : 'Any Occupation'}</option>
              <option value="Farmer">{isTelugu ? 'రైతు / భూయజమాని' : 'Farmer / Landholder'}</option>
              <option value="Tenant Farmer">{isTelugu ? 'కౌలు రైతు' : 'Tenant Farmer'}</option>
              <option value="Street Vendor">{isTelugu ? 'వీధి వ్యాపారి' : 'Street Vendor / Hawker'}</option>
              <option value="Micro Entrepreneur">{isTelugu ? 'చిరు వ్యాపారి' : 'Micro Entrepreneur'}</option>
              <option value="Senior Citizen">{isTelugu ? 'వృద్ధులు' : 'Senior Citizen / Retired'}</option>
              <option value="Girl Child">{isTelugu ? 'బాలిక' : 'Girl Child'}</option>
            </select>
          </div>

          <div>
            <label htmlFor="scheme-income" className="pg-label">
              {isTelugu ? 'వార్షిక ఆదాయం (రూ.)' : 'Annual Family Income (₹)'}
            </label>
            <input
              id="scheme-income"
              type="number"
              className="pg-input"
              min={0}
              step={10000}
              value={income}
              onChange={(e) => setIncome(e.target.value ? parseInt(e.target.value, 10) : '')}
              placeholder={isTelugu ? 'ఉదా. 200000' : 'e.g. 200000'}
            />
          </div>
        </div>

        <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="pg-btn-primary" disabled={loading}>
            <Search size={14} />
            <span>
              {loading
                ? isTelugu
                  ? 'శోధిస్తోంది...'
                  : 'Evaluating...'
                : isTelugu
                  ? 'అర్హతగల పథకాలను కనుగొనండి'
                  : 'Find Matching Schemes'}
            </span>
          </button>
        </div>
      </form>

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
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Results Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px' }}>
        <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>
          {isTelugu
            ? `కనుగొనబడిన పథకాలు (${recommendations.length})`
            : `Matched & Available Schemes (${recommendations.length})`}
        </div>
      </div>

      {/* Results List */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="pg-panel" style={{ padding: '20px' }}>
              <div className="pg-skeleton" style={{ height: '22px', width: '55%', marginBottom: '10px' }} />
              <div className="pg-skeleton" style={{ height: '48px', width: '100%' }} />
            </div>
          ))}
        </div>
      ) : recommendations.length === 0 ? (
        <div className="pg-panel" style={{ padding: '40px', textAlign: 'center' }}>
          <AlertCircle size={28} color="var(--warning)" style={{ margin: '0 auto 10px' }} />
          <h3 style={{ fontSize: '15.5px', fontWeight: 700 }}>
            {isTelugu ? 'ఎటువంటి పథకాలు సరిపోలలేదు' : 'No Schemes Matched'}
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {isTelugu
              ? 'దయచేసి ఫిల్టర్లను సర్దుబాటు చేసి మళ్లీ ప్రయత్నించండి.'
              : 'Try relaxing your filters or resetting search keywords.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {recommendations.map((rec) => {
            const scheme = rec.scheme;
            const title = isTelugu && scheme.title_te ? scheme.title_te : scheme.title;
            const desc = isTelugu && scheme.short_description_te ? scheme.short_description_te : scheme.short_description;
            const benefits = isTelugu && scheme.benefits_summary_te ? scheme.benefits_summary_te : scheme.benefits_summary;
            const pct = Math.round(rec.match_score * 100);
            const barColor = getScoreColor(pct);

            return (
              <div key={scheme.id} className="pg-panel pg-panel-interactive" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <h3 style={{ fontSize: '17px', fontWeight: 700 }}>{title}</h3>
                      {getStatusBadge(rec.eligibility_status)}
                      <span className="pg-badge gray" title="Evaluated Match Score">
                        {pct}% Match
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-secondary)', marginTop: '5px' }}>
                      <Building2 size={13} color="var(--success)" />
                      <span>{scheme.ministry} · {scheme.category}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {onAskAI && (
                      <button
                        type="button"
                        onClick={() =>
                          onAskAI(
                            isTelugu
                              ? `${scheme.title_te || scheme.title} పథకం అర్హత మరియు దరఖాస్తు విధానం వివరించండి`
                              : `How do I apply for ${scheme.title} and what documents are needed?`
                          )
                        }
                        className="pg-btn-secondary"
                        style={{ padding: '6px 12px', fontSize: '12px' }}
                      >
                        <MessageSquare size={12} color="var(--accent-primary)" />
                        <span>{isTelugu ? 'AI ని అడగండి' : 'Ask AI'}</span>
                      </button>
                    )}
                    <a
                      href={scheme.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="pg-btn-secondary"
                      style={{ padding: '6px 13px', fontSize: '12px', borderColor: 'var(--accent-border)', color: 'var(--accent-primary)' }}
                    >
                      <span>{isTelugu ? 'పోర్టల్ చూడండి' : 'Official Portal'}</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>

                {/* Match Score Progress Bar */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ flex: 1, height: '7px', borderRadius: '999px', backgroundColor: 'var(--bg-secondary)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        borderRadius: '999px',
                        backgroundColor: barColor,
                        transition: 'width 0.35s ease',
                      }}
                    />
                  </div>
                  <span style={{ fontSize: '11.5px', fontWeight: 700, color: barColor, minWidth: '64px', textAlign: 'right' }}>
                    {pct}% Fit
                  </span>
                </div>

                <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>{desc}</p>

                {/* Benefits Banner */}
                <div
                  style={{
                    padding: '12px 15px',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'var(--accent-subtle)',
                    border: '1px solid var(--accent-border)',
                    fontSize: '13px',
                    color: 'var(--text-primary)',
                  }}
                >
                  <strong style={{ color: 'var(--accent-primary)' }}>{isTelugu ? 'ప్రయోజనాలు:' : 'Benefits:'}</strong> {benefits}
                </div>

                {/* Explainable Criteria */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '10px', fontSize: '12.5px' }}>
                  {rec.matched_criteria.length > 0 && (
                    <div style={{ backgroundColor: 'var(--success-subtle)', padding: '10px 13px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--success-border)' }}>
                      <div style={{ fontWeight: 700, color: 'var(--success)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <CheckCircle2 size={13} /> {isTelugu ? 'సరిపోలిన అర్హతలు:' : 'Matched Criteria:'}
                      </div>
                      <ul style={{ paddingLeft: '16px', color: 'var(--success)', lineHeight: 1.45 }}>
                        {rec.matched_criteria.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {rec.unverified_criteria.length > 0 && (
                    <div style={{ backgroundColor: 'var(--warning-subtle)', padding: '10px 13px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--warning-border)' }}>
                      <div style={{ fontWeight: 700, color: 'var(--warning)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <Clock size={13} /> {isTelugu ? 'పరిశీలించవలసిన అంశాలు:' : 'Unverified Inputs:'}
                      </div>
                      <ul style={{ paddingLeft: '16px', color: 'var(--warning)', lineHeight: 1.45 }}>
                        {rec.unverified_criteria.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {rec.rejection_reasons.length > 0 && (
                    <div style={{ backgroundColor: 'var(--error-subtle)', padding: '10px 13px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--error-border)' }}>
                      <div style={{ fontWeight: 700, color: 'var(--error)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <AlertCircle size={13} /> {isTelugu ? 'వర్తించని నిబంధనలు:' : 'Unmet Criteria:'}
                      </div>
                      <ul style={{ paddingLeft: '16px', color: 'var(--error)', lineHeight: 1.45 }}>
                        {rec.rejection_reasons.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Documents & Process */}
                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12.5px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <FileCheck size={13} color="var(--accent-primary)" />
                    <span style={{ fontWeight: 700 }}>{isTelugu ? 'అవసరమైన పత్రాలు:' : 'Required Documents:'}</span>
                    {scheme.documents_required.map((doc, idx) => (
                      <span key={idx} className="pg-badge gray">{doc}</span>
                    ))}
                  </div>
                  <div style={{ color: 'var(--text-secondary)' }}>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {isTelugu ? 'దరఖాస్తు విధానం:' : 'Application Process:'}
                    </strong>{' '}
                    {scheme.application_process}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {disclaimer && (
        <div style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', textAlign: 'center', paddingTop: '4px' }}>
          {disclaimer}
        </div>
      )}
    </div>
  );
};
