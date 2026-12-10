export type AuthChannel = 'email' | 'phone';

export interface User {
  id: string;
  email: string | null;
  phone: string | null;
  display_name: string;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: 'bearer';
  expires_in: number;
  user: User;
}

export interface LoginPayload {
  identifier: string;
  password: string;
}

export interface RegisterPayload {
  email?: string;
  phone?: string;
  password: string;
  display_name?: string;
  code: string;
}

export interface RegistrationCodeResponse {
  channel: AuthChannel;
  target: string;
  email: string | null;
  expires_in: number;
  resend_after: number;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  environment: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface Folder {
  id: string;
  name: string;
  course_count: number;
  asset_count: number;
  created_at: string;
  updated_at: string;
}

export interface Course {
  id: string;
  title: string;
  description: string | null;
  folder_id: string | null;
  folder_name: string | null;
  status: 'draft' | 'ready' | 'archived';
  asset_count: number;
  created_at: string;
  updated_at: string;
}

export interface CourseListResponse {
  items: Course[];
  total: number;
  limit: number;
  offset: number;
}

export interface Asset {
  id: string;
  filename: string;
  original_filename: string;
  extension: string;
  media_type: string;
  size_bytes: number;
  page_count: number | null;
  char_count: number;
  extraction_status: 'ready' | 'empty' | 'failed';
  course_id: string | null;
  course_title: string | null;
  folder_id: string | null;
  folder_name: string | null;
  excerpt: string | null;
  download_url: string;
  created_at: string;
  updated_at: string;
}

export interface AssetSectionLocator {
  kind: 'page' | 'slide' | 'document' | 'lines' | 'image';
  index?: number;
  start?: number;
  end?: number;
  label?: string;
  confidence?: number;
  box?: number[][];
}

export interface AssetSection {
  locator: AssetSectionLocator;
  text: string;
  char_count: number;
}

export interface AssetDetail extends Asset {
  extraction_error: string | null;
  truncated: boolean;
  text_preview: string;
  sections: AssetSection[];
}

export interface AssetListResponse {
  items: Asset[];
  total: number;
  limit: number;
  offset: number;
}

export interface SearchCourseHit {
  id: string;
  title: string;
  description: string | null;
  folder_name: string | null;
  updated_at: string;
}

export interface SearchAssetHit {
  id: string;
  filename: string;
  media_type: string;
  folder_name: string | null;
  course_title: string | null;
  excerpt: string | null;
  updated_at: string;
}

export interface SearchResponse {
  query: string;
  total: number;
  courses: SearchCourseHit[];
  assets: SearchAssetHit[];
}

export type ProviderProtocol = 'openai' | 'anthropic';
export type ProviderApiKeySource = 'user' | 'environment';

export interface ProviderConfig {
  id: string;
  label: string;
  description: string;
  protocol: ProviderProtocol;
  default_base_url: string;
  alternate_base_urls: string[];
  requires_api_key: boolean;
  supports_model_discovery: boolean;
  default_models: string[];
  configured: boolean;
  api_key_configured: boolean;
  api_key_hint: string | null;
  api_key_source: ProviderApiKeySource | null;
  api_key_readable: boolean;
  base_url: string;
  default_model: string;
  is_default: boolean;
  updated_at: string | null;
  supports_tts: boolean;
  tts_models: string[];
  tts_voices: string[];
  tts_base_url: string | null;
  tts_model: string | null;
  tts_voice: string | null;
  tts_effective_base_url: string | null;
  tts_effective_model: string | null;
  tts_effective_voice: string | null;
}

export interface ProviderConfigUpdate {
  api_key?: string;
  clear_api_key?: boolean;
  base_url?: string | null;
  default_model?: string | null;
  is_default?: boolean;
  tts_base_url?: string | null;
  tts_model?: string | null;
  tts_voice?: string | null;
  clear_tts?: boolean;
}

export interface ProviderTestRequest {
  api_key?: string;
  base_url?: string;
  default_model?: string;
}

export interface ProviderTestResponse {
  provider_id: string;
  success: boolean;
  message: string;
  latency_ms: number;
  model: string;
  models: string[];
}

export type ClassroomSceneType = 'slide' | 'quiz' | 'interactive' | 'pbl';

export interface ClassroomSlideElement {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  rotate?: number;
  type: string;
  content: string;
  defaultFontName?: string;
  defaultColor?: string;
  textType?: string;
  lineHeight?: number;
}

export interface ClassroomSlideCanvas {
  id: string;
  viewportSize: number;
  viewportRatio: number;
  theme?: {
    backgroundColor?: string;
    themeColors?: string[];
    fontColor?: string;
    fontName?: string;
  };
  background?: {
    type: string;
    color?: string;
  };
  elements: ClassroomSlideElement[];
  turningMode?: string;
  type?: string;
  script?: string;
}

export interface ClassroomIllustrationQuality {
  score: number;
  status: 'ok' | 'low';
  reasons?: string[];
  metrics?: Record<string, number>;
  vlm?: {
    score: number;
    issues?: string[];
    model?: string | null;
  } | null;
}

export interface ClassroomIllustration {
  mediaId: string;
  format: string;
  mimeType: string;
  width: number;
  height: number;
  providerId: string | null;
  model: string | null;
  sha256: string;
  updatedAt: string | null;
  alt: string | null;
  quality?: ClassroomIllustrationQuality | null;
}

export interface ClassroomSlideContent {
  type: 'slide';
  schemaVersion?: number;
  canvas: ClassroomSlideCanvas;
  illustration?: ClassroomIllustration | null;
}

export interface ClassroomQuizOption {
  label: string;
  value: string;
}

export interface ClassroomQuestion {
  id: string;
  type: 'single' | 'multiple' | 'short_answer';
  question: string;
  options: ClassroomQuizOption[];
  answer: string[];
  analysis: string | null;
  hasAnswer: boolean;
  points: number;
}

export interface ClassroomQuizContent {
  type: 'quiz';
  questions: ClassroomQuestion[];
}

export type ClassroomWidgetType =
  | 'simulation'
  | 'diagram'
  | 'code'
  | 'game'
  | 'visualization3d'
  | 'procedural-skill';

export interface ClassroomInteractiveContent {
  type: 'interactive';
  schemaVersion?: number;
  widgetType?: ClassroomWidgetType;
  prompt?: string | null;
  html: string;
  frame?: {
    viewportWidth: number;
    viewportHeight: number;
  };
}

export type ClassroomMicrotaskStatus = 'todo' | 'in_progress' | 'completed';

export interface ClassroomPblMicrotask {
  id: string;
  title: string;
  description: string | null;
  completionCriteria: string | null;
  hints: string[];
  status: ClassroomMicrotaskStatus;
}

export interface ClassroomPblMilestone {
  id: string;
  title: string;
  description: string | null;
  deliverable: string | null;
  microtasks: ClassroomPblMicrotask[];
}

export interface ClassroomPblProject {
  title: string;
  description: string;
  learningObjective: string | null;
  finalDeliverable: string | null;
  milestones: ClassroomPblMilestone[];
}

export interface ClassroomPblContent {
  type: 'pbl';
  schemaVersion?: number;
  project: ClassroomPblProject;
}

export type ClassroomSceneContent =
  | ClassroomSlideContent
  | ClassroomQuizContent
  | ClassroomInteractiveContent
  | ClassroomPblContent;

export interface ClassroomAction {
  id: string;
  type: string;
  text?: string;
  speed?: number;
  audioId?: string;
  audioFormat?: string;
  audioDurationMs?: number;
  [key: string]: unknown;
}

export interface ClassroomScene {
  id: string;
  stage_id: string;
  type: ClassroomSceneType;
  title: string;
  order: number;
  content: ClassroomSceneContent;
  actions: ClassroomAction[];
  created_at: string;
  updated_at: string;
}

export interface Classroom {
  id: string;
  course_id: string;
  outline_id: string | null;
  version: number;
  name: string;
  description: string;
  style: string;
  language_directive: string;
  dsl_version: string;
  provider_id: string | null;
  model_name: string | null;
  scene_count: number;
  scenes: ClassroomScene[];
  created_at: string;
  updated_at: string;
}

export interface ClassroomGeneratePayload {
  provider_id?: string;
  model?: string;
  instructions?: string;
}

export interface NarrationGeneratePayload {
  provider_id?: string;
  model?: string;
  voice?: string;
}

export interface IllustrationGeneratePayload {
  provider_id?: string;
  model?: string;
  prompt?: string;
  instructions?: string;
  regenerate?: boolean;
}

export type ClassroomExportFormat = 'pptx' | 'html';

export interface ClassroomExportPayload {
  format?: ClassroomExportFormat;
  include_images?: boolean;
  include_audio?: boolean;
}

export interface ClassroomExport {
  format: ClassroomExportFormat;
  media_id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  scene_count: number;
  include_images: boolean;
  include_audio: boolean;
  warnings: string[];
  content_url: string;
  created_at: string;
  updated_at: string;
}

export interface ClassroomExportsView {
  stage_id: string;
  exports: ClassroomExport[];
}

export interface MediaAsset {
  id: string;
  kind: 'audio' | 'image' | 'export';
  format: string;
  mime_type: string;
  size_bytes: number;
  duration_ms: number | null;
  provider_id: string | null;
  model_name: string | null;
  voice: string | null;
  course_id: string;
  stage_id: string;
  scene_id: string | null;
  action_id: string | null;
  content_url: string;
  created_at: string;
}

export type GenerationJobStatus = 'queued' | 'running' | 'completed' | 'failed';
export type GenerationJobKind = 'outline' | 'classroom' | 'narration' | 'image' | 'export';

export interface GenerationJob {
  id: string;
  course_id: string;
  kind: GenerationJobKind;
  outline_id: string | null;
  stage_id: string | null;
  provider_id: string | null;
  model_name: string | null;
  status: GenerationJobStatus;
  progress: number;
  message: string;
  error_code: string | null;
  error_message: string | null;
  scene_count: number;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface CourseOutlineSummary {
  id: string;
  course_id: string;
  version: number;
  source: 'generated' | 'manual';
  course_title: string;
  scene_count: number;
  created_at: string;
}

export interface CourseOutlineGeneratePayload {
  provider_id?: string;
  model?: string;
  instructions?: string;
  scene_count?: number;
}

export type ClassroomResponseKind = 'question' | 'microtask';

export interface ClassroomAnswerItem {
  kind: ClassroomResponseKind;
  target_id: string;
  answer: string[] | string | { completed: boolean };
}

export interface ClassroomResult {
  target_id: string;
  kind: ClassroomResponseKind;
  score: number | null;
  max_score: number;
  correct: boolean | null;
  reference_answer: string[];
  analysis: string | null;
}

export interface ClassroomSubmitResult {
  scene_id: string;
  stage_id: string;
  results: ClassroomResult[];
  score: number;
  max_score: number;
}

export interface ClassroomResponseRecord {
  id: string;
  course_id: string;
  stage_id: string;
  scene_id: string;
  kind: ClassroomResponseKind;
  target_id: string;
  answer: unknown;
  score: number | null;
  max_score: number;
  correct: boolean | null;
  submitted_at: string;
}

export interface ClassroomResponsesPayload {
  stage_id: string | null;
  responses: ClassroomResponseRecord[];
}

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  audio_media_id: string | null;
  stage_id: string | null;
  stage_title: string | null;
  stage_index: number | null;
  scene_id: string | null;
  scene_title: string | null;
  provider_id: string | null;
  model_name: string | null;
  created_at: string;
}

export interface ChatMessageAudio {
  message_id: string;
  media_id: string;
  content_url: string;
  format: string;
  mime_type: string;
  size_bytes: number;
  duration_ms: number | null;
  voice: string;
  created: boolean;
}

export interface ChatThread {
  course_id: string;
  session_id: string | null;
  messages: ChatMessage[];
  daily_limit: number;
  daily_used: number;
  remaining_today: number;
}

export interface ChatSendPayload {
  message: string;
  stage_id?: string | null;
  scene_id?: string | null;
  include_materials?: boolean;
}

export interface ChatReply {
  course_id: string;
  session_id: string;
  question: ChatMessage;
  reply: ChatMessage;
  daily_limit: number;
  daily_used: number;
  remaining_today: number;
}
