import type {
  BudgetCategory,
  BudgetItemRecord,
  CurrencyCode,
  ScheduleItemRecord,
} from './types.ts';

export interface DateValidationResult {
  valid: boolean;
  days: number;
  error?: string;
}

export interface CategoryBreakdown {
  category: BudgetCategory;
  confirmedAmount: number;
  estimatedAmount: number;
  totalAmount: number;
  percentageOfTotal: number;
}

export interface BudgetSummary {
  budgetLimit: number;
  confirmedTotal: number;
  estimatedTotal: number;
  grandTotal: number;
  remainingBudget: number;
  overBudgetBy: number;
  isOverBudget: boolean;
  utilizationPercent: number;
  byCategory: CategoryBreakdown[];
}

export interface CostReductionSuggestion {
  itemId: string;
  itemName: string;
  category: BudgetCategory;
  currentTotal: number;
  suggestedUnitPrice: number;
  suggestedTotal: number;
  potentialSavings: number;
  rationale: string;
}

export interface ScheduleOverlap {
  dayNumber: number;
  date: string;
  itemA: string;
  itemB: string;
  message: string;
}

export interface ScheduleValidationResult {
  valid: boolean;
  overlaps: ScheduleOverlap[];
  invalidTimes: string[];
}

export function getCurrencySymbol(currency: CurrencyCode): string {
  switch (currency) {
    case 'INR':
      return '₹';
    case 'USD':
      return '$';
    case 'EUR':
      return '€';
    case 'GBP':
      return '£';
  }
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'INR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Math.round(safe));
}

export function validateEventDates(startDate: string, endDate: string): DateValidationResult {
  const isoPattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoPattern.test(startDate) || !isoPattern.test(endDate)) {
    return { valid: false, days: 0, error: 'Start and end dates must use YYYY-MM-DD format.' };
  }

  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);

  const startObj = new Date(startUtc);
  const endObj = new Date(endUtc);
  if (
    startObj.getUTCFullYear() !== sy ||
    startObj.getUTCMonth() !== sm - 1 ||
    startObj.getUTCDate() !== sd
  ) {
    return { valid: false, days: 0, error: 'Start date is not a valid calendar date.' };
  }
  if (
    endObj.getUTCFullYear() !== ey ||
    endObj.getUTCMonth() !== em - 1 ||
    endObj.getUTCDate() !== ed
  ) {
    return { valid: false, days: 0, error: 'End date is not a valid calendar date.' };
  }

  if (endUtc < startUtc) {
    return { valid: false, days: 0, error: 'End date cannot be earlier than the start date.' };
  }

  const diffDays = Math.round((endUtc - startUtc) / (24 * 60 * 60 * 1000)) + 1;
  if (diffDays > 60) {
    return { valid: false, days: diffDays, error: 'Event duration cannot exceed 60 days.' };
  }

  return { valid: true, days: diffDays };
}

export function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function calculateBudget(
  items: Array<Pick<BudgetItemRecord, 'category' | 'quantity' | 'unitPrice' | 'isConfirmed'>>,
  budgetLimit: number
): BudgetSummary {
  const categories: BudgetCategory[] = [
    'venue',
    'food',
    'equipment',
    'decoration',
    'transport',
    'marketing',
    'staff',
    'contingency',
    'other',
  ];

  const categoryTotals = new Map<BudgetCategory, { confirmed: number; estimated: number }>();
  for (const cat of categories) {
    categoryTotals.set(cat, { confirmed: 0, estimated: 0 });
  }

  let confirmedTotal = 0;
  let estimatedTotal = 0;

  for (const item of items) {
    const qty = Number.isFinite(item.quantity) && item.quantity >= 0 ? item.quantity : 0;
    const price = Number.isFinite(item.unitPrice) && item.unitPrice >= 0 ? item.unitPrice : 0;
    const lineTotal = Math.round(qty * price * 100) / 100;
    const bucket = categoryTotals.get(item.category) ?? { confirmed: 0, estimated: 0 };

    if (item.isConfirmed) {
      confirmedTotal += lineTotal;
      bucket.confirmed += lineTotal;
    } else {
      estimatedTotal += lineTotal;
      bucket.estimated += lineTotal;
    }
    categoryTotals.set(item.category, bucket);
  }

  const grandTotal = Math.round((confirmedTotal + estimatedTotal) * 100) / 100;
  const safeLimit = Number.isFinite(budgetLimit) && budgetLimit >= 0 ? budgetLimit : 0;
  const remainingBudget = Math.round((safeLimit - grandTotal) * 100) / 100;
  const overBudgetBy = grandTotal > safeLimit ? Math.round((grandTotal - safeLimit) * 100) / 100 : 0;
  const isOverBudget = overBudgetBy > 0;
  const utilizationPercent =
    safeLimit > 0 ? Math.round((grandTotal / safeLimit) * 1000) / 10 : grandTotal > 0 ? 100 : 0;

  const byCategory: CategoryBreakdown[] = categories
    .map((category) => {
      const entry = categoryTotals.get(category)!;
      const total = Math.round((entry.confirmed + entry.estimated) * 100) / 100;
      return {
        category,
        confirmedAmount: Math.round(entry.confirmed * 100) / 100,
        estimatedAmount: Math.round(entry.estimated * 100) / 100,
        totalAmount: total,
        percentageOfTotal: grandTotal > 0 ? Math.round((total / grandTotal) * 1000) / 10 : 0,
      };
    })
    .filter((entry) => entry.totalAmount > 0);

  return {
    budgetLimit: safeLimit,
    confirmedTotal: Math.round(confirmedTotal * 100) / 100,
    estimatedTotal: Math.round(estimatedTotal * 100) / 100,
    grandTotal,
    remainingBudget,
    overBudgetBy,
    isOverBudget,
    utilizationPercent,
    byCategory,
  };
}

export function suggestCostReductions(
  items: Array<Pick<BudgetItemRecord, 'id' | 'name' | 'category' | 'quantity' | 'unitPrice' | 'isConfirmed'>>,
  budgetLimit: number
): CostReductionSuggestion[] {
  const summary = calculateBudget(items, budgetLimit);
  if (!summary.isOverBudget) return [];

  let deficitRemaining = summary.overBudgetBy;
  const reducible = items
    .filter((item) => !item.isConfirmed && item.quantity > 0 && item.unitPrice > 0)
    .map((item) => ({
      ...item,
      lineTotal: item.quantity * item.unitPrice,
    }))
    .sort((a, b) => {
      const priorityOrder: Record<BudgetCategory, number> = {
        decoration: 1,
        marketing: 2,
        equipment: 3,
        food: 4,
        transport: 5,
        other: 6,
        staff: 7,
        venue: 8,
        contingency: 9,
      };
      const diff = (priorityOrder[a.category] ?? 5) - (priorityOrder[b.category] ?? 5);
      return diff !== 0 ? diff : b.lineTotal - a.lineTotal;
    });

  const suggestions: CostReductionSuggestion[] = [];
  for (const item of reducible) {
    if (deficitRemaining <= 0) break;
    const maxCut = item.category === 'contingency' ? item.lineTotal * 0.25 : item.lineTotal * 0.35;
    const cut = Math.min(deficitRemaining, Math.round(maxCut));
    if (cut <= 0) continue;

    const newTotal = Math.max(0, Math.round(item.lineTotal - cut));
    const suggestedUnitPrice = Math.max(0, Math.round(newTotal / item.quantity));
    const actualSavings = Math.round(item.lineTotal - suggestedUnitPrice * item.quantity);

    if (actualSavings > 0) {
      suggestions.push({
        itemId: item.id,
        itemName: item.name,
        category: item.category,
        currentTotal: Math.round(item.lineTotal),
        suggestedUnitPrice,
        suggestedTotal: suggestedUnitPrice * item.quantity,
        potentialSavings: actualSavings,
        rationale: `Reduce unconfirmed ${item.category} estimate by negotiating rate or scaling scope.`,
      });
      deficitRemaining -= actualSavings;
    }
  }

  return suggestions;
}

export function parseTimeToMinutes(timeStr: string): number | null {
  const trimmed = timeStr.trim();
  const match24 = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match24) return null;
  const hours = Number(match24[1]);
  const minutes = Number(match24[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function validateSchedule(
  items: Array<Pick<ScheduleItemRecord, 'dayNumber' | 'date' | 'title' | 'startTime' | 'endTime'>>
): ScheduleValidationResult {
  const overlaps: ScheduleOverlap[] = [];
  const invalidTimes: string[] = [];

  const parsed = items.map((item) => {
    const start = parseTimeToMinutes(item.startTime);
    const end = parseTimeToMinutes(item.endTime);
    if (start === null || end === null) {
      invalidTimes.push(`"${item.title}" has an invalid time format (${item.startTime} - ${item.endTime}). Use HH:MM.`);
    } else if (end <= start) {
      invalidTimes.push(`"${item.title}" ends at or before it starts (${item.startTime} - ${item.endTime}).`);
    }
    return { ...item, start, end };
  });

  const byDay = new Map<number, typeof parsed>();
  for (const item of parsed) {
    const group = byDay.get(item.dayNumber) ?? [];
    group.push(item);
    byDay.set(item.dayNumber, group);
  }

  for (const [dayNumber, dayItems] of byDay.entries()) {
    const validItems = dayItems
      .filter((i): i is typeof i & { start: number; end: number } => i.start !== null && i.end !== null && i.end > i.start)
      .sort((a, b) => a.start - b.start);

    for (let i = 0; i < validItems.length - 1; i++) {
      const current = validItems[i];
      const next = validItems[i + 1];
      if (current.end > next.start) {
        overlaps.push({
          dayNumber,
          date: current.date,
          itemA: current.title,
          itemB: next.title,
          message: `Day ${dayNumber}: "${current.title}" (${current.startTime}-${current.endTime}) overlaps with "${next.title}" (${next.startTime}-${next.endTime}).`,
        });
      }
    }
  }

  return {
    valid: overlaps.length === 0 && invalidTimes.length === 0,
    overlaps,
    invalidTimes,
  };
}

export function sortScheduleItems<T extends Pick<ScheduleItemRecord, 'dayNumber' | 'startTime' | 'sortOrder'>>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    if (a.dayNumber !== b.dayNumber) return a.dayNumber - b.dayNumber;
    const ma = parseTimeToMinutes(a.startTime) ?? 9999;
    const mb = parseTimeToMinutes(b.startTime) ?? 9999;
    if (ma !== mb) return ma - mb;
    return a.sortOrder - b.sortOrder;
  });
}

export function validateEventInput(input: {
  name?: string;
  eventType?: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  participantCount?: number;
  totalBudget?: number;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.name || input.name.trim().length < 2) {
    errors.name = 'Please enter an event name (at least 2 characters).';
  }
  if (!input.eventType || input.eventType.trim().length < 2) {
    errors.eventType = 'Please select or enter an event type.';
  }
  if (!input.location || input.location.trim().length < 2) {
    errors.location = 'Please provide a city, area, or address.';
  }
  if (!input.startDate || !input.endDate) {
    errors.dates = 'Start date and end date are required.';
  } else {
    const dv = validateEventDates(input.startDate, input.endDate);
    if (!dv.valid && dv.error) {
      errors.dates = dv.error;
    }
  }
  if (typeof input.participantCount !== 'number' || !Number.isInteger(input.participantCount) || input.participantCount < 1) {
    errors.participantCount = 'Participant count must be a whole number of at least 1.';
  }
  if (typeof input.totalBudget !== 'number' || !Number.isFinite(input.totalBudget) || input.totalBudget < 0) {
    errors.totalBudget = 'Budget must be zero or a positive number.';
  }
  return errors;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateRegistrationInput(input: {
  fullName?: string;
  email?: string;
  phone?: string;
  department?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = (input.fullName || '').trim();
  const email = normalizeEmail(input.email || '');
  const phone = (input.phone || '').trim();
  const dept = (input.department || '').trim();

  if (name.length < 2 || name.length > 120) {
    errors.fullName = 'Please enter your full name (2–120 characters).';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) {
    errors.email = 'Please enter a valid email address.';
  }
  const digitCount = phone.replace(/\D/g, '').length;
  if (phone.length < 5 || phone.length > 30 || digitCount < 7) {
    errors.phone = 'Please enter a valid phone number (at least 7 digits).';
  }
  if (dept.length > 160) {
    errors.department = 'Department or organization must be 160 characters or fewer.';
  }

  return errors;
}

export function validateMemberSignupInput(input: {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
}): Record<string, string> {
  const errors = validateRegistrationInput({
    fullName: input.fullName,
    email: input.email,
    phone: input.phone,
  });

  const password = input.password || '';
  const confirm = input.confirmPassword || '';

  if (password.length < 6 || password.length > 128) {
    errors.password = 'Password must be between 6 and 128 characters.';
  }
  if (confirm !== password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
}
