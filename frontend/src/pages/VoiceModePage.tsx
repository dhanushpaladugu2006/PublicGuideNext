import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  X,
  Volume2,
  Play,
  AlertCircle,
  Cpu,
  Database,
  Send,
  Download,
  Bot,
} from 'lucide-react';
import { api } from '../lib/api';
import { ChatResponse, Language } from '../types';
import { SourceCard } from '../components/shared/SourceCard';
import { FormattedAnswer } from '../components/shared/FormattedAnswer';
import { useSpeechRecognition, SpeechLangCode } from '../hooks/useSpeechRecognition';

interface VoiceModePageProps {
  language: Language;
  onRecordActivity?: (lang: Language) => void;
}

function AudioWaveBars({ active }: { active: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', height: '26px' }} aria-hidden="true">
      {[0, 1, 2, 3, 4].map((idx) => (
        <div
          key={idx}
          className={`pg-wave-bar ${active ? 'active' : ''}`}
          style={{
            height: active ? undefined : '6px',
            opacity: active ? 1 : 0.32,
            animationDelay: active ? `${idx * 0.12}s` : '0s',
          }}
        />
      ))}
    </div>
  );
}

export const VoiceModePage: React.FC<VoiceModePageProps> = ({ language, onRecordActivity }) => {
  const isTe = language === 'te';

  const defaultSamplePrompt = isTe
    ? 'రైతులకు పీఎం కిసాన్ పథకం కింద ఎంత ఆర్థిక సాయం అందుతుంది?'
    : 'What financial assistance do farmers receive under PM-KISAN?';
  const [customTranscript, setCustomTranscript] = useState<string | null>(null);
  const transcript = customTranscript ?? defaultSamplePrompt;

  const [result, setResult] = useState<ChatResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechRate, setSpeechRate] = useState(1);
  const [speechPitch, setSpeechPitch] = useState(1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceName, setSelectedVoiceName] = useState('');
  const answerRef = useRef<HTMLDivElement>(null);

  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const {
    isSupported: sttSupported,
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
    if (!ttsSupported) return;
    const loadVoices = () => setVoices(window.speechSynthesis.getVoices());
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
      window.speechSynthesis.cancel();
    };
  }, [ttsSupported]);

  useEffect(() => {
    if (!ttsSupported) return;
    const id = setInterval(() => {
      setIsSpeaking(window.speechSynthesis.speaking);
    }, 250);
    return () => clearInterval(id);
  }, [ttsSupported]);

  const stopSpeaking = () => {
    if (!ttsSupported) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  const speakText = (text: string, lang: Language) => {
    if (!ttsSupported || !text.trim()) return;
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/[#*`>_]/g, ' ').replace(/\s+/g, ' ').trim();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = lang === 'te' ? 'te-IN' : 'en-IN';
    if (selectedVoiceName) {
      const found = voices.find((v) => v.name === selectedVoiceName);
      if (found) utterance.voice = found;
    }
    utterance.rate = speechRate;
    utterance.pitch = speechPitch;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const submitVoiceQuery = async (queryOverride?: string) => {
    const q = (queryOverride ?? transcript).trim();
    if (!q || loading) return;

    stopSpeaking();
    setApiError(null);
    setLoading(true);
    onRecordActivity?.(language);

    try {
      const response = await api.askQuestion({
        question: q,
        language,
      });
      setResult(response);
      if (autoSpeak) {
        speakText(response.answer, response.language);
      }
      setTimeout(() => {
        answerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    } catch (err: unknown) {
      setApiError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'సమాధానం పొందడంలో లోపం ఎదురైంది.'
            : 'Failed to process voice query.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleToggleMic = () => {
    stopSpeaking();
    if (isListening) {
      if (speechStatus === 'requesting-permission') {
        cancelListening();
      } else {
        stopListening();
      }
      return;
    }
    startListening({
      baseText: '',
      continuous: false,
      onTranscriptUpdate: (combined) => {
        setCustomTranscript(combined);
      },
      onCancel: () => {
        // Keep previous transcript if user cancels in Voice Mode
      },
    });
  };

  const handleExport = () => {
    if (!result) return;
    const text = [
      'PUBLICGUIDE VOICE MODE REPORT',
      '='.repeat(40),
      `Query: ${transcript}`,
      `Language: ${result.language}`,
      `Source Engine: ${result.source_type}`,
      `Model: ${result.model_used || 'Local BM25'}`,
      '',
      'Answer:',
      result.answer,
      '',
      'Sources:',
      ...result.sources.map((s, idx) => `[${idx + 1}] ${s.title} - ${s.source_url}`),
    ].join('\n');

    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `publicguide_voice_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const presets = [
    { en: 'How do I file a Zero FIR?', te: 'జీరో ఎఫ్.ఐ.ఆర్ ఎలా నమోదు చేయాలి?' },
    { en: 'What is Ayushman Bharat PM-JAY?', te: 'ఆయుష్మాన్ భారత్ పథకం వివరాలు ఏమిటి?' },
    { en: 'How to file an RTI request?', te: 'సమాచార హక్కు (RTI) దరఖాస్తు ఎలా చేయాలి?' },
  ];

  const matchingVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(language === 'te' ? 'te' : 'en')
  );

  return (
    <div className="pg-grid-2 fade-in" style={{ alignItems: 'start' }}>
      {/* Left: Voice Capture & Settings */}
      <div className="pg-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
          <div>
            <span className="pg-badge teal">{isTe ? 'వాయిస్ మోడ్' : 'Voice Mode'}</span>
            <h3 style={{ fontSize: '18px', fontWeight: 700, marginTop: '8px' }}>
              {isTe ? 'మాట్లాడి ప్రశ్న అడగండి' : 'Hands-Free Speech Query'}
            </h3>
            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>
              {isTe
                ? 'మైక్ బటన్ నొక్కి మాట్లాడండి. AI సమాధానాన్ని చదివి వినిపిస్తుంది.'
                : 'Tap the microphone to speak, edit if needed, and hear the grounded answer aloud.'}
            </p>
          </div>

          <div className="pg-segmented">
            {(['en-IN', 'te-IN'] as SpeechLangCode[]).map((code) => (
              <button
                key={code}
                type="button"
                disabled={isListening}
                onClick={() => {
                  setSpeechLang(code);
                  clearSpeechError();
                }}
                className={`pg-segmented-btn ${speechLang === code ? 'active' : ''}`}
                style={{ padding: '4px 10px', fontSize: '11.5px' }}
              >
                {code === 'en-IN' ? 'English' : 'తెలుగు'}
              </button>
            ))}
          </div>
        </div>

        {/* Central Microphone Widget */}
        <div
          style={{
            padding: '24px 16px',
            borderRadius: 'var(--radius-lg)',
            background: isListening
              ? 'linear-gradient(135deg, #fef2f2 0%, #fffbeb 100%)'
              : 'linear-gradient(135deg, #f0fdfa 0%, #eff6ff 100%)',
            border: `1px solid ${isListening ? 'var(--error-border)' : 'var(--teal-border)'}`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '11px',
            textAlign: 'center',
            transition: 'all 0.2s ease',
          }}
        >
          <button
            type="button"
            onClick={handleToggleMic}
            className={isListening ? 'mic-listening-ring' : undefined}
            aria-label={isListening ? 'Stop listening' : 'Start speaking'}
            style={{
              width: '68px',
              height: '68px',
              borderRadius: '50%',
              background: isListening
                ? 'var(--error)'
                : 'linear-gradient(135deg, #0d9488 0%, #2563eb 100%)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 20px rgba(13, 148, 136, 0.28)',
              transition: 'transform 0.15s ease',
            }}
          >
            {isListening ? <Square size={22} /> : <Mic size={26} />}
          </button>

          <AudioWaveBars active={isListening} />

          <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)' }} data-speech-status={speechStatus}>
            {speechStatus === 'requesting-permission'
              ? isTe
                ? 'మైక్రోఫోన్ అనుమతి తనిఖీ చేస్తోంది...'
                : 'Requesting microphone permission...'
              : speechStatus === 'voice-detected'
                ? isTe
                  ? 'స్వరం గుర్తించబడింది...'
                  : 'Voice detected...'
                : speechStatus === 'transcribing'
                  ? isTe
                    ? 'టెక్స్ట్‌గా మారుస్తోంది...'
                    : 'Transcribing speech...'
                  : isListening
                    ? isTe
                      ? 'వింటోంది... ఇప్పుడు మాట్లాడండి'
                      : 'Listening... Speak now'
                    : speechStatus === 'completed'
                      ? isTe
                        ? 'వాయిస్ టెక్స్ట్‌గా నమోదైంది — పంపడానికి సిద్ధంగా ఉంది'
                        : 'Speech transcribed — review below or click Ask AI'
                      : sttSupported
                        ? isTe
                          ? 'మాట్లాడటానికి మైక్ నొక్కండి'
                          : 'Click microphone to start speaking'
                        : isTe
                          ? 'ఈ బ్రౌజర్‌లో వాయిస్ గుర్తింపు లేదు'
                          : 'Speech recognition unavailable in this browser'}
          </div>

          {isListening && micLabel && (
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Mic: {micLabel}
            </div>
          )}

          {interimText && (
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
              {interimText}
            </div>
          )}

          {isListening && (
            <div style={{ display: 'flex', gap: '8px', marginTop: '2px' }}>
              <button
                type="button"
                className="pg-btn-primary"
                style={{ padding: '6px 14px', fontSize: '12px' }}
                onClick={stopListening}
              >
                <Square size={12} /> {isTe ? 'ఆపండి' : 'Stop'}
              </button>
              <button
                type="button"
                className="pg-btn-secondary"
                style={{ padding: '6px 14px', fontSize: '12px' }}
                onClick={cancelListening}
              >
                <X size={12} /> {isTe ? 'రద్దు' : 'Cancel'}
              </button>
            </div>
          )}

          {speechError && (
            <div
              role="alert"
              data-speech-error={speechErrorCode || 'unknown'}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '12px',
                color: 'var(--error)',
                backgroundColor: 'var(--error-subtle)',
                border: '1px solid var(--error-border)',
                padding: '7px 10px',
                borderRadius: 'var(--radius-sm)',
                maxWidth: '100%',
              }}
            >
              <AlertCircle size={14} style={{ flexShrink: 0 }} />
              <span>{speechError}</span>
            </div>
          )}
        </div>

        {/* Editable Transcript Box */}
        <div>
          <label htmlFor="voice-transcript" className="pg-label">
            {isTe ? 'గుర్తించబడిన వాక్యం (సవరించవచ్చు)' : 'Recognized Transcript (Editable)'}
          </label>
          <textarea
            id="voice-transcript"
            className="pg-input"
            rows={3}
            value={transcript}
            onChange={(e) => setCustomTranscript(e.target.value)}
            placeholder={
              isTe
                ? 'గుర్తించబడిన మాటలు ఇక్కడ కనిపిస్తాయి...'
                : 'Your spoken question appears here. You can edit it before submitting...'
            }
          />
        </div>

        {/* Voice Synthesis (TTS) Settings */}
        <div className="pg-surface-muted" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)' }}>
              {isTe ? 'వాయిస్ ప్లేబ్యాక్ సెట్టింగులు' : 'Speech Playback Settings'}
            </span>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={autoSpeak}
                onChange={(e) => setAutoSpeak(e.target.checked)}
                style={{ accentColor: 'var(--teal)' }}
              />
              <span>{isTe ? 'ఆటో-స్పీక్' : 'Auto-speak answer'}</span>
            </label>
          </div>

          <div className="pg-grid-2" style={{ gap: '10px' }}>
            <div>
              <label htmlFor="tts-voice" className="pg-label">
                {isTe ? 'సిస్టమ్ వాయిస్' : 'System Voice'}
              </label>
              <select
                id="tts-voice"
                className="pg-input"
                value={selectedVoiceName}
                onChange={(e) => setSelectedVoiceName(e.target.value)}
              >
                <option value="">Default System Voice</option>
                {matchingVoices.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <div style={{ flex: 1 }}>
                <label htmlFor="tts-rate" className="pg-label">
                  {isTe ? 'వేగం' : 'Speed'} {speechRate.toFixed(1)}×
                </label>
                <input
                  id="tts-rate"
                  type="range"
                  min="0.6"
                  max="1.8"
                  step="0.1"
                  value={speechRate}
                  onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--teal)' }}
                />
              </div>
              <div style={{ flex: 1 }}>
                <label htmlFor="tts-pitch" className="pg-label">
                  {isTe ? 'పిచ్' : 'Pitch'} {speechPitch.toFixed(1)}
                </label>
                <input
                  id="tts-pitch"
                  type="range"
                  min="0.6"
                  max="1.5"
                  step="0.1"
                  value={speechPitch}
                  onChange={(e) => setSpeechPitch(parseFloat(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--teal)' }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Presets */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {presets.map((p) => {
            const label = isTe ? p.te : p.en;
            return (
              <button
                key={p.en}
                type="button"
                onClick={() => {
                  setCustomTranscript(label);
                  void submitVoiceQuery(label);
                }}
                style={{
                  fontSize: '11.5px',
                  fontWeight: 600,
                  padding: '5px 11px',
                  borderRadius: 'var(--radius-pill)',
                  backgroundColor: 'var(--teal-subtle)',
                  border: '1px solid var(--teal-border)',
                  color: 'var(--teal)',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        {apiError && (
          <div
            role="alert"
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--error-subtle)',
              border: '1px solid var(--error-border)',
              color: 'var(--error)',
              fontSize: '12.5px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <AlertCircle size={15} />
            <span>{apiError}</span>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          {isSpeaking && (
            <button type="button" className="pg-btn-secondary" onClick={stopSpeaking}>
              <Square size={13} />
              <span>{isTe ? 'ఆడియో ఆపు' : 'Stop Audio'}</span>
            </button>
          )}
          <button
            type="button"
            className="pg-btn-primary"
            disabled={!transcript.trim() || loading}
            onClick={() => void submitVoiceQuery()}
          >
            <Send size={14} />
            <span>
              {loading
                ? isTe
                  ? 'ప్రాసెస్ చేస్తోంది...'
                  : 'Processing...'
                : isTe
                  ? 'AI ని అడగండి'
                  : 'Ask Voice AI'}
            </span>
          </button>
        </div>
      </div>

      {/* Right: AI Response & Audio Playback */}
      <div
        ref={answerRef}
        className="pg-panel"
        style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px', minHeight: '460px' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--teal)' }}>
              {isTe ? 'AI వాయిస్ సమాధానం' : 'AI Response'}
            </div>
            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px' }}>
              {isTe ? 'సందర్భ-ఆధారిత సమాధానం' : 'Context-grounded answer with audio playback'}
            </div>
          </div>

          {result && (
            <button
              type="button"
              className="pg-btn-secondary"
              style={{ padding: '6px 12px', fontSize: '12px' }}
              onClick={handleExport}
            >
              <Download size={13} color="var(--accent-primary)" />
              <span>{isTe ? 'ఎక్స్‌పోర్ట్' : 'Export'}</span>
            </button>
          )}
        </div>

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px 0' }}>
            <div className="pg-skeleton" style={{ height: '24px', width: '40%' }} />
            <div className="pg-skeleton" style={{ height: '90px', width: '100%' }} />
            <div className="pg-skeleton" style={{ height: '60px', width: '100%' }} />
          </div>
        ) : result ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              {result.source_type === 'gemini' ? (
                <span className="pg-badge green">
                  <Cpu size={11} /> {result.model_used || 'Gemini 3.8 Flash'}
                </span>
              ) : result.source_type === 'backup_llm' ? (
                <span className="pg-badge teal">
                  <Cpu size={11} /> {result.model_used || 'Backup LLM'}
                </span>
              ) : (
                <span className="pg-badge amber">
                  <Database size={11} /> Verified Local Fallback
                </span>
              )}

              {ttsSupported && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {isSpeaking ? (
                    <button
                      type="button"
                      className="pg-btn-secondary"
                      style={{ padding: '5px 12px', fontSize: '12px', borderColor: 'var(--error-border)', color: 'var(--error)' }}
                      onClick={stopSpeaking}
                    >
                      <Square size={12} />
                      <span>{isTe ? 'ఆపు' : 'Stop Speech'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="pg-btn-primary"
                      style={{ padding: '5px 12px', fontSize: '12px' }}
                      onClick={() => speakText(result.answer, result.language)}
                    >
                      <Play size={12} />
                      <span>{isTe ? 'వినండి' : 'Play Speech'}</span>
                    </button>
                  )}
                  <AudioWaveBars active={isSpeaking} />
                </div>
              )}
            </div>

            <div
              className="pg-surface-muted"
              style={{
                padding: '16px',
                backgroundColor: '#ffffff',
                maxHeight: '350px',
                overflowY: 'auto',
              }}
            >
              <FormattedAnswer content={result.answer} />
            </div>

            {result.sources && result.sources.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  {isTe ? 'ధృవీకరించబడిన మూలాలు:' : 'Verified Official Sources:'}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {result.sources.slice(0, 3).map((src) => (
                    <SourceCard key={src.id} source={src} />
                  ))}
                </div>
              </div>
            )}

            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>{result.disclaimer}</div>
          </div>
        ) : (
          <div
            style={{
              flex: 1,
              borderRadius: 'var(--radius-lg)',
              background: 'linear-gradient(135deg, #f8fafc 0%, #f0fdfa 100%)',
              border: '1px dashed var(--teal-border)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '36px 20px',
              textAlign: 'center',
              gap: '10px',
            }}
          >
            <div
              style={{
                width: '46px',
                height: '46px',
                borderRadius: '12px',
                backgroundColor: '#ffffff',
                border: '1px solid var(--teal-border)',
                color: 'var(--teal)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: 'var(--shadow-xs)',
              }}
            >
              {ttsSupported ? <Volume2 size={21} /> : <Bot size={21} />}
            </div>
            <div style={{ fontSize: '14.5px', fontWeight: 700 }}>
              {isTe ? 'ఇంకా సమాధానం లేదు' : 'Ready for Voice Inquiry'}
            </div>
            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', maxWidth: '300px' }}>
              {isTe
                ? 'మైక్రోఫోన్ నొక్కి మాట్లాడండి లేదా శీఘ్ర ప్రశ్న ఎంచుకోండి.'
                : 'Speak using the microphone on the left or click a preset query to receive a spoken answer.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
