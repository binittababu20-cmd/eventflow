import React, { useState } from 'react';
import { ExternalLink, Loader2, Printer, RefreshCw, Ticket } from 'lucide-react';
import { calculateBudget, formatCurrency } from '../../shared/planningMath';
import type {
  AgentRunRecord,
  AssistantMessageRecord,
  AssistantProposalResponse,
  BudgetItemRecord,
  CateringRecord,
  EventPlanRecord,
  EventRecord,
  ResearchSourceRecord,
  RiskItemRecord,
  ScheduleItemRecord,
  TaskItemRecord,
  VenueRecord,
  WeatherSnapshotRecord,
} from '../../shared/types';
import { refreshEventResearch } from '../lib/apiClient';
import { AssistantView } from './AssistantView';
import { BudgetView } from './BudgetView';
import { CateringView } from './CateringView';
import { EmptyState, VerificationLabel } from './CommonUI';
import { RisksWeatherView } from './RisksWeatherView';
import { ScheduleView } from './ScheduleView';
import { TasksView } from './TasksView';
import { VenuesView } from './VenuesView';

type PlanTab =
  | 'overview'
  | 'research'
  | 'venues'
  | 'catering'
  | 'budget'
  | 'schedule'
  | 'tasks'
  | 'risks'
  | 'sources'
  | 'assistant';

interface EventPlanWorkspaceProps {
  activeEvent: EventRecord | null;
  plan: EventPlanRecord | null;
  venues: VenueRecord[];
  catering: CateringRecord[];
  budgetItems: BudgetItemRecord[];
  scheduleItems: ScheduleItemRecord[];
  tasks: TaskItemRecord[];
  risks: RiskItemRecord[];
  researchSources: ResearchSourceRecord[];
  weather: WeatherSnapshotRecord | null;
  agentRuns: AgentRunRecord[];
  assistantMessages: AssistantMessageRecord[];
  isDemoMode: boolean;
  onRerunPlanning: () => Promise<void>;
  onRefreshResearchData: (refreshed: {
    venues: Array<Omit<VenueRecord, 'id' | 'eventId' | 'ownerId' | 'isShortlisted' | 'createdAt' | 'updatedAt'>>;
    weatherSnapshot: Omit<WeatherSnapshotRecord, 'id' | 'eventId' | 'ownerId' | 'createdAt' | 'updatedAt'>;
    sources: Array<Omit<ResearchSourceRecord, 'id' | 'eventId' | 'ownerId' | 'createdAt' | 'updatedAt'>>;
  }) => Promise<void>;
  onSaveVenue: (v: VenueRecord, isNew: boolean) => Promise<void>;
  onBookmarkVenue: (v: VenueRecord) => Promise<void>;
  onSaveCatering: (c: CateringRecord, isNew: boolean) => Promise<void>;
  onBookmarkCatering: (c: CateringRecord) => Promise<void>;
  onSaveBudgetItem: (b: BudgetItemRecord, isNew: boolean) => Promise<void>;
  onDeleteBudgetItem: (id: string) => Promise<void>;
  onSaveScheduleItem: (s: ScheduleItemRecord, isNew: boolean) => Promise<void>;
  onDeleteScheduleItem: (id: string) => Promise<void>;
  onReplaceSchedule: (items: ScheduleItemRecord[]) => Promise<void>;
  onSaveTask: (t: TaskItemRecord, isNew: boolean) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onSaveRisk: (r: RiskItemRecord, isNew: boolean) => Promise<void>;
  onUpdateWeather: (w: WeatherSnapshotRecord) => Promise<void>;
  onPersistAssistantMessages: (userText: string, assistantText: string, changesSummary?: string) => Promise<void>;
  onApplyMutations: (proposal: AssistantProposalResponse) => Promise<string>;
  onOpenRegistration: (eventId: string) => void;
  onNavigateCreate: () => void;
}

export function EventPlanWorkspace(props: EventPlanWorkspaceProps) {
  const { activeEvent, plan, venues, catering, budgetItems, scheduleItems, tasks, risks, researchSources, weather, agentRuns, assistantMessages, isDemoMode } = props;
  const [tab, setTab] = useState<PlanTab>('overview');
  const [rerunning, setRerunning] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!activeEvent) {
    return (
      <EmptyState
        title="No event selected"
        description="Create an event or select one from My Events to inspect the consolidated multi-agent plan."
        actionLabel="Create Event"
        onAction={props.onNavigateCreate}
      />
    );
  }

  const budgetSummary = calculateBudget(budgetItems, activeEvent.totalBudget);
  const completedTasks = tasks.filter((t) => t.status === 'completed').length;

  const handleRefreshSources = async () => {
    if (isDemoMode) {
      setStatusMessage('Sign in as Administrator to refresh live external research.');
      return;
    }
    setRefreshing(true);
    setStatusMessage(null);
    try {
      const res = await refreshEventResearch(activeEvent);
      await props.onRefreshResearchData({
        venues: res.venues || [],
        weatherSnapshot: res.weatherSnapshot,
        sources: res.sources || [],
      });
      setStatusMessage(`Research refreshed at ${new Date().toLocaleTimeString()}.`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Unable to refresh research.');
    } finally {
      setRefreshing(false);
    }
  };

  const tabs: Array<{ id: PlanTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'research', label: 'Research & Agents' },
    { id: 'venues', label: `Venues (${venues.length})` },
    { id: 'catering', label: `Catering (${catering.length})` },
    { id: 'budget', label: 'Budget' },
    { id: 'schedule', label: 'Schedule' },
    { id: 'tasks', label: `Tasks (${completedTasks}/${tasks.length})` },
    { id: 'risks', label: 'Risks & Weather' },
    { id: 'sources', label: `Sources (${researchSources.length})` },
    { id: 'assistant', label: 'AI Assistant' },
  ];

  return (
    <div className="space-y-6">
      {/* Workspace Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
              <span>{activeEvent.eventType}</span>
              <span aria-hidden="true">·</span>
              <span>{activeEvent.location}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {activeEvent.startDate} to {activeEvent.endDate}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{activeEvent.participantCount} participants</span>
            </div>
            <h2 className="mt-1.5 text-xl font-bold text-slate-900">{activeEvent.name}</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            {!isDemoMode && (
              <>
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={handleRefreshSources}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  <span>{refreshing ? 'Refreshing...' : 'Refresh Research'}</span>
                </button>
                <button
                  type="button"
                  disabled={rerunning}
                  onClick={async () => {
                    setRerunning(true);
                    try {
                      await props.onRerunPlanning();
                    } finally {
                      setRerunning(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60"
                >
                  {rerunning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{rerunning ? 'Re-running Agents...' : 'Re-run Planning Agents'}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => props.onOpenRegistration(activeEvent.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>Registration</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF Report</span>
            </button>
          </div>
        </div>

        {statusMessage && <p className="mt-3 text-xs text-slate-700">{statusMessage}</p>}

        {/* Tabs */}
        <div className="mt-5 pt-3 border-t border-slate-200 flex items-center gap-1 overflow-x-auto no-print">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                tab === t.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Body */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Executive Plan Summary</h3>
              {plan && (
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  Version {plan.planVersion} · Generated {plan.generatedAt.slice(0, 16).replace('T', ' ')}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              {plan?.executiveSummary ||
                'No consolidated plan summary generated yet. Click "Re-run Planning Agents" to assemble the full plan.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h4 className="text-sm font-semibold text-slate-900">Key Assumptions</h4>
              <ul className="mt-3 space-y-2 text-xs text-slate-600 list-disc pl-4">
                {(plan?.assumptions || ['Run Planning Agents to populate assumptions.']).map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h4 className="text-sm font-semibold text-slate-900">Planning Warnings</h4>
              <ul className="mt-3 space-y-2 text-xs text-amber-800 list-disc pl-4">
                {(plan?.warnings?.length ? plan.warnings : ['No active warnings.']).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h4 className="text-sm font-semibold text-slate-900">Needs Organiser Confirmation</h4>
              <ul className="mt-3 space-y-2 text-xs text-slate-700 list-disc pl-4">
                {(plan?.missingInformation?.length
                  ? plan.missingInformation
                  : ['Verify final venue availability and caterer quotations directly.']
                ).map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Snapshot Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <span className="text-xs text-slate-500">Budget Allocation</span>
              <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                {formatCurrency(budgetSummary.grandTotal, activeEvent.currency)} /{' '}
                {formatCurrency(budgetSummary.budgetLimit, activeEvent.currency)}
              </p>
              <button
                type="button"
                onClick={() => setTab('budget')}
                className="mt-3 text-xs font-medium text-blue-700 hover:underline no-print"
              >
                Inspect Budget Ledger
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <span className="text-xs text-slate-500">Shortlisted Venues</span>
              <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                {venues.filter((v) => v.isShortlisted).length} shortlisted ({venues.length} found)
              </p>
              <button
                type="button"
                onClick={() => setTab('venues')}
                className="mt-3 text-xs font-medium text-blue-700 hover:underline no-print"
              >
                Compare Venues
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <span className="text-xs text-slate-500">Schedule & Tasks</span>
              <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                {scheduleItems.length} sessions · {completedTasks}/{tasks.length} tasks done
              </p>
              <button
                type="button"
                onClick={() => setTab('schedule')}
                className="mt-3 text-xs font-medium text-blue-700 hover:underline no-print"
              >
                Open Schedule
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'research' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Specialist Agent Execution History</h3>
          {agentRuns.length === 0 ? (
            <p className="text-sm text-slate-500">No agent runs recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {agentRuns.map((run) => (
                <div key={run.id} className="py-3.5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{run.agentName}</p>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      Status: {run.status} · {run.durationMs}ms · Tools: {(run.toolsInvoked || []).join(', ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700">{run.summary}</p>
                  {run.warnings && run.warnings.length > 0 && (
                    <p className="text-xs text-amber-800">Notes: {run.warnings.join(' | ')}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'venues' && (
        <VenuesView
          activeEvent={activeEvent}
          venues={venues}
          isDemoMode={isDemoMode}
          onSaveVenue={props.onSaveVenue}
          onBookmarkVenue={props.onBookmarkVenue}
          onNavigateCreate={props.onNavigateCreate}
        />
      )}

      {tab === 'catering' && (
        <CateringView
          activeEvent={activeEvent}
          catering={catering}
          defaultCurrency={activeEvent.currency}
          onSaveCatering={props.onSaveCatering}
          onBookmarkCatering={props.onBookmarkCatering}
          onNavigateCreate={props.onNavigateCreate}
        />
      )}

      {tab === 'budget' && (
        <BudgetView
          activeEvent={activeEvent}
          budgetItems={budgetItems}
          onSaveBudgetItem={props.onSaveBudgetItem}
          onDeleteBudgetItem={props.onDeleteBudgetItem}
          onNavigateCreate={props.onNavigateCreate}
        />
      )}

      {tab === 'schedule' && (
        <ScheduleView
          activeEvent={activeEvent}
          scheduleItems={scheduleItems}
          isDemoMode={isDemoMode}
          onSaveScheduleItem={props.onSaveScheduleItem}
          onDeleteScheduleItem={props.onDeleteScheduleItem}
          onReplaceSchedule={props.onReplaceSchedule}
          onNavigateCreate={props.onNavigateCreate}
        />
      )}

      {tab === 'tasks' && (
        <TasksView
          activeEvent={activeEvent}
          tasks={tasks}
          onSaveTask={props.onSaveTask}
          onDeleteTask={props.onDeleteTask}
          onNavigateCreate={props.onNavigateCreate}
        />
      )}

      {tab === 'risks' && (
        <RisksWeatherView
          activeEvent={activeEvent}
          risks={risks}
          weather={weather}
          isDemoMode={isDemoMode}
          onSaveRisk={props.onSaveRisk}
          onUpdateWeather={props.onUpdateWeather}
          onNavigateCreate={props.onNavigateCreate}
        />
      )}

      {tab === 'sources' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Research Sources & Provenance</h3>
          {researchSources.length === 0 ? (
            <p className="text-sm text-slate-500">No external sources logged yet.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {researchSources.map((src) => (
                <div key={src.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-medium text-slate-900">{src.sourceName}</span>
                      <VerificationLabel status={src.verificationStatus} />
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">{src.summary}</p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                      Type: {src.sourceType} · Last checked: {src.retrievedAt.slice(0, 16).replace('T', ' ')}
                    </p>
                  </div>
                  {src.sourceUrl && (
                    <a
                      href={src.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0"
                    >
                      <span>Open Source</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'assistant' && (
        <AssistantView
          activeEvent={activeEvent}
          messages={assistantMessages}
          budgetItems={budgetItems}
          scheduleItems={scheduleItems}
          catering={catering}
          isDemoMode={isDemoMode}
          onPersistAssistantMessages={props.onPersistAssistantMessages}
          onApplyMutations={props.onApplyMutations}
          onNavigateCreate={props.onNavigateCreate}
        />
      )}
    </div>
  );
}
