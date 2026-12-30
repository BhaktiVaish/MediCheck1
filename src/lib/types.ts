export type UserRole = 'Admin' | 'Laboratory Staff' | 'Public Viewer';

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  created_at?: string;
}

export interface Medicine {
  id: number;
  name: string;
  manufacturer: string;
  category: string;
  description: string;
  image_path: string;
  batch_count?: number;
  latest_batch?: string | null;
  earliest_expiry?: string | null;
  latest_status?: string | null;
  days_to_earliest_expiry?: number | null;
  created_at: string;
  updated_at: string;
}

export interface Batch {
  id: number;
  medicine_id: number;
  medicine_name?: string;
  manufacturer?: string;
  category?: string;
  batch_number: string;
  manufacturing_date: string;
  expiry_date: string;
  quantity_units: number;
  status: 'Active' | 'Quarantined' | 'Recalled' | 'Expired';
  verification_id: string;
  days_to_expiry?: number;
  test_count?: number;
  pass_count?: number;
  fail_count?: number;
  latest_report_uid?: string | null;
  latest_report_id?: number | null;
  created_at: string;
}

export interface TestingParameter {
  id: number;
  name: string;
  category: string;
  unit: string;
  default_min: number | null;
  default_max: number | null;
  description: string;
  is_qualitative: number;
}

export interface TestResult {
  id: number;
  batch_id: number;
  batch_number?: string;
  medicine_name?: string;
  parameter_id: number | null;
  parameter_name: string;
  measured_value: number | null;
  measured_text: string;
  min_limit: number | null;
  max_limit: number | null;
  unit: string;
  status: 'PASS' | 'FAIL';
  explanation: string;
  notes: string;
  test_date: string;
  tested_by_name?: string;
  created_at?: string;
}

export interface AnalysisResult {
  engine: string;
  usedFallback: boolean;
  fallbackReason?: string;
  riskLevel: 'Low' | 'Moderate' | 'High' | 'Critical';
  summary: string;
  anomalies: string[];
  flaggedResults: Array<{
    parameter: string;
    status: string;
    reason: string;
    marginNote: string;
  }>;
  recommendations: string[];
  parameterMetrics: Array<{
    parameter: string;
    valueDisplay: string;
    limitsDisplay: string;
    status: string;
    positionPct: number | null;
    proximityFlag: string;
  }>;
  disclaimer: string;
}

export interface ReportSummary {
  id: number;
  report_uid: string;
  verification_id: string;
  batch_id: number;
  batch_number: string;
  medicine_name: string;
  manufacturer: string;
  category: string;
  manufacturing_date: string;
  expiry_date: string;
  overall_status: 'PASS' | 'FAIL' | 'PENDING';
  summary: string;
  ai_engine: string;
  generated_by_name: string;
  generated_by_role: string;
  test_count?: number;
  created_at: string;
  ai_analysis?: AnalysisResult | null;
  verifyUrl?: string;
}

export interface RecallRecord {
  id: number;
  batch_id: number;
  batch_number: string;
  medicine_name: string;
  manufacturer: string;
  reason: string;
  severity: 'Class I' | 'Class II' | 'Class III';
  status: 'Active' | 'Resolved';
  issued_by_name: string;
  issued_date: string;
  resolved_date: string | null;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'danger' | 'success';
  related_batch_id: number | null;
  is_read: number;
  created_at: string;
}

export interface AuditLogItem {
  id: number;
  user_id: number | null;
  user_name: string;
  user_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string;
  created_at: string;
}

export interface FlaskBundleFile {
  path: string;
  language: string;
  summary: string;
  content: string;
}

export type RoutePath =
  | '/'
  | '/login'
  | '/register'
  | '/forgot-password'
  | '/dashboard'
  | '/medicines'
  | '/testing'
  | '/analysis'
  | '/reports'
  | '/verify'
  | '/expiry'
  | '/analytics'
  | '/audit'
  | '/flask-project';
