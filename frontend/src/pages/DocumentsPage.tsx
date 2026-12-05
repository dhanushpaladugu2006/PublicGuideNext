import React, { useState, useRef } from 'react';
import {
  FileText,
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Cpu,
  Database,
  ArrowRight,
  Download,
} from 'lucide-react';
import { api } from '../lib/api';
import { DocumentSummaryResponse, Language } from '../types';

interface DocumentsPageProps {
  language: Language;
  onRecordActivity?: (lang: Language) => void;
}

export const DocumentsPage: React.FC<DocumentsPageProps> = ({ language, onRecordActivity }) => {
  const isTelugu = language === 'te';

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<DocumentSummaryResponse | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processSelectedFile(e.target.files[0]);
    }
  };

  const processSelectedFile = (file: File) => {
    setErrorMsg(null);
    setResult(null);

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'pdf' && ext !== 'docx') {
      setErrorMsg(
        isTelugu
          ? 'దయచేసి PDF (.pdf) లేదా Word (.docx) ఫైల్‌ను మాత్రమే అప్‌లోడ్ చేయండి.'
          : 'Unsupported file type. Please upload a PDF (.pdf) or Word document (.docx).'
      );
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg(
        isTelugu
          ? 'ఫైల్ పరిమాణం 10 MB కంటే ఎక్కువగా ఉంది.'
          : 'File size exceeds maximum permitted limit of 10 MB.'
      );
      return;
    }

    setSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleSubmit = async () => {
    if (!selectedFile || loading) return;

    setLoading(true);
    setErrorMsg(null);

    try {
      const summaryRes = await api.summarizeDocument(selectedFile, language);
      setResult(summaryRes);
      onRecordActivity?.(language);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Failed to process and summarize document.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleExportReport = () => {
    if (!result) return;
    const content = [
      'PUBLICGUIDE DOCUMENT SUMMARY REPORT',
      '='.repeat(44),
      `File: ${result.filename}`,
      `Type: ${result.file_type.toUpperCase()} | Pages: ${result.page_count} | Words: ${result.word_count}`,
      `Language: ${result.language} | Source Engine: ${result.source_type}`,
      '',
      'EXECUTIVE SUMMARY:',
      result.summary,
      '',
      'KEY POINTS:',
      ...result.key_points.map((k, i) => `${i + 1}. ${k}`),
      '',
      'ACTION ITEMS:',
      ...result.action_items.map((a, i) => `${i + 1}. ${a}`),
      '',
      'DEADLINES & FEES:',
      ...result.deadlines_or_fees.map((d, i) => `${i + 1}. ${d}`),
      '',
      result.disclaimer,
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `doc_summary_${result.filename.split('.')[0]}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="pg-grid-2 fade-in" style={{ alignItems: 'start' }}>
      {/* Upload Card */}
      <div className="pg-panel" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <span className="pg-badge blue">{isTelugu ? 'పత్రాల డెస్క్' : 'Document Desk'}</span>
          <h3 style={{ fontSize: '18px', fontWeight: 700, marginTop: '8px' }}>
            {isTelugu ? 'PDF లేదా DOCX అప్‌లోడ్ చేయండి' : 'Upload Official Document'}
          </h3>
          <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '3px' }}>
            {isTelugu
              ? 'ప్రభుత్వ నోటిఫికేషన్లు, గెజిట్ పత్రాలు అప్‌లోడ్ చేసి సారాంశం మరియు గడువు తేదీలు పొందండి.'
              : 'Upload gazettes, circulars, or legal notices (.pdf or .docx up to 10 MB) for structured takeaways.'}
          </p>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
          }}
          style={{
            border: `2px dashed ${
              isDragOver
                ? 'var(--accent-primary)'
                : selectedFile
                  ? 'var(--success)'
                  : 'var(--accent-border)'
            }`,
            borderRadius: 'var(--radius-lg)',
            padding: '38px 20px',
            background: isDragOver
              ? 'var(--accent-subtle)'
              : selectedFile
                ? 'var(--success-subtle)'
                : 'linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%)',
            cursor: 'pointer',
            transition: 'all 0.18s ease',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '11px',
            textAlign: 'center',
          }}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".pdf,.docx"
            style={{ display: 'none' }}
          />

          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '50%',
              backgroundColor: '#ffffff',
              border: `1px solid ${selectedFile ? 'var(--success-border)' : 'var(--accent-border)'}`,
              boxShadow: 'var(--shadow-sm)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: selectedFile ? 'var(--success)' : 'var(--accent-primary)',
            }}
          >
            {selectedFile ? <FileText size={24} /> : <UploadCloud size={24} />}
          </div>

          <div>
            <div style={{ fontSize: '14.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
              {selectedFile
                ? selectedFile.name
                : isTelugu
                  ? 'ఫైల్‌ను ఇక్కడ డ్రాగ్ చేయండి లేదా క్లిక్ చేయండి'
                  : 'Click to select or drag & drop document'}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
              {selectedFile
                ? `${(selectedFile.size / 1024).toFixed(1)} KB · Ready for AI analysis`
                : isTelugu
                  ? 'PDF లేదా DOCX మాత్రమే (గరిష్టం 10 MB)'
                  : 'Supported formats: PDF and DOCX up to 10 MB'}
            </div>
          </div>
        </div>

        {errorMsg && (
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
            <AlertTriangle size={15} style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {selectedFile ? (
            <button
              type="button"
              className="pg-btn-secondary"
              style={{ fontSize: '12px', padding: '7px 12px' }}
              onClick={() => {
                setSelectedFile(null);
                setResult(null);
                setErrorMsg(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            >
              {isTelugu ? 'ఫైల్ తొలగించు' : 'Clear file'}
            </button>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!selectedFile || loading}
            className="pg-btn-primary"
          >
            {loading ? (
              <span>{isTelugu ? 'విశ్లేషిస్తోంది...' : 'Processing Document...'}</span>
            ) : (
              <>
                <span>{isTelugu ? 'పత్రం విశ్లేషించండి' : 'Summarize Document'}</span>
                <ArrowRight size={14} />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Results Output Card */}
      <div className="pg-panel" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '16px', minHeight: '400px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--accent-primary)' }}>
              {isTelugu ? 'విశ్లేషణ ఫలితం' : 'Analysis Output'}
            </div>
            <h3 style={{ fontSize: '17px', fontWeight: 700, marginTop: '2px' }}>
              {isTelugu ? 'పత్ర సారాంశం' : 'Executive Summary'}
            </h3>
          </div>

          {result && (
            <button
              type="button"
              className="pg-btn-secondary"
              style={{ padding: '6px 12px', fontSize: '12px' }}
              onClick={handleExportReport}
            >
              <Download size={13} color="var(--accent-primary)" />
              <span>{isTelugu ? 'ఎక్స్‌పోర్ట్' : 'Export'}</span>
            </button>
          )}
        </div>

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div className="pg-skeleton" style={{ height: '24px', width: '50%' }} />
            <div className="pg-skeleton" style={{ height: '84px', width: '100%' }} />
            <div className="pg-skeleton" style={{ height: '70px', width: '100%' }} />
          </div>
        ) : result ? (
          <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '15px', fontWeight: 700 }}>{result.filename}</span>
                <span className="pg-badge blue">{result.file_type.toUpperCase()}</span>
                {result.source_type === 'gemini' ? (
                  <span className="pg-badge green">
                    <Cpu size={11} /> Gemini 3.8 Flash
                  </span>
                ) : result.source_type === 'backup_llm' ? (
                  <span className="pg-badge teal">
                    <Cpu size={11} /> Backup LLM
                  </span>
                ) : (
                  <span className="pg-badge amber">
                    <Database size={11} /> Local Fallback
                  </span>
                )}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                {result.page_count} {isTelugu ? 'పేజీలు' : 'Pages'} · {result.word_count.toLocaleString()}{' '}
                {isTelugu ? 'పదాలు సంగ్రహించబడ్డాయి' : 'Words extracted'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '12.5px', fontWeight: 700, marginBottom: '6px' }}>
                {isTelugu ? 'సారాంశం:' : 'Overview:'}
              </div>
              <p
                style={{
                  padding: '13px 15px',
                  fontSize: '13.5px',
                  lineHeight: 1.6,
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--accent-subtle)',
                  border: '1px solid var(--accent-border)',
                }}
              >
                {result.summary}
              </p>
            </div>

            {result.key_points.length > 0 && (
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 700, marginBottom: '6px' }}>
                  {isTelugu ? 'ముఖ్యాంశాలు:' : 'Key Points & Takeaways:'}
                </div>
                <ul style={{ paddingLeft: '18px', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {result.key_points.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              </div>
            )}

            {result.action_items.length > 0 && (
              <div style={{ backgroundColor: 'var(--success-subtle)', padding: '12px 14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--success-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '12.5px', color: 'var(--success)', marginBottom: '6px' }}>
                  <CheckCircle2 size={14} />
                  <span>{isTelugu ? 'పౌరుడు తీసుకోవాల్సిన చర్యలు:' : 'Required Action Items:'}</span>
                </div>
                <ul style={{ paddingLeft: '18px', fontSize: '12.5px', color: 'var(--success)', lineHeight: 1.5, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  {result.action_items.map((act, i) => (
                    <li key={i}>{act}</li>
                  ))}
                </ul>
              </div>
            )}

            {result.deadlines_or_fees.length > 0 && (
              <div style={{ backgroundColor: 'var(--warning-subtle)', padding: '12px 14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--warning-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '12.5px', color: 'var(--warning)', marginBottom: '6px' }}>
                  <Clock size={14} />
                  <span>{isTelugu ? 'ముగింపు తేదీలు & రుసుములు:' : 'Deadlines & Fees:'}</span>
                </div>
                <ul style={{ paddingLeft: '18px', fontSize: '12.5px', color: 'var(--warning)', lineHeight: 1.5, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  {result.deadlines_or_fees.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>
            )}

            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', borderTop: '1px solid var(--border-subtle)', paddingTop: '8px' }}>
              {result.disclaimer}
            </div>
          </div>
        ) : (
          <div
            style={{
              flex: 1,
              borderRadius: 'var(--radius-lg)',
              background: 'linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%)',
              border: '1px dashed var(--accent-border)',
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
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                backgroundColor: '#ffffff',
                border: '1px solid var(--accent-border)',
                color: 'var(--accent-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FileText size={20} />
            </div>
            <div style={{ fontSize: '14.5px', fontWeight: 700 }}>
              {isTelugu ? 'ఫలితాలు ఇక్కడ కనిపిస్తాయి' : 'Summary will appear here'}
            </div>
            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', maxWidth: '280px' }}>
              {isTelugu
                ? 'ఎడమ వైపు PDF లేదా DOCX ఫైల్‌ను అప్‌లోడ్ చేసి విశ్లేషించండి.'
                : 'Select a PDF or DOCX document on the left and click Summarize Document.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
