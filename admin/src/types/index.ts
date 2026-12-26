/* ============================================================================
 * CENTRAL SHARED TYPES — CHRIST MISSION SCHOOL ADMIN DASHBOARD
 * ========================================================================== */

export type AdminRole = 'super_admin' | 'admission_admin';

export type AdminAccountStatus = 'Active' | 'Suspended';

export type PermissionKey =
  | 'admissions.view'
  | 'admissions.edit'
  | 'admissions.approve'
  | 'admissions.documents'
  | 'admissions.export'
  | 'admissions.delete'
  | 'content.edit';

export interface PermissionDef {
  key: PermissionKey;
  label: string;
}

export interface AdminUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  displayName: string;
  phone: string;
  role: AdminRole;
  status: AdminAccountStatus;
  avatarUrl?: string | null;
  permissions?: PermissionKey[];
  lastLoginAt?: string | null;
  createdAt?: string;
}

/* -------------------- MODULE 1: ADMISSIONS -------------------- */

export type AdmissionStatus =
  | 'New Enquiry'
  | 'Contacted'
  | 'Pending'
  | 'Under Review'
  | 'Documents Required'
  | 'Interview Scheduled'
  | 'Waitlisted'
  | 'Confirmed / Enrolled'
  | 'Approved'
  | 'Rejected';

export type EnquiryType =
  | 'Online Application'
  | 'Walk-in Enquiry'
  | 'Phone / WhatsApp Enquiry';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: AdminRole;
  action: string;
  details: string;
}

export type DocumentVerificationStatus = 'Pending' | 'Verified' | 'Rejected';

export interface AdmissionDocument {
  id: string;
  label: string;
  fileName: string;
  type: string;
  size: number;
  url?: string;
  missingFile?: boolean;
  physicalCopy?: boolean;
  key?: string;
  uploadedAt?: string;
  verification?: {
    status: DocumentVerificationStatus;
    reason?: string;
    by?: string;
    at?: string;
  };
}

export interface InterviewSchedule {
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  location: string;
  interviewer: string;
  type?: 'Interview' | 'Interaction' | 'Entrance Test' | string;
  mode?: 'In-person' | 'Online' | string;
  meetingLink?: string;
}

export interface SeatSummaryRow {
  grade: string;
  limit: number | null;
  filled: number;
  remaining: number | null;
  applicants: number;
  waitlisted: number;
}

export interface Admission {
  id: string;
  submittedAt: string;
  status: AdmissionStatus;
  student: {
    fullName: string;
    dob: string;
    gender: string;
    classApplying: string;
    nationality: string;
    religion: string;
    bloodGroup: string;
    aadhaar: string;
    mobile?: string;
    photoUrl?: string;
  };
  parent: {
    fatherName: string;
    fatherOccupation: string;
    fatherQualification: string;
    motherName: string;
    motherOccupation: string;
    motherQualification: string;
    phone: string;
    alternatePhone?: string;
    email: string;
    annualIncome: string;
    fatherPhotoUrl?: string;
    motherPhotoUrl?: string;
  };
  address: {
    street: string;
    city: string;
    district: string;
    state: string;
    pin: string;
  };
  previousSchool: {
    name: string;
    board: string;
    lastClass: string;
    tcNo: string;
    tcDate: string;
  };
  payment: {
    amount: number;
    currency: string;
    status: 'Paid' | 'Partially Paid' | 'Pending' | 'Failed' | 'Free' | 'Free / Waived' | 'Verification Pending';
    method: string;
    reference: string;
    paidAt?: string;
    /* Office (Admission Entry) payments */
    channel?: 'Cash' | 'Online';
    mode?: string;
    feeBase?: number;
    discount?: number;
    adjustmentReason?: string;
    amountTotal?: number;
    amountPaid?: number;
    balanceDue?: number;
    receiptNumber?: string;
    transactionRef?: string;
    paymentProofUrl?: string;
    cashConfirmed?: boolean;
    receivedBy?: string;
    collectedAt?: string;
    verifiedBy?: string;
    verifiedAt?: string;
    paymentLink?: string;
    onlineStatus?: string;
  };
  submissionState?: string;
  entrySource?: 'admin_panel' | string;
  enteredBy?: string;
  enteredByName?: string;
  enteredAt?: string;
  documentsVerified?: string[];
  documents: AdmissionDocument[];
  notes: string;
  interview: InterviewSchedule | null;
  followUpAt?: string;
  followUpNote?: string;
  enquiryType?: EnquiryType;
  auditLog?: AuditLogEntry[];
  sessionYear?: string;
  schemaVersion?: number;
  customFields?: Record<string, string>;
}

/* -------------------- MODULE 6: ADMISSION FORM EDITOR -------------------- */

export type AdmissionWindowStatus = 'open' | 'closed' | 'waitlist';

export type AdmissionFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'email'
  | 'phone'
  | 'date'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'file';

export interface AdmissionGradeConfig {
  id: string;
  name: string;
  enabled: boolean;
  order: number;
  seatLimit: number | null;
  minDob: string;
  maxDob: string;
  fee: number;
}

export interface FieldValidationRules {
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  patternMessage?: string;
  maxFileSizeMb?: number;
  acceptedFormats?: string[];
}

export interface FieldConditionRule {
  enabled: boolean;
  dependsOnFieldKey: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'not_empty';
  value: string;
}

export interface AdmissionFormField {
  id: string;
  key: string;
  type: AdmissionFieldType;
  label: string;
  placeholder: string;
  helperText: string;
  required: boolean;
  visible: boolean;
  width: 'full' | 'half';
  options?: string[];
  validation: FieldValidationRules;
  condition?: FieldConditionRule;
}

export interface AdmissionFormSection {
  id: string;
  title: string;
  description: string;
  fields: AdmissionFormField[];
}

export type DocumentRequirementStatus = 'mandatory' | 'optional' | 'hidden';

export interface StudentPhotoConfig {
  status: DocumentRequirementStatus;
  maxSizeMb: number;
  label: string;
  helperText: string;
  enableCropZoom: boolean;
}

export interface DocumentChecklistItem {
  id: string;
  key: string;
  label: string;
  description: string;
  status: DocumentRequirementStatus;
  maxSizeMb: number;
  acceptedFormats: string[];
}

export interface AdmissionFormSession {
  id: string;
  academicYear: string;
  applicationIdPrefix: string;
  nextSequenceNumber: number;
  version: number;
  schemaStatus: 'Draft' | 'Published';
  lastSavedAt: string;
  lastPublishedAt?: string;
  window: {
    status: AdmissionWindowStatus;
    startDate: string;
    closingDate: string;
    closedBannerMessage: string;
  };
  header: {
    title: string;
    subtitle: string;
    mediumBadge: string;
    ageEligibilityNotice: string;
    instructions: string;
    declarationTerms: string;
  };
  grades: AdmissionGradeConfig[];
  studentPhoto: StudentPhotoConfig;
  parentPhoto: StudentPhotoConfig;
  motherPhoto: StudentPhotoConfig;
  sections: AdmissionFormSection[];
  documents: DocumentChecklistItem[];
  submission: {
    confirmationTitle: string;
    confirmationMessage: string;
    paymentEnabled: boolean;
    defaultFeeAmount: number;
    paymentGateway?: 'all' | 'razorpay' | 'upi_qr' | 'manual_offline';
    paymentMethods?: {
      razorpay: boolean;
      upi: boolean;
      qr: boolean;
      manualOffline: boolean;
    };
    upiId?: string;
    paymentInstructions: string;
  };
}

export interface AdmissionFormSnapshot {
  snapshotId: string;
  sessionId: string;
  academicYear: string;
  version: number;
  publishedAt: string;
  session: AdmissionFormSession;
}

export interface AdmissionFormConfigStore {
  activeSessionId: string;
  sessions: AdmissionFormSession[];
  publishedSessions: Record<string, AdmissionFormSession>;
  versionHistory: AdmissionFormSnapshot[];
}

/* -------------------- MODULE 2: WEB CONTROL -------------------- */

export type PageSlug =
  | 'home'
  | 'about-us'
  | 'academics'
  | 'admissions'
  | 'gallery'
  | 'contact';

export type ViewportDevice = 'desktop' | 'tablet' | 'mobile';

export type PageBlockType =
  | 'hero'
  | 'about'
  | 'image-text'
  | 'principal'
  | 'stats'
  | 'news-feed'
  | 'gallery'
  | 'faculty'
  | 'testimonials'
  | 'cta'
  | 'spacer'
  | 'contact';

export interface PageBlockStyle {
  fontFamily: 'Inter' | 'Cormorant Garamond' | 'Georgia' | 'System UI';
  fontSize: string;
  fontWeight: '400' | '500' | '600' | '700';
  textColor: string;
  backgroundColor: string;
  backgroundGradient?: string;
  backgroundImage?: string;
  paddingY: number;
  paddingX: number;
  marginY: number;
  borderRadius: number;
  shadow: 'none' | 'sm' | 'md' | 'lg';
  alignment: 'left' | 'center' | 'right';
}

export interface PageBlockVisibility {
  desktop: boolean;
  tablet: boolean;
  mobile: boolean;
}

export interface PageBlock {
  id: string;
  type: PageBlockType;
  name: string;
  hidden: boolean;
  visibility: PageBlockVisibility;
  content: Record<string, unknown>;
  style: PageBlockStyle;
}

export interface PageDocument {
  slug: PageSlug;
  title: string;
  route: string;
  lastSavedAt: string;
  lastPublishedAt?: string;
  status: 'Draft' | 'Published';
  blocks: PageBlock[];
  publishedBlocks?: PageBlock[];
}

/* -------------------- MODULE 3: MEDIA MANAGER -------------------- */

export type MediaType = 'image' | 'video';

export type MediaCategory =
  | 'Campus'
  | 'Sports Day'
  | 'Annual Function'
  | 'Classroom'
  | 'Events';

export interface MediaUsageRef {
  kind: 'page' | 'news';
  targetId: string;
  label: string;
}

export interface MediaAsset {
  id: string;
  title: string;
  altText: string;
  caption: string;
  type: MediaType;
  source: 'local' | 'youtube' | 'vimeo';
  url: string;
  embedUrl?: string;
  thumbnailUrl: string;
  mimeType: string;
  size: number;
  category: MediaCategory;
  showOnWebsite: boolean;
  uploadedAt: string;
  usedIn?: MediaUsageRef[];
}

/* -------------------- MODULE 4: NEWS & ANNOUNCEMENTS -------------------- */

export type NewsCategory = 'Academic' | 'Sports' | 'Circular' | 'Holiday' | 'Event';

export type NewsStatus = 'Published' | 'Draft' | 'Scheduled';

export interface NewsPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: NewsCategory;
  status: NewsStatus;
  coverImage: string;
  publishDate: string;
  expiryDate: string;
  pinToTicker: boolean;
  featured: boolean;
  author: string;
  eventDate?: string;
  eventTime?: string;
  venue?: string;
  updatedAt: string;
}

/* -------------------- MODULE 5: SOCIAL MEDIA & INTEGRATIONS -------------------- */

export interface SocialPlacement {
  header: boolean;
  footer: boolean;
  contact: boolean;
}

export interface InstagramConfig {
  enabled: boolean;
  url: string;
  username: string;
  embedEnabled: boolean;
  embedCode: string;
  placements: SocialPlacement;
}

export interface WhatsAppConfig {
  enabled: boolean;
  phone: string;
  greeting: string;
  floatingEnabled: boolean;
  floatingPosition: 'bottom-left' | 'bottom-right';
  placements: SocialPlacement;
}

export interface FacebookConfig {
  enabled: boolean;
  url: string;
  pageName: string;
  embedEnabled: boolean;
  placements: SocialPlacement;
}

export interface BasicSocialChannelConfig {
  enabled: boolean;
  url: string;
  placements: SocialPlacement;
}

export type CustomLinkIcon =
  | 'globe'
  | 'send'
  | 'smartphone'
  | 'apple'
  | 'mail'
  | 'map-pin'
  | 'book-open';

export interface CustomSocialLink {
  id: string;
  label: string;
  url: string;
  icon: CustomLinkIcon;
  enabled: boolean;
  placements: SocialPlacement;
}

export interface SocialLinkConfig {
  platforms: {
    instagram: InstagramConfig;
    whatsapp: WhatsAppConfig;
    facebook: FacebookConfig;
    youtube: BasicSocialChannelConfig;
    twitter: BasicSocialChannelConfig;
    linkedin: BasicSocialChannelConfig;
  };
  customLinks: CustomSocialLink[];
  updatedAt: string;
}

/* -------------------- UI SHARED -------------------- */

export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

/* -------------------- ADDITIONAL ADMIN MODULES -------------------- */

export type CareerStatus =
  | 'New'
  | 'Under Review'
  | 'Shortlisted'
  | 'Interview Scheduled'
  | 'On Hold'
  | 'Hired'
  | 'Rejected';

export interface CareerApplication {
  id: string;
  createdAt: string;
  status: CareerStatus;
  rating?: number;
  notes?: string;
  browserOnly?: boolean;
  personal: {
    name: string;
    mobile: string;
    email: string;
    dob?: string;
    gender?: string;
    address?: string;
  };
  position: {
    role: string;
    subject?: string;
    grade?: string;
    joinDate?: string;
  };
  education: {
    qualification: string;
    university?: string;
    year?: string;
    bed?: string;
  };
  experience: {
    years: string | number;
    designation?: string;
    employer?: string;
    expectedSalary?: string;
  };
  languages?: string;
  skills?: string;
  coverLetter?: string;
  resume?: {
    name: string;
    size?: number;
    type?: string;
    storedFile?: string;
  } | null;
  feePayment?: {
    amount: number;
    method: string;
    reference: string;
  } | null;
  interview?: {
    date: string;
    time: string;
    location: string;
  } | null;
  auditLog: AuditLogEntry[];
}

export type PaymentType = 'admission' | 'careers' | 'donation' | 'other';
export type LedgerStatus = 'Initiated' | 'Paid' | 'Failed' | 'Refunded' | 'Cancelled';

export interface PaymentRecord {
  id: string;
  type: PaymentType;
  purpose: string;
  amount: number;
  currency: string;
  status: LedgerStatus;
  method: string;
  reference: string;
  source?: string;
  notes?: string;
  payer: {
    name: string;
    email?: string;
    phone?: string;
  };
  paidAt?: string;
  createdAt: string;
  auditLog: AuditLogEntry[];
  readOnly?: boolean;
}

export type LifeCategory =
  | 'Activities'
  | 'Events'
  | 'Sports'
  | 'Celebrations'
  | 'Classroom'
  | 'Campus Life';

export interface LifeItem {
  id: string;
  title: string;
  caption: string;
  category: LifeCategory;
  date: string;
  imageUrl: string;
  status: 'Published' | 'Hidden';
  featured: boolean;
  updatedAt?: string;
}

export interface AuditRecord {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  module: string;
  target: string;
  details: string;
  before?: unknown;
  after?: unknown;
  ip?: string;
}

export interface SiteSettings {
  maintenance: {
    enabled: boolean;
    message: string;
  };
  school: {
    name: string;
    phone: string;
    altPhone: string;
    email: string;
    address: string;
    website: string;
  };
  academicYear: string;
  admissionsBanner: {
    enabled: boolean;
    status: 'Open' | 'Waitlist' | 'Closed';
    text: string;
  };
  /** Show or hide the public admission form page (admissions.html). */
  admissionsPage: {
    enabled: boolean;
    message: string;
  };
  notificationEmail: string;
  sections: {
    homeNews: boolean;
    lifeGallery: boolean;
  };
  updatedAt?: string;
  updatedBy?: string;
}

export interface GatewayFieldState {
  key: string;
  label: string;
  secret?: boolean;
  required?: boolean;
  value: string;
  isSet?: boolean;
  masked?: string;
  unreadable?: boolean;
}

export interface GatewayProviderDef {
  id: string;
  label: string;
  ready: boolean;
  fields: Array<{
    key: string;
    label: string;
    secret?: boolean;
    required?: boolean;
  }>;
}

export interface GatewayView {
  provider: string;
  mode: 'test' | 'live';
  enabled: boolean;
  envFallback?: boolean;
  masterKeyReady: boolean;
  gatewayUrl: string;
  urls: { live: string; test: string };
  fields: GatewayFieldState[];
  providers: GatewayProviderDef[];
  updatedAt: string | null;
  updatedBy?: string | null;
}

export interface GatewayTestResult {
  ok: boolean;
  source?: string;
  summary?: string;
  testedAt?: string;
  providerName?: string;
  displayName?: string;
  mode?: 'test' | 'live';
  /** False when the test used unsaved form values: the saved connection status was not changed. */
  persisted?: boolean;
  /** True when the provider itself accepted the keys (Razorpay, Stripe, Cashfree). */
  verifiedWithProvider?: boolean;
  invalidCredentials?: boolean;
  checks: Array<{
    label: string;
    ok: boolean;
    detail: string;
  }>;
}

/* -------------------- MODULE 9: DYNAMIC PAYMENT GATEWAY INTEGRATIONS -------------------- */

export type ConvenienceFeeBearer = 'SCHOOL' | 'USER';
export type ConvenienceFeeType = 'PERCENT' | 'FLAT';
export type GatewayConfigStatus = 'Active' | 'Configured' | 'Not Configured';
export type GatewayConnectionStatus = 'Connected' | 'Disconnected' | 'Error';
export type GatewayCurrency = 'INR' | 'USD' | 'EUR' | 'GBP';

export interface GatewayCredentialFieldView {
  key: string;
  label: string;
  placeholder: string;
  secret: boolean;
  required: boolean;
  hint: string;
  value: string;
  maskedValue: string;
  isSet: boolean;
}

export interface GatewayEnvironmentView {
  mode: 'test' | 'live';
  configured: boolean;
  credentialFields: GatewayCredentialFieldView[];
  hasWebhookSecret: boolean;
  maskedWebhookSecret: string;
  /** Saved keys exist but can no longer be decrypted (the server's master key changed). */
  credentialsUnreadable?: boolean;
  lastTestAt: string | null;
  lastTestOk: boolean | null;
  lastTestMessage: string;
}

export interface WebhookEventStatus {
  key: string;
  label: string;
  required: boolean;
  receivedCount: number;
  lastReceivedAt: string | null;
}

export interface GatewayErrorLogEntry {
  id: string;
  kind: 'checkout' | 'webhook';
  gatewayId: string;
  providerName: string;
  displayName: string;
  eventName: string;
  orderId: string;
  applicationId: string;
  amount: number;
  errorCode: string;
  errorMessage: string;
  actionableHint: string;
  retryable: boolean;
  resolved: boolean;
  retriedAt: string | null;
  timestamp: string;
}

export interface WebhookTestResult {
  ok: boolean;
  mode: 'test' | 'live';
  action: 'simulate' | 'verify';
  providerName: string;
  displayName: string;
  eventName?: string;
  headerName: string;
  signaturePreview?: string;
  reason: string;
  latencyMs: number;
  testedAt: string;
}

export interface CustomUpiMeta {
  upiId: string;
  payeeName: string;
  qrImageUrl: string;
  requireUtr: boolean;
  instructions: string;
}

export interface PaymentGatewayConfigView {
  id: string;
  providerName: string;
  displayName: string;
  tagline: string;
  brandColor: string;
  accentColor: string;
  isCustom: boolean;
  isActive: boolean;
  isFallback: boolean;
  isTestMode: boolean;
  status: GatewayConfigStatus;
  connectionStatus: GatewayConnectionStatus;
  configured: boolean;
  currency: GatewayCurrency;
  autoGenerateReceipt: boolean;
  credentialFields: GatewayCredentialFieldView[];
  hasWebhookSecret: boolean;
  maskedWebhookSecret: string;
  credentialsUnreadable?: boolean;
  /** Whether the public payment page can collect money through this gateway (Manual UPI only, today). */
  publicCheckoutConnected?: boolean;
  environments: {
    test: GatewayEnvironmentView;
    live: GatewayEnvironmentView;
  };
  webhookUrl: string;
  webhookSignatureHeader: string;
  webhookInstructions: string;
  webhookEventChecklist: WebhookEventStatus[];
  convenienceFeeBearer: ConvenienceFeeBearer;
  convenienceFeeType: ConvenienceFeeType;
  convenienceFeePercent: number;
  convenienceFeeFlat: number;
  customMeta: CustomUpiMeta | null;
  lastTestAt: string | null;
  lastTestOk: boolean | null;
  lastTestMessage: string;
  lastSuccessAt: string | null;
  lastWebhookAt: string | null;
  lastErrorMessage: string;
  updatedBy: string;
  updatedAt: string | null;
}

export interface GatewayHealth24h {
  gatewayId: string;
  providerName: string;
  displayName: string;
  isActive: boolean;
  isFallback: boolean;
  total24h: number;
  succeeded24h: number;
  failed24h: number;
  fallbackTriggered: number;
  avgLatencyMs: number;
  successRate: number | null;
  healthStatus: 'healthy' | 'degraded' | 'down' | 'idle';
  lastSuccessAt: string | null;
  lastWebhookAt: string | null;
  lastErrorAt: string | null;
  lastErrorMessage: string;
}

export interface PaymentGatewayDashboardData {
  activeGatewayId: string | null;
  fallbackGatewayId: string | null;
  encryptionAlgorithm: string;
  encryptionKeySource: 'env' | 'local-keystore';
  encryptionKeyWarning?: string;
  cacheTtlSeconds: number;
  supportedCurrencies: GatewayCurrency[];
  gateways: PaymentGatewayConfigView[];
  health24h: GatewayHealth24h[];
  recentErrors: GatewayErrorLogEntry[];
  unresolvedErrorCount: number;
  lastSuccessTransaction: { timestamp: string; providerName: string; amount: number } | null;
  lastWebhookReceived: { timestamp: string; providerName: string; eventName: string } | null;
  recentAudit: AuditRecord[];
}

export interface PaymentGatewayUpdatePayload {
  displayName?: string;
  isTestMode?: boolean;
  credentialMode?: 'test' | 'live';
  isActive?: boolean;
  isFallback?: boolean;
  currency?: GatewayCurrency;
  autoGenerateReceipt?: boolean;
  credentials?: Record<string, string>;
  webhookSecret?: string;
  environments?: Partial<{
    test: { credentials?: Record<string, string>; webhookSecret?: string };
    live: { credentials?: Record<string, string>; webhookSecret?: string };
  }>;
  convenienceFeeBearer?: ConvenienceFeeBearer;
  convenienceFeeType?: ConvenienceFeeType;
  convenienceFeePercent?: number;
  convenienceFeeFlat?: number;
  customMeta?: CustomUpiMeta;
}

export interface CustomUpiCreatePayload {
  displayName: string;
  upiId: string;
  payeeName: string;
  qrImageUrl?: string;
  requireUtr: boolean;
  instructions?: string;
  convenienceFeeBearer?: ConvenienceFeeBearer;
  convenienceFeeType?: ConvenienceFeeType;
  convenienceFeePercent?: number;
  convenienceFeeFlat?: number;
  setAsActive?: boolean;
  setAsFallback?: boolean;
}

/* -------------------- ADMISSION ENTRY (office walk-ins) -------------------- */

export type OnlinePaymentMode = 'UPI (GPay/PhonePe/Paytm)' | 'Bank Transfer (NEFT/IMPS)' | 'Card' | 'Payment Gateway Link';
export type OnlinePaymentStatus = 'Verified & Paid' | 'Pending Verification' | 'Generate Payment Link';

export interface AdmissionEntryPayload {
  fromEnquiryId?: string;
  sessionYear: string;
  schemaVersion: number;
  customFields: Record<string, string>;
  student: Record<string, string>;
  parent: Record<string, string>;
  address: Record<string, string>;
  previousSchool: Record<string, string>;
  notes?: string;
  documentsVerified: string[];
  documents: Array<{ key: string; fileName: string; dataUrl: string }>;
  payment: {
    method: 'Cash' | 'Online';
    discount: number;
    feeOverride?: number | null;
    adjustmentReason?: string;
    amountReceived?: number | '';
    receiptNumber?: string;
    collectedAt?: string;
    cashConfirmed?: boolean;
    mode?: OnlinePaymentMode;
    onlineStatus?: OnlinePaymentStatus;
    transactionRef?: string;
    paymentDate?: string;
    proofDataUrl?: string;
    proofFileName?: string;
  };
}

/* ---------------- Visual Page Editor ---------------- */
export interface VisualPageSummary {
  slug: string;
  title: string;
  path: string;
  editable: boolean;
  hasDraft: boolean;
  draftUpdatedAt: string | null;
  draftUpdatedBy: string | null;
  published: { version: number; publishedAt: string; publishedBy: string } | null;
  /** The site file changed after this edit was published */
  publishedStale: boolean;
  draftStale: boolean;
  history: Array<{ version: number; publishedAt: string; publishedBy: string }>;
}

export interface VisualPageDocument extends VisualPageSummary {
  before: string;
  after: string;
  originalRegion: string;
  draftRegion: string | null;
  draftStyles: Record<string, Partial<Record<'desktop' | 'tablet' | 'mobile', Record<string, string>>>> | null;
  publishedRegion: string | null;
  publishedStyles: Record<string, Partial<Record<'desktop' | 'tablet' | 'mobile', Record<string, string>>>> | null;
}
