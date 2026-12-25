import { calculateBudget, formatCurrency } from '../../shared/planningMath';
import type {
  AgentRunRecord,
  AgentStageProgress,
  AssistantMessageRecord,
  AssistantProposalResponse,
  AuthLoginResponse,
  AuthUser,
  BudgetItemRecord,
  CateringRecord,
  EventPlanRecord,
  EventRecord,
  EventRegistrationRecord,
  MemberRegistrationItem,
  NotificationRecord,
  PlanningResultBundle,
  ProviderStatus,
  PublicEventRecord,
  RegistrationEmailResult,
  ResearchSourceRecord,
  RiskItemRecord,
  SavedItemRecord,
  ScheduleItemRecord,
  TaskItemRecord,
  VenueRecord,
  WeatherSnapshotRecord,
} from '../../shared/types';

// Keep auth bearer token and session ID strictly in JavaScript memory (never localStorage/sessionStorage).
let memoryToken: string | null = null;
let memorySessionId: string | null = null;

export function setAuthSession(token: string | null, sessionId: string | null) {
  memoryToken = token;
  memorySessionId = sessionId;
}

export function clearAuthSession() {
  memoryToken = null;
  memorySessionId = null;
}

export function getAuthSessionMeta() {
  return { token: memoryToken, sessionId: memorySessionId };
}

export function makeSafeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'EventFlow-Client',
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }
  if (memorySessionId) {
    headers['X-Session-Id'] = memorySessionId;
  }
  return headers;
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.error === 'string' && data.error.trim()) {
      return data.error;
    }
  } catch {
    // ignore
  }
  return fallback;
}

export interface StoredWorkspacePayload {
  plan?: Omit<EventPlanRecord, 'createdAt' | 'updatedAt'> | null;
  venues?: Array<Omit<VenueRecord, 'createdAt' | 'updatedAt'>>;
  catering?: Array<Omit<CateringRecord, 'createdAt' | 'updatedAt'>>;
  budgetItems?: Array<Omit<BudgetItemRecord, 'createdAt' | 'updatedAt'>>;
  scheduleItems?: Array<Omit<ScheduleItemRecord, 'createdAt' | 'updatedAt'>>;
  tasks?: Array<Omit<TaskItemRecord, 'createdAt' | 'updatedAt'>>;
  risks?: Array<Omit<RiskItemRecord, 'createdAt' | 'updatedAt'>>;
  researchSources?: Array<Omit<ResearchSourceRecord, 'createdAt' | 'updatedAt'>>;
  weatherSnapshot?: Omit<WeatherSnapshotRecord, 'createdAt' | 'updatedAt'> | null;
  agentRuns?: Array<Omit<AgentRunRecord, 'createdAt' | 'updatedAt'>>;
  assistantMessages?: Array<Omit<AssistantMessageRecord, 'createdAt' | 'updatedAt'>>;
}

// =========================================================================
// ROLE-BASED AUTHENTICATION API
// =========================================================================

export async function loginAdminApi(adminId: string, password: string): Promise<AuthLoginResponse> {
  const res = await fetch('/api/auth/admin/login', {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify({ adminId, password }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Invalid admin ID or password.'));
  }
  const data = (await res.json()) as AuthLoginResponse;
  setAuthSession(data.token, data.sessionId);
  return data;
}

export async function registerMemberApi(payload: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}): Promise<{ message: string; member: Omit<AuthUser, 'sessionId'> }> {
  const res = await fetch('/api/auth/member/register', {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to complete member registration.'));
  }
  return res.json();
}

export async function loginMemberApi(email: string, password: string): Promise<AuthLoginResponse> {
  const res = await fetch('/api/auth/member/login', {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Invalid email address or password.'));
  }
  const data = (await res.json()) as AuthLoginResponse;
  setAuthSession(data.token, data.sessionId);
  return data;
}

export async function fetchCurrentSessionApi(): Promise<
  { authenticated: true; sessionId: string; user: AuthUser } | { authenticated: false }
> {
  const res = await fetch('/api/auth/me', {
    method: 'GET',
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (res.status === 401) {
    clearAuthSession();
    return { authenticated: false };
  }
  if (!res.ok) {
    return { authenticated: false };
  }
  const data = (await res.json()) as {
    authenticated: boolean;
    sessionId?: string;
    user?: AuthUser;
  };
  if (data.authenticated && data.user && data.sessionId) {
    memorySessionId = data.sessionId;
    return { authenticated: true, sessionId: data.sessionId, user: data.user };
  }
  return { authenticated: false };
}

export async function logoutApi(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: getAuthHeaders(),
    });
  } finally {
    clearAuthSession();
  }
}

// =========================================================================
// PUBLIC READ-ONLY API
// =========================================================================

export async function fetchHealthAndProviders(): Promise<{
  status: string;
  providers: ProviderStatus;
}> {
  const res = await fetch('/api/health', { credentials: 'include' });
  if (!res.ok) throw new Error('Unable to inspect backend provider status.');
  return res.json();
}

export async function fetchSampleWalkthrough(): Promise<PlanningResultBundle & { event: EventRecord }> {
  const res = await fetch('/api/demo/sample-plan', { credentials: 'include' });
  if (!res.ok) throw new Error('Unable to load sample walkthrough.');
  return res.json();
}

export async function fetchCatalogCatering(queryStr = '', dietary = 'all') {
  const params = new URLSearchParams();
  if (queryStr) params.set('q', queryStr);
  if (dietary && dietary !== 'all') params.set('dietary', dietary);
  const res = await fetch(`/api/catalog/catering?${params.toString()}`, { credentials: 'include' });
  if (!res.ok) throw new Error('Unable to load catering catalog.');
  return res.json();
}

export async function fetchPublicEventsApi(): Promise<PublicEventRecord[]> {
  const res = await fetch('/api/public/events', { credentials: 'include' });
  if (!res.ok) throw new Error('Unable to load available events.');
  const data = (await res.json()) as { events: PublicEventRecord[] };
  return data.events || [];
}

export async function fetchPublicEventApi(eventId: string): Promise<PublicEventRecord> {
  const res = await fetch(`/api/public/events/${encodeURIComponent(eventId)}`, {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Event not found or registration is unavailable.'));
  }
  const data = (await res.json()) as { event: PublicEventRecord };
  return data.event;
}

// =========================================================================
// ADMIN DASHBOARD & EVENT CRUD API
// =========================================================================

export async function fetchAdminBootstrapApi(): Promise<{
  events: EventRecord[];
  publicEvents: PublicEventRecord[];
  registrations: EventRegistrationRecord[];
  savedItems: SavedItemRecord[];
  notifications: NotificationRecord[];
}> {
  const res = await fetch('/api/admin/bootstrap', {
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to load administrator dashboard.'));
  }
  return res.json();
}

export async function createAdminEventApi(
  event: Omit<EventRecord, 'createdAt' | 'updatedAt'>,
  workspace?: StoredWorkspacePayload
): Promise<{ event: EventRecord; publicEvent: PublicEventRecord }> {
  const res = await fetch('/api/admin/events', {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify({ event, workspace }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to create event.'));
  }
  return res.json();
}

export async function updateAdminEventApi(
  eventId: string,
  patch: Partial<EventRecord>
): Promise<{ event: EventRecord; publicEvent: PublicEventRecord }> {
  const res = await fetch(`/api/admin/events/${encodeURIComponent(eventId)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to update event.'));
  }
  return res.json();
}

export async function deleteAdminEventApi(eventId: string): Promise<void> {
  const res = await fetch(`/api/admin/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to delete event.'));
  }
}

export async function loadSampleAdminEventApi(): Promise<{
  event: EventRecord;
  publicEvent: PublicEventRecord;
  bundle: PlanningResultBundle;
  notification: NotificationRecord;
}> {
  const res = await fetch('/api/admin/events/load-sample', {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to load sample event.'));
  }
  return res.json();
}

export async function fetchAdminWorkspaceApi(
  eventId: string
): Promise<{ workspace: StoredWorkspacePayload | null }> {
  const res = await fetch(`/api/admin/events/${encodeURIComponent(eventId)}/workspace`, {
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to load event workspace.'));
  }
  return res.json();
}

export async function saveAdminWorkspaceApi(
  eventId: string,
  workspace: StoredWorkspacePayload
): Promise<{ ok: boolean; publicEvent?: PublicEventRecord }> {
  const res = await fetch(`/api/admin/events/${encodeURIComponent(eventId)}/workspace`, {
    method: 'PUT',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify({ workspace }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to save event workspace changes.'));
  }
  return res.json();
}

export async function fetchAdminRegistrationsApi(eventId?: string): Promise<{
  registrations: EventRegistrationRecord[];
  publicEvents: PublicEventRecord[];
}> {
  const qs = eventId && eventId !== 'all' ? `?eventId=${encodeURIComponent(eventId)}` : '';
  const res = await fetch(`/api/admin/registrations${qs}`, {
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to load event registrations.'));
  }
  return res.json();
}

export async function deleteAdminRegistrationApi(registrationId: string): Promise<{
  deleted: boolean;
  registrationId: string;
  publicEvent: PublicEventRecord | null;
}> {
  const res = await fetch(`/api/admin/registrations/${encodeURIComponent(registrationId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to remove registration.'));
  }
  return res.json();
}

export async function resendAdminRegistrationEmailApi(registrationId: string): Promise<{
  delivery: RegistrationEmailResult;
  registration: EventRegistrationRecord;
}> {
  const res = await fetch(
    `/api/admin/registrations/${encodeURIComponent(registrationId)}/resend-email`,
    {
      method: 'POST',
      credentials: 'include',
      headers: getAuthHeaders(),
    }
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to resend confirmation email.'));
  }
  return res.json();
}

export async function verifyAdminSmtpApi(): Promise<{
  connected: boolean;
  configured: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  senderName: string;
  message: string;
}> {
  const res = await fetch('/api/admin/email/verify', {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to verify SMTP connection.'));
  }
  return res.json();
}

export async function sendAdminTestEmailApi(recipientEmail: string): Promise<
  RegistrationEmailResult & {
    verification?: {
      connected: boolean;
      configured: boolean;
      message: string;
    };
  }
> {
  const res = await fetch('/api/admin/email/test', {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify({ recipientEmail }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to send test confirmation email.'));
  }
  return res.json();
}

export async function saveAdminSavedItemApi(item: SavedItemRecord): Promise<void> {
  const res = await fetch('/api/admin/saved-items', {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify({ item }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to save item.'));
  }
}

export async function deleteAdminSavedItemApi(id: string): Promise<void> {
  const res = await fetch(`/api/admin/saved-items/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to remove saved item.'));
  }
}

export async function createAdminNotificationApi(notification: NotificationRecord): Promise<void> {
  const res = await fetch('/api/admin/notifications', {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify({ notification }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to save notification.'));
  }
}

export async function markAdminNotificationReadApi(id: string): Promise<void> {
  const res = await fetch(`/api/admin/notifications/${encodeURIComponent(id)}/read`, {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to mark notification as read.'));
  }
}

// =========================================================================
// MEMBER DASHBOARD & EVENT REGISTRATION API
// =========================================================================

export async function fetchMemberEventsApi(): Promise<{
  events: PublicEventRecord[];
  registeredEventIds: string[];
}> {
  const res = await fetch('/api/member/events', {
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to load available events.'));
  }
  return res.json();
}

export async function fetchMemberRegistrationsApi(): Promise<{
  registrations: MemberRegistrationItem[];
}> {
  const res = await fetch('/api/member/registrations', {
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to load your registrations.'));
  }
  return res.json();
}

export async function registerForEventApi(
  eventId: string,
  payload: {
    fullName: string;
    email: string;
    phone: string;
    department?: string;
  }
): Promise<{
  registration: EventRegistrationRecord;
  publicEvent: PublicEventRecord;
  emailResult: RegistrationEmailResult;
}> {
  const res = await fetch(`/api/events/${encodeURIComponent(eventId)}/register`, {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Unable to complete registration.'));
  }
  return res.json();
}

// =========================================================================
// ADMIN MULTI-AGENT PLANNING & AI ASSISTANT API
// =========================================================================

export async function runStreamingPlanningAgents(
  event: EventRecord,
  planVersion: number,
  onProgress: (progress: AgentStageProgress) => void
): Promise<PlanningResultBundle> {
  const headers = getAuthHeaders();
  const res = await fetch(`/api/events/${encodeURIComponent(event.id)}/plan/stream`, {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({ event, planVersion }),
  });

  if (!res.ok || !res.body) {
    const errBody = await res.json().catch(() => ({ error: 'Planning request failed.' }));
    throw new Error(errBody.error || 'Planning request failed.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalBundle: PlanningResultBundle | null = null;
  let streamError: string | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const chunks = buffer.split('\n\n');
    buffer = chunks.pop() ?? '';

    for (const chunk of chunks) {
      const lines = chunk.split('\n');
      let eventType = 'message';
      let dataStr = '';
      for (const line of lines) {
        if (line.startsWith('event:')) eventType = line.slice(6).trim();
        if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      const parsed = JSON.parse(dataStr);
      if (eventType === 'progress') {
        onProgress(parsed as AgentStageProgress);
      } else if (eventType === 'complete') {
        finalBundle = parsed as PlanningResultBundle;
      } else if (eventType === 'error') {
        streamError = parsed.error || 'Agent execution failed.';
      }
    }
  }

  if (streamError) throw new Error(streamError);
  if (!finalBundle) throw new Error('Planning stream ended without returning a plan.');
  return finalBundle;
}

export async function searchLiveVenues(params: {
  location: string;
  eventType: string;
  venueRequirements?: string;
  indoorOutdoor: 'indoor' | 'outdoor' | 'either';
  participantCount: number;
  radiusKm?: number;
}) {
  const res = await fetch('/api/venues/search', {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Venue search failed.'));
  }
  return res.json();
}

export async function fetchLiveWeather(location: string, startDate: string, endDate: string) {
  const res = await fetch('/api/weather/forecast', {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify({ location, startDate, endDate }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Weather lookup failed.'));
  }
  return res.json();
}

export async function refreshEventResearch(event: EventRecord) {
  const res = await fetch(`/api/events/${encodeURIComponent(event.id)}/research/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify({ event }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Research refresh failed.'));
  }
  return res.json();
}

export async function reviseEventSchedule(
  event: EventRecord,
  currentSchedule: ScheduleItemRecord[],
  instruction: string
) {
  const res = await fetch(`/api/events/${encodeURIComponent(event.id)}/schedule/revise`, {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify({ event, currentSchedule, instruction }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Schedule revision failed.'));
  }
  return res.json();
}

export async function sendAssistantMessage(params: {
  event: EventRecord;
  message: string;
  history: AssistantMessageRecord[];
  budgetItems: BudgetItemRecord[];
  scheduleItems: ScheduleItemRecord[];
  catering: CateringRecord[];
}): Promise<AssistantProposalResponse> {
  const res = await fetch(`/api/events/${encodeURIComponent(params.event.id)}/assistant`, {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Assistant request failed.'));
  }
  return res.json();
}

export async function sendRegistrationConfirmationEmailRequest(params: {
  eventId: string;
  fullName: string;
  email: string;
  phone: string;
  department?: string;
  registrationCode: string;
  eventName: string;
  eventDescription?: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  venue: string;
}): Promise<RegistrationEmailResult> {
  const res = await fetch(
    `/api/events/${encodeURIComponent(params.eventId)}/registrations/send-confirmation`,
    {
      method: 'POST',
      credentials: 'include',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        fullName: params.fullName,
        email: params.email,
        phone: params.phone,
        department: params.department || '',
        registrationCode: params.registrationCode,
        eventName: params.eventName,
        eventDescription: params.eventDescription || '',
        startDate: params.startDate,
        endDate: params.endDate,
        startTime: params.startTime || '',
        endTime: params.endTime || '',
        venue: params.venue,
      }),
    }
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Email confirmation endpoint failed.'));
  }
  return res.json();
}

// =========================================================================
// CSV EXPORTS
// =========================================================================

export function exportBudgetCsv(event: EventRecord, items: BudgetItemRecord[]) {
  const summary = calculateBudget(items, event.totalBudget);
  const escape = (s: string | number | boolean) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = [
    ['Category', 'Line Item', 'Quantity', 'Unit Price', 'Line Total', 'Status', 'Label', 'Notes'].map(escape).join(','),
    ...items.map((item) =>
      [
        item.category,
        item.name,
        item.quantity,
        item.unitPrice,
        Math.round(item.quantity * item.unitPrice * 100) / 100,
        item.isConfirmed ? 'Confirmed' : 'Estimate',
        item.estimateLabel,
        item.notes || '',
      ]
        .map(escape)
        .join(',')
    ),
    '',
    ['Summary', 'Target Budget', '', '', formatCurrency(summary.budgetLimit, event.currency)].map(escape).join(','),
    ['Summary', 'Grand Total Allocated', '', '', formatCurrency(summary.grandTotal, event.currency)].map(escape).join(','),
    ['Summary', 'Remaining Budget', '', '', formatCurrency(summary.remainingBudget, event.currency)].map(escape).join(','),
  ];

  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${event.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-budget.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportScheduleCsv(event: EventRecord, items: ScheduleItemRecord[]) {
  const escape = (s: string | number) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = [
    ['Day', 'Date', 'Start Time', 'End Time', 'Session Title', 'Category', 'Notes'].map(escape).join(','),
    ...items.map((s) =>
      [s.dayNumber, s.date, s.startTime, s.endTime, s.title, s.category || '', s.notes || ''].map(escape).join(',')
    ),
  ];
  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${event.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-schedule.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportRegistrationsCsv(
  registrations: EventRegistrationRecord[],
  eventNameMap: Record<string, string>,
  filePrefix = 'event-registrations'
) {
  const escape = (s: string | number | undefined) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = [
    [
      'Registration ID',
      'Full Name',
      'Email Address',
      'Phone Number',
      'Department / Organization',
      'Event Name',
      'Status',
      'Email Delivery',
      'Registered At',
    ]
      .map(escape)
      .join(','),
    ...registrations.map((r) =>
      [
        r.registrationCode,
        r.fullName,
        r.email,
        r.phone,
        r.department || '',
        eventNameMap[r.eventId] || r.eventId,
        r.status,
        r.emailStatus,
        r.registeredAt,
      ]
        .map(escape)
        .join(',')
    ),
  ];

  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filePrefix.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
