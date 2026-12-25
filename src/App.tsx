import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sortScheduleItems, validateSchedule } from '../shared/planningMath';
import type {
  AgentRunRecord,
  AgentStageProgress,
  AssistantMessageRecord,
  AssistantProposalResponse,
  AuthUser,
  BudgetItemRecord,
  CateringRecord,
  EventPlanRecord,
  EventRecord,
  EventRegistrationRecord,
  MemberRegistrationItem,
  NotificationRecord,
  PlanningResultBundle,
  PublicEventRecord,
  ResearchSourceRecord,
  RiskItemRecord,
  SavedItemRecord,
  ScheduleItemRecord,
  TaskItemRecord,
  UserProfileRecord,
  UserRole,
  VenueRecord,
  WeatherSnapshotRecord,
} from '../shared/types';
import { AdminRegistrationsView } from './components/AdminRegistrationsView';
import { AppShell, type NavRoute } from './components/AppShell';
import { AssistantView } from './components/AssistantView';
import { AuthPortalView, type AuthPortalMode } from './components/AuthPortalView';
import { BudgetView } from './components/BudgetView';
import { CateringView } from './components/CateringView';
import { CreateEventWizard } from './components/CreateEventWizard';
import { DashboardView } from './components/DashboardView';
import { EventPlanWorkspace } from './components/EventPlanWorkspace';
import { EventRegistrationView } from './components/EventRegistrationView';
import { LandingPage } from './components/LandingPage';
import { MemberDashboardView } from './components/MemberDashboardView';
import { MyEventsView } from './components/MyEventsView';
import { RisksWeatherView } from './components/RisksWeatherView';
import { SavedItemsView } from './components/SavedItemsView';
import { ScheduleView } from './components/ScheduleView';
import { SettingsView } from './components/SettingsView';
import { TasksView } from './components/TasksView';
import { VenuesView } from './components/VenuesView';
import {
  type StoredWorkspacePayload,
  createAdminEventApi,
  createAdminNotificationApi,
  deleteAdminEventApi,
  deleteAdminRegistrationApi,
  deleteAdminSavedItemApi,
  fetchAdminBootstrapApi,
  fetchAdminRegistrationsApi,
  fetchAdminWorkspaceApi,
  fetchCurrentSessionApi,
  fetchMemberEventsApi,
  fetchMemberRegistrationsApi,
  fetchPublicEventsApi,
  fetchSampleWalkthrough,
  loadSampleAdminEventApi,
  logoutApi,
  makeSafeId,
  markAdminNotificationReadApi,
  resendAdminRegistrationEmailApi,
  runStreamingPlanningAgents,
  saveAdminSavedItemApi,
  saveAdminWorkspaceApi,
  searchLiveVenues,
  sendRegistrationConfirmationEmailRequest,
  updateAdminEventApi,
} from './lib/apiClient';

const ADMIN_ROUTES: NavRoute[] = [
  'dashboard',
  'create',
  'events',
  'registrations',
  'plan',
  'venues',
  'catering',
  'budget',
  'schedule',
  'tasks',
  'risks',
  'saved',
  'assistant',
  'settings',
];

const MEMBER_ROUTES: NavRoute[] = ['member-dashboard', 'register', 'member-registrations'];

export default function App() {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authPortalMode, setAuthPortalMode] = useState<AuthPortalMode | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingRegEventId, setPendingRegEventId] = useState<string | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);

  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard');
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [activeEventId, setActiveEventId] = useState<string | null>(null);

  const [plan, setPlan] = useState<EventPlanRecord | null>(null);
  const [venues, setVenues] = useState<VenueRecord[]>([]);
  const [catering, setCatering] = useState<CateringRecord[]>([]);
  const [budgetItems, setBudgetItems] = useState<BudgetItemRecord[]>([]);
  const [scheduleItems, setScheduleItems] = useState<ScheduleItemRecord[]>([]);
  const [tasks, setTasks] = useState<TaskItemRecord[]>([]);
  const [risks, setRisks] = useState<RiskItemRecord[]>([]);
  const [researchSources, setResearchSources] = useState<ResearchSourceRecord[]>([]);
  const [weather, setWeather] = useState<WeatherSnapshotRecord | null>(null);
  const [agentRuns, setAgentRuns] = useState<AgentRunRecord[]>([]);
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessageRecord[]>([]);

  const [savedItems, setSavedItems] = useState<SavedItemRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [publicEventsMap, setPublicEventsMap] = useState<Record<string, PublicEventRecord>>({});
  const [registrations, setRegistrations] = useState<EventRegistrationRecord[]>([]);
  const [registrationsLoading, setRegistrationsLoading] = useState(false);
  const [regTargetEventId, setRegTargetEventId] = useState<string | null>(null);

  // Member-specific dashboard state
  const [memberEvents, setMemberEvents] = useState<PublicEventRecord[]>([]);
  const [memberRegisteredEventIds, setMemberRegisteredEventIds] = useState<string[]>([]);
  const [memberRegistrations, setMemberRegistrations] = useState<MemberRegistrationItem[]>([]);
  const [memberLoading, setMemberLoading] = useState(false);

  const [standaloneRegEventId, setStandaloneRegEventId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('register')?.trim() || null;
  });
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const skipNextWorkspaceLoadRef = useRef<string | null>(null);

  const clearStandaloneRegParam = useCallback(() => {
    setStandaloneRegEventId(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('register');
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const clearWorkspaceState = useCallback(() => {
    setPlan(null);
    setVenues([]);
    setCatering([]);
    setBudgetItems([]);
    setScheduleItems([]);
    setTasks([]);
    setRisks([]);
    setResearchSources([]);
    setWeather(null);
    setAgentRuns([]);
    setAssistantMessages([]);
  }, []);

  const applyBundleToState = useCallback((bundle: Partial<StoredWorkspacePayload>) => {
    setPlan((bundle.plan as EventPlanRecord) ?? null);
    setVenues((bundle.venues as VenueRecord[]) ?? []);
    setCatering((bundle.catering as CateringRecord[]) ?? []);
    setBudgetItems((bundle.budgetItems as BudgetItemRecord[]) ?? []);
    setScheduleItems(sortScheduleItems((bundle.scheduleItems as ScheduleItemRecord[]) ?? []));
    setTasks((bundle.tasks as TaskItemRecord[]) ?? []);
    setRisks((bundle.risks as RiskItemRecord[]) ?? []);
    setResearchSources((bundle.researchSources as ResearchSourceRecord[]) ?? []);
    setWeather((bundle.weatherSnapshot as WeatherSnapshotRecord) ?? null);
    setAgentRuns((bundle.agentRuns as AgentRunRecord[]) ?? []);
    setAssistantMessages((bundle.assistantMessages as AssistantMessageRecord[]) ?? []);
  }, []);

  const buildCurrentWorkspacePayload = useCallback(
    (overrides?: Partial<StoredWorkspacePayload>): StoredWorkspacePayload => ({
      plan: overrides?.plan !== undefined ? overrides.plan : plan,
      venues: overrides?.venues !== undefined ? overrides.venues : venues,
      catering: overrides?.catering !== undefined ? overrides.catering : catering,
      budgetItems: overrides?.budgetItems !== undefined ? overrides.budgetItems : budgetItems,
      scheduleItems: overrides?.scheduleItems !== undefined ? overrides.scheduleItems : scheduleItems,
      tasks: overrides?.tasks !== undefined ? overrides.tasks : tasks,
      risks: overrides?.risks !== undefined ? overrides.risks : risks,
      researchSources:
        overrides?.researchSources !== undefined ? overrides.researchSources : researchSources,
      weatherSnapshot:
        overrides?.weatherSnapshot !== undefined ? overrides.weatherSnapshot : weather,
      agentRuns: overrides?.agentRuns !== undefined ? overrides.agentRuns : agentRuns,
      assistantMessages:
        overrides?.assistantMessages !== undefined ? overrides.assistantMessages : assistantMessages,
    }),
    [
      plan,
      venues,
      catering,
      budgetItems,
      scheduleItems,
      tasks,
      risks,
      researchSources,
      weather,
      agentRuns,
      assistantMessages,
    ]
  );

  const persistWorkspaceSlice = useCallback(
    async (eventId: string, overrides: Partial<StoredWorkspacePayload>) => {
      if (isDemoMode || authUser?.role !== 'admin') return;
      const payload = buildCurrentWorkspacePayload(overrides);
      const res = await saveAdminWorkspaceApi(eventId, payload);
      if (res.publicEvent) {
        setPublicEventsMap((prev) => ({ ...prev, [eventId]: res.publicEvent! }));
      }
    },
    [isDemoMode, authUser, buildCurrentWorkspacePayload]
  );

  const loadAdminData = useCallback(async (user: AuthUser) => {
    setGlobalError(null);
    try {
      const data = await fetchAdminBootstrapApi();
      const sortedEvents = [...data.events].sort((a, b) => b.startDate.localeCompare(a.startDate));
      setProfile({
        uid: user.id,
        displayName: user.fullName,
        email: user.email,
        currency: 'INR',
        dateFormat: 'DD/MM/YYYY',
      });
      setEvents(sortedEvents);
      setSavedItems(data.savedItems || []);
      setNotifications(data.notifications || []);
      setRegistrations(data.registrations || []);
      const pubMap: Record<string, PublicEventRecord> = {};
      for (const pub of data.publicEvents || []) {
        pubMap[pub.id] = pub;
      }
      setPublicEventsMap(pubMap);
      setActiveEventId((prev) => {
        if (prev && sortedEvents.some((e) => e.id === prev)) return prev;
        const preferred = sortedEvents.find((e) => e.status !== 'archived') ?? sortedEvents[0];
        return preferred ? preferred.id : null;
      });
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Unable to load admin workspace.');
    }
  }, []);

  const loadMemberData = useCallback(async () => {
    setMemberLoading(true);
    setGlobalError(null);
    try {
      const [evRes, regRes] = await Promise.all([
        fetchMemberEventsApi(),
        fetchMemberRegistrationsApi(),
      ]);
      setMemberEvents(evRes.events || []);
      setMemberRegisteredEventIds(evRes.registeredEventIds || []);
      setMemberRegistrations(regRes.registrations || []);
      const pubMap: Record<string, PublicEventRecord> = {};
      for (const pub of evRes.events || []) {
        pubMap[pub.id] = pub;
      }
      setPublicEventsMap(pubMap);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Unable to load member events.');
    } finally {
      setMemberLoading(false);
    }
  }, []);

  // Bootstrap current server session on initial load
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        if (standaloneRegEventId) {
          fetchPublicEventsApi()
            .then((pubs) => {
              if (!cancelled) {
                const map: Record<string, PublicEventRecord> = {};
                for (const p of pubs) map[p.id] = p;
                setPublicEventsMap(map);
              }
            })
            .catch(() => {});
        }
        const session = await fetchCurrentSessionApi();
        if (cancelled) return;
        if (session.authenticated) {
          setAuthUser(session.user);
          if (session.user.role === 'admin') {
            setActiveRoute('dashboard');
            await loadAdminData(session.user);
          } else {
            setActiveRoute('member-dashboard');
            await loadMemberData();
          }
        }
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [loadAdminData, loadMemberData, standaloneRegEventId]);

  // Hydrate selected Admin event workspace
  useEffect(() => {
    if (authReady && authUser?.role === 'admin' && !isDemoMode && activeEventId) {
      if (skipNextWorkspaceLoadRef.current === activeEventId) {
        skipNextWorkspaceLoadRef.current = null;
        return;
      }
      setWorkspaceLoading(true);
      fetchAdminWorkspaceApi(activeEventId)
        .then((res) => {
          if (res.workspace) {
            applyBundleToState(res.workspace);
          } else {
            clearWorkspaceState();
          }
        })
        .catch((err) => {
          setGlobalError(err instanceof Error ? err.message : 'Unable to load event workspace.');
        })
        .finally(() => setWorkspaceLoading(false));
    }
  }, [authReady, authUser, isDemoMode, activeEventId, applyBundleToState, clearWorkspaceState]);

  // Strict frontend RBAC route protection: prevent Member users from accessing Admin routes
  useEffect(() => {
    if (authUser?.role === 'member' && !MEMBER_ROUTES.includes(activeRoute)) {
      setActiveRoute('member-dashboard');
    }
  }, [authUser, activeRoute]);

  const activeEvent = useMemo(
    () => events.find((e) => e.id === activeEventId) ?? null,
    [events, activeEventId]
  );

  const handleAuthenticated = async (user: AuthUser) => {
    setAuthUser(user);
    setAuthPortalMode(null);
    setAuthError(null);
    setIsDemoMode(false);
    clearStandaloneRegParam();

    if (user.role === 'admin') {
      setActiveRoute(pendingRegEventId ? 'register' : 'dashboard');
      if (pendingRegEventId) setRegTargetEventId(pendingRegEventId);
      setPendingRegEventId(null);
      await loadAdminData(user);
    } else {
      if (pendingRegEventId) {
        setRegTargetEventId(pendingRegEventId);
        setActiveRoute('register');
        setPendingRegEventId(null);
      } else {
        setActiveRoute('member-dashboard');
      }
      await loadMemberData();
    }
  };

  const handleSignOut = async () => {
    setIsDemoMode(false);
    await logoutApi();
    setAuthUser(null);
    setProfile(null);
    setEvents([]);
    setActiveEventId(null);
    setSavedItems([]);
    setNotifications([]);
    setPublicEventsMap({});
    setRegistrations([]);
    setMemberEvents([]);
    setMemberRegisteredEventIds([]);
    setMemberRegistrations([]);
    setRegTargetEventId(null);
    clearWorkspaceState();
    setActiveRoute('dashboard');
  };

  const handleExploreDemo = async () => {
    setGlobalError(null);
    try {
      const sample = await fetchSampleWalkthrough();
      const demoPub: PublicEventRecord = {
        id: sample.event.id,
        ownerId: sample.event.ownerId,
        name: sample.event.name,
        eventType: sample.event.eventType,
        description: sample.event.description,
        location: sample.event.location,
        venueName: sample.venues[0]?.name || sample.event.location,
        startDate: sample.event.startDate,
        endDate: sample.event.endDate,
        startTime: sample.event.startTime,
        endTime: sample.event.endTime,
        participantCount: sample.event.participantCount,
        registeredCount: 0,
        registrationOpen: true,
      };
      setIsDemoMode(true);
      setAuthPortalMode(null);
      setEvents([sample.event]);
      setActiveEventId(sample.event.id);
      setRegTargetEventId(sample.event.id);
      setPublicEventsMap({ [sample.event.id]: demoPub });
      setRegistrations([]);
      applyBundleToState(sample);
      setSavedItems([]);
      setNotifications([
        {
          id: 'demo_notif_1',
          ownerId: 'demo_user',
          eventId: sample.event.id,
          title: 'Demo Walkthrough Loaded',
          message:
            'Inspecting illustrative Two-Day College Hackathon in Kochi. Sign in to save events or run live research.',
          category: 'system',
          read: false,
        },
      ]);
      setActiveRoute('plan');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to load sample walkthrough.');
    }
  };

  const handleLoadSampleEvent = async () => {
    if (authUser?.role !== 'admin') return;
    setWorkspaceLoading(true);
    try {
      const res = await loadSampleAdminEventApi();
      skipNextWorkspaceLoadRef.current = res.event.id;
      setEvents((prev) => [res.event, ...prev]);
      setPublicEventsMap((prev) => ({ ...prev, [res.event.id]: res.publicEvent }));
      setNotifications((prev) => [res.notification, ...prev]);
      setActiveEventId(res.event.id);
      applyBundleToState({ ...res.bundle, assistantMessages: [] });
      setActiveRoute('plan');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Unable to load sample event.');
    } finally {
      setWorkspaceLoading(false);
    }
  };

  const handleCreateAndPlan = async (
    eventData: Omit<EventRecord, 'createdAt' | 'updatedAt'>,
    onProgress: (p: AgentStageProgress) => void
  ) => {
    if (authUser?.role !== 'admin') return;
    const created = await createAdminEventApi(eventData);
    const bundle = await runStreamingPlanningAgents(created.event, 1, onProgress);

    const notif: NotificationRecord = {
      id: makeSafeId('ntf'),
      ownerId: authUser.id,
      eventId: created.event.id,
      title: 'Event Plan Ready',
      message: `Planning finished for ${created.event.name}. Review venue options, budget estimates, and tasks.`,
      category: 'research',
      read: false,
    };
    await createAdminNotificationApi(notif).catch(() => {});

    const updatedEv: EventRecord = {
      ...created.event,
      status: 'planned',
      venueName: bundle.venues[0]?.name || created.event.venueName || created.event.location,
    };
    const updatedPub: PublicEventRecord = {
      ...created.publicEvent,
      venueName: updatedEv.venueName,
      registrationOpen: true,
    };

    skipNextWorkspaceLoadRef.current = updatedEv.id;
    setEvents((prev) => [updatedEv, ...prev.filter((e) => e.id !== updatedEv.id)]);
    setPublicEventsMap((prev) => ({ ...prev, [updatedEv.id]: updatedPub }));
    setNotifications((prev) => [notif, ...prev]);
    setActiveEventId(updatedEv.id);
    applyBundleToState({ ...bundle, assistantMessages: [] });
    setActiveRoute('plan');
  };

  const handleUpdateEvent = async (eventId: string, patch: Partial<EventRecord>) => {
    if (authUser?.role !== 'admin' || isDemoMode) return;
    const res = await updateAdminEventApi(eventId, patch);
    setEvents((prev) => prev.map((ev) => (ev.id === eventId ? res.event : ev)));
    setPublicEventsMap((prev) => ({ ...prev, [eventId]: res.publicEvent }));
  };

  const handleRerunPlanning = async () => {
    if (authUser?.role !== 'admin' || !activeEvent || isDemoMode) return;
    const nextVersion = (plan?.planVersion ?? 0) + 1;
    const bundle = await runStreamingPlanningAgents(activeEvent, nextVersion, () => {});
    const notif: NotificationRecord = {
      id: makeSafeId('ntf'),
      ownerId: authUser.id,
      eventId: activeEvent.id,
      title: `Plan Updated (v${nextVersion})`,
      message: `Regenerated event plan for ${activeEvent.name}.`,
      category: 'research',
      read: false,
    };
    await createAdminNotificationApi(notif).catch(() => {});
    const nextVenueName = venues.find((v) => v.isShortlisted)?.name || bundle.venues[0]?.name;
    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === activeEvent.id
          ? { ...ev, status: 'planned', venueName: nextVenueName || ev.venueName }
          : ev
      )
    );
    setPublicEventsMap((prev) => {
      const existing = prev[activeEvent.id];
      if (!existing) return prev;
      return {
        ...prev,
        [activeEvent.id]: {
          ...existing,
          venueName: nextVenueName || existing.venueName,
          registrationOpen: true,
        },
      };
    });
    setNotifications((prev) => [notif, ...prev]);
    applyBundleToState({ ...bundle, assistantMessages });
  };

  const handleRefreshResearchData = async (refreshed: {
    venues: Array<
      Omit<VenueRecord, 'id' | 'eventId' | 'ownerId' | 'isShortlisted' | 'createdAt' | 'updatedAt'>
    >;
    weatherSnapshot: Omit<WeatherSnapshotRecord, 'id' | 'eventId' | 'ownerId' | 'createdAt' | 'updatedAt'>;
    sources: Array<Omit<ResearchSourceRecord, 'id' | 'eventId' | 'ownerId' | 'createdAt' | 'updatedAt'>>;
  }) => {
    if (authUser?.role !== 'admin' || !activeEvent || isDemoMode) return;

    const shortlistedNames = new Set(
      venues.filter((v) => v.isShortlisted).map((v) => v.name.toLowerCase())
    );
    const nextVenues: VenueRecord[] = refreshed.venues.map((v) => ({
      ...v,
      id: makeSafeId('ven'),
      eventId: activeEvent.id,
      ownerId: authUser.id,
      isShortlisted: shortlistedNames.has(v.name.toLowerCase()),
    }));

    const wxSnap: WeatherSnapshotRecord = {
      ...refreshed.weatherSnapshot,
      id: weather?.id || 'weather_latest',
      eventId: activeEvent.id,
      ownerId: authUser.id,
    };

    const nextSources: ResearchSourceRecord[] = refreshed.sources.map((s) => ({
      ...s,
      id: makeSafeId('src'),
      eventId: activeEvent.id,
      ownerId: authUser.id,
    }));

    await persistWorkspaceSlice(activeEvent.id, {
      venues: nextVenues,
      weatherSnapshot: wxSnap,
      researchSources: nextSources,
    });

    setVenues(nextVenues);
    setWeather(wxSnap);
    setResearchSources(nextSources);
  };

  const handleSaveVenue = async (venue: VenueRecord, isNew: boolean) => {
    const nextVenues = isNew ? [venue, ...venues] : venues.map((v) => (v.id === venue.id ? venue : v));
    setVenues(nextVenues);
    if (!isDemoMode && authUser?.role === 'admin' && activeEvent) {
      await persistWorkspaceSlice(activeEvent.id, { venues: nextVenues });
      if (venue.isShortlisted) {
        setEvents((prev) =>
          prev.map((e) => (e.id === activeEvent.id ? { ...e, venueName: venue.name } : e))
        );
      }
    }
  };

  const handleBookmarkVenue = async (venue: VenueRecord) => {
    if (isDemoMode || authUser?.role !== 'admin') {
      setGlobalError('Sign in as Administrator to bookmark venues to Saved Items.');
      return;
    }
    const existing = savedItems.find((s) => s.itemType === 'venue' && s.title === venue.name);
    if (existing) {
      await deleteAdminSavedItemApi(existing.id);
      setSavedItems((prev) => prev.filter((s) => s.id !== existing.id));
      return;
    }
    const saved: SavedItemRecord = {
      id: makeSafeId('sav'),
      ownerId: authUser.id,
      itemType: 'venue',
      title: venue.name,
      subtitle: venue.capacityLabel || venue.venueType || '',
      location: venue.address,
      sourceName: venue.sourceName,
      sourceUrl: venue.sourceUrl || '',
      verificationStatus: venue.verificationStatus,
      notes: venue.suitabilityReason || '',
    };
    await saveAdminSavedItemApi(saved);
    setSavedItems((prev) => [saved, ...prev]);
  };

  const handleSaveCatering = async (item: CateringRecord, isNew: boolean) => {
    const next = isNew ? [item, ...catering] : catering.map((c) => (c.id === item.id ? item : c));
    setCatering(next);
    if (!isDemoMode && authUser?.role === 'admin' && activeEvent) {
      await persistWorkspaceSlice(activeEvent.id, { catering: next });
    }
  };

  const handleBookmarkCatering = async (item: CateringRecord) => {
    if (isDemoMode || authUser?.role !== 'admin') {
      setGlobalError('Sign in as Administrator to bookmark catering options to Saved Items.');
      return;
    }
    const title = `${item.providerName} — ${item.packageName}`;
    const existing = savedItems.find((s) => s.itemType === 'catering' && s.title === title);
    if (existing) {
      await deleteAdminSavedItemApi(existing.id);
      setSavedItems((prev) => prev.filter((s) => s.id !== existing.id));
      return;
    }
    const saved: SavedItemRecord = {
      id: makeSafeId('sav'),
      ownerId: authUser.id,
      itemType: 'catering',
      title,
      subtitle: item.menuSummary || '',
      location: activeEvent?.location || '',
      sourceName: item.sourceName,
      sourceUrl: item.sourceUrl || '',
      verificationStatus: item.verificationStatus,
      notes: item.allergenNote || '',
    };
    await saveAdminSavedItemApi(saved);
    setSavedItems((prev) => [saved, ...prev]);
  };

  const handleSaveBudgetItem = async (item: BudgetItemRecord, isNew: boolean) => {
    const next = isNew
      ? [...budgetItems, item]
      : budgetItems.map((b) => (b.id === item.id ? item : b));
    setBudgetItems(next);
    if (!isDemoMode && authUser?.role === 'admin' && activeEvent) {
      await persistWorkspaceSlice(activeEvent.id, { budgetItems: next });
    }
  };

  const handleDeleteBudgetItem = async (id: string) => {
    const next = budgetItems.filter((b) => b.id !== id);
    setBudgetItems(next);
    if (!isDemoMode && authUser?.role === 'admin' && activeEvent) {
      await persistWorkspaceSlice(activeEvent.id, { budgetItems: next });
    }
  };

  const handleSaveScheduleItem = async (item: ScheduleItemRecord, isNew: boolean) => {
    const next = sortScheduleItems(
      isNew ? [...scheduleItems, item] : scheduleItems.map((s) => (s.id === item.id ? item : s))
    );
    setScheduleItems(next);
    if (!isDemoMode && authUser?.role === 'admin' && activeEvent) {
      await persistWorkspaceSlice(activeEvent.id, { scheduleItems: next });
    }
  };

  const handleDeleteScheduleItem = async (id: string) => {
    const next = scheduleItems.filter((s) => s.id !== id);
    setScheduleItems(next);
    if (!isDemoMode && authUser?.role === 'admin' && activeEvent) {
      await persistWorkspaceSlice(activeEvent.id, { scheduleItems: next });
    }
  };

  const handleReplaceSchedule = async (items: ScheduleItemRecord[]) => {
    const sorted = sortScheduleItems(items);
    setScheduleItems(sorted);
    if (!isDemoMode && authUser?.role === 'admin' && activeEvent) {
      await persistWorkspaceSlice(activeEvent.id, { scheduleItems: sorted });
    }
  };

  const handleSaveTask = async (task: TaskItemRecord, isNew: boolean) => {
    const next = isNew ? [task, ...tasks] : tasks.map((t) => (t.id === task.id ? task : t));
    setTasks(next);
    if (!isDemoMode && authUser?.role === 'admin' && activeEvent) {
      await persistWorkspaceSlice(activeEvent.id, { tasks: next });
    }
  };

  const handleDeleteTask = async (id: string) => {
    const next = tasks.filter((t) => t.id !== id);
    setTasks(next);
    if (!isDemoMode && authUser?.role === 'admin' && activeEvent) {
      await persistWorkspaceSlice(activeEvent.id, { tasks: next });
    }
  };

  const handleSaveRisk = async (risk: RiskItemRecord, isNew: boolean) => {
    const next = isNew ? [risk, ...risks] : risks.map((r) => (r.id === risk.id ? risk : r));
    setRisks(next);
    if (!isDemoMode && authUser?.role === 'admin' && activeEvent) {
      await persistWorkspaceSlice(activeEvent.id, { risks: next });
    }
  };

  const handleUpdateWeather = async (snapshot: WeatherSnapshotRecord) => {
    setWeather(snapshot);
    if (!isDemoMode && authUser?.role === 'admin' && activeEvent) {
      await persistWorkspaceSlice(activeEvent.id, { weatherSnapshot: snapshot });
    }
  };

  const handlePersistAssistantMessages = async (
    userText: string,
    assistantText: string,
    changesSummary?: string
  ) => {
    if (!activeEvent) return;
    const ownerId = authUser?.id || 'demo_user';
    const userMsg: AssistantMessageRecord = {
      id: makeSafeId('msg_a'),
      eventId: activeEvent.id,
      ownerId,
      role: 'user',
      content: userText,
    };
    const botMsg: AssistantMessageRecord = {
      id: makeSafeId('msg_b'),
      eventId: activeEvent.id,
      ownerId,
      role: 'assistant',
      content: assistantText,
      ...(changesSummary ? { changesSummary } : {}),
    };

    const nextMsgs = [...assistantMessages, userMsg, botMsg];
    setAssistantMessages(nextMsgs);
    if (!isDemoMode && authUser?.role === 'admin') {
      await persistWorkspaceSlice(activeEvent.id, { assistantMessages: nextMsgs });
    }
  };

  const handleApplyMutations = async (proposal: AssistantProposalResponse): Promise<string> => {
    if (!activeEvent || authUser?.role !== 'admin' || isDemoMode) {
      throw new Error('Sign in as Administrator to apply saved plan revisions.');
    }
    const { mutations } = proposal;
    const appliedNotes: string[] = [];

    const nextEventPatch: Partial<EventRecord> = { ...(mutations.eventPatch || {}) };
    if (mutations.refreshVenuesForParticipants) {
      nextEventPatch.participantCount = mutations.refreshVenuesForParticipants;
    }

    if (Object.keys(nextEventPatch).length > 0) {
      const updated = await updateAdminEventApi(activeEvent.id, nextEventPatch);
      setEvents((prev) => prev.map((ev) => (ev.id === activeEvent.id ? updated.event : ev)));
      setPublicEventsMap((prev) => ({ ...prev, [activeEvent.id]: updated.publicEvent }));
      if (mutations.eventPatch && Object.keys(mutations.eventPatch).length > 0) {
        appliedNotes.push('Updated event settings');
      }
    }

    const nextBudgetItems = [...budgetItems];
    if (mutations.budgetItemsPatch && mutations.budgetItemsPatch.length > 0) {
      for (const patch of mutations.budgetItemsPatch) {
        const idx = nextBudgetItems.findIndex((b) =>
          b.name.toLowerCase().includes(patch.nameMatch.toLowerCase())
        );
        if (idx >= 0) {
          const match = nextBudgetItems[idx];
          nextBudgetItems[idx] = {
            ...match,
            quantity: patch.quantity ?? match.quantity,
            unitPrice: patch.unitPrice ?? match.unitPrice,
            notes: patch.notes ?? match.notes,
          };
        } else if (patch.unitPrice !== undefined) {
          nextBudgetItems.push({
            id: makeSafeId('bud'),
            eventId: activeEvent.id,
            ownerId: authUser.id,
            category: patch.category ?? 'other',
            name: patch.nameMatch,
            quantity: patch.quantity ?? 1,
            unitPrice: patch.unitPrice,
            isConfirmed: false,
            estimateLabel: 'AI Estimate',
            notes: patch.notes || 'Added via AI Planning Assistant',
          });
        }
      }
      appliedNotes.push('Adjusted budget items');
    }

    let nextRisks = risks;
    if (mutations.addRisk) {
      const addedRisk: RiskItemRecord = {
        id: makeSafeId('rsk'),
        eventId: activeEvent.id,
        ownerId: authUser.id,
        title: mutations.addRisk.title,
        category: mutations.addRisk.category || 'Operations',
        severity: mutations.addRisk.severity,
        likelihood: mutations.addRisk.likelihood,
        explanation: mutations.addRisk.explanation,
        mitigation: mutations.addRisk.mitigation,
        status: 'open',
      };
      nextRisks = [addedRisk, ...risks];
      appliedNotes.push(`Added risk: ${addedRisk.title}`);
    }

    let nextTasks = tasks;
    if (mutations.addTask) {
      const addedTask: TaskItemRecord = {
        id: makeSafeId('tsk'),
        eventId: activeEvent.id,
        ownerId: authUser.id,
        title: mutations.addTask.title,
        category: mutations.addTask.category,
        roleLabel: mutations.addTask.roleLabel,
        assignee: 'Unassigned',
        dueDate: mutations.addTask.dueDate,
        priority: mutations.addTask.priority,
        status: 'pending',
        notes: 'Added via AI Planning Assistant',
      };
      nextTasks = [addedTask, ...tasks];
      appliedNotes.push(`Added task: ${addedTask.title}`);
    }

    let nextScheduleItems = scheduleItems;
    if (mutations.scheduleShift) {
      const shift = mutations.scheduleShift;
      const target = scheduleItems.find((s) =>
        s.title.toLowerCase().includes(shift.titleMatch.toLowerCase())
      );
      if (!target) {
        throw new Error(`Could not find a schedule session matching "${shift.titleMatch}".`);
      }
      const updatedTarget: ScheduleItemRecord = {
        ...target,
        startTime: shift.newStartTime,
        endTime: shift.newEndTime,
      };
      const candidateList = scheduleItems.map((s) => (s.id === target.id ? updatedTarget : s));
      const validation = validateSchedule(candidateList);
      if (!validation.valid) {
        const msg =
          validation.overlaps[0]?.message || validation.invalidTimes[0] || 'invalid timing';
        throw new Error(`Schedule shift rejected to avoid overlap: ${msg}`);
      }
      nextScheduleItems = sortScheduleItems(candidateList);
      appliedNotes.push(
        `Rescheduled "${target.title}" to ${shift.newStartTime}–${shift.newEndTime}`
      );
    }

    let nextCatering = catering;
    if (mutations.replaceCateringVegetarian) {
      const deselected = catering.map((c) => (c.isSelected ? { ...c, isSelected: false } : c));
      const vegItem: CateringRecord = {
        id: makeSafeId('cat'),
        eventId: activeEvent.id,
        ownerId: authUser.id,
        providerName: 'Curated Demo Catering Catalog',
        packageName: 'Pure Vegetarian Conference Lunch Buffet',
        mealType: 'Lunch',
        dietaryTags: ['Vegetarian', 'Nut-free option'],
        perPersonEstimate: 220,
        participantCount: nextEventPatch.participantCount ?? activeEvent.participantCount,
        menuSummary: '2 vegetarian curries, pulao, flatbreads, salad, and dessert.',
        allergenNote: 'Confirm dairy and nut separation directly with caterer.',
        imageUrl: '/src/assets/images/catering_vegetarian_buffet_1797484108341.jpg',
        imageLabel: 'Illustrative vegetarian buffet photography',
        sourceName: 'Curated Demo Catering Catalog',
        verificationStatus: 'demo_data',
        retrievedAt: new Date().toISOString(),
        isSelected: true,
      };
      nextCatering = [vegItem, ...deselected];
      appliedNotes.push('Selected vegetarian catering package');
    }

    let nextVenues = venues;
    if (mutations.refreshVenuesForParticipants) {
      const pax = mutations.refreshVenuesForParticipants;
      const venueRes: {
        venues?: Array<
          Omit<VenueRecord, 'id' | 'eventId' | 'ownerId' | 'isShortlisted' | 'createdAt' | 'updatedAt'>
        >;
      } = await searchLiveVenues({
        location: activeEvent.location,
        eventType: activeEvent.eventType,
        venueRequirements: activeEvent.venueRequirements,
        indoorOutdoor: activeEvent.indoorOutdoor,
        participantCount: pax,
        radiusKm: activeEvent.searchRadiusKm,
      });
      nextVenues = (venueRes.venues || []).map((v) => ({
        ...v,
        id: makeSafeId('ven'),
        eventId: activeEvent.id,
        ownerId: authUser.id,
        isShortlisted: false,
      }));
      appliedNotes.push(`Refreshed venues for ${pax} participants`);
    }

    await persistWorkspaceSlice(activeEvent.id, {
      budgetItems: nextBudgetItems,
      risks: nextRisks,
      tasks: nextTasks,
      scheduleItems: nextScheduleItems,
      catering: nextCatering,
      venues: nextVenues,
    });

    setBudgetItems(nextBudgetItems);
    setRisks(nextRisks);
    setTasks(nextTasks);
    setScheduleItems(nextScheduleItems);
    setCatering(nextCatering);
    setVenues(nextVenues);

    return appliedNotes.length > 0 ? appliedNotes.join(' · ') : 'No structural changes needed.';
  };

  const handleDuplicateEvent = async (ev: EventRecord) => {
    if (authUser?.role !== 'admin' || isDemoMode) return;
    setWorkspaceLoading(true);
    try {
      const wsRes = await fetchAdminWorkspaceApi(ev.id);
      const sourceWorkspace = wsRes.workspace || {};
      const newId = makeSafeId('evt');
      const copyEvent: Omit<EventRecord, 'createdAt' | 'updatedAt'> = {
        ...ev,
        id: newId,
        ownerId: authUser.id,
        name: `${ev.name} (Copy)`,
        status: ev.status === 'archived' ? 'draft' : ev.status,
      };
      const duplicatedPayload: StoredWorkspacePayload = {
        ...sourceWorkspace,
        plan: sourceWorkspace.plan
          ? { ...sourceWorkspace.plan, id: makeSafeId('plan'), eventId: newId, ownerId: authUser.id }
          : null,
        assistantMessages: [],
      };
      const created = await createAdminEventApi(copyEvent, duplicatedPayload);

      skipNextWorkspaceLoadRef.current = newId;
      applyBundleToState(duplicatedPayload);
      setEvents((prev) => [created.event, ...prev]);
      setPublicEventsMap((prev) => ({ ...prev, [newId]: created.publicEvent }));
      setActiveEventId(newId);
    } finally {
      setWorkspaceLoading(false);
    }
  };

  const handleArchiveEvent = async (ev: EventRecord) => {
    if (authUser?.role !== 'admin' || isDemoMode) return;
    const nextStatus = ev.status === 'archived' ? ('planned' as const) : ('archived' as const);
    await handleUpdateEvent(ev.id, { status: nextStatus });
  };

  const handleDeleteEvent = async (ev: EventRecord) => {
    if (authUser?.role !== 'admin' || isDemoMode) return;
    await deleteAdminEventApi(ev.id);
    const remaining = events.filter((e) => e.id !== ev.id);
    setEvents(remaining);
    setRegistrations((prev) => prev.filter((r) => r.eventId !== ev.id));
    setPublicEventsMap((prev) => {
      const next = { ...prev };
      delete next[ev.id];
      return next;
    });
    if (activeEventId === ev.id) {
      const next = remaining[0]?.id ?? null;
      setActiveEventId(next);
      if (!next) clearWorkspaceState();
    }
  };

  const openRegistrationForEvent = (eventId: string) => {
    setRegTargetEventId(eventId);
    if (authUser?.role === 'admin' || isDemoMode) {
      setActiveEventId(eventId);
    }
    setActiveRoute('register');
  };

  const refreshRegistrations = async () => {
    if (authUser?.role !== 'admin' || isDemoMode) return;
    setRegistrationsLoading(true);
    try {
      const res = await fetchAdminRegistrationsApi();
      setRegistrations(res.registrations || []);
      const pubMap: Record<string, PublicEventRecord> = {};
      for (const p of res.publicEvents || []) pubMap[p.id] = p;
      setPublicEventsMap(pubMap);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Unable to refresh registrations.');
    } finally {
      setRegistrationsLoading(false);
    }
  };

  const handleRegistrationCreated = (
    registration: EventRegistrationRecord,
    updatedPublicEvent: PublicEventRecord
  ) => {
    setPublicEventsMap((prev) => ({ ...prev, [updatedPublicEvent.id]: updatedPublicEvent }));
    if (authUser?.role === 'member') {
      setMemberRegisteredEventIds((prev) =>
        prev.includes(updatedPublicEvent.id) ? prev : [...prev, updatedPublicEvent.id]
      );
      setMemberEvents((prev) =>
        prev.map((e) => (e.id === updatedPublicEvent.id ? updatedPublicEvent : e))
      );
      void fetchMemberRegistrationsApi()
        .then((res) => setMemberRegistrations(res.registrations || []))
        .catch(() => {});
    } else if (isDemoMode || authUser?.role === 'admin') {
      setRegistrations((prev) => [
        registration,
        ...prev.filter((r) => !(r.eventId === registration.eventId && r.id === registration.id)),
      ]);
    }
  };

  const handleResendRegistrationEmail = async (reg: EventRegistrationRecord): Promise<string> => {
    if (authUser?.role === 'admin' && !isDemoMode) {
      const res = await resendAdminRegistrationEmailApi(reg.id);
      setRegistrations((prev) =>
        prev.map((r) => (r.id === reg.id ? res.registration || r : r))
      );
      return res.delivery.reason;
    }

    const pub = publicEventsMap[reg.eventId];
    const ev = events.find((e) => e.id === reg.eventId);
    const delivery = await sendRegistrationConfirmationEmailRequest({
      eventId: reg.eventId,
      fullName: reg.fullName,
      email: reg.email,
      phone: reg.phone,
      department: reg.department,
      registrationCode: reg.registrationCode,
      eventName: pub?.name || ev?.name || 'EventFlow Event',
      eventDescription: pub?.description || ev?.description,
      startDate: pub?.startDate || ev?.startDate || '',
      endDate: pub?.endDate || ev?.endDate || '',
      startTime: pub?.startTime || ev?.startTime,
      endTime: pub?.endTime || ev?.endTime,
      venue: pub?.venueName || pub?.location || ev?.location || 'Venue TBA',
    });
    return delivery.reason;
  };

  const handleRemoveRegistration = async (reg: EventRegistrationRecord) => {
    if (authUser?.role !== 'admin' || isDemoMode) return;
    const outcome = await deleteAdminRegistrationApi(reg.id);
    setRegistrations((prev) => prev.filter((r) => r.id !== reg.id));
    if (outcome.publicEvent) {
      setPublicEventsMap((prev) => ({
        ...prev,
        [reg.eventId]: outcome.publicEvent!,
      }));
    }
  };

  const handleDeleteAllUserData = async () => {
    if (authUser?.role !== 'admin' || isDemoMode) return;
    await Promise.all([
      ...events.map((ev) => deleteAdminEventApi(ev.id)),
      ...savedItems.map((s) => deleteAdminSavedItemApi(s.id)),
    ]);
    await handleSignOut();
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Loading EventFlow workspace...
      </div>
    );
  }

  // Dedicated Role-Based Auth Portal (Admin Login, Member Login, Member Registration)
  if (!authUser && !isDemoMode && authPortalMode) {
    return (
      <AuthPortalView
        initialMode={authPortalMode}
        onAuthenticated={handleAuthenticated}
        onBack={() => {
          setAuthPortalMode(null);
          setPendingRegEventId(null);
        }}
      />
    );
  }

  // Public Standalone Registration URL (?register=<eventId>)
  if (standaloneRegEventId) {
    return (
      <EventRegistrationView
        eventId={standaloneRegEventId}
        availableEvents={Object.values(publicEventsMap)}
        userUid={authUser?.id || null}
        userDisplayName={authUser?.fullName}
        userEmail={authUser?.email}
        userPhone={authUser?.phone}
        isDemoMode={isDemoMode}
        standalone
        onSelectEventId={(id) => {
          setStandaloneRegEventId(id);
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.set('register', id);
            window.history.replaceState({}, '', url.toString());
          }
        }}
        onRequireSignIn={() => {
          setPendingRegEventId(standaloneRegEventId);
          clearStandaloneRegParam();
          setAuthPortalMode('member-login');
        }}
        onRegistrationCreated={handleRegistrationCreated}
        onBack={clearStandaloneRegParam}
      />
    );
  }

  // Unauthenticated Landing Page
  if (!authUser && !isDemoMode) {
    return (
      <LandingPage
        onOpenAuth={(mode) => setAuthPortalMode(mode)}
        onExploreDemo={handleExploreDemo}
        authError={authError}
      />
    );
  }

  const effectiveRole: UserRole = isDemoMode ? 'admin' : authUser!.role;
  const displayName = isDemoMode ? 'Demo Organiser' : authUser!.fullName;
  const defaultCurrency = profile?.currency || 'INR';
  const safeRoute: NavRoute =
    effectiveRole === 'member' && !MEMBER_ROUTES.includes(activeRoute)
      ? 'member-dashboard'
      : effectiveRole === 'admin' && !ADMIN_ROUTES.includes(activeRoute)
        ? 'dashboard'
        : activeRoute;

  return (
    <AppShell
      userRole={effectiveRole}
      sessionId={authUser?.sessionId}
      activeRoute={safeRoute}
      onNavigate={(route) => {
        if (effectiveRole === 'member' && !MEMBER_ROUTES.includes(route)) {
          setActiveRoute('member-dashboard');
          return;
        }
        setActiveRoute(route);
      }}
      events={effectiveRole === 'admin' ? events : []}
      activeEventId={activeEventId}
      onSelectEvent={(id) => setActiveEventId(id)}
      notifications={notifications}
      onMarkNotificationRead={async (id) => {
        if (!isDemoMode && effectiveRole === 'admin') {
          await markAdminNotificationReadApi(id).catch(() => {});
        }
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      }}
      userDisplayName={displayName}
      userEmail={isDemoMode ? null : authUser?.email || authUser?.username}
      isDemoMode={isDemoMode}
      onSignInFromDemo={() => {
        setIsDemoMode(false);
        setAuthPortalMode('member-login');
      }}
      onSignOut={handleSignOut}
    >
      {globalError && (
        <div className="mb-5 bg-red-50 border border-red-200 rounded-md px-4 py-3 text-xs text-red-800 flex items-center justify-between gap-4">
          <span>{globalError}</span>
          <button
            type="button"
            onClick={() => setGlobalError(null)}
            className="font-medium underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ========================= MEMBER PORTAL ROUTES ========================= */}
      {effectiveRole === 'member' && authUser && (
        <>
          {(safeRoute === 'member-dashboard' || safeRoute === 'member-registrations') && (
            <MemberDashboardView
              key={safeRoute}
              member={authUser}
              availableEvents={memberEvents}
              registeredEventIds={memberRegisteredEventIds}
              myRegistrations={memberRegistrations}
              loading={memberLoading}
              initialView={safeRoute === 'member-registrations' ? 'my-registrations' : 'overview'}
              onRefresh={loadMemberData}
              onOpenRegistration={openRegistrationForEvent}
            />
          )}

          {safeRoute === 'register' && (
            <EventRegistrationView
              eventId={regTargetEventId || memberEvents[0]?.id || null}
              availableEvents={memberEvents}
              userUid={authUser.id}
              userDisplayName={authUser.fullName}
              userEmail={authUser.email}
              userPhone={authUser.phone}
              isDemoMode={false}
              onSelectEventId={(id) => setRegTargetEventId(id)}
              onRequireSignIn={() => setAuthPortalMode('member-login')}
              onRegistrationCreated={handleRegistrationCreated}
              onViewMyRegistrations={() => setActiveRoute('member-registrations')}
              onBack={() => setActiveRoute('member-dashboard')}
            />
          )}
        </>
      )}

      {/* ========================= ADMIN PORTAL ROUTES ========================= */}
      {effectiveRole === 'admin' && (
        <>
          {workspaceLoading && (
            <div className="mb-4 text-xs text-slate-500">Synchronizing event workspace...</div>
          )}

          {safeRoute === 'dashboard' && (
            <DashboardView
              userDisplayName={displayName}
              events={events}
              activeEvent={activeEvent}
              budgetItems={budgetItems}
              tasks={tasks}
              savedItems={savedItems}
              notifications={notifications}
              publicEventsMap={publicEventsMap}
              registrations={registrations}
              onNavigate={setActiveRoute}
              onSelectEvent={(id) => setActiveEventId(id)}
              onOpenRegistration={openRegistrationForEvent}
              onLoadSampleEvent={handleLoadSampleEvent}
              isDemoMode={isDemoMode}
            />
          )}

          {safeRoute === 'create' && (
            <CreateEventWizard
              ownerId={authUser?.id || 'demo_user'}
              defaultCurrency={defaultCurrency}
              isDemoMode={isDemoMode}
              onRequireSignIn={() => {
                setIsDemoMode(false);
                setAuthPortalMode('admin-login');
              }}
              onSubmitAndPlan={handleCreateAndPlan}
              onCancel={() => setActiveRoute('dashboard')}
            />
          )}

          {safeRoute === 'events' && (
            <MyEventsView
              events={events}
              activeEventId={activeEventId}
              isDemoMode={isDemoMode}
              onOpenEvent={(id) => {
                setActiveEventId(id);
                setActiveRoute('plan');
              }}
              onOpenRegistration={openRegistrationForEvent}
              onCreateNew={() => setActiveRoute('create')}
              onUpdateEvent={handleUpdateEvent}
              onDuplicateEvent={handleDuplicateEvent}
              onArchiveEvent={handleArchiveEvent}
              onDeleteEvent={handleDeleteEvent}
            />
          )}

          {safeRoute === 'register' && (
            <EventRegistrationView
              eventId={regTargetEventId || activeEventId || events[0]?.id || null}
              availableEvents={Object.values(publicEventsMap)}
              userUid={authUser?.id || null}
              userDisplayName={isDemoMode ? '' : displayName}
              userEmail={isDemoMode ? '' : authUser?.email}
              userPhone={authUser?.phone}
              isDemoMode={isDemoMode}
              onSelectEventId={(id) => {
                setRegTargetEventId(id);
                setActiveEventId(id);
              }}
              onRequireSignIn={() => {
                setIsDemoMode(false);
                setAuthPortalMode('admin-login');
              }}
              onRegistrationCreated={handleRegistrationCreated}
              onBack={() => setActiveRoute('events')}
            />
          )}

          {safeRoute === 'registrations' && (
            <AdminRegistrationsView
              events={events}
              publicEventsMap={publicEventsMap}
              registrations={registrations}
              loading={registrationsLoading}
              isDemoMode={isDemoMode}
              onRefreshRegistrations={refreshRegistrations}
              onOpenRegistrationPage={openRegistrationForEvent}
              onResendEmail={handleResendRegistrationEmail}
              onRemoveRegistration={handleRemoveRegistration}
              onCreateEvent={() => setActiveRoute('create')}
            />
          )}

          {safeRoute === 'plan' && (
            <EventPlanWorkspace
              activeEvent={activeEvent}
              plan={plan}
              venues={venues}
              catering={catering}
              budgetItems={budgetItems}
              scheduleItems={scheduleItems}
              tasks={tasks}
              risks={risks}
              researchSources={researchSources}
              weather={weather}
              agentRuns={agentRuns}
              assistantMessages={assistantMessages}
              isDemoMode={isDemoMode}
              onRerunPlanning={handleRerunPlanning}
              onRefreshResearchData={handleRefreshResearchData}
              onSaveVenue={handleSaveVenue}
              onBookmarkVenue={handleBookmarkVenue}
              onSaveCatering={handleSaveCatering}
              onBookmarkCatering={handleBookmarkCatering}
              onSaveBudgetItem={handleSaveBudgetItem}
              onDeleteBudgetItem={handleDeleteBudgetItem}
              onSaveScheduleItem={handleSaveScheduleItem}
              onDeleteScheduleItem={handleDeleteScheduleItem}
              onReplaceSchedule={handleReplaceSchedule}
              onSaveTask={handleSaveTask}
              onDeleteTask={handleDeleteTask}
              onSaveRisk={handleSaveRisk}
              onUpdateWeather={handleUpdateWeather}
              onPersistAssistantMessages={handlePersistAssistantMessages}
              onApplyMutations={handleApplyMutations}
              onOpenRegistration={openRegistrationForEvent}
              onNavigateCreate={() => setActiveRoute('create')}
            />
          )}

          {safeRoute === 'venues' && (
            <VenuesView
              activeEvent={activeEvent}
              venues={venues}
              isDemoMode={isDemoMode}
              onSaveVenue={handleSaveVenue}
              onBookmarkVenue={handleBookmarkVenue}
              onNavigateCreate={() => setActiveRoute('create')}
            />
          )}

          {safeRoute === 'catering' && (
            <CateringView
              activeEvent={activeEvent}
              catering={catering}
              defaultCurrency={defaultCurrency}
              onSaveCatering={handleSaveCatering}
              onBookmarkCatering={handleBookmarkCatering}
              onNavigateCreate={() => setActiveRoute('create')}
            />
          )}

          {safeRoute === 'budget' && (
            <BudgetView
              activeEvent={activeEvent}
              budgetItems={budgetItems}
              onSaveBudgetItem={handleSaveBudgetItem}
              onDeleteBudgetItem={handleDeleteBudgetItem}
              onNavigateCreate={() => setActiveRoute('create')}
            />
          )}

          {safeRoute === 'schedule' && (
            <ScheduleView
              activeEvent={activeEvent}
              scheduleItems={scheduleItems}
              isDemoMode={isDemoMode}
              onSaveScheduleItem={handleSaveScheduleItem}
              onDeleteScheduleItem={handleDeleteScheduleItem}
              onReplaceSchedule={handleReplaceSchedule}
              onNavigateCreate={() => setActiveRoute('create')}
            />
          )}

          {safeRoute === 'tasks' && (
            <TasksView
              activeEvent={activeEvent}
              tasks={tasks}
              onSaveTask={handleSaveTask}
              onDeleteTask={handleDeleteTask}
              onNavigateCreate={() => setActiveRoute('create')}
            />
          )}

          {safeRoute === 'risks' && (
            <RisksWeatherView
              activeEvent={activeEvent}
              risks={risks}
              weather={weather}
              isDemoMode={isDemoMode}
              onSaveRisk={handleSaveRisk}
              onUpdateWeather={handleUpdateWeather}
              onNavigateCreate={() => setActiveRoute('create')}
            />
          )}

          {safeRoute === 'saved' && (
            <SavedItemsView
              savedItems={savedItems}
              onRemoveSavedItem={async (id) => {
                if (!isDemoMode && authUser?.role === 'admin') await deleteAdminSavedItemApi(id);
                setSavedItems((prev) => prev.filter((s) => s.id !== id));
              }}
            />
          )}

          {safeRoute === 'assistant' && (
            <AssistantView
              activeEvent={activeEvent}
              messages={assistantMessages}
              budgetItems={budgetItems}
              scheduleItems={scheduleItems}
              catering={catering}
              isDemoMode={isDemoMode}
              onPersistAssistantMessages={handlePersistAssistantMessages}
              onApplyMutations={handleApplyMutations}
              onNavigateCreate={() => setActiveRoute('create')}
            />
          )}

          {safeRoute === 'settings' && (
            <SettingsView
              profile={profile}
              isDemoMode={isDemoMode}
              onSaveProfile={async (patch) => {
                if (!authUser || isDemoMode) return;
                setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
              }}
              onSignOut={handleSignOut}
              onDeleteAllUserData={handleDeleteAllUserData}
            />
          )}
        </>
      )}
    </AppShell>
  );
}
