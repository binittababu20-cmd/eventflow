import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { normalizeEmail } from '../../shared/planningMath';
import type {
  AgentRunRecord,
  AssistantMessageRecord,
  BudgetItemRecord,
  CateringRecord,
  EventPlanRecord,
  EventRecord,
  EventRegistrationRecord,
  NotificationRecord,
  PlanningResultBundle,
  PublicEventRecord,
  RegistrationEmailResult,
  ResearchSourceRecord,
  RiskItemRecord,
  SavedItemRecord,
  ScheduleItemRecord,
  TaskItemRecord,
  UserProfileRecord,
  VenueRecord,
  WeatherSnapshotRecord,
} from '../../shared/types';
import { OperationType, db, handleFirestoreError } from './firebase';

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').slice(0, max);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export async function getOrCreateUserProfile(
  uid: string,
  displayName: string,
  email?: string | null
): Promise<UserProfileRecord> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfileRecord;
    }
    const profile: UserProfileRecord = {
      uid,
      displayName: clampStr(displayName || 'Event Organiser', 120),
      ...(email ? { email: clampStr(email, 254) } : {}),
      currency: 'INR',
      dateFormat: 'DD/MM/YYYY',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  patch: Pick<UserProfileRecord, 'displayName' | 'currency' | 'dateFormat'>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampStr(patch.displayName, 120),
      currency: patch.currency,
      dateFormat: patch.dateFormat,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listUserEvents(uid: string): Promise<EventRecord[]> {
  const path = 'events';
  try {
    const q = query(collection(db, 'events'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as EventRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveEvent(event: Omit<EventRecord, 'createdAt' | 'updatedAt'>, isNew: boolean): Promise<void> {
  const path = `events/${event.id}`;
  try {
    const ref = doc(db, 'events', event.id);
    if (isNew) {
      await setDoc(
        ref,
        stripUndefined({
          ...event,
          name: clampStr(event.name, 180),
          eventType: clampStr(event.eventType, 80),
          description: clampStr(event.description, 2000),
          location: clampStr(event.location, 200),
          venueRequirements: clampStr(event.venueRequirements, 1000),
          foodRequirements: clampStr(event.foodRequirements, 1000),
          dietaryNotes: clampStr(event.dietaryNotes, 600),
          equipmentNeeds: clampStr(event.equipmentNeeds, 1000),
          organiserNotes: clampStr(event.organiserNotes, 2000),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await updateDoc(
        ref,
        stripUndefined({
          name: clampStr(event.name, 180),
          eventType: clampStr(event.eventType, 80),
          description: clampStr(event.description, 2000),
          location: clampStr(event.location, 200),
          searchRadiusKm: event.searchRadiusKm ?? 15,
          startDate: event.startDate,
          endDate: event.endDate,
          startTime: clampStr(event.startTime, 10),
          endTime: clampStr(event.endTime, 10),
          participantCount: event.participantCount,
          totalBudget: event.totalBudget,
          currency: event.currency,
          indoorOutdoor: event.indoorOutdoor,
          venueRequirements: clampStr(event.venueRequirements, 1000),
          foodRequirements: clampStr(event.foodRequirements, 1000),
          dietaryNotes: clampStr(event.dietaryNotes, 600),
          equipmentNeeds: clampStr(event.equipmentNeeds, 1000),
          organiserNotes: clampStr(event.organiserNotes, 2000),
          status: event.status,
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function updateEventFields(
  eventId: string,
  patch: Partial<Omit<EventRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const path = `events/${eventId}`;
  try {
    await updateDoc(
      doc(db, 'events', eventId),
      stripUndefined({
        ...patch,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function listSubcollection<T>(eventId: string, subName: string, uid: string, max = 100): Promise<T[]> {
  const path = `events/${eventId}/${subName}`;
  try {
    const q = query(collection(db, 'events', eventId, subName), where('ownerId', '==', uid), limit(max));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface FullEventWorkspaceData {
  plans: EventPlanRecord[];
  venues: VenueRecord[];
  catering: CateringRecord[];
  budgetItems: BudgetItemRecord[];
  scheduleItems: ScheduleItemRecord[];
  tasks: TaskItemRecord[];
  risks: RiskItemRecord[];
  researchSources: ResearchSourceRecord[];
  weatherSnapshots: WeatherSnapshotRecord[];
  agentRuns: AgentRunRecord[];
  assistantMessages: AssistantMessageRecord[];
}

export async function loadEventWorkspace(eventId: string, uid: string): Promise<FullEventWorkspaceData> {
  const [
    plans,
    venues,
    catering,
    budgetItems,
    scheduleItems,
    tasks,
    risks,
    researchSources,
    weatherSnapshots,
    agentRuns,
    assistantMessages,
  ] = await Promise.all([
    listSubcollection<EventPlanRecord>(eventId, 'plans', uid, 10),
    listSubcollection<VenueRecord>(eventId, 'venues', uid, 30),
    listSubcollection<CateringRecord>(eventId, 'catering', uid, 30),
    listSubcollection<BudgetItemRecord>(eventId, 'budgetItems', uid, 80),
    listSubcollection<ScheduleItemRecord>(eventId, 'scheduleItems', uid, 80),
    listSubcollection<TaskItemRecord>(eventId, 'tasks', uid, 80),
    listSubcollection<RiskItemRecord>(eventId, 'risks', uid, 40),
    listSubcollection<ResearchSourceRecord>(eventId, 'researchSources', uid, 40),
    listSubcollection<WeatherSnapshotRecord>(eventId, 'weatherSnapshots', uid, 10),
    listSubcollection<AgentRunRecord>(eventId, 'agentRuns', uid, 30),
    listSubcollection<AssistantMessageRecord>(eventId, 'assistantMessages', uid, 60),
  ]);

  return {
    plans,
    venues,
    catering,
    budgetItems,
    scheduleItems,
    tasks,
    risks,
    researchSources,
    weatherSnapshots,
    agentRuns,
    assistantMessages,
  };
}

export async function clearSubcollection(eventId: string, subName: string, uid: string): Promise<void> {
  const path = `events/${eventId}/${subName}`;
  try {
    const q = query(collection(db, 'events', eventId, subName), where('ownerId', '==', uid), limit(150));
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function replaceSubcollectionBatch<T extends { id: string }>(
  eventId: string,
  subName: string,
  uid: string,
  items: T[]
): Promise<void> {
  const path = `events/${eventId}/${subName}`;
  try {
    const q = query(collection(db, 'events', eventId, subName), where('ownerId', '==', uid), limit(150));
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    items.forEach((item) => {
      batch.set(
        doc(db, 'events', eventId, subName, item.id),
        stripUndefined({
          ...item,
          ownerId: uid,
          eventId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAssistantTurnBatch(
  eventId: string,
  messages: AssistantMessageRecord[]
): Promise<void> {
  if (messages.length === 0) return;
  const path = `events/${eventId}/assistantMessages`;
  try {
    const batch = writeBatch(db);
    messages.forEach((m) => {
      batch.set(
        doc(db, 'events', eventId, 'assistantMessages', m.id),
        stripUndefined({
          ...m,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function savePlanningBundleToFirestore(
  uid: string,
  eventId: string,
  bundle: PlanningResultBundle,
  isNewEvent = false
): Promise<void> {
  // Replace generated subcollections cleanly when re-running on an existing event
  if (!isNewEvent) {
    await Promise.all([
      clearSubcollection(eventId, 'venues', uid),
      clearSubcollection(eventId, 'catering', uid),
      clearSubcollection(eventId, 'budgetItems', uid),
      clearSubcollection(eventId, 'scheduleItems', uid),
      clearSubcollection(eventId, 'tasks', uid),
      clearSubcollection(eventId, 'risks', uid),
      clearSubcollection(eventId, 'researchSources', uid),
    ]);
  }

  const path = `events/${eventId}`;
  try {
    const batch = writeBatch(db);

    batch.set(
      doc(db, 'events', eventId, 'plans', bundle.plan.id),
      stripUndefined({
        ...bundle.plan,
        ownerId: uid,
        eventId,
        executiveSummary: clampStr(bundle.plan.executiveSummary, 4000),
        assumptions: bundle.plan.assumptions.slice(0, 20).map((s) => clampStr(s, 400)),
        warnings: bundle.plan.warnings.slice(0, 20).map((s) => clampStr(s, 400)),
        missingInformation: bundle.plan.missingInformation.slice(0, 20).map((s) => clampStr(s, 400)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    bundle.venues.forEach((v) => {
      batch.set(
        doc(db, 'events', eventId, 'venues', v.id),
        stripUndefined({
          ...v,
          ownerId: uid,
          eventId,
          name: clampStr(v.name, 200),
          address: clampStr(v.address, 300),
          suitabilityReason: clampStr(v.suitabilityReason, 800),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    bundle.catering.forEach((c) => {
      batch.set(
        doc(db, 'events', eventId, 'catering', c.id),
        stripUndefined({
          ...c,
          ownerId: uid,
          eventId,
          providerName: clampStr(c.providerName, 180),
          packageName: clampStr(c.packageName, 180),
          dietaryTags: (c.dietaryTags ?? []).slice(0, 10).map((t) => clampStr(t, 60)),
          menuSummary: clampStr(c.menuSummary, 800),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    bundle.budgetItems.forEach((b) => {
      batch.set(
        doc(db, 'events', eventId, 'budgetItems', b.id),
        stripUndefined({
          ...b,
          ownerId: uid,
          eventId,
          name: clampStr(b.name, 180),
          notes: clampStr(b.notes, 500),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    bundle.scheduleItems.forEach((s) => {
      batch.set(
        doc(db, 'events', eventId, 'scheduleItems', s.id),
        stripUndefined({
          ...s,
          ownerId: uid,
          eventId,
          title: clampStr(s.title, 180),
          notes: clampStr(s.notes, 500),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    bundle.tasks.forEach((t) => {
      batch.set(
        doc(db, 'events', eventId, 'tasks', t.id),
        stripUndefined({
          ...t,
          ownerId: uid,
          eventId,
          title: clampStr(t.title, 200),
          roleLabel: clampStr(t.roleLabel, 100),
          assignee: clampStr(t.assignee, 120),
          notes: clampStr(t.notes, 500),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    bundle.risks.forEach((r) => {
      batch.set(
        doc(db, 'events', eventId, 'risks', r.id),
        stripUndefined({
          ...r,
          ownerId: uid,
          eventId,
          title: clampStr(r.title, 200),
          explanation: clampStr(r.explanation, 800),
          mitigation: clampStr(r.mitigation, 800),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    bundle.researchSources.forEach((s) => {
      batch.set(
        doc(db, 'events', eventId, 'researchSources', s.id),
        stripUndefined({
          ...s,
          ownerId: uid,
          eventId,
          sourceName: clampStr(s.sourceName, 160),
          summary: clampStr(s.summary, 800),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    batch.set(
      doc(db, 'events', eventId, 'weatherSnapshots', bundle.weatherSnapshot.id),
      stripUndefined({
        ...bundle.weatherSnapshot,
        ownerId: uid,
        eventId,
        horizonNote: clampStr(bundle.weatherSnapshot.horizonNote, 600),
        dailySummary: (bundle.weatherSnapshot.dailySummary ?? []).slice(0, 16).map((d) => clampStr(d, 300)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    bundle.agentRuns.forEach((run) => {
      batch.set(
        doc(db, 'events', eventId, 'agentRuns', run.id),
        stripUndefined({
          ...run,
          ownerId: uid,
          eventId,
          summary: clampStr(run.summary, 1000),
          toolsInvoked: (run.toolsInvoked ?? []).slice(0, 12),
          warnings: (run.warnings ?? []).slice(0, 12).map((w) => clampStr(w, 300)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    batch.update(doc(db, 'events', eventId), {
      status: 'planned',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertSubcollectionDoc<T extends { id: string }>(
  eventId: string,
  subName: string,
  item: T,
  isNew: boolean
): Promise<void> {
  const path = `events/${eventId}/${subName}/${item.id}`;
  try {
    const ref = doc(db, 'events', eventId, subName, item.id);
    if (isNew) {
      await setDoc(
        ref,
        stripUndefined({
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      const { createdAt: _c, updatedAt: _u, id: _i, eventId: _e, ownerId: _o, ...mutable } = item as Record<string, unknown>;
      await updateDoc(
        ref,
        stripUndefined({
          ...mutable,
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteSubcollectionDoc(eventId: string, subName: string, docId: string): Promise<void> {
  const path = `events/${eventId}/${subName}/${docId}`;
  try {
    await deleteDoc(doc(db, 'events', eventId, subName, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteEventCascade(eventId: string, uid: string): Promise<void> {
  const subcollections = [
    'plans',
    'venues',
    'catering',
    'budgetItems',
    'scheduleItems',
    'tasks',
    'risks',
    'researchSources',
    'weatherSnapshots',
    'agentRuns',
    'assistantMessages',
    'registrations',
    'registrationLocks',
  ];
  await Promise.all(subcollections.map((sub) => clearSubcollection(eventId, sub, uid)));
  const path = `events/${eventId}`;
  try {
    await Promise.all([
      deleteDoc(doc(db, 'events', eventId)),
      deleteDoc(doc(db, 'publicEvents', eventId)).catch(() => {}),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listSavedItems(uid: string): Promise<SavedItemRecord[]> {
  const path = 'savedItems';
  try {
    const q = query(collection(db, 'savedItems'), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SavedItemRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserItem(item: Omit<SavedItemRecord, 'createdAt' | 'updatedAt'>): Promise<void> {
  const path = `savedItems/${item.id}`;
  try {
    await setDoc(
      doc(db, 'savedItems', item.id),
      stripUndefined({
        ...item,
        title: clampStr(item.title, 200),
        subtitle: clampStr(item.subtitle, 300),
        location: clampStr(item.location, 200),
        sourceName: clampStr(item.sourceName, 120),
        sourceUrl: clampStr(item.sourceUrl, 600),
        notes: clampStr(item.notes, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeSavedItem(savedId: string): Promise<void> {
  const path = `savedItems/${savedId}`;
  try {
    await deleteDoc(doc(db, 'savedItems', savedId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listNotifications(uid: string): Promise<NotificationRecord[]> {
  const path = 'notifications';
  try {
    const q = query(collection(db, 'notifications'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as NotificationRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createNotification(notif: Omit<NotificationRecord, 'createdAt' | 'updatedAt'>): Promise<void> {
  const path = `notifications/${notif.id}`;
  try {
    await setDoc(
      doc(db, 'notifications', notif.id),
      stripUndefined({
        ...notif,
        title: clampStr(notif.title, 180),
        message: clampStr(notif.message, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNotification(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteUserProfile(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function makeRegistrationHashId(eventId: string, email: string): Promise<string> {
  const normalized = `${eventId}:${normalizeEmail(email)}`;
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const encoded = new TextEncoder().encode(normalized);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `reg_${hex.slice(0, 32)}`;
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b) >>> 0;
  }
  return `reg_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export async function syncPublicEventProjection(
  event: Omit<EventRecord, 'createdAt' | 'updatedAt'>,
  venueName?: string
): Promise<PublicEventRecord> {
  const path = `publicEvents/${event.id}`;
  const ref = doc(db, 'publicEvents', event.id);
  const resolvedVenue = clampStr(venueName || event.location, 220);
  const baseFields = {
    name: clampStr(event.name, 180),
    eventType: clampStr(event.eventType, 80),
    description: clampStr(event.description || '', 2000),
    location: clampStr(event.location, 200),
    venueName: resolvedVenue,
    startDate: event.startDate,
    endDate: event.endDate,
    startTime: clampStr(event.startTime || '09:00', 10),
    endTime: clampStr(event.endTime || '17:00', 10),
    participantCount: Math.max(1, Math.trunc(event.participantCount)),
    registrationOpen: event.status !== 'archived',
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as PublicEventRecord;
      const updatePayload = stripUndefined({
        ...baseFields,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(ref, updatePayload);
      return {
        ...existingData,
        ...baseFields,
      };
    }

    const createPayload: PublicEventRecord = {
      id: event.id,
      ownerId: event.ownerId,
      ...baseFields,
      registeredCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, stripUndefined(createPayload as unknown as Record<string, unknown>));
    return createPayload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ensurePublicEventProjectionsForOwner(
  events: EventRecord[]
): Promise<Record<string, PublicEventRecord>> {
  const map: Record<string, PublicEventRecord> = {};
  if (events.length === 0) return map;

  const results = await Promise.all(
    events.slice(0, 30).map(async (ev) => {
      try {
        const snap = await getDoc(doc(db, 'publicEvents', ev.id));
        if (snap.exists()) {
          return snap.data() as PublicEventRecord;
        }
        return await syncPublicEventProjection(ev);
      } catch {
        return {
          id: ev.id,
          ownerId: ev.ownerId,
          name: ev.name,
          eventType: ev.eventType,
          description: ev.description,
          location: ev.location,
          venueName: ev.location,
          startDate: ev.startDate,
          endDate: ev.endDate,
          startTime: ev.startTime,
          endTime: ev.endTime,
          participantCount: ev.participantCount,
          registeredCount: 0,
          registrationOpen: ev.status !== 'archived',
        } as PublicEventRecord;
      }
    })
  );

  for (const pub of results) {
    map[pub.id] = pub;
  }
  return map;
}

export async function getPublicEvent(eventId: string): Promise<PublicEventRecord | null> {
  const path = `publicEvents/${eventId}`;
  try {
    const snap = await getDoc(doc(db, 'publicEvents', eventId));
    return snap.exists() ? (snap.data() as PublicEventRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listOpenPublicEvents(): Promise<PublicEventRecord[]> {
  const path = 'publicEvents';
  try {
    const q = query(
      collection(db, 'publicEvents'),
      where('registrationOpen', '==', true),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicEventRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function registerForEventAtomic(params: {
  eventId: string;
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  department?: string;
}): Promise<{ registration: EventRegistrationRecord; publicEvent: PublicEventRecord }> {
  const cleanEmail = normalizeEmail(params.email);
  const regId = await makeRegistrationHashId(params.eventId, cleanEmail);
  const registrationCode = `EVT-${regId.slice(4, 12).toUpperCase()}`;
  const pubRef = doc(db, 'publicEvents', params.eventId);
  const regRef = doc(db, 'events', params.eventId, 'registrations', regId);
  const lockRef = doc(db, 'events', params.eventId, 'registrationLocks', regId);
  const registeredAt = new Date().toISOString();

  try {
    return await runTransaction(db, async (tx) => {
      const pubSnap = await tx.get(pubRef);
      if (!pubSnap.exists()) {
        throw new Error('This event is not available for registration.');
      }
      const pub = pubSnap.data() as PublicEventRecord;
      if (!pub.registrationOpen) {
        throw new Error('Registration is currently closed for this event.');
      }
      if (pub.registeredCount >= pub.participantCount) {
        throw new Error('No seats remaining. This event has reached full capacity.');
      }

      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists()) {
        throw new Error(
          `The email address "${cleanEmail}" is already registered for this event.`
        );
      }

      const regDoc: EventRegistrationRecord = {
        id: regId,
        registrationCode,
        eventId: params.eventId,
        ownerId: pub.ownerId,
        submittedByUid: params.uid,
        fullName: clampStr(params.fullName.trim(), 120),
        email: clampStr(cleanEmail, 254),
        phone: clampStr(params.phone.trim(), 30),
        ...(params.department?.trim()
          ? { department: clampStr(params.department.trim(), 160) }
          : {}),
        status: 'confirmed',
        emailStatus: 'pending',
        registeredAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(regRef, stripUndefined(regDoc as unknown as Record<string, unknown>));
      tx.set(lockRef, {
        id: regId,
        eventId: params.eventId,
        ownerId: pub.ownerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const nextRegisteredCount = pub.registeredCount + 1;
      tx.update(pubRef, {
        registeredCount: nextRegisteredCount,
        updatedAt: serverTimestamp(),
      });

      return {
        registration: { ...regDoc },
        publicEvent: {
          ...pub,
          registeredCount: nextRegisteredCount,
        },
      };
    });
  } catch (error) {
    if (error instanceof Error && (
      error.message.includes('already registered') ||
      error.message.includes('No seats remaining') ||
      error.message.includes('not available') ||
      error.message.includes('currently closed')
    )) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `events/${params.eventId}/registrations/${regId}`);
  }
}

export async function updateRegistrationEmailStatus(
  eventId: string,
  regId: string,
  emailResult: RegistrationEmailResult
): Promise<void> {
  const path = `events/${eventId}/registrations/${regId}`;
  try {
    await updateDoc(
      doc(db, 'events', eventId, 'registrations', regId),
      stripUndefined({
        emailStatus: emailResult.status,
        ...(emailResult.messageId
          ? { emailMessageId: clampStr(emailResult.messageId, 200) }
          : {}),
        ...(emailResult.status === 'failed'
          ? { emailError: clampStr(emailResult.reason, 400) }
          : { emailError: '' }),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listRegistrationsForEvents(
  eventIds: string[],
  ownerUid: string
): Promise<EventRegistrationRecord[]> {
  if (eventIds.length === 0) return [];
  const lists = await Promise.all(
    eventIds.map((eventId) =>
      listSubcollection<EventRegistrationRecord>(eventId, 'registrations', ownerUid, 300).catch(
        () => [] as EventRegistrationRecord[]
      )
    )
  );
  return lists
    .flat()
    .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt));
}

export async function removeRegistrationAtomic(
  eventId: string,
  regId: string
): Promise<number> {
  const pubRef = doc(db, 'publicEvents', eventId);
  const regRef = doc(db, 'events', eventId, 'registrations', regId);
  const lockRef = doc(db, 'events', eventId, 'registrationLocks', regId);

  try {
    return await runTransaction(db, async (tx) => {
      const pubSnap = await tx.get(pubRef);
      let nextCount = 0;
      if (pubSnap.exists()) {
        const pub = pubSnap.data() as PublicEventRecord;
        nextCount = Math.max(0, pub.registeredCount - 1);
        tx.update(pubRef, {
          registeredCount: nextCount,
          updatedAt: serverTimestamp(),
        });
      }
      tx.delete(regRef);
      tx.delete(lockRef);
      return nextCount;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `events/${eventId}/registrations/${regId}`);
  }
}
