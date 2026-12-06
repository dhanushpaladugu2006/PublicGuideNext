import React, { useState, useEffect, useCallback } from 'react';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { Footer } from './components/layout/Footer';
import { StatusModal } from './components/shared/StatusModal';
import { PrivacyHelpModal } from './components/shared/PrivacyHelpModal';
import { DashboardPage } from './pages/DashboardPage';
import { ChatPage } from './pages/ChatPage';
import { VoiceModePage } from './pages/VoiceModePage';
import { SchemesPage } from './pages/SchemesPage';
import { LegalGuidePage } from './pages/LegalGuidePage';
import { DocumentsPage } from './pages/DocumentsPage';
import { TranslationPage } from './pages/TranslationPage';
import { useSessionActivity, ActivityKind } from './hooks/useSessionActivity';
import { api } from './lib/api';
import {
  AppSection,
  Language,
  LegalResourceItem,
  SchemeItem,
  SystemHealthResponse,
} from './types';

const SECTION_HEADINGS: Record<
  Exclude<AppSection, 'dashboard'>,
  { title: string; titleTe: string; subtitle: string; subtitleTe: string }
> = {
  assistant: {
    title: 'AI Assistant',
    titleTe: 'AI సహాయకుడు',
    subtitle: 'Ask questions in English or Telugu by typing or using the microphone.',
    subtitleTe: 'ఇంగ్లీష్ లేదా తెలుగులో టైప్ చేసి లేదా మైక్ ద్వారా మాట్లాడి ప్రశ్నలు అడగండి.',
  },
  schemes: {
    title: 'Scheme Finder',
    titleTe: 'పథకాల అన్వేషణ',
    subtitle: 'Evaluate government welfare schemes based on your citizen profile.',
    subtitleTe: 'మీ ప్రొఫైల్ వివరాల ఆధారంగా ప్రభుత్వ సంక్షేమ పథకాలను పరిశీలించండి.',
  },
  legal: {
    title: 'Legal Guides',
    titleTe: 'చట్టపరమైన గైడ్లు',
    subtitle: 'Statutory citizen rights, step-by-step procedures, and official India Code links.',
    subtitleTe: 'పౌర హక్కులు, దశలవారీ విధానాలు మరియు అధికారిక ఇండియా కోడ్ లింకులు.',
  },
  documents: {
    title: 'Document Desk',
    titleTe: 'పత్రాల డెస్క్',
    subtitle: 'Upload official PDF or DOCX notices for structured citizen summaries.',
    subtitleTe: 'అధికారిక PDF లేదా DOCX పత్రాలను అప్‌లోడ్ చేసి సులభమైన సారాంశాన్ని పొందండి.',
  },
  translate: {
    title: 'Translation',
    titleTe: 'అనువాదం',
    subtitle: 'Translate notices and civic queries between English and Telugu.',
    subtitleTe: 'ఇంగ్లీష్ మరియు తెలుగు మధ్య ప్రభుత్వ సమాచారాన్ని ఖచ్చితంగా అనువదించండి.',
  },
  voice: {
    title: 'Voice Mode',
    titleTe: 'వాయిస్ మోడ్',
    subtitle: 'Hands-free voice questions with spoken audio responses.',
    subtitleTe: 'మాట్లాడి ప్రశ్నలు అడగండి, AI మీకు పలికి సమాధానం వినిపిస్తుంది.',
  },
};

export const App: React.FC = () => {
  const [activeSection, setActiveSection] = useState<AppSection>('dashboard');
  const [language, setLanguage] = useState<Language>('en');
  const [health, setHealth] = useState<SystemHealthResponse | null>(null);
  const [backendReachable, setBackendReachable] = useState<boolean>(true);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [isPrivacyModalOpen, setIsPrivacyModalOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [schemes, setSchemes] = useState<SchemeItem[]>([]);
  const [legalResources, setLegalResources] = useState<LegalResourceItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [selectedLegalCategory, setSelectedLegalCategory] = useState<string>('All');
  const [chatInitialQuery, setChatInitialQuery] = useState<string | undefined>(undefined);

  const { activities, recordActivity, clearActivity } = useSessionActivity();

  useEffect(() => {
    let active = true;

    const loadHealth = async () => {
      try {
        const data = await api.getHealth();
        if (active) {
          setHealth(data);
          setBackendReachable(true);
          setLastCheckedAt(
            new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          );
        }
      } catch {
        if (active) {
          setBackendReachable(false);
        }
      }
    };

    const loadCatalog = async () => {
      setLoadingCatalog(true);
      try {
        const [schemesData, legalData] = await Promise.all([
          api.getSchemes(),
          api.searchLegal(undefined, undefined, 'en'),
        ]);
        if (active) {
          setSchemes(schemesData);
          setLegalResources(legalData.resources);
          setCatalogError(null);
        }
      } catch (err: unknown) {
        if (active) {
          setCatalogError(
            err instanceof Error
              ? err.message
              : 'Unable to reach backend knowledge endpoints.'
          );
        }
      } finally {
        if (active) setLoadingCatalog(false);
      }
    };

    void loadHealth();
    void loadCatalog();
    const interval = setInterval(() => {
      void loadHealth();
    }, 30000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const handleNavigate = useCallback(
    (section: AppSection, query?: string, legalCategory?: string) => {
      if (query) {
        setChatInitialQuery(query);
      }
      if (section === 'legal') {
        setSelectedLegalCategory(legalCategory || 'All');
      }
      setActiveSection(section);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleAskAI = useCallback((question: string) => {
    setChatInitialQuery(question);
    setActiveSection('assistant');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleClearInitialQuery = useCallback(() => {
    setChatInitialQuery(undefined);
  }, []);

  const makeActivityRecorder = useCallback(
    (kind: ActivityKind) => (lang: Language) => recordActivity(kind, lang),
    [recordActivity]
  );

  const isTe = language === 'te';
  const sectionHeading =
    activeSection !== 'dashboard' ? SECTION_HEADINGS[activeSection] : null;

  return (
    <div className="pg-shell">
      <div className="pg-container">
        {/* Unified Global Header */}
        <Header
          onSelectHome={() => handleNavigate('dashboard')}
          language={language}
          onSelectLanguage={setLanguage}
          health={health}
          backendReachable={backendReachable}
          onOpenStatusModal={() => setIsStatusModalOpen(true)}
          onOpenPrivacyModal={() => setIsPrivacyModalOpen(true)}
          onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
          schemes={schemes}
          legalResources={legalResources}
          onQuickNavigate={handleNavigate}
        />

        {/* 2-Column Workspace: 240px Slim Grouped Sidebar + Fluid Main Workspace */}
        <div className="pg-workspace-grid">
          <Sidebar
            activeSection={activeSection}
            onSelect={(sec) => handleNavigate(sec)}
            language={language}
            isMobileOpen={isMobileSidebarOpen}
            onCloseMobile={() => setIsMobileSidebarOpen(false)}
            onOpenStatusModal={() => setIsStatusModalOpen(true)}
            onOpenPrivacyModal={() => setIsPrivacyModalOpen(true)}
          />

          <main className="pg-main-col">
            {sectionHeading && (
              <div style={{ padding: '2px 4px' }}>
                <h1 style={{ fontSize: 'clamp(21px, 2.3vw, 25px)', fontWeight: 800, lineHeight: 1.2 }}>
                  {isTe ? sectionHeading.titleTe : sectionHeading.title}
                </h1>
                <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  {isTe ? sectionHeading.subtitleTe : sectionHeading.subtitle}
                </p>
              </div>
            )}

            {activeSection === 'dashboard' && (
              <DashboardPage
                language={language}
                health={health}
                backendReachable={backendReachable}
                lastCheckedAt={lastCheckedAt}
                schemes={schemes}
                legalResources={legalResources}
                loadingData={loadingCatalog}
                dataError={catalogError}
                activities={activities}
                onClearActivity={clearActivity}
                onNavigate={handleNavigate}
                onOpenStatusModal={() => setIsStatusModalOpen(true)}
              />
            )}

            {/* Keep ChatPage mounted to preserve conversation state */}
            <div style={{ display: activeSection === 'assistant' ? 'block' : 'none' }}>
              <ChatPage
                language={language}
                isActive={activeSection === 'assistant'}
                isOfflineFallbackActive={Boolean(
                  health &&
                  !(health.ai_provider?.is_available && health.ai_provider?.is_configured) &&
                  !(health.backup_ai_provider?.is_available && health.backup_ai_provider?.is_configured)
                )}
                indexedDocsCount={health?.local_knowledge_base?.searchable_documents_count}
                initialQuery={chatInitialQuery}
                onClearInitialQuery={handleClearInitialQuery}
                onRecordActivity={makeActivityRecorder('chat')}
              />
            </div>

            {activeSection === 'schemes' && (
              <SchemesPage
                language={language}
                onAskAI={handleAskAI}
                onRecordActivity={makeActivityRecorder('scheme')}
              />
            )}

            {activeSection === 'legal' && (
              <LegalGuidePage
                language={language}
                initialCategory={selectedLegalCategory}
                onAskAI={handleAskAI}
                onRecordActivity={makeActivityRecorder('legal')}
              />
            )}

            {activeSection === 'documents' && (
              <DocumentsPage
                language={language}
                onRecordActivity={makeActivityRecorder('document')}
              />
            )}

            {activeSection === 'translate' && (
              <TranslationPage
                language={language}
                onRecordActivity={makeActivityRecorder('translate')}
              />
            )}

            {activeSection === 'voice' && (
              <VoiceModePage
                language={language}
                onRecordActivity={makeActivityRecorder('voice')}
              />
            )}
          </main>
        </div>
      </div>

      <Footer
        language={language}
        onOpenPrivacyModal={() => setIsPrivacyModalOpen(true)}
      />

      <StatusModal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        health={health}
        lastCheckedAt={lastCheckedAt}
      />

      <PrivacyHelpModal
        isOpen={isPrivacyModalOpen}
        onClose={() => setIsPrivacyModalOpen(false)}
        language={language}
        activityCount={activities.length}
        onClearSessionHistory={clearActivity}
      />
    </div>
  );
};

export default App;
