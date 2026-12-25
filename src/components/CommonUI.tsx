import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Globe,
  HelpCircle,
  Info,
} from 'lucide-react';
import type { VerificationStatus } from '../../shared/types';

export function VerificationLabel({ status }: { status: VerificationStatus }) {
  switch (status) {
    case 'confirmed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Confirmed</span>
        </span>
      );
    case 'api_sourced':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 whitespace-nowrap">
          <Globe className="w-3.5 h-3.5 shrink-0" />
          <span>API-sourced (confirm availability)</span>
        </span>
      );
    case 'estimated':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span>AI / Indicative estimate</span>
        </span>
      );
    case 'demo_data':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Illustrative Demo Data</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap">
          <HelpCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Not verified</span>
        </span>
      );
  }
}

export function MediaFrame({
  src,
  alt,
  caption,
  fallbackTitle,
  className = 'h-44',
}: {
  src?: string;
  alt: string;
  caption?: string;
  fallbackTitle: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="overflow-hidden border border-slate-200 rounded-md bg-slate-100">
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`w-full object-cover ${className}`}
        />
      ) : (
        <div
          className={`w-full flex flex-col items-center justify-center bg-slate-100 text-slate-500 px-4 text-center ${className}`}
        >
          <Building2 className="w-7 h-7 text-slate-400 mb-2" />
          <p className="text-xs font-medium text-slate-700">{fallbackTitle}</p>
          <p className="text-xs text-slate-500 mt-0.5">No verified photo available</p>
        </div>
      )}
      {caption && (
        <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 truncate">
          {caption}
        </div>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
