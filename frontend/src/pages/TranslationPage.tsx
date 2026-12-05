import React, { useState } from 'react';
import {
  Languages,
  ArrowRightLeft,
  Copy,
  Check,
  Cpu,
  Database,
  AlertCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { Language, TranslationResponse } from '../types';

interface TranslationPageProps {
  language: Language;
  onRecordActivity?: (lang: Language) => void;
}

export const TranslationPage: React.FC<TranslationPageProps> = ({
  language: defaultLang,
  onRecordActivity,
}) => {
  const isTelugu = defaultLang === 'te';

  const [sourceLang, setSourceLang] = useState<Language>('en');
  const [targetLang, setTargetLang] = useState<Language>('te');
  const [inputText, setInputText] = useState('');
  const [translationResult, setTranslationResult] = useState<TranslationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const sampleTexts = {
    en: [
      'Every citizen has the legal right to inspect public authority records under the RTI Act, 2005.',
      'Under PM-KISAN, eligible landholder farmer families receive ₹6,000 annually in three equal installments.',
      'An FIR can be registered at any police station irrespective of territorial jurisdiction as a Zero FIR.',
    ],
    te: [
      'రైతు కుటుంబాలందరికీ సంవత్సరానికి ₹6,000 చొప్పున పెట్టుబడి సాయం నేరుగా బ్యాంక్ ఖాతాలో జమ అవుతుంది.',
      'సమాచార హక్కు చట్టం కింద దరఖాస్తు చేసిన 30 రోజుల్లోగా ప్రభుత్వ అధికారులు సమాధానం ఇవ్వాలి.',
      'వినియోగదారుల ఫోరంలో ఈ-దాఖిల్ పోర్టల్ ద్వారా ఆన్‌లైన్‌లో ఫిర్యాదు దాఖలు చేయవచ్చు.',
    ],
  };

  const handleSwap = () => {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
    setErrorMsg(null);
    if (translationResult) {
      setInputText(translationResult.translated_text);
      setTranslationResult(null);
    }
  };

  const handleTranslate = async (textToTranslate?: string) => {
    const text = (textToTranslate ?? inputText).trim();
    if (!text || loading) return;

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.translate({
        text,
        source_language: sourceLang,
        target_language: targetLang,
      });
      setTranslationResult(res);
      onRecordActivity?.(sourceLang);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isTelugu
            ? 'అనువాదం చేయడంలో లోపం ఎదురైంది.'
            : 'Translation failed. Please verify backend connectivity.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!translationResult) return;
    navigator.clipboard?.writeText(translationResult.translated_text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Direction Bar */}
      <div
        className="pg-panel"
        style={{
          padding: '14px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          background: 'linear-gradient(90deg, #ffffff 0%, #f0fdfa 100%)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span className="pg-badge blue" style={{ fontSize: '12.5px', padding: '5px 12px' }}>
            {sourceLang === 'en' ? 'English' : 'తెలుగు (Telugu)'}
          </span>

          <button
            type="button"
            onClick={handleSwap}
            className="pg-btn-secondary"
            style={{ padding: '6px 13px', fontSize: '12px' }}
            title="Swap source and target languages"
          >
            <ArrowRightLeft size={13} color="var(--teal)" />
            <span>{isTelugu ? 'భాష మార్చు' : 'Swap'}</span>
          </button>

          <span className="pg-badge teal" style={{ fontSize: '12.5px', padding: '5px 12px' }}>
            {targetLang === 'en' ? 'English' : 'తెలుగు (Telugu)'}
          </span>
        </div>

        <span className="pg-badge teal">
          <Languages size={12} />
          {sourceLang === 'en' ? 'EN → TE' : 'TE → EN'}
        </span>
      </div>

      {/* Dual Column Translator */}
      <div className="pg-grid-2">
        {/* Source Panel */}
        <div className="pg-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}>
            <span>{sourceLang === 'en' ? 'Source Text (English)' : 'మూల పాఠం (తెలుగు)'}</span>
            <span>{inputText.length} / 5000</span>
          </div>

          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              sourceLang === 'en'
                ? 'Type or paste government notice, legal query, or public service text...'
                : 'ప్రభుత్వ నోటీసు లేదా సమాచారాన్ని ఇక్కడ టైప్ చేయండి...'
            }
            rows={7}
            maxLength={5000}
            className="pg-input"
            style={{ resize: 'vertical', lineHeight: 1.6 }}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            <span style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', alignSelf: 'center' }}>
              {isTelugu ? 'నమూనా:' : 'Samples:'}
            </span>
            {sampleTexts[sourceLang].map((s, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setInputText(s);
                  void handleTranslate(s);
                }}
                style={{
                  fontSize: '11.5px',
                  fontWeight: 500,
                  padding: '4px 10px',
                  borderRadius: 'var(--radius-pill)',
                  backgroundColor: 'var(--teal-subtle)',
                  border: '1px solid var(--teal-border)',
                  color: 'var(--teal)',
                  textAlign: 'left',
                }}
              >
                {s.slice(0, 36)}...
              </button>
            ))}
          </div>

          {errorMsg && (
            <div
              role="alert"
              style={{
                padding: '9px 12px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--error-subtle)',
                border: '1px solid var(--error-border)',
                color: 'var(--error)',
                fontSize: '12.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '7px',
              }}
            >
              <AlertCircle size={14} />
              <span>{errorMsg}</span>
            </div>
          )}

          <div style={{ marginTop: 'auto', paddingTop: '6px', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={() => void handleTranslate()}
              disabled={!inputText.trim() || loading}
              className="pg-btn-primary"
            >
              {loading
                ? isTelugu
                  ? 'అనువదిస్తోంది...'
                  : 'Translating...'
                : isTelugu
                  ? 'అనువదించండి'
                  : 'Translate'}
            </button>
          </div>
        </div>

        {/* Target Output Panel */}
        <div className="pg-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px', minHeight: '280px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--teal)' }}>
              {targetLang === 'en' ? 'English Translation' : 'తెలుగు అనువాదం'}
            </span>

            {translationResult && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {translationResult.provider_used === 'gemini' ? (
                  <span className="pg-badge green">
                    <Cpu size={11} /> Gemini 3.8 Flash
                  </span>
                ) : translationResult.provider_used === 'backup_llm' ? (
                  <span className="pg-badge teal">
                    <Cpu size={11} /> Backup LLM
                  </span>
                ) : (
                  <span className="pg-badge amber">
                    <Database size={11} /> Offline Lexicon
                  </span>
                )}

                <button
                  type="button"
                  onClick={handleCopy}
                  className="pg-btn-secondary"
                  style={{ padding: '4px 10px', fontSize: '11.5px' }}
                >
                  {copied ? <Check size={12} color="var(--success)" /> : <Copy size={12} />}
                  <span>{copied ? (isTelugu ? 'కాపీ అయింది' : 'Copied') : (isTelugu ? 'కాపీ' : 'Copy')}</span>
                </button>
              </div>
            )}
          </div>

          <div
            style={{
              flex: 1,
              padding: '15px 16px',
              fontSize: '14.5px',
              lineHeight: 1.7,
              color: 'var(--text-primary)',
              whiteSpace: 'pre-wrap',
              minHeight: '190px',
              borderRadius: 'var(--radius-md)',
              backgroundColor: translationResult ? 'var(--teal-subtle)' : 'var(--bg-secondary)',
              border: `1px solid ${translationResult ? 'var(--teal-border)' : 'var(--border-subtle)'}`,
            }}
          >
            {loading ? (
              <div style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 0' }}>
                <span style={{ display: 'inline-flex', gap: '4px' }}>
                  <span className="pg-typing-dot" style={{ animationDelay: '0s' }} />
                  <span className="pg-typing-dot" style={{ animationDelay: '0.18s' }} />
                  <span className="pg-typing-dot" style={{ animationDelay: '0.36s' }} />
                </span>
                <span>{isTelugu ? 'అనువాదం చేస్తోంది...' : 'Generating natural translation...'}</span>
              </div>
            ) : translationResult ? (
              translationResult.translated_text
            ) : (
              <span style={{ color: 'var(--text-tertiary)' }}>
                {isTelugu ? 'అనువాదం ఇక్కడ కనిపిస్తుంది...' : 'Translated text will appear here...'}
              </span>
            )}
          </div>

          {translationResult && (
            <div style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', borderTop: '1px solid var(--border-subtle)', paddingTop: '8px' }}>
              {translationResult.note}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
