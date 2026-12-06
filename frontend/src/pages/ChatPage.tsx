import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Send,
  RotateCcw,
  Copy,
  Check,
  Bot,
  User,
  Sparkles,
  Database,
  Cpu,
  FileText,
  Phone,
  ArrowUpRight,
  Compass,
  Mic,
  Square,
  X,
  AlertCircle,
  Download,
  Volume2,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  ChatMessage,
  ChatResponse,
  Language,
  SourceReference,
  ResponseSource,
  ProceduralGuide,
} from '../types';
import { SourceCard } from '../components/shared/SourceCard';
import { FormattedAnswer } from '../components/shared/FormattedAnswer';
import { useSpeechRecognition, SpeechLangCode } from '../hooks/useSpeechRecognition';

interface ChatPageProps {
  language: Language;
  isActive?: boolean;
  isOfflineFallbackActive?: boolean;
  indexedDocsCount?: number;
  initialQuery?: string;
  onClearInitialQuery?: () => void;
  onRecordActivity?: (lang: Language) => void;
}

interface MessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  source_type?: ResponseSource;
  model_used?: string | null;
  sources?: SourceReference[];
  follow_ups?: string[];
  procedural_guide?: ProceduralGuide | null;
  timestamp: string;
}

function formatNow(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function createWelcomeMessage(language: Language): MessageItem {
  const isTelugu = language === 'te';
  return {
    id: 'welcome',
    role: 'assistant',
    content: isTelugu
      ? 'నమస్కారం! నేను **PublicGuide AI** సహాయకుడిని. భారత ప్రభుత్వ సంక్షేమ పథకాలు, పౌర హక్కులు లేదా దరఖాస్తు విధానాలపై టైప్ చేసి లేదా మైక్ బటన్ నొక్కి మాట్లాడి మీ సందేహాలు అడగండి.'
      : 'Hello! I am **PublicGuide AI**, your citizen services assistant. Type or tap the microphone button to ask about Indian government welfare schemes, statutory rights under India Code, or public service procedures.',
    source_type: 'local_retrieval',
    follow_ups: isTelugu
      ? [
          'రైతులకు ప్రభుత్వం అందించే పథకాలు ఏమిటి?',
          'సమాచార హక్కు చట్టం (RTI) అంటే ఏమిటి?',
          'తెలంగాణలో ఆదాయ ధృవీకరణ పత్రం ఎలా పొందాలి?',
          'విద్యార్థులకు ఉన్న ప్రభుత్వ స్కాలర్‌షిప్‌లు ఏమిటి?',
        ]
      : [
          'What is PM-KISAN and who is eligible?',
          'What government scholarships are available for students?',
          'Someone has stolen money from my UPI account. What should I do?',
          'How can I apply for an income certificate in Telangana?',
        ],
    timestamp: '',
  };
}

export const ChatPage: React.FC<ChatPageProps> = ({
  language,
  isActive = true,
  isOfflineFallbackActive = false,
  indexedDocsCount,
  initialQuery,
  onClearInitialQuery,
  onRecordActivity,
}) => {
  const isTelugu = language === 'te';

  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesRef = useRef<MessageItem[]>(messages);
  const loadingRef = useRef<boolean>(loading);

  const welcomeMessage = createWelcomeMessage(language);
  const displayMessages = [welcomeMessage, ...messages];

  const {
    isSupported: speechSupported,
    isListening,
    status: speechStatus,
    speechLang,
    setSpeechLang,
    micLabel,
    interimText,
    error: speechError,
    errorCode: speechErrorCode,
    clearError: clearSpeechError,
    startListening,
    stopListening,
    cancelListening,
  } = useSpeechRecognition(language);

  useEffect(() => {
    messagesRef.current = messages;
    loadingRef.current = loading;
  }, [messages, loading]);

  useEffect(() => {
    if (!isActive) {
      if (isListening) {
        stopListening();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    }
  }, [isActive, isListening, stopListening]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (messages.length === 0 && !loading) return;
    const el = messagesContainerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, loading]);

  const handleSend = useCallback(
    async (textToSend?: string) => {
      const query = (textToSend !== undefined ? textToSend : inputText).trim();
      if (!query || loadingRef.current) return;

      if (isListening) {
        stopListening();
      }
      clearSpeechError();

      const userMsg: MessageItem = {
        id: `${Date.now()}`,
        role: 'user',
        content: query,
        timestamp: formatNow(),
      };

      const recentHistory: ChatMessage[] = messagesRef.current.slice(-4).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      setMessages((prev) => [...prev, userMsg]);
      setInputText('');
      setLoading(true);
      onRecordActivity?.(language);

      try {
        const response: ChatResponse = await api.askQuestion({
          question: query,
          language,
          history: recentHistory,
        });

        const assistantMsg: MessageItem = {
          id: `${Date.now() + 1}`,
          role: 'assistant',
          content: response.answer,
          source_type: response.source_type,
          model_used: response.model_used,
          sources: response.sources,
          follow_ups: response.follow_up_suggestions,
          procedural_guide: response.procedural_guide,
          timestamp: formatNow(),
        };

        setMessages((prev) => [...prev, assistantMsg]);
      } catch {
        const errorMsg: MessageItem = {
          id: `${Date.now() + 1}`,
          role: 'assistant',
          content: isTelugu
            ? 'క్షమించండి, మీ అభ్యర్థనను ప్రాసెస్ చేయడంలో లోపం ఎదురైంది. దయచేసి బ్యాకెండ్ కనెక్షన్ తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.'
            : 'An error occurred while processing your request. Please verify the backend connection and try again.',
          source_type: 'none',
          timestamp: formatNow(),
        };
        setMessages((prev) => [...prev, errorMsg]);
      } finally {
        setLoading(false);
      }
    },
    [clearSpeechError, inputText, isListening, isTelugu, language, onRecordActivity, stopListening]
  );

  useEffect(() => {
    if (initialQuery && initialQuery.trim()) {
      void handleSend(initialQuery.trim());
      onClearInitialQuery?.();
    }
  }, [handleSend, initialQuery, onClearInitialQuery]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleToggleSpeak = (id: string, text: string) => {
    if (!ttsSupported) return;
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/[#*`>_]/g, ' ').replace(/\s+/g, ' ').trim();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = isTelugu ? 'te-IN' : 'en-IN';
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  };

  const handleExportChat = () => {
    const lines = displayMessages.map((m) => {
      const who = m.role === 'user' ? 'USER' : `PUBLICGUIDE AI (${m.source_type || 'assistant'})`;
      return `[${who}] ${m.timestamp}\n${m.content}`;
    });
    const blob = new Blob([lines.join('\n\n' + '-'.repeat(48) + '\n\n')], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `publicguide_chat_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetConversation = () => {
    if (isListening) cancelListening();
    clearSpeechError();
    setMessages([]);
    setInputText('');
    setShowClearConfirm(false);
  };

  const handleStartMic = () => {
    if (ttsSupported) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
    }
    if (isListening) {
      if (speechStatus === 'requesting-permission') {
        cancelListening();
      } else {
        stopListening();
      }
      return;
    }
    startListening({
      baseText: inputText,
      continuous: true,
      onTranscriptUpdate: (combinedText) => {
        setInputText(combinedText);
      },
      onFinalStop: () => {
        textareaRef.current?.focus();
      },
      onCancel: (restoredBaseText) => {
        setInputText(restoredBaseText);
      },
    });
  };

  const handleStopMic = () => {
    stopListening();
    textareaRef.current?.focus();
  };

  const handleCancelMic = () => {
    cancelListening();
    textareaRef.current?.focus();
  };

  const handleSpeechLangChange = (nextLang: SpeechLangCode) => {
    if (isListening) return;
    setSpeechLang(nextLang);
    clearSpeechError();
  };

  return (
    <div
      className="pg-panel fade-in"
      style={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: '600px',
        height: 'calc(100vh - 165px)',
        maxHeight: '860px',
        overflow: 'hidden',
      }}
    >
      {/* Session Sub-Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          padding: '13px 20px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'linear-gradient(90deg, #ffffff 0%, #f8fafc 100%)',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #2563eb 0%, #0d9488 100%)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 2px 8px rgba(37, 99, 235, 0.25)',
            }}
          >
            <Bot size={18} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-primary)' }}>
                {isTelugu ? 'పౌర సహాయ సంభాషణ' : 'Citizen Assistance Session'}
              </span>
              {isOfflineFallbackActive ? (
                <span className="pg-badge amber" style={{ fontSize: '10.5px', padding: '1px 8px' }}>
                  <Database size={10} />
                  <span>
                    {isTelugu
                      ? `లోకల్ నాలెడ్జ్ మోడ్ (${indexedDocsCount ?? 0} పత్రాలు)`
                      : `Local Knowledge Fallback Active (${indexedDocsCount ?? 0} docs)`}
                  </span>
                </span>
              ) : (
                <span className="pg-badge blue" style={{ fontSize: '10.5px', padding: '1px 8px' }}>
                  {isTelugu ? 'ద్విభాషా AI' : 'Bilingual AI'}
                </span>
              )}
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
              {isTelugu
                ? 'టైప్ చేయండి లేదా మైక్ ద్వారా మాట్లాడండి · అధికారిక ఆధారాలతో సమాధానాలు'
                : 'Type or speak your question · Grounded in verified statutory sources'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {messages.length > 0 && (
            <button
              type="button"
              className="pg-btn-secondary"
              style={{ padding: '6px 12px', fontSize: '12px' }}
              onClick={handleExportChat}
              title={isTelugu ? 'సంభాషణను డౌన్‌లోడ్ చేయండి' : 'Export conversation'}
            >
              <Download size={13} color="var(--accent-primary)" />
              <span>{isTelugu ? 'ఎక్స్‌పోర్ట్' : 'Export'}</span>
            </button>
          )}
          <button
            type="button"
            className="pg-btn-secondary"
            style={{ padding: '6px 12px', fontSize: '12px' }}
            onClick={() => setShowClearConfirm(true)}
            title={isTelugu ? 'కొత్త సంభాషణ ప్రారంభించండి' : 'Reset conversation'}
          >
            <RotateCcw size={13} />
            <span>{isTelugu ? 'రీసెట్' : 'Reset'}</span>
          </button>
        </div>
      </div>

      {/* Messages Stream */}
      <div
        ref={messagesContainerRef}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
          backgroundColor: '#fafbfc',
        }}
      >
        {displayMessages.map((msg) => {
          const isUser = msg.role === 'user';
          const isErrorMsg = msg.source_type === 'none';

          return (
            <div
              key={msg.id}
              style={{
                display: 'flex',
                gap: '10px',
                alignSelf: isUser ? 'flex-end' : 'flex-start',
                maxWidth: isUser ? '82%' : '92%',
                flexDirection: isUser ? 'row-reverse' : 'row',
              }}
            >
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: isUser
                    ? 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)'
                    : '#ffffff',
                  border: isUser ? 'none' : '1px solid var(--accent-border)',
                  color: isUser ? '#ffffff' : 'var(--accent-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  marginTop: '2px',
                  boxShadow: 'var(--shadow-xs)',
                }}
              >
                {isUser ? <User size={15} /> : <Bot size={16} />}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
                <div
                  style={{
                    padding: '14px 17px',
                    borderRadius: isUser ? '18px 4px 18px 18px' : '4px 18px 18px 18px',
                    background: isUser
                      ? 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)'
                      : isErrorMsg
                        ? 'var(--error-subtle)'
                        : '#ffffff',
                    border: isUser
                      ? 'none'
                      : isErrorMsg
                        ? '1px solid var(--error-border)'
                        : '1px solid var(--border-subtle)',
                    color: isUser
                      ? '#ffffff'
                      : isErrorMsg
                        ? 'var(--error)'
                        : 'var(--text-primary)',
                    boxShadow: isUser ? 'var(--shadow-blue)' : 'var(--shadow-xs)',
                    wordBreak: 'break-word',
                  }}
                >
                  {isUser ? (
                    <div style={{ fontSize: '14px', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
                      {msg.content}
                    </div>
                  ) : (
                    <FormattedAnswer content={msg.content} />
                  )}
                </div>

                {/* Assistant Metadata */}
                {!isUser && msg.id !== 'welcome' && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      fontSize: '11.5px',
                      color: 'var(--text-secondary)',
                      padding: '0 2px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {msg.source_type === 'gemini' ? (
                        <span className="pg-badge green">
                          <Cpu size={11} /> {msg.model_used || 'Gemini 3.8 Flash'}
                        </span>
                      ) : msg.source_type === 'backup_llm' ? (
                        <span className="pg-badge teal">
                          <Cpu size={11} /> {msg.model_used || 'Backup LLM'}
                        </span>
                      ) : msg.source_type === 'local_retrieval' ? (
                        <span className="pg-badge amber">
                          <Database size={11} /> Verified Local Fallback
                        </span>
                      ) : null}
                      {msg.timestamp && <span>{msg.timestamp}</span>}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {ttsSupported && (
                        <button
                          type="button"
                          onClick={() => handleToggleSpeak(msg.id, msg.content)}
                          className="pg-btn-secondary"
                          style={{
                            padding: '3px 10px',
                            fontSize: '11.5px',
                            minHeight: '26px',
                            boxShadow: 'none',
                            borderColor: speakingId === msg.id ? 'var(--teal-border)' : undefined,
                            color: speakingId === msg.id ? 'var(--teal)' : undefined,
                          }}
                        >
                          {speakingId === msg.id ? <Square size={11} /> : <Volume2 size={12} />}
                          <span>
                            {speakingId === msg.id
                              ? isTelugu
                                ? 'ఆపు'
                                : 'Stop'
                              : isTelugu
                                ? 'వినండి'
                                : 'Read aloud'}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.content)}
                        className="pg-btn-secondary"
                        style={{
                          padding: '3px 10px',
                          fontSize: '11.5px',
                          minHeight: '26px',
                          boxShadow: 'none',
                        }}
                      >
                        {copiedId === msg.id ? <Check size={12} color="var(--success)" /> : <Copy size={12} />}
                        <span>{copiedId === msg.id ? (isTelugu ? 'కాపీ అయింది' : 'Copied') : (isTelugu ? 'కాపీ' : 'Copy')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Procedural Action Guide */}
                {!isUser && msg.procedural_guide && msg.procedural_guide.has_procedure && (
                  <div
                    style={{
                      padding: '16px',
                      borderRadius: 'var(--radius-lg)',
                      background: 'linear-gradient(180deg, #eff6ff 0%, #ffffff 38%)',
                      border: '1px solid var(--accent-border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                      boxShadow: 'var(--shadow-xs)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        borderBottom: '1px solid var(--accent-border)',
                        paddingBottom: '9px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Compass size={16} color="var(--accent-primary)" />
                        <span style={{ fontWeight: 700, fontSize: '13.5px', color: 'var(--text-primary)' }}>
                          {msg.procedural_guide.title || (isTelugu ? 'దరఖాస్తు & ఫిర్యాదు విధానం' : 'Action Steps & Official Portals')}
                        </span>
                      </div>
                      <span className="pg-badge blue" style={{ fontSize: '10.5px' }}>
                        {isTelugu ? 'చర్య గైడ్' : 'Action Guide'}
                      </span>
                    </div>

                    {msg.procedural_guide.steps && msg.procedural_guide.steps.length > 0 && (
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '7px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          {isTelugu ? 'అనుసరించాల్సిన దశలు:' : 'Steps to Follow:'}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                          {msg.procedural_guide.steps.map((st, sIdx) => (
                            <div key={sIdx} style={{ display: 'flex', gap: '9px', alignItems: 'flex-start', fontSize: '13px', lineHeight: 1.5 }}>
                              <span
                                style={{
                                  backgroundColor: 'var(--accent-primary)',
                                  color: '#ffffff',
                                  width: '20px',
                                  height: '20px',
                                  borderRadius: '50%',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '10.5px',
                                  fontWeight: 700,
                                  flexShrink: 0,
                                  marginTop: '2px',
                                }}
                              >
                                {sIdx + 1}
                              </span>
                              <span>{st}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {msg.procedural_guide.documents_required && msg.procedural_guide.documents_required.length > 0 && (
                      <div style={{ backgroundColor: '#ffffff', padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                        <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                          {isTelugu ? 'అవసరమైన పత్రాలు:' : 'Required Documents Checklist:'}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {msg.procedural_guide.documents_required.map((doc, dIdx) => (
                            <span key={dIdx} className="pg-badge gray" style={{ fontSize: '11.5px' }}>
                              <FileText size={11} color="var(--accent-primary)" /> {doc}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {msg.procedural_guide.action_links && msg.procedural_guide.action_links.length > 0 && (
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '7px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          {isTelugu ? 'అధికారిక పోర్టల్ లింకులు:' : 'Official Action & Submission Portals:'}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
                          {msg.procedural_guide.action_links.map((link, lIdx) => (
                            <a
                              key={lIdx}
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="pg-source-card"
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                textDecoration: 'none',
                              }}
                            >
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 700, fontSize: '12.5px', color: 'var(--accent-primary)' }}>{link.title}</div>
                                {link.description && (
                                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                    {link.description}
                                  </div>
                                )}
                              </div>
                              <ArrowUpRight size={14} color="var(--accent-primary)" style={{ flexShrink: 0, marginLeft: '8px' }} />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {msg.procedural_guide.helplines && msg.procedural_guide.helplines.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--teal)', paddingTop: '6px', borderTop: '1px solid var(--border-subtle)' }}>
                        <Phone size={13} color="var(--teal)" />
                        <span style={{ fontWeight: 600 }}>{msg.procedural_guide.helplines.join(' · ')}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Verified Sources */}
                {!isUser && msg.sources && msg.sources.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '2px' }}>
                    <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      {isTelugu ? 'ధృవీకరించబడిన అధికారిక మూలాలు:' : 'Verified Official References:'}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '8px' }}>
                      {msg.sources.map((src) => (
                        <SourceCard key={src.id} source={src} />
                      ))}
                    </div>
                  </div>
                )}

                {/* Follow-up Suggestion Chips */}
                {!isUser && msg.follow_ups && msg.follow_ups.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                    {msg.follow_ups.map((fu, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => void handleSend(fu)}
                        style={{
                          fontSize: '12px',
                          fontWeight: 500,
                          padding: '6px 12px',
                          borderRadius: 'var(--radius-pill)',
                          backgroundColor: '#ffffff',
                          border: '1px solid var(--accent-border)',
                          color: 'var(--accent-primary)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          boxShadow: 'var(--shadow-xs)',
                          transition: 'background-color 0.15s ease, transform 0.12s ease',
                        }}
                      >
                        <Sparkles size={11} color="var(--accent-primary)" />
                        <span>{fu}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {loading && (
          <div style={{ display: 'flex', gap: '10px', alignSelf: 'flex-start', maxWidth: '75%' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                backgroundColor: '#ffffff',
                border: '1px solid var(--accent-border)',
                color: 'var(--accent-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Bot size={16} />
            </div>
            <div
              style={{
                padding: '12px 16px',
                borderRadius: '4px 18px 18px 18px',
                backgroundColor: '#ffffff',
                border: '1px solid var(--border-subtle)',
                fontSize: '13.5px',
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                boxShadow: 'var(--shadow-xs)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span className="pg-typing-dot" style={{ animationDelay: '0s' }} />
                <span className="pg-typing-dot" style={{ animationDelay: '0.18s' }} />
                <span className="pg-typing-dot" style={{ animationDelay: '0.36s' }} />
              </span>
              <span>{isTelugu ? 'సమాధానం సిద్ధం చేస్తోంది...' : 'Grounding verified answer...'}</span>
            </div>
          </div>
        )}

      </div>

      {/* Composer Area with Integrated Voice-to-Text */}
      <div
        style={{
          padding: '14px 18px',
          borderTop: '1px solid var(--border-subtle)',
          backgroundColor: '#ffffff',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        {/* Active Listening / Permission / Voice Detection Indicator Bar */}
        {isListening && (
          <div
            role="status"
            aria-live="polite"
            data-speech-status={speechStatus}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              padding: '9px 13px',
              borderRadius: 'var(--radius-md)',
              background:
                speechStatus === 'requesting-permission'
                  ? 'linear-gradient(90deg, #eff6ff 0%, #f8fafc 100%)'
                  : 'linear-gradient(90deg, #fef2f2 0%, #fffbeb 100%)',
              border: `1px solid ${
                speechStatus === 'requesting-permission'
                  ? 'var(--accent-border)'
                  : 'var(--error-border)'
              }`,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0, flexWrap: 'wrap' }}>
              <span
                className={`pg-status-dot ${
                  speechStatus === 'requesting-permission' ? 'checking' : 'unhealthy mic-listening-ring'
                }`}
              />
              <span
                style={{
                  fontSize: '12.5px',
                  fontWeight: 700,
                  color:
                    speechStatus === 'requesting-permission'
                      ? 'var(--accent-primary)'
                      : 'var(--error)',
                }}
              >
                {speechStatus === 'requesting-permission'
                  ? isTelugu
                    ? 'మైక్రోఫోన్ అనుమతి తనిఖీ చేస్తోంది...'
                    : 'Requesting microphone permission...'
                  : speechStatus === 'voice-detected'
                    ? isTelugu
                      ? `స్వరం గుర్తించబడింది (${speechLang === 'te-IN' ? 'తెలుగు' : 'EN'})...`
                      : `Voice detected (${speechLang})...`
                    : speechStatus === 'transcribing'
                      ? isTelugu
                        ? `టెక్స్ట్‌గా మారుస్తోంది (${speechLang === 'te-IN' ? 'తెలుగు' : 'EN'})...`
                        : `Transcribing (${speechLang})...`
                      : speechLang === 'te-IN'
                        ? 'తెలుగులో వింటోంది... మాట్లాడండి'
                        : 'Listening in English... Speak now'}
              </span>
              {micLabel && (
                <span
                  style={{
                    fontSize: '11px',
                    color: 'var(--text-secondary)',
                    backgroundColor: '#ffffff',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '999px',
                    padding: '1px 8px',
                  }}
                >
                  Mic: {micLabel}
                </span>
              )}
              {interimText && (
                <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                  “{interimText}”
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={handleStopMic}
                className="pg-btn-primary"
                style={{ padding: '5px 13px', fontSize: '12px' }}
                title={isTelugu ? 'రికార్డింగ్ ఆపి టెక్స్ట్ ఉంచండి' : 'Stop listening and keep text'}
              >
                <Square size={11} />
                <span>{isTelugu ? 'ఆపండి' : 'Stop'}</span>
              </button>
              <button
                type="button"
                onClick={handleCancelMic}
                className="pg-btn-secondary"
                style={{ padding: '5px 11px', fontSize: '12px' }}
                title={isTelugu ? 'వాయిస్ ఇన్‌పుట్ రద్దు చేయండి' : 'Cancel voice input'}
              >
                <X size={12} />
                <span>{isTelugu ? 'రద్దు' : 'Cancel'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Speech Transcription Completed Confirmation */}
        {speechStatus === 'completed' && !isListening && !speechError && (
          <div
            role="status"
            data-speech-status="completed"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              padding: '6px 12px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--success-subtle)',
              border: '1px solid var(--success-border)',
              color: 'var(--success)',
              fontSize: '12px',
            }}
          >
            <span>
              {isTelugu
                ? 'వాయిస్ టెక్స్ట్‌గా నమోదైంది — పంపే ముందు సవరించవచ్చు.'
                : 'Speech transcribed — review or edit below before clicking Send.'}
            </span>
            <button
              type="button"
              onClick={clearSpeechError}
              aria-label="Dismiss transcription status"
              style={{ color: 'var(--success)', padding: '2px' }}
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Speech Recognition Error / Diagnostic Alert */}
        {speechError && (
          <div
            role="alert"
            data-speech-error={speechErrorCode || 'unknown'}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              padding: '8px 12px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor:
                speechErrorCode === 'no-speech' || speechErrorCode === 'no-match'
                  ? 'var(--warning-subtle)'
                  : 'var(--error-subtle)',
              border: `1px solid ${
                speechErrorCode === 'no-speech' || speechErrorCode === 'no-match'
                  ? 'var(--warning-border)'
                  : 'var(--error-border)'
              }`,
              color:
                speechErrorCode === 'no-speech' || speechErrorCode === 'no-match'
                  ? 'var(--warning)'
                  : 'var(--error)',
              fontSize: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flex: '1 1 240px' }}>
              <AlertCircle size={14} style={{ flexShrink: 0 }} />
              <span>{speechError}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {speechErrorCode !== 'unsupported-browser' &&
                speechErrorCode !== 'insecure-context' && (
                  <button
                    type="button"
                    onClick={handleStartMic}
                    className="pg-btn-secondary"
                    style={{ padding: '3px 9px', fontSize: '11.5px' }}
                  >
                    {isTelugu ? 'మళ్లీ ప్రయత్నించండి' : 'Retry Mic'}
                  </button>
                )}
              <button
                type="button"
                onClick={clearSpeechError}
                aria-label="Dismiss speech error"
                style={{ color: 'inherit', padding: '2px' }}
              >
                <X size={13} />
              </button>
            </div>
          </div>
        )}

        {/* Composer Input Bar */}
        <div
          style={{
            display: 'flex',
            gap: '8px',
            alignItems: 'flex-end',
            backgroundColor: 'var(--bg-secondary)',
            border: `1.5px solid ${isListening ? 'var(--error-dot)' : 'var(--border-subtle)'}`,
            borderRadius: 'var(--radius-lg)',
            padding: '8px 10px 8px 14px',
            boxShadow: 'var(--shadow-xs)',
            transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
          }}
        >
          <textarea
            ref={textareaRef}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            aria-label={isTelugu ? 'మీ ప్రశ్నను ఇక్కడ టైప్ చేయండి' : 'Type or speak your question'}
            placeholder={
              isTelugu
                ? 'మీ ప్రశ్నను టైప్ చేయండి లేదా మైక్ నొక్కి మాట్లాడండి... (Enter తో పంపండి)'
                : 'Type or click the mic to speak in English or Telugu... (Enter to submit)'
            }
            rows={1}
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              backgroundColor: 'transparent',
              resize: 'none',
              maxHeight: '120px',
              minHeight: '26px',
              lineHeight: 1.5,
              padding: '4px 0',
              color: 'var(--text-primary)',
            }}
          />

          {/* Compact Speech Recognition Language Switcher */}
          <div
            className="pg-segmented"
            style={{ padding: '2px', backgroundColor: '#ffffff', flexShrink: 0 }}
            title={isTelugu ? 'వాయిస్ గుర్తింపు భాష' : 'Speech recognition language'}
          >
            <button
              type="button"
              disabled={isListening}
              onClick={() => handleSpeechLangChange('en-IN')}
              className={`pg-segmented-btn ${speechLang === 'en-IN' ? 'active' : ''}`}
              style={{ padding: '4px 8px', fontSize: '11px' }}
            >
              EN
            </button>
            <button
              type="button"
              disabled={isListening}
              onClick={() => handleSpeechLangChange('te-IN')}
              className={`pg-segmented-btn ${speechLang === 'te-IN' ? 'active' : ''}`}
              style={{ padding: '4px 8px', fontSize: '11px' }}
            >
              తె
            </button>
          </div>

          {/* Microphone Start / Stop Button */}
          <button
            type="button"
            onClick={handleStartMic}
            disabled={loading}
            aria-label={
              isListening
                ? isTelugu
                  ? 'మైక్రోఫోన్ ఆపండి'
                  : 'Stop voice recording'
                : isTelugu
                  ? 'వాయిస్ ఇన్‌పుట్ ప్రారంభించండి'
                  : 'Start voice-to-text input'
            }
            title={
              !speechSupported
                ? isTelugu
                  ? 'ఈ బ్రౌజర్‌లో వాయిస్ గుర్తింపు అందుబాటులో లేదు'
                  : 'Browser speech recognition unavailable (click for info)'
                : isListening
                  ? isTelugu
                    ? 'వింటున్నారు — ఆపడానికి క్లిక్ చేయండి'
                    : 'Listening — click to stop'
                  : isTelugu
                    ? 'మాట్లాడి టైప్ చేయండి'
                    : 'Speak your question (Voice-to-Text)'
            }
            className={isListening ? 'mic-listening-ring' : undefined}
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              backgroundColor: isListening ? 'var(--error)' : 'var(--accent-subtle)',
              color: isListening ? '#ffffff' : 'var(--accent-primary)',
              border: `1px solid ${isListening ? 'var(--error)' : 'var(--accent-border)'}`,
              transition: 'all 0.15s ease',
            }}
          >
            {isListening ? <Square size={14} /> : <Mic size={16} />}
          </button>

          {/* Send Button */}
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={!inputText.trim() || loading}
            className="pg-btn-primary"
            style={{
              padding: '8px 16px',
              height: '36px',
              flexShrink: 0,
            }}
            title={isTelugu ? 'సందేశం పంపండి' : 'Send Message'}
          >
            <Send size={14} />
            <span>{isTelugu ? 'పంపండి' : 'Send'}</span>
          </button>
        </div>

        <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', textAlign: 'center' }}>
          {isTelugu
            ? 'వాయిస్ టెక్స్ట్‌ను పంపే ముందు మీరు ఎడిట్ చేయవచ్చు · సమాచారం అవగాహన కోసం మాత్రమే.'
            : 'Review or edit transcribed speech before sending · Grounded AI citizen assistance.'}
        </div>
      </div>

      {/* Reset Confirmation Modal */}
      {showClearConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.4)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 110,
            padding: '20px',
          }}
        >
          <div className="pg-panel fade-in" style={{ maxWidth: '380px', width: '100%', textAlign: 'center', padding: '24px', boxShadow: 'var(--shadow-lg)' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '8px' }}>
              {isTelugu ? 'సంభాషణను రీసెట్ చేయాలా?' : 'Reset Conversation?'}
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '18px' }}>
              {isTelugu
                ? 'ప్రస్తుత సంభాషణ చరిత్ర క్లియర్ చేయబడుతుంది.'
                : 'This will clear the current chat history and start a fresh session.'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px' }}>
              <button type="button" className="pg-btn-secondary" onClick={() => setShowClearConfirm(false)}>
                {isTelugu ? 'రద్దు' : 'Cancel'}
              </button>
              <button
                type="button"
                className="pg-btn-primary"
                style={{ background: 'var(--error)', borderColor: 'var(--error)', boxShadow: 'none' }}
                onClick={handleResetConversation}
              >
                {isTelugu ? 'అవును, రీసెట్ చేయి' : 'Yes, Reset'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
