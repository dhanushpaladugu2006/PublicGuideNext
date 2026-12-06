/**
 * TypeScript Type Definitions for PublicGuide Next.
 * Strict parity with backend FastAPI / Pydantic contracts.
 */

export type Language = 'en' | 'te';

export type AppSection =
  | 'assistant'
  | 'voice'
  | 'schemes'
  | 'documents'
  | 'translate'
  | 'legal'
  | 'dashboard';

export type ResponseSource = 'gemini' | 'backup_llm' | 'local_retrieval' | 'none';

export interface SourceReference {
  id: string;
  title: string;
  title_te?: string;
  source_name: string;
  source_url: string;
  category: string;
  relevance_snippet?: string;
  confidence: number;
  is_official: boolean;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatRequest {
  question: string;
  language: Language;
  conversation_id?: string;
  history?: ChatMessage[];
}

export interface ActionLink {
  title: string;
  url: string;
  description?: string | null;
}

export interface ProceduralGuide {
  has_procedure: boolean;
  title: string;
  steps: string[];
  documents_required: string[];
  action_links: ActionLink[];
  helplines: string[];
}

export interface ChatResponse {
  answer: string;
  language: Language;
  source_type: ResponseSource;
  model_used?: string | null;
  sources: SourceReference[];
  follow_up_suggestions: string[];
  procedural_guide?: ProceduralGuide | null;
  disclaimer: string;
}

export interface SchemeEligibilityCriteria {
  min_age?: number | null;
  max_age?: number | null;
  gender?: string | null;
  states: string[];
  occupations: string[];
  max_annual_income?: number | null;
  categories: string[];
}

export interface SchemeItem {
  id: string;
  title: string;
  title_te?: string;
  ministry: string;
  category: string;
  short_description: string;
  short_description_te?: string;
  eligibility: SchemeEligibilityCriteria;
  benefits_summary: string;
  benefits_summary_te?: string;
  documents_required: string[];
  application_process: string;
  source_url: string;
  source_name: string;
  last_verified_at: string;
}

export interface SchemeFilterRequest {
  state?: string;
  age?: number;
  gender?: string;
  occupation?: string;
  annual_income?: number;
  category?: string;
  search_term?: string;
  language?: string;
}

export interface SchemeRecommendation {
  scheme: SchemeItem;
  match_score: number;
  eligibility_status: 'PROVISIONALLY_ELIGIBLE' | 'POTENTIALLY_RELEVANT' | 'NEEDS_VERIFICATION' | string;
  matched_criteria: string[];
  unverified_criteria: string[];
  rejection_reasons: string[];
}

export interface SchemeListResponse {
  total: number;
  recommendations: SchemeRecommendation[];
  disclaimer: string;
}

export interface LegalResourceItem {
  id: string;
  title: string;
  title_te?: string;
  category: string;
  applicable_act: string;
  summary: string;
  summary_te?: string;
  citizen_rights: string[];
  citizen_rights_te: string[];
  step_by_step_procedure: string[];
  step_by_step_procedure_te: string[];
  helplines_and_remedies: string[];
  source_url: string;
  source_name: string;
  last_verified_at: string;
}

export interface LegalQueryRequest {
  search_term?: string;
  category?: string;
  language?: string;
}

export interface LegalResourceListResponse {
  total: number;
  categories: string[];
  resources: LegalResourceItem[];
  disclaimer: string;
}

export interface DocumentSummaryResponse {
  filename: string;
  file_type: string;
  page_count: number;
  word_count: number;
  language: string;
  summary: string;
  summary_te?: string | null;
  key_points: string[];
  action_items: string[];
  deadlines_or_fees: string[];
  source_type: ResponseSource;
  disclaimer: string;
}

export interface TranslationRequest {
  text: string;
  source_language: Language;
  target_language: Language;
}

export interface TranslationResponse {
  original_text: string;
  translated_text: string;
  source_language: Language;
  target_language: Language;
  provider_used: ResponseSource;
  note: string;
}

export interface AIProviderHealth {
  provider_name: string;
  model_name: string;
  is_configured: boolean;
  is_available: boolean;
  consecutive_failures: number;
  circuit_breaker_open: boolean;
  cooldown_remaining_seconds: number;
  last_error_message?: string | null;
  last_checked_at?: string | null;
}

export interface SystemHealthResponse {
  status: string;
  app_name: string;
  version: string;
  environment: string;
  ai_provider: AIProviderHealth;
  backup_ai_provider?: AIProviderHealth | null;
  local_knowledge_base: Record<string, number>;
  knowledge_index_status?: 'ready' | 'indexing' | 'partial' | 'failed' | string;
  knowledge_index_error?: string | null;
}
