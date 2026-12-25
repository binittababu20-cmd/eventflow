import React, { useState } from 'react';
import { Bot, Check, Send, X } from 'lucide-react';
import type {
  AssistantMessageRecord,
  AssistantProposalResponse,
  BudgetItemRecord,
  CateringRecord,
  EventRecord,
  ScheduleItemRecord,
} from '../../shared/types';
import { sendAssistantMessage } from '../lib/apiClient';
import { EmptyState } from './CommonUI';

interface AssistantViewProps {
  activeEvent: EventRecord | null;
  messages: AssistantMessageRecord[];
  budgetItems: BudgetItemRecord[];
  scheduleItems: ScheduleItemRecord[];
  catering: CateringRecord[];
  isDemoMode: boolean;
  onPersistAssistantMessages: (userText: string, assistantText: string, changesSummary?: string) => Promise<void>;
  onApplyMutations: (proposal: AssistantProposalResponse) => Promise<string>;
  onNavigateCreate: () => void;
}

const EXAMPLE_PROMPTS = [
  'Reduce the budget to 60000',
  'Find venues for 200 people',
  'Replace the lunch package with a vegetarian option',
  'Move the keynote session to 14:00',
  'Add a backup plan in case of rain',
];

export function AssistantView({
  activeEvent,
  messages,
  budgetItems,
  scheduleItems,
  catering,
  isDemoMode,
  onPersistAssistantMessages,
  onApplyMutations,
  onNavigateCreate,
}: AssistantViewProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [optimisticUserMessage, setOptimisticUserMessage] = useState<string | null>(null);
  const [pendingProposal, setPendingProposal] = useState<AssistantProposalResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!activeEvent) {
    return (
      <EmptyState
        title="Select or create an event"
        description="The AI Planning Assistant is scoped to a single event so it can safely update budgets, venues, catering, schedules, and risks."
        actionLabel="Create Event"
        onAction={onNavigateCreate}
      />
    );
  }

  const handleSubmit = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;
    if (isDemoMode) {
      setErrorMsg('Sign in with Google to use the live AI Planning Assistant and save plan updates.');
      return;
    }

    setSending(true);
    setOptimisticUserMessage(trimmed);
    setInput('');
    setErrorMsg(null);
    try {
      const proposal = await sendAssistantMessage({
        event: activeEvent,
        message: trimmed,
        history: messages,
        budgetItems,
        scheduleItems,
        catering,
      });

      const hasMutations = Object.keys(proposal.mutations || {}).some((k) => {
        const val = (proposal.mutations as Record<string, unknown>)[k];
        return val !== undefined && val !== false && (!Array.isArray(val) || val.length > 0);
      });

      if (hasMutations && proposal.requiresConfirmation) {
        setPendingProposal(proposal);
        await onPersistAssistantMessages(
          trimmed,
          `${proposal.reply} (Awaiting your confirmation before saving changes.)`,
          `Pending confirmation: ${proposal.changesSummary}`
        );
      } else if (hasMutations) {
        const appliedNote = await onApplyMutations(proposal);
        await onPersistAssistantMessages(trimmed, `${proposal.reply}\n\nSaved changes: ${appliedNote}`, appliedNote);
      } else {
        await onPersistAssistantMessages(trimmed, proposal.reply);
      }
      setOptimisticUserMessage(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Assistant request failed.');
      setInput(trimmed);
      setOptimisticUserMessage(null);
    } finally {
      setSending(false);
    }
  };

  const handleConfirmProposal = async () => {
    if (!pendingProposal) return;
    setSending(true);
    try {
      const appliedNote = await onApplyMutations(pendingProposal);
      await onPersistAssistantMessages(
        'Confirmed proposed changes.',
        `Changes applied and saved to database: ${appliedNote}`,
        appliedNote
      );
      setPendingProposal(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save confirmed changes.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center gap-2.5">
          <Bot className="w-5 h-5 text-slate-700" />
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              AI Planning Assistant — {activeEvent.name}
            </h2>
            <p className="text-xs text-slate-600">
              Instruct the assistant to modify your budget, participant count, catering, schedule, or rain contingency.
              Major changes always require confirmation before database updates.
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {EXAMPLE_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setInput(p)}
              className="px-2.5 py-1 text-xs text-slate-700 bg-slate-100 border border-slate-200 rounded hover:bg-slate-200"
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {pendingProposal && (
        <div className="bg-amber-50 border border-amber-300 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-amber-950">Confirm Plan Update</h3>
          <p className="text-xs text-amber-900">
            {pendingProposal.confirmationPrompt || pendingProposal.changesSummary}
          </p>
          <p className="text-xs font-mono text-amber-800">Summary: {pendingProposal.changesSummary}</p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={sending}
              onClick={handleConfirmProposal}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Confirm & Save to Plan</span>
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={() => setPendingProposal(null)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              <X className="w-3.5 h-3.5" />
              <span>Discard</span>
            </button>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg flex flex-col min-h-[380px]">
        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[500px]">
          {messages.length === 0 && !optimisticUserMessage ? (
            <p className="text-sm text-slate-500">
              No assistant messages yet for this event. Enter an instruction below to adjust your plan.
            </p>
          ) : (
            <>
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`p-3.5 rounded-md border text-sm ${
                    m.role === 'user'
                      ? 'bg-slate-900 text-white border-slate-900 ml-8'
                      : 'bg-slate-50 text-slate-900 border-slate-200 mr-8'
                  }`}
                >
                  <p className="text-[11px] font-medium opacity-75 mb-1">
                    {m.role === 'user' ? 'Organiser' : 'EventFlow Assistant'}
                  </p>
                  <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                  {m.changesSummary && (
                    <p className="mt-2 pt-2 border-t border-slate-200/40 text-xs opacity-90">
                      Update log: {m.changesSummary}
                    </p>
                  )}
                </div>
              ))}
              {optimisticUserMessage && (
                <>
                  <div className="p-3.5 rounded-md border text-sm bg-slate-900 text-white border-slate-900 ml-8">
                    <p className="text-[11px] font-medium opacity-75 mb-1">Organiser</p>
                    <p className="whitespace-pre-wrap leading-relaxed">{optimisticUserMessage}</p>
                  </div>
                  <div className="p-3.5 rounded-md border text-sm bg-slate-50 text-slate-500 border-slate-200 mr-8">
                    <p className="text-[11px] font-medium opacity-75 mb-1">EventFlow Assistant</p>
                    <p className="text-xs">Preparing response...</p>
                  </div>
                </>
              )}
            </>
          )}
        </div>

        {errorMsg && (
          <div className="px-5 py-2 bg-red-50 border-t border-red-200 text-xs text-red-800">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit(input);
          }}
          className="p-4 border-t border-slate-200 flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask the assistant to adjust budget, venues, catering, schedule, or risks..."
            className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            <span>{sending ? 'Processing...' : 'Send'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
