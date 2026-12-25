export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export type DateFormatOption = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';

export type VerificationStatus =
  | 'confirmed'
  | 'api_sourced'
  | 'estimated'
  | 'demo_data'
  | 'unknown';

export type EventStatus = 'draft' | 'planning' | 'planned' | 'archived';

export type IndoorOutdoorPreference = 'indoor' | 'outdoor' | 'either';

export type BudgetCategory =
  | 'venue'
  | 'food'
  | 'equipment'
  | 'decoration'
  | 'transport'
  | 'marketing'
  | 'staff'
  | 'contingency'
  | 'other';

export type TaskCategory =
  | 'venue'
  | 'catering'
  | 'technical'
  | 'marketing'
  | 'registration'
  | 'logistics'
  | 'safety'
  | 'finance';

export type PriorityLevel = 'high' | 'medium' | 'low';

export type TaskStatus = 'pending' | 'in_progress' | 'completed';

export type RiskStatus = 'open' | 'mitigated';

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  email?: string;
  currency: CurrencyCode;
  dateFormat: DateFormatOption;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EventRecord {
  id: string;
  ownerId: string;
  name: string;
  eventType: string;
  description?: string;
  location: string;
  searchRadiusKm?: number;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  participantCount: number;
  totalBudget: number;
  currency: CurrencyCode;
  indoorOutdoor: IndoorOutdoorPreference;
  venueRequirements?: string;
  foodRequirements?: string;
  dietaryNotes?: string;
  equipmentNeeds?: string;
  organiserNotes?: string;
  status: EventStatus;
  venueName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EventPlanRecord {
  id: string;
  eventId: string;
  ownerId: string;
  executiveSummary: string;
  assumptions: string[];
  warnings: string[];
  missingInformation: string[];
  planVersion: number;
  generatedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VenueRecord {
  id: string;
  eventId: string;
  ownerId: string;
  name: string;
  venueType?: string;
  address: string;
  distanceLabel?: string;
  capacityLabel?: string;
  estimatedRentalNote?: string;
  availabilityNote?: string;
  suitabilityReason?: string;
  contactNote?: string;
  ratingLabel?: string;
  imageUrl?: string;
  imageLabel?: string;
  sourceName: string;
  sourceUrl?: string;
  verificationStatus: VerificationStatus;
  retrievedAt: string;
  isShortlisted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CateringRecord {
  id: string;
  eventId: string;
  ownerId: string;
  providerName: string;
  packageName: string;
  mealType?: string;
  dietaryTags?: string[];
  perPersonEstimate: number;
  participantCount: number;
  menuSummary?: string;
  allergenNote?: string;
  imageUrl?: string;
  imageLabel?: string;
  sourceName: string;
  sourceUrl?: string;
  verificationStatus: VerificationStatus;
  retrievedAt: string;
  isSelected: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BudgetItemRecord {
  id: string;
  eventId: string;
  ownerId: string;
  category: BudgetCategory;
  name: string;
  quantity: number;
  unitPrice: number;
  isConfirmed: boolean;
  estimateLabel: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScheduleItemRecord {
  id: string;
  eventId: string;
  ownerId: string;
  dayNumber: number;
  date: string;
  title: string;
  startTime: string;
  endTime: string;
  category?: string;
  notes?: string;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TaskItemRecord {
  id: string;
  eventId: string;
  ownerId: string;
  title: string;
  category: TaskCategory;
  roleLabel: string;
  assignee: string;
  dueDate: string;
  priority: PriorityLevel;
  status: TaskStatus;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RiskItemRecord {
  id: string;
  eventId: string;
  ownerId: string;
  title: string;
  category?: string;
  severity: PriorityLevel;
  likelihood: PriorityLevel;
  explanation: string;
  mitigation: string;
  status: RiskStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResearchSourceRecord {
  id: string;
  eventId: string;
  ownerId: string;
  sourceName: string;
  sourceType: string;
  sourceUrl?: string;
  summary?: string;
  verificationStatus: VerificationStatus;
  retrievedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WeatherSnapshotRecord {
  id: string;
  eventId: string;
  ownerId: string;
  location: string;
  forecastAvailable: boolean;
  horizonNote: string;
  dailySummary: string[];
  sourceName: string;
  sourceUrl?: string;
  retrievedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AgentRunRecord {
  id: string;
  eventId: string;
  ownerId: string;
  agentName: string;
  status: 'completed' | 'partial' | 'failed';
  summary: string;
  toolsInvoked: string[];
  warnings: string[];
  durationMs: number;
  version: number;
  startedAt: string;
  completedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AssistantMessageRecord {
  id: string;
  eventId: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  changesSummary?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavedItemRecord {
  id: string;
  ownerId: string;
  itemType: 'venue' | 'catering';
  title: string;
  subtitle?: string;
  location?: string;
  sourceName: string;
  sourceUrl?: string;
  verificationStatus: VerificationStatus;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationRecord {
  id: string;
  ownerId: string;
  eventId?: string;
  title: string;
  message: string;
  category: 'task' | 'budget' | 'weather' | 'research' | 'system';
  read: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProviderStatus {
  geminiConfigured: boolean;
  placesConfigured: boolean;
  mapsClientConfigured: boolean;
  weatherProvider: string;
  emailConfigured?: boolean;
  emailSenderAddress?: string;
  emailSenderName?: string;
  smtpHost?: string;
  smtpPort?: number;
}

export interface AgentStageProgress {
  stage: string;
  agentName: string;
  status: 'running' | 'completed' | 'partial' | 'failed';
  detail: string;
  timestamp: string;
}

export interface PlanningResultBundle {
  plan: Omit<EventPlanRecord, 'createdAt' | 'updatedAt'>;
  venues: Array<Omit<VenueRecord, 'createdAt' | 'updatedAt'>>;
  catering: Array<Omit<CateringRecord, 'createdAt' | 'updatedAt'>>;
  budgetItems: Array<Omit<BudgetItemRecord, 'createdAt' | 'updatedAt'>>;
  scheduleItems: Array<Omit<ScheduleItemRecord, 'createdAt' | 'updatedAt'>>;
  tasks: Array<Omit<TaskItemRecord, 'createdAt' | 'updatedAt'>>;
  risks: Array<Omit<RiskItemRecord, 'createdAt' | 'updatedAt'>>;
  researchSources: Array<Omit<ResearchSourceRecord, 'createdAt' | 'updatedAt'>>;
  weatherSnapshot: Omit<WeatherSnapshotRecord, 'createdAt' | 'updatedAt'>;
  agentRuns: Array<Omit<AgentRunRecord, 'createdAt' | 'updatedAt'>>;
  providerStatus: ProviderStatus;
}

export interface AssistantMutationSet {
  eventPatch?: Partial<Pick<EventRecord, 'totalBudget' | 'participantCount' | 'location' | 'indoorOutdoor' | 'foodRequirements'>>;
  budgetItemsPatch?: Array<{
    nameMatch: string;
    category?: BudgetCategory;
    quantity?: number;
    unitPrice?: number;
    notes?: string;
  }>;
  addRisk?: {
    title: string;
    category: string;
    severity: PriorityLevel;
    likelihood: PriorityLevel;
    explanation: string;
    mitigation: string;
  };
  addTask?: {
    title: string;
    category: TaskCategory;
    roleLabel: string;
    dueDate: string;
    priority: PriorityLevel;
  };
  scheduleShift?: {
    titleMatch: string;
    newStartTime: string;
    newEndTime: string;
  };
  replaceCateringVegetarian?: boolean;
  refreshVenuesForParticipants?: number;
}

export interface AssistantProposalResponse {
  reply: string;
  requiresConfirmation: boolean;
  confirmationPrompt?: string;
  changesSummary: string;
  mutations: AssistantMutationSet;
}

export interface PublicEventRecord {
  id: string;
  ownerId: string;
  name: string;
  eventType: string;
  description?: string;
  location: string;
  venueName?: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  participantCount: number;
  registeredCount: number;
  registrationOpen: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type RegistrationStatus = 'confirmed' | 'cancelled';

export type RegistrationEmailStatus = 'pending' | 'sent' | 'failed';

export interface EventRegistrationRecord {
  id: string;
  registrationCode: string;
  eventId: string;
  ownerId: string;
  submittedByUid: string;
  memberId?: string;
  fullName: string;
  email: string;
  phone: string;
  department?: string;
  status: RegistrationStatus;
  emailStatus: RegistrationEmailStatus;
  emailMessageId?: string;
  emailError?: string;
  registeredAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RegistrationEmailResult {
  delivered: boolean;
  status: 'sent' | 'failed';
  messageId?: string;
  reason: string;
  providerConfigured: boolean;
}

export type UserRole = 'admin' | 'member';

export interface AuthUser {
  id: string;
  role: UserRole;
  username?: string;
  email?: string;
  fullName: string;
  phone?: string;
  sessionId: string;
  createdAt?: string;
}

export interface AuthLoginResponse {
  token: string;
  sessionId: string;
  user: AuthUser;
}

export interface MemberRegistrationItem extends EventRegistrationRecord {
  eventName: string;
  eventType: string;
  eventDescription?: string;
  eventLocation: string;
  eventVenue: string;
  eventStartDate: string;
  eventEndDate: string;
  eventStartTime?: string;
  eventEndTime?: string;
}
