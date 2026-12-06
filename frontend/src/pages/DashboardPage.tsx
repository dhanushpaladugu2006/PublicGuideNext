import React, { useMemo, useState } from 'react';
import {
  MessageSquare,
  LayoutGrid,
  Scale,
  FileText,
  Languages,
  Mic,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Trash2,
  Activity,
  ArrowRight,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import {
  AppSection,
  Language,
  LegalResourceItem,
  SchemeItem,
  SystemHealthResponse,
} from '../types';
import { ActivityKind, SessionActivityEntry } from '../hooks/useSessionActivity';

interface DashboardPageProps {
  language: Language;
  health: SystemHealthResponse | null;
  backendReachable: boolean;
  lastCheckedAt: string | null;
  schemes: SchemeItem[];
  legalResources: LegalResourceItem[];
  loadingData: boolean;
  dataError: string | null;
  activities: SessionActivityEntry[];
  onClearActivity: () => void;
  onNavigate: (section: AppSection, query?: string, legalCategory?: string) => void;
  onOpenStatusModal: () => void;
}

type OverviewChartMode = 'catalog' | 'session';

function MiniSparkline({
  values,
  stroke,
  fillId,
  fillColor,
}: {
  values: number[];
  stroke: string;
  fillId: string;
  fillColor: string;
}) {
  const safeVals = values.length >= 2 ? values : [0, ...values, 0];
  const rawMax = Math.max(...safeVals);
  const rawMin = Math.min(...safeVals);
  const min = rawMin > 0 ? Math.max(0, rawMin - 1) : 0;
  const max = rawMax === min ? min + 2 : rawMax + 0.5;
  const range = Math.max(1, max - min);
  const width = 180;
  const height = 44;
  const padY = 5;

  const points = safeVals.map((v, idx) => {
    const x = (idx / (safeVals.length - 1)) * width;
    const y = height - padY - ((v - min) / range) * (height - padY * 2);
    return { x, y };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: '42px', display: 'block' }} aria-hidden="true">
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={fillColor} stopOpacity="0.26" />
          <stop offset="100%" stopColor={fillColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${fillId})`} />
      <path d={linePath} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MiniBars({
  values,
  color,
}: {
  values: number[];
  color: string;
}) {
  const safeVals = values.length > 0 ? values : [0, 0, 0, 0];
  const max = Math.max(1, ...safeVals);
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '5px', height: '42px', paddingTop: '4px' }} aria-hidden="true">
      {safeVals.map((v, idx) => {
        const pct = Math.max(14, Math.round((v / max) * 100));
        return (
          <div
            key={idx}
            style={{
              flex: 1,
              height: `${pct}%`,
              borderRadius: '4px 4px 2px 2px',
              backgroundColor: idx % 2 === 0 ? color : 'rgba(14, 165, 233, 0.45)',
              transition: 'height 0.3s ease',
            }}
          />
        );
      })}
    </div>
  );
}

function formatRelativeTime(iso: string, isTe: boolean): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return isTe ? 'ఇప్పుడే' : 'Just now';
  if (mins < 60) return isTe ? `${mins} ని. క్రితం` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isTe ? `${hrs} గం. క్రితం` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return isTe ? `${days} రో. క్రితం` : `${days}d ago`;
}

function getActivityMeta(kind: ActivityKind, isTe: boolean) {
  switch (kind) {
    case 'chat':
      return { label: isTe ? 'AI సహాయకుడి ప్రశ్న' : 'AI Assistant inquiry', badge: 'blue', icon: MessageSquare };
    case 'voice':
      return { label: isTe ? 'వాయిస్ మోడ్ ప్రశ్న' : 'Voice Mode query', badge: 'teal', icon: Mic };
    case 'scheme':
      return { label: isTe ? 'పథకాల అర్హత పరిశీలన' : 'Scheme eligibility check', badge: 'green', icon: LayoutGrid };
    case 'document':
      return { label: isTe ? 'పత్రం సారాంశం' : 'Document summary', badge: 'blue', icon: FileText };
    case 'translate':
      return { label: isTe ? 'ద్విభాషా అనువాదం' : 'Bilingual translation', badge: 'teal', icon: Languages };
    case 'legal':
      return { label: isTe ? 'చట్టపరమైన గైడ్ శోధన' : 'Legal guide lookup', badge: 'amber', icon: Scale };
  }
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  language,
  health,
  backendReachable,
  lastCheckedAt,
  schemes,
  legalResources,
  loadingData,
  dataError,
  activities,
  onClearActivity,
  onNavigate,
  onOpenStatusModal,
}) => {
  const isTe = language === 'te';
  const [chartMode, setChartMode] = useState<OverviewChartMode>('catalog');
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  const kb = health?.local_knowledge_base;

  // Real catalog aggregations
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; schemes: number; legal: number }>();
    for (const s of schemes) {
      const cur = map.get(s.category) || { name: s.category, schemes: 0, legal: 0 };
      cur.schemes += 1;
      map.set(s.category, cur);
    }
    for (const r of legalResources) {
      const cur = map.get(r.category) || { name: r.category, schemes: 0, legal: 0 };
      cur.legal += 1;
      map.set(r.category, cur);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.schemes + b.legal - (a.schemes + a.legal)
    );
  }, [schemes, legalResources]);

  const schemeDocCounts = useMemo(
    () => schemes.map((s) => s.documents_required.length),
    [schemes]
  );

  const schemeDepthSeries = useMemo(
    () =>
      schemes.map((s) => {
        const el = s.eligibility;
        const ruleCount =
          (el.min_age !== null && el.min_age !== undefined ? 1 : 0) +
          (el.max_age !== null && el.max_age !== undefined ? 1 : 0) +
          (el.gender && el.gender !== 'all' ? 1 : 0) +
          (el.max_annual_income !== null && el.max_annual_income !== undefined ? 1 : 0) +
          (el.occupations.length > 0 ? 1 : 0);
        return {
          label: s.id.replace(/-/g, ' ').toUpperCase(),
          title: isTe && s.title_te ? s.title_te : s.title,
          docs: s.documents_required.length,
          rules: ruleCount,
        };
      }),
    [isTe, schemes]
  );

  const legalDepthSeries = useMemo(
    () =>
      legalResources.map(
        (r) =>
          r.citizen_rights.length +
          r.step_by_step_procedure.length +
          r.helplines_and_remedies.length
      ),
    [legalResources]
  );

  const bilingualStats = useMemo(() => {
    const schemesTe = schemes.filter((s) => Boolean(s.title_te && s.benefits_summary_te)).length;
    const legalTe = legalResources.filter(
      (r) => Boolean(r.title_te && r.citizen_rights_te.length > 0)
    ).length;
    const total = schemes.length + legalResources.length;
    const totalTe = schemesTe + legalTe;
    return {
      schemesTe,
      legalTe,
      total,
      totalTe,
      pct: total > 0 ? Math.round((totalTe / total) * 100) : 0,
    };
  }, [schemes, legalResources]);

  const sessionBreakdown = useMemo(() => {
    const order: ActivityKind[] = ['chat', 'scheme', 'legal', 'document', 'translate', 'voice'];
    const labels: Record<ActivityKind, string> = {
      chat: isTe ? 'AI చాట్' : 'AI Chat',
      scheme: isTe ? 'పథకాలు' : 'Schemes',
      legal: isTe ? 'చట్టాలు' : 'Legal',
      document: isTe ? 'పత్రాలు' : 'Docs',
      translate: isTe ? 'అనువాదం' : 'Translate',
      voice: isTe ? 'వాయిస్' : 'Voice',
    };
    return order.map((kind) => ({
      kind,
      label: labels[kind],
      count: activities.filter((a) => a.kind === kind).length,
    }));
  }, [activities, isTe]);

  const sessionLangCounts = useMemo(() => {
    const en = activities.filter((a) => a.language === 'en').length;
    const te = activities.filter((a) => a.language === 'te').length;
    return { en, te };
  }, [activities]);

  // Featured records for Bento table (real schemes & legal guides)
  const featuredRows = useMemo(() => {
    const schemeRows = schemes.slice(0, 3).map((s) => ({
      id: s.id,
      title: isTe && s.title_te ? s.title_te : s.title,
      typeLabel: isTe ? 'పథకం' : 'Scheme',
      badgeClass: 'green' as const,
      meta: `${s.documents_required.length} docs`,
      completenessPct: Math.min(100, Math.round(((s.documents_required.length + (s.title_te ? 1 : 0)) / 5) * 100)),
      targetSection: 'schemes' as AppSection,
      sourceUrl: s.source_url,
    }));

    const legalRows = legalResources.slice(0, 2).map((r) => ({
      id: r.id,
      title: isTe && r.title_te ? r.title_te : r.title,
      typeLabel: isTe ? 'చట్టం' : 'Legal',
      badgeClass: 'blue' as const,
      meta: `${r.citizen_rights.length} rights`,
      completenessPct: Math.min(100, Math.round(((r.citizen_rights.length + r.step_by_step_procedure.length) / 10) * 100)),
      targetSection: 'legal' as AppSection,
      category: r.category,
      sourceUrl: r.source_url,
    }));

    return [...schemeRows, ...legalRows];
  }, [isTe, legalResources, schemes]);

  const isGeminiOnline = Boolean(
    health?.ai_provider?.is_available && health?.ai_provider?.is_configured
  );
  const isBackupOnline = Boolean(
    health?.backup_ai_provider?.is_available && health?.backup_ai_provider?.is_configured
  );

  const rawIndexStatus =
    health?.knowledge_index_status ??
    (kb ? (kb.index_ready === 1 ? 'ready' : undefined) : undefined);

  const indexStatusLabel = !health
    ? isTe ? 'తనిఖీ చేస్తోంది' : 'Checking'
    : rawIndexStatus === 'ready'
      ? isTe ? 'సిద్ధంగా ఉంది' : 'Ready'
      : rawIndexStatus === 'partial'
        ? isTe ? 'పాక్షికంగా సిద్ధం' : 'Partially Ready'
        : rawIndexStatus === 'failed'
          ? isTe ? 'విఫలమైంది' : 'Failed'
          : rawIndexStatus === 'indexing'
            ? isTe ? 'ఇండెక్స్ అవుతోంది' : 'Indexing'
            : isTe ? 'పాత బ్యాకెండ్' : 'Outdated Backend';

  const indexBadgeClass =
    rawIndexStatus === 'ready' ? 'green' : rawIndexStatus === 'failed' ? 'red' : 'amber';

  const processedDocsCount =
    kb?.processed_documents_count ??
    (kb?.document_guides_count ?? 0) + (kb?.telangana_services_count ?? 0);
  const indexedDocsCount =
    kb?.indexed_documents_count ?? kb?.searchable_documents_count ?? 0;

  const maxSessionCount = Math.max(1, ...sessionBreakdown.map((s) => s.count));

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Page Intro Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', padding: '2px 4px' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(22px, 2.4vw, 26px)', fontWeight: 800, lineHeight: 1.2 }}>
            {isTe ? 'పబ్లిక్‌గైడ్ అవలోకన డాష్‌బోర్డ్' : 'Citizen Services Overview'}
          </h1>
          <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>
            {isTe
              ? 'ప్రభుత్వ పథకాలు, చట్టపరమైన గైడ్లు మరియు AI సేవా స్థితిపై ప్రత్యక్ష సమాచారం.'
              : 'Live catalog coverage, service availability, and privacy-safe session activity.'}
          </p>
        </div>

        <button
          type="button"
          className="pg-btn-primary"
          onClick={() => onNavigate('assistant')}
        >
          <MessageSquare size={15} />
          <span>{isTe ? 'AI సహాయకుడిని అడగండి' : 'Ask AI Assistant'}</span>
        </button>
      </div>

      {(dataError || health?.knowledge_index_error) && (
        <div
          role="alert"
          style={{
            padding: '12px 16px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: health?.knowledge_index_status === 'failed' ? 'var(--error-subtle)' : 'var(--warning-subtle)',
            border: `1px solid ${health?.knowledge_index_status === 'failed' ? 'var(--error-border)' : 'var(--warning-border)'}`,
            color: health?.knowledge_index_status === 'failed' ? 'var(--error)' : 'var(--warning)',
            fontSize: '13px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <AlertTriangle size={15} />
          <span>{health?.knowledge_index_error || dataError}</span>
        </div>
      )}

      {/* Row 1: Four KPI Cards with Real Inline Data Visuals */}
      <div className="pg-grid-4">
        {/* KPI 1: Welfare Schemes */}
        <div className="pg-panel pg-panel-interactive" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {isTe ? 'ప్రభుత్వ పథకాలు' : 'Welfare Schemes'}
            </span>
            <span className="pg-badge green" style={{ fontSize: '10.5px', padding: '2px 8px' }}>
              {schemeDocCounts.length} {isTe ? 'నమోదులు' : 'in catalog'}
            </span>
          </div>
          {loadingData && !health ? (
            <div className="pg-skeleton" style={{ height: '32px', width: '48%' }} />
          ) : (
            <div className="tabular-nums" style={{ fontSize: '26px', fontWeight: 800, lineHeight: 1.1 }}>
              {kb ? kb.schemes_count : schemes.length}
            </div>
          )}
          <MiniBars values={schemeDocCounts} color="#2563EB" />
        </div>

        {/* KPI 2: Statutory Legal Guides */}
        <div className="pg-panel pg-panel-interactive" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {isTe ? 'చట్టపరమైన గైడ్లు' : 'Legal Guides'}
            </span>
            <span className="pg-badge blue" style={{ fontSize: '10.5px', padding: '2px 8px' }}>
              India Code
            </span>
          </div>
          {loadingData && !health ? (
            <div className="pg-skeleton" style={{ height: '32px', width: '48%' }} />
          ) : (
            <div className="tabular-nums" style={{ fontSize: '26px', fontWeight: 800, lineHeight: 1.1 }}>
              {kb ? kb.legal_resources_count : legalResources.length}
            </div>
          )}
          <MiniSparkline
            values={legalDepthSeries}
            stroke="#0D9488"
            fillId="kpiLegalGrad"
            fillColor="#0D9488"
          />
        </div>

        {/* KPI 3: FAQs & Processed Guides */}
        <div className="pg-panel pg-panel-interactive" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {isTe ? 'FAQలు & ప్రాసెస్డ్ గైడ్లు' : 'FAQs & Processed Docs'}
            </span>
            <span className="pg-badge teal" style={{ fontSize: '10.5px', padding: '2px 8px' }}>
              {processedDocsCount} {isTe ? 'గైడ్లు' : 'Guides'}
            </span>
          </div>
          {loadingData && !health ? (
            <div className="pg-skeleton" style={{ height: '32px', width: '48%' }} />
          ) : (
            <div className="tabular-nums" style={{ fontSize: '26px', fontWeight: 800, lineHeight: 1.1 }}>
              {kb?.faq_count ?? 0}
              <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-secondary)', marginLeft: '6px' }}>
                FAQs · {kb?.document_guides_count ?? 0} Docs · {kb?.telangana_services_count ?? 0} TS
              </span>
            </div>
          )}
          <MiniSparkline
            values={[
              kb?.schemes_count ?? schemes.length,
              kb?.legal_resources_count ?? legalResources.length,
              kb?.telangana_services_count ?? 0,
              kb?.faq_count ?? 0,
            ]}
            stroke="#2563EB"
            fillId="kpiBiGrad"
            fillColor="#2563EB"
          />
        </div>

        {/* KPI 4: Indexed Docs, Readiness & Bilingual Coverage */}
        <div className="pg-panel pg-panel-interactive" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {isTe ? 'ఇండెక్స్ పత్రాలు' : 'Indexed Docs'}
            </span>
            <span className={`pg-badge ${indexBadgeClass}`} style={{ fontSize: '10.5px', padding: '2px 8px' }}>
              {indexStatusLabel}
            </span>
          </div>
          {loadingData && !health ? (
            <div className="pg-skeleton" style={{ height: '32px', width: '48%' }} />
          ) : (
            <div className="tabular-nums" style={{ fontSize: '26px', fontWeight: 800, lineHeight: 1.1 }}>
              {indexedDocsCount}
              <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-secondary)', marginLeft: '6px' }}>
                {kb?.english_entries_count ?? bilingualStats.total} EN · {kb?.telugu_entries_count ?? bilingualStats.totalTe} తె
              </span>
            </div>
          )}
          <MiniBars values={sessionBreakdown.map((s) => s.count)} color="#059669" />
        </div>
      </div>

      {/* Row 2: Bento Main Grid */}
      <div className="pg-bento-main">
        {/* Left Column: Knowledge & Activity Chart + Quick Citizen Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Interactive Chart Card */}
          <div className="pg-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h2 style={{ fontSize: '16px', fontWeight: 700 }}>
                  {chartMode === 'catalog'
                    ? isTe
                      ? 'పథకాల నిబంధనలు & పత్రాల లోతు'
                      : 'Scheme Rules & Documentation Overview'
                    : isTe
                      ? 'ప్రస్తుత సెషన్ కార్యాచరణ'
                      : 'Session Activity Breakdown'}
                </h2>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  {chartMode === 'catalog'
                    ? isTe
                      ? `${kb?.searchable_documents_count ?? schemes.length + legalResources.length} ఇండెక్స్ చేసిన పత్రాలు · ${categoryBreakdown.length} వర్గాలు`
                      : `${kb?.searchable_documents_count ?? schemes.length + legalResources.length} indexed records across ${categoryBreakdown.length} civic categories`
                    : isTe
                      ? `ఈ సెషన్‌లో: ${sessionLangCounts.en} ఇంగ్లీష్ · ${sessionLangCounts.te} తెలుగు`
                      : `This browser session: ${sessionLangCounts.en} English · ${sessionLangCounts.te} Telugu`}
                </p>
              </div>

              <div className="pg-segmented">
                <button
                  type="button"
                  onClick={() => {
                    setChartMode('catalog');
                    setHoveredBarIdx(null);
                  }}
                  className={`pg-segmented-btn ${chartMode === 'catalog' ? 'active' : ''}`}
                >
                  {isTe ? 'కేటలాగ్' : 'Catalog Coverage'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChartMode('session');
                    setHoveredBarIdx(null);
                  }}
                  className={`pg-segmented-btn ${chartMode === 'session' ? 'active' : ''}`}
                >
                  {isTe ? 'సెషన్ వినియోగం' : 'Session Activity'}
                </button>
              </div>
            </div>

            {chartMode === 'catalog' ? (
              schemeDepthSeries.length === 0 ? (
                <div className="pg-surface-muted" style={{ padding: '32px', textAlign: 'center', fontSize: '13px', color: 'var(--text-secondary)' }}>
                  {loadingData ? 'Loading knowledge catalog...' : 'No catalog records available.'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                    <div style={{ display: 'flex', gap: '16px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: '#2563EB' }} />
                        {isTe ? 'అవసరమైన పత్రాలు' : 'Required Documents'}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: '#059669' }} />
                        {isTe ? 'అర్హత నిబంధనలు' : 'Eligibility Criteria'}
                      </span>
                    </div>
                    {hoveredBarIdx !== null && schemeDepthSeries[hoveredBarIdx] && (
                      <span className="pg-badge blue" style={{ fontSize: '11px' }}>
                        {schemeDepthSeries[hoveredBarIdx].label}: {schemeDepthSeries[hoveredBarIdx].docs} docs · {schemeDepthSeries[hoveredBarIdx].rules} rules
                      </span>
                    )}
                  </div>

                  {/* Smooth Dual-Series SVG Chart (Reference-Inspired) */}
                  {(() => {
                    const w = 640;
                    const h = 210;
                    const padL = 28;
                    const padR = 16;
                    const padT = 18;
                    const padB = 34;
                    const maxY = Math.max(5, ...schemeDepthSeries.map((d) => Math.max(d.docs, d.rules)));
                    const count = schemeDepthSeries.length;
                    const plotW = w - padL - padR;
                    const plotH = h - padT - padB;
                    const getX = (i: number) =>
                      count <= 1 ? padL + plotW / 2 : padL + (i / (count - 1)) * plotW;
                    const getY = (val: number) =>
                      padT + plotH - (val / maxY) * plotH;

                    const docsPts = schemeDepthSeries.map((d, i) => ({ x: getX(i), y: getY(d.docs) }));
                    const rulesPts = schemeDepthSeries.map((d, i) => ({ x: getX(i), y: getY(d.rules) }));
                    const docsLine = docsPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
                    const rulesLine = rulesPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
                    const docsArea = `${docsLine} L ${docsPts[docsPts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${docsPts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
                    const rulesArea = `${rulesLine} L ${rulesPts[rulesPts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${rulesPts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

                    return (
                      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: '215px', display: 'block' }} role="img" aria-label="Scheme rules and documents overview chart">
                        <defs>
                          <linearGradient id="chartDocsFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.22" />
                            <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
                          </linearGradient>
                          <linearGradient id="chartRulesFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#059669" stopOpacity="0.18" />
                            <stop offset="100%" stopColor="#059669" stopOpacity="0.01" />
                          </linearGradient>
                        </defs>

                        {[0, 2, 4, 6].filter((tick) => tick <= maxY + 1).map((tick) => {
                          const y = getY(tick);
                          return (
                            <g key={tick}>
                              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#E5E7EB" strokeDasharray="3 3" />
                              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#94A3B8">
                                {tick}
                              </text>
                            </g>
                          );
                        })}

                        <path d={docsArea} fill="url(#chartDocsFill)" />
                        <path d={rulesArea} fill="url(#chartRulesFill)" />
                        <path d={docsLine} fill="none" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d={rulesLine} fill="none" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

                        {schemeDepthSeries.map((d, i) => {
                          const x = getX(i);
                          const isHov = hoveredBarIdx === i;
                          return (
                            <g
                              key={d.label}
                              onMouseEnter={() => setHoveredBarIdx(i)}
                              onMouseLeave={() => setHoveredBarIdx(null)}
                              style={{ cursor: 'pointer' }}
                            >
                              {isHov && (
                                <line x1={x} y1={padT} x2={x} y2={padT + plotH} stroke="#CBD5E1" strokeWidth="1" />
                              )}
                              <circle cx={x} cy={getY(d.docs)} r={isHov ? 5 : 3.5} fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.5" />
                              <circle cx={x} cy={getY(d.rules)} r={isHov ? 5 : 3.5} fill="#059669" stroke="#FFFFFF" strokeWidth="1.5" />
                              <text x={x} y={h - 10} textAnchor="middle" fontSize="9.5" fontWeight={isHov ? '700' : '500'} fill={isHov ? '#171A21' : '#64748B'}>
                                {d.label.slice(0, 9)}
                              </text>
                              <rect x={x - 24} y={padT} width={48} height={plotH + 24} fill="transparent" />
                            </g>
                          );
                        })}
                      </svg>
                    );
                  })()}
                </div>
              )
            ) : activities.length === 0 ? (
              <div
                className="pg-surface-muted"
                style={{
                  padding: '38px 20px',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <Activity size={24} color="var(--accent-primary)" />
                <div style={{ fontSize: '14px', fontWeight: 700 }}>
                  {isTe ? 'ఈ సెషన్‌లో ఇంకా కార్యకలాపాలు లేవు' : 'No Session Activity Recorded Yet'}
                </div>
                <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', maxWidth: '340px' }}>
                  {isTe
                    ? 'AI సహాయకుడిని అడగండి, పథకాలు చూడండి లేదా పత్రాన్ని విశ్లేషించండి — గణాంకాలు ఇక్కడ ప్రత్యక్షంగా కనిపిస్తాయి.'
                    : 'Ask a question, check scheme eligibility, or translate text to see live privacy-safe activity breakdown here.'}
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: '10px', alignItems: 'end', height: '165px', padding: '12px 6px 0' }}>
                  {sessionBreakdown.map((item) => {
                    const pct = item.count > 0 ? Math.max(14, Math.round((item.count / maxSessionCount) * 100)) : 6;
                    return (
                      <div key={item.kind} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', height: '100%', justifyContent: 'flex-end' }}>
                        <span className="tabular-nums" style={{ fontSize: '11.5px', fontWeight: 700, color: item.count > 0 ? 'var(--accent-primary)' : 'var(--text-tertiary)' }}>
                          {item.count}
                        </span>
                        <div
                          style={{
                            width: '100%',
                            maxWidth: '38px',
                            height: `${pct}%`,
                            borderRadius: '8px 8px 4px 4px',
                            background: item.count > 0
                              ? 'linear-gradient(180deg, #2563eb 0%, #0d9488 100%)'
                              : 'var(--bg-secondary)',
                            transition: 'height 0.3s ease',
                          }}
                        />
                        <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'center' }}>
                          {item.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Quick Citizen Actions */}
          <div className="pg-panel" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h2 style={{ fontSize: '15px', fontWeight: 700 }}>
              {isTe ? 'త్వరిత పౌర సేవలు' : 'Quick Citizen Actions'}
            </h2>
            <div className="pg-grid-2" style={{ gap: '10px' }}>
              {(
                [
                  { id: 'assistant', title: isTe ? 'AI సహాయకుడిని అడగండి' : 'Ask AI Assistant', desc: isTe ? 'టైప్ లేదా వాయిస్ ద్వారా ప్రశ్నలు' : 'Text & Voice-to-Text Q&A', icon: MessageSquare, bg: 'var(--accent-subtle)', color: 'var(--accent-primary)' },
                  { id: 'schemes', title: isTe ? 'పథకాల అర్హత' : 'Check Scheme Eligibility', desc: isTe ? 'మీ ప్రొఫైల్‌కు వర్తించే పథకాలు' : 'Match profile with criteria', icon: LayoutGrid, bg: 'var(--success-subtle)', color: 'var(--success)' },
                  { id: 'documents', title: isTe ? 'పత్రం సారాంశం' : 'Summarize Document', desc: isTe ? 'PDF / DOCX నోటీసు విశ్లేషణ' : 'Extract key points & dates', icon: FileText, bg: 'var(--teal-subtle)', color: 'var(--teal)' },
                  { id: 'legal', title: isTe ? 'చట్టపరమైన హక్కులు' : 'Explore Legal Rights', desc: isTe ? 'RTI, వినియోగదారుల & FIR గైడ్లు' : 'RTI, Consumer & FIR guides', icon: Scale, bg: 'var(--warning-subtle)', color: 'var(--warning)' },
                ] as Array<{ id: AppSection; title: string; desc: string; icon: React.FC<{ size?: number }>; bg: string; color: string }>
              ).map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => onNavigate(act.id)}
                    className="pg-card"
                    style={{
                      padding: '13px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <div
                        style={{
                          width: '34px',
                          height: '34px',
                          borderRadius: '9px',
                          backgroundColor: act.bg,
                          color: act.color,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Icon size={16} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '13px', fontWeight: 700 }}>{act.title}</div>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {act.desc}
                        </div>
                      </div>
                    </div>
                    <ArrowRight size={14} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Featured Schemes/Legal Table + Recent Activity */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Featured Schemes & Legal Guides Table */}
          <div className="pg-panel" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '15.5px', fontWeight: 700 }}>
                {isTe ? 'ప్రధాన పథకాలు & చట్టాలు' : 'Featured Schemes & Legal Guides'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('schemes')}
                style={{ fontSize: '12px', fontWeight: 600, color: 'var(--accent-primary)' }}
              >
                {isTe ? 'అన్నీ చూడండి' : 'View all'}
              </button>
            </div>

            {featuredRows.length === 0 ? (
              <div className="pg-surface-muted" style={{ padding: '20px', textAlign: 'center', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                {loadingData ? 'Loading verified catalog...' : 'No catalog entries available.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1.7fr 0.7fr 0.7fr', gap: '8px', padding: '0 6px', fontSize: '11px', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <span>{isTe ? 'పేరు' : 'Resource'}</span>
                  <span>{isTe ? 'రకం' : 'Type'}</span>
                  <span style={{ textAlign: 'right' }}>{isTe ? 'సమాచారం' : 'Depth'}</span>
                </div>

                {featuredRows.map((row) => (
                  <div
                    key={row.id}
                    onClick={() => onNavigate(row.targetSection, undefined, 'category' in row ? row.category : undefined)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        onNavigate(row.targetSection, undefined, 'category' in row ? row.category : undefined);
                      }
                    }}
                    className="pg-surface-muted"
                    style={{
                      padding: '10px 12px',
                      backgroundColor: '#ffffff',
                      display: 'grid',
                      gridTemplateColumns: '1.7fr 0.7fr 0.7fr',
                      gap: '8px',
                      alignItems: 'center',
                      cursor: 'pointer',
                      transition: 'border-color 0.15s ease',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '12.5px', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {row.title}
                      </div>
                      <a
                        href={row.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                      >
                        <span>Official Portal</span>
                        <ExternalLink size={10} />
                      </a>
                    </div>

                    <div>
                      <span className={`pg-badge ${row.badgeClass}`} style={{ fontSize: '10.5px', padding: '2px 8px' }}>
                        {row.typeLabel}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                      <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>{row.meta}</span>
                      <div style={{ width: '56px', height: '5px', borderRadius: '999px', backgroundColor: 'var(--bg-secondary)', overflow: 'hidden' }}>
                        <div style={{ width: `${row.completenessPct}%`, height: '100%', backgroundColor: row.badgeClass === 'green' ? 'var(--success)' : 'var(--accent-primary)' }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Activity Card (Privacy-Safe) */}
          <div className="pg-panel" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <div>
                <h2 style={{ fontSize: '15.5px', fontWeight: 700 }}>
                  {isTe ? 'ఇటీవలి కార్యాచరణ' : 'Recent Activity'}
                </h2>
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                  {isTe ? 'వ్యక్తిగత వివరాలు సేవ్ చేయబడవు' : 'Privacy-safe · categories & timestamps only'}
                </div>
              </div>

              <button
                type="button"
                className="pg-btn-secondary"
                disabled={activities.length === 0}
                onClick={onClearActivity}
                style={{ padding: '5px 10px', fontSize: '11.5px', minHeight: '30px' }}
                title={isTe ? 'నా సెషన్ చరిత్రను క్లియర్ చేయండి' : 'Clear My Session History'}
              >
                <Trash2 size={12} />
                <span>{isTe ? 'చరిత్ర క్లియర్' : 'Clear History'}</span>
              </button>
            </div>

            {activities.length === 0 ? (
              <div
                className="pg-surface-muted"
                style={{
                  padding: '22px 16px',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Clock size={18} color="var(--text-tertiary)" />
                <div style={{ fontSize: '13px', fontWeight: 600 }}>
                  {isTe ? 'ఇంకా కార్యాచరణ లేదు' : 'No activity yet'}
                </div>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {isTe
                    ? 'మీరు ఉపయోగించే సేవలు ఇక్కడ కనిపిస్తాయి.'
                    : 'Actions you take in this session appear here.'}
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '250px', overflowY: 'auto' }}>
                {activities.slice(0, 6).map((act) => {
                  const meta = getActivityMeta(act.kind, isTe);
                  const Icon = meta.icon;
                  return (
                    <div
                      key={act.id}
                      className="pg-surface-muted"
                      style={{
                        padding: '9px 11px',
                        backgroundColor: '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                        <span className={`pg-badge ${meta.badge}`} style={{ padding: '5px', borderRadius: '8px' }}>
                          <Icon size={13} />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '12.5px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {meta.label}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                            {formatRelativeTime(act.timestamp, isTe)}
                          </div>
                        </div>
                      </div>
                      <span className="pg-badge gray" style={{ fontSize: '10.5px', padding: '2px 7px' }}>
                        {act.language === 'te' ? 'తెలుగు' : 'EN'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 3: Backend & AI Service Health Strip */}
      <div className="pg-panel" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px', flexWrap: 'wrap', fontSize: '12.5px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            {backendReachable ? <CheckCircle2 size={15} color="var(--success)" /> : <AlertTriangle size={15} color="var(--error)" />}
            <span style={{ fontWeight: 700 }}>{isTe ? 'బ్యాకెండ్ API:' : 'Backend Service:'}</span>
            <span style={{ color: backendReachable ? 'var(--success)' : 'var(--error)', fontWeight: 600 }}>
              {backendReachable ? (isTe ? 'కనెక్ట్ అయింది' : 'Connected') : (isTe ? 'అందుబాటులో లేదు' : 'Unavailable')}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            <ShieldCheck size={15} color={isGeminiOnline ? 'var(--success)' : 'var(--warning)'} />
            <span style={{ fontWeight: 700 }}>{isTe ? 'AI సేవ:' : 'AI Service:'}</span>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
              {isGeminiOnline
                ? 'LLM G Active (Offline Fallback Ready)'
                : isBackupOnline
                  ? 'LLM GR Active (Offline Fallback Ready)'
                  : isTe
                    ? 'లోకల్ నాలెడ్జ్ మోడ్ యాక్టివ్ (ఇంటర్నెట్ అవసరం లేదు)'
                    : 'Local Knowledge Fallback Active (Offline Ready)'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', fontSize: '12px' }}>
            <span>
              {isTe
                ? `ఇండెక్స్ స్థితి: ${indexStatusLabel} (${indexedDocsCount} పత్రాలు · ${kb?.faq_count ?? 0} FAQs · ${processedDocsCount} ప్రాసెస్డ్ గైడ్లు)`
                : `Local Index: ${indexStatusLabel} (${indexedDocsCount} indexed docs · ${kb?.faq_count ?? 0} FAQs · ${processedDocsCount} processed guides)`}
            </span>
          </div>

          {lastCheckedAt && (
            <div style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
              {isTe ? `చివరి తనిఖీ: ${lastCheckedAt}` : `Last check: ${lastCheckedAt}`}
            </div>
          )}
        </div>

        <button
          type="button"
          className="pg-btn-secondary"
          onClick={onOpenStatusModal}
          style={{ fontSize: '12px', padding: '6px 13px' }}
        >
          <Activity size={13} color="var(--accent-primary)" />
          <span>{isTe ? 'సేవా వివరాలు' : 'Service Details'}</span>
        </button>
      </div>
    </div>
  );
};
