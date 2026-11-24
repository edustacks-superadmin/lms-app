'use client';

import React, { useState } from 'react';
import {
  X, Sparkles, Check, AlertTriangle, ArrowRight, CheckCircle2,
  Scale, ShieldAlert, Loader2, RefreshCw
} from 'lucide-react';
import MathText from './MathText';

export default function AiBalanceOptionsModal({
  isOpen,
  onClose,
  onApply,
  flawsDetected = [],
  balancingStrategy = '',
  originalOptions = [],
  balancedOptions = [],
  isApplying = false,
  onRebalance = null
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-indigo-50 via-purple-50 to-pink-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
              <Scale size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                AI Distractor Balancer
                <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-indigo-100 text-indigo-700 border border-indigo-200">
                  Anti-Guess Rigor
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                Rewrites incorrect distractors to match the length, depth, and terminology of the correct answer
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-2 rounded-lg hover:bg-white/80 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Flaws Banner */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200/80">
          {flawsDetected && flawsDetected.length > 0 ? (
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 mb-1.5">
                <ShieldAlert size={15} className="text-amber-600" />
                <span>Detected MCQ Vulnerabilities Fixed:</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {flawsDetected.map((flaw, idx) => (
                  <span
                    key={idx}
                    className="text-xs px-2.5 py-1 rounded-md bg-amber-100/90 text-amber-900 border border-amber-200 flex items-center gap-1.5 font-medium"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    {flaw}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
              <CheckCircle2 size={16} className="text-emerald-600" />
              <span>Options balanced to eliminate length and phrasing giveaways.</span>
            </div>
          )}
          {balancingStrategy && (
            <p className="text-xs text-slate-600 mt-2 italic bg-white/70 p-2 rounded border border-slate-100">
              💡 <strong>Strategy:</strong> {balancingStrategy}
            </p>
          )}
        </div>

        {/* Options Comparison List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
            Side-by-Side Comparison (Correct Answer Key Preserved)
          </div>

          {balancedOptions.map((bOpt, idx) => {
            const origOpt = originalOptions[idx] || {};
            const isCorrect = Boolean(bOpt.is_correct);
            const label = (bOpt.option_label || String.fromCharCode(97 + idx)).toUpperCase();

            const origClean = (origOpt.option_text || '').replace(/<[^>]*>/g, '').trim();
            const balancedClean = (bOpt.option_text || '').replace(/<[^>]*>/g, '').trim();
            const isChanged = origClean !== balancedClean;

            return (
              <div
                key={idx}
                className={`border rounded-xl p-4 transition-all ${
                  isCorrect
                    ? 'border-emerald-300 bg-emerald-50/40 ring-1 ring-emerald-200'
                    : isChanged
                    ? 'border-indigo-200 bg-indigo-50/20'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs ${
                        isCorrect
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {label}
                    </span>
                    <span className="text-xs font-bold text-slate-700">
                      Option {label}
                    </span>
                    {isCorrect && (
                      <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Check size={12} /> Correct Key (Preserved)
                      </span>
                    )}
                    {!isCorrect && isChanged && (
                      <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                        Expanded / Balanced
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {origClean.length} chars → {balancedClean.length} chars
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2 text-sm">
                  {/* Before */}
                  <div className="p-3 bg-white rounded-lg border border-slate-200 text-slate-600">
                    <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                      Before:
                    </span>
                    <MathText>{origOpt.option_text || '(Empty)'}</MathText>
                  </div>

                  {/* After */}
                  <div
                    className={`p-3 rounded-lg border text-slate-800 ${
                      isCorrect
                        ? 'bg-emerald-50/80 border-emerald-300'
                        : isChanged
                        ? 'bg-indigo-50/80 border-indigo-200 font-medium'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                      After (Balanced):
                    </span>
                    <MathText>{bOpt.option_text || '(Empty)'}</MathText>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <div>
            {onRebalance && (
              <button
                type="button"
                onClick={onRebalance}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
              >
                <RefreshCw size={14} />
                Regenerate Distractors
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isApplying}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onApply(balancedOptions)}
              disabled={isApplying}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white text-xs font-bold rounded-xl shadow-md shadow-indigo-500/25 transition-all cursor-pointer disabled:opacity-50"
            >
              {isApplying ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  Applying Changes...
                </>
              ) : (
                <>
                  <Check size={15} />
                  Apply Balanced Options
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
