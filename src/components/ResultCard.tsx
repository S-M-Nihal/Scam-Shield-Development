import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ShieldCheck,
  AlertTriangle,
  ShieldAlert,
  Siren,
  Volume2,
  Square,
  Info,
  CheckCircle2,
  AlertCircle,
  PhoneCall,
  PhoneOff,
  ExternalLink,
  ScanSearch,
  Copy,
  Check,
  Link2,
  Smartphone,
  AtSign,
  IndianRupee,
} from 'lucide-react';
import { speakText, stopSpeaking } from '../lib/tts';
import type { Verdict } from '../engine/score';
import type { ExtractedEntities } from '../engine/extract';
import { normalizeVerdict, type StoredVerdict } from '../lib/db';

export interface ResultCardProps {
  score: number;
  verdict: StoredVerdict;
  reasons: string[];
  matchedCategories: string[];
  sourceText?: string;
  entities?: Partial<ExtractedEntities>;
  onOpenEmergency?: () => void;
  onShareFamilyCard?: () => void;
}

const HIGHLIGHT_TERMS = [
  'digital arrest',
  'upi pin',
  'collect request',
  'anydesk',
  'teamviewer',
  'quicksupport',
  'rustdesk',
  'customs',
  'narcotics',
  'cbi',
  'ed',
  'trai',
  '\\*401\\*',
  '\\*21\\*',
  '##002#',
  '\\.apk\\b',
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const HighlightedMessage: React.FC<{
  text: string;
  entities?: Partial<ExtractedEntities>;
}> = ({ text, entities }) => {
  const segments = useMemo(() => {
    const tokens = [
      ...(entities?.urls ?? []),
      ...(entities?.upis ?? []),
      ...(entities?.phones ?? []),
    ]
      .filter(Boolean)
      .map((item) => escapeRegex(item.trim()));

    const pattern = [...HIGHLIGHT_TERMS, ...tokens].filter(Boolean).join('|');
    if (!pattern) return [{ text, flagged: false, critical: false }];

    const regex = new RegExp(`(${pattern})`, 'gi');
    return text
      .split(regex)
      .filter(Boolean)
      .map((part) => {
        const isFlagged = regex.test(part);
        regex.lastIndex = 0;
        const isCritical =
          /(\.apk|digital arrest|upi pin|anydesk|teamviewer|quicksupport|\*401\*|\*21\*|##002#)/i.test(
            part
          );
        return { text: part, flagged: isFlagged, critical: isCritical };
      });
  }, [text, entities]);

  return (
    <div className="p-4 rounded-2xl bg-slate-950 text-slate-100 text-sm leading-relaxed font-medium whitespace-pre-wrap border border-slate-800 break-words">
      {segments.map((seg, idx) =>
        seg.flagged ? (
          <mark
            key={idx}
            className={`px-1.5 py-0.5 rounded-md font-bold ${
              seg.critical
                ? 'bg-red-600 text-white'
                : 'bg-amber-400/95 text-slate-950'
            }`}
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </div>
  );
};

export const ResultCard: React.FC<ResultCardProps> = ({
  score,
  verdict,
  reasons,
  matchedCategories,
  sourceText,
  entities,
  onOpenEmergency,
  onShareFamilyCard,
}) => {
  const { t, i18n } = useTranslation();
  const [ttsHint, setTtsHint] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showEvidence, setShowEvidence] = useState(true);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const speechTimerRef = useRef<number | null>(null);

  const resolvedVerdict: Verdict = normalizeVerdict(verdict);
  const primaryCategory = matchedCategories[0] || 'default_safe';

  const rawSteps = t(`steps.${primaryCategory}`, { returnObjects: true });
  const translatedSteps: string[] = Array.isArray(rawSteps)
    ? (rawSteps as string[])
    : [
        t('steps.default_safe.0', 'No known red flags were found in this text.'),
        t('steps.default_safe.1', 'Still verify with the sender through an official channel.'),
      ];

  useEffect(() => {
    return () => {
      if (speechTimerRef.current !== null) {
        window.clearTimeout(speechTimerRef.current);
      }
      stopSpeaking();
    };
  }, []);

  const config = {
    'No known red flags': {
      cardBorder: 'border-emerald-500',
      headerBg: 'bg-emerald-50 text-emerald-950',
      badge: 'bg-emerald-600 text-white',
      gaugeColor: 'bg-emerald-500',
      icon: <ShieldCheck className="w-9 h-9 text-emerald-600 shrink-0" />,
      label: t('verdict_no_red_flags', 'No known red flags'),
      subtext: t(
        'verdict_no_red_flags_sub',
        'No common scam triggers matched. Still verify with the sender through an official channel.'
      ),
      verifyNotice: t(
        'verdict_verify_sender',
        'Still verify with the sender through an official channel.'
      ),
    },
    Suspicious: {
      cardBorder: 'border-amber-500',
      headerBg: 'bg-amber-50 text-amber-950',
      badge: 'bg-amber-600 text-white',
      gaugeColor: 'bg-amber-500',
      icon: <AlertTriangle className="w-9 h-9 text-amber-600 shrink-0" />,
      label: t('verdict_suspicious'),
      subtext: t(
        'verdict_suspicious_sub',
        'Contains suspicious phrasing, links, or requests. Verify independently before acting.'
      ),
      verifyNotice: null,
    },
    'Likely Scam': {
      cardBorder: 'border-red-600',
      headerBg: 'bg-red-50 text-red-950',
      badge: 'bg-red-600 text-white shadow-sm',
      gaugeColor: 'bg-red-600',
      icon: <ShieldAlert className="w-9 h-9 text-red-600 shrink-0" />,
      label: t('verdict_scam'),
      subtext: t(
        'verdict_scam_sub',
        'High-risk fraud signature detected. Do not click links, share OTP, or send funds.'
      ),
      verifyNotice: null,
    },
    Critical: {
      cardBorder: 'border-rose-900',
      headerBg: 'bg-rose-950 text-white',
      badge: 'bg-red-600 text-white ring-2 ring-rose-300',
      gaugeColor: 'bg-red-500',
      icon: <Siren className="w-9 h-9 text-red-400 shrink-0 motion-safe:animate-pulse" />,
      label: t('verdict_critical', 'CRITICAL THREAT'),
      subtext: t(
        'verdict_critical_sub',
        'Malware APK, Digital Arrest, or call-forwarding trap detected. Disconnect and dial 1930.'
      ),
      verifyNotice: null,
    },
  }[resolvedVerdict];

  const handleSpeech = () => {
    if (isSpeaking) {
      stopSpeaking();
      if (speechTimerRef.current !== null) {
        window.clearTimeout(speechTimerRef.current);
      }
      setIsSpeaking(false);
      return;
    }

    setIsSpeaking(true);
    const localizedReasons = reasons.map((r) => t(r)).join('. ');
    const localizedSteps = translatedSteps.join('. ');
    const textToRead = [
      config.label,
      config.verifyNotice,
      `${t('risk_score')} ${score}/100`,
      localizedReasons,
      `${t('next_steps')} ${localizedSteps}`,
    ]
      .filter(Boolean)
      .join('. ');

    const res = speakText(textToRead, i18n.language);
    if (!res.supported || res.needsVoiceHint) {
      setTtsHint(true);
    }

    const estimatedMs = Math.min(25000, Math.max(4500, textToRead.length * 65));
    speechTimerRef.current = window.setTimeout(() => {
      setIsSpeaking(false);
    }, estimatedMs);
  };

  const handleCopyAuditSummary = async () => {
    const summary = [
      `${t('app_title')} — ${config.label} (${score}/100)`,
      config.verifyNotice ? `Note: ${config.verifyNotice}` : null,
      `${t('why_this_verdict')}: ${reasons.map((r) => t(r)).join(' | ') || 'None'}`,
      `${t('next_steps')}: ${translatedSteps.join(' | ')}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const entityBadges = [
    ...(entities?.urls ?? []).map((v) => ({ kind: 'URL', value: v, Icon: Link2 })),
    ...(entities?.upis ?? []).map((v) => ({ kind: 'UPI', value: v, Icon: AtSign })),
    ...(entities?.phones ?? []).map((v) => ({ kind: 'Phone', value: v, Icon: Smartphone })),
    ...(entities?.amounts ?? []).map((v) => ({ kind: 'Amount', value: v, Icon: IndianRupee })),
  ];

  const isHighSeverity = resolvedVerdict === 'Critical' || resolvedVerdict === 'Likely Scam';

  return (
    <section
      aria-live="polite"
      className={`mt-6 bg-white rounded-3xl border-2 ${config.cardBorder} shadow-xl shadow-slate-200/60 overflow-hidden transition-colors duration-200`}
    >
      {/* Verdict Header */}
      <div
        className={`p-5 sm:p-7 ${config.headerBg} border-b border-slate-200/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4`}
      >
        <div className="flex items-start sm:items-center gap-4">
          <div className="p-3 bg-white rounded-2xl shadow-sm border border-slate-200/70 shrink-0">
            {config.icon}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${config.badge}`}
              >
                {config.label}
              </span>
              <span className="text-xs font-bold opacity-80">
                {matchedCategories.join(' • ')}
              </span>
            </div>
            <p className="text-sm font-semibold mt-1.5 max-w-xl leading-snug opacity-95">
              {config.subtext}
            </p>
            {config.verifyNotice && (
              <p className="text-xs font-bold mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/80 text-emerald-950 border border-emerald-200">
                <Info className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>{config.verifyNotice}</span>
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleSpeech}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-3 rounded-2xl font-black text-xs sm:text-sm min-h-[48px] shadow-sm transition-all active:scale-95 ${
              isSpeaking
                ? 'bg-red-600 text-white'
                : 'bg-white hover:bg-slate-50 text-slate-900 border border-slate-200'
            }`}
            aria-label={t('read_aloud')}
          >
            {isSpeaking ? (
              <>
                <Square className="w-4 h-4 fill-current" />
                <span>{t('btn_listening')}</span>
              </>
            ) : (
              <>
                <Volume2 className="w-5 h-5 text-red-600" />
                <span>{t('read_aloud')}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyAuditSummary}
            className="flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-2xl font-bold text-xs sm:text-sm min-h-[48px] bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 transition-all active:scale-95"
            aria-label="Copy summary"
            title="Copy verdict summary"
          >
            {copiedSummary ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Copy className="w-4 h-4 text-slate-600" />
            )}
          </button>
        </div>
      </div>

      {ttsHint && (
        <div className="mx-5 sm:mx-7 mt-4 p-3.5 bg-amber-50 border border-amber-200 text-amber-950 text-xs rounded-2xl flex items-center gap-2.5 font-semibold">
          <Info className="w-4 h-4 shrink-0 text-amber-700" />
          <span>
            Install Telugu/Hindi TTS voice packs in your device settings for native read-aloud.
          </span>
        </div>
      )}

      <div className="p-5 sm:p-8 space-y-6">
        {/* Immediate Containment Bar for High-Risk & Critical Verdicts */}
        {isHighSeverity && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <a
              href="tel:1930"
              className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-black text-sm min-h-[48px] shadow-sm transition-colors"
            >
              <PhoneCall className="w-4 h-4 shrink-0" />
              <span>1930 Helpline</span>
            </a>
            <a
              href="tel:%23%23002%23"
              className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm min-h-[48px] transition-colors"
            >
              <PhoneOff className="w-4 h-4 shrink-0" />
              <span>Cancel Call Fwd (##002#)</span>
            </a>
            <a
              href="https://cybercrime.gov.in"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 font-bold text-sm min-h-[48px] transition-colors"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>cybercrime.gov.in</span>
            </a>
          </div>
        )}

        {/* Risk Meter */}
        <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200/80">
          <div className="flex justify-between items-center mb-2.5">
            <span className="text-xs font-black uppercase tracking-wider text-slate-500">
              {t('risk_score')}
            </span>
            <span className="text-xl font-black text-slate-900 tabular-nums">
              {score}{' '}
              <span className="text-xs text-slate-400 font-bold">/ 100</span>
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={score}
            aria-valuemin={0}
            aria-valuemax={100}
            className="w-full bg-slate-200 rounded-full h-3.5 overflow-hidden p-0.5"
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${config.gaugeColor}`}
              style={{ width: `${Math.max(score, 4)}%` }}
            />
          </div>
        </div>

        {/* Extracted Indicators */}
        {entityBadges.length > 0 && (
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2.5">
              Extracted Indicators
            </h4>
            <div className="flex flex-wrap gap-2">
              {entityBadges.map(({ kind, value, Icon }, idx) => (
                <span
                  key={`${kind}-${idx}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold break-all"
                >
                  <Icon className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  <span className="text-slate-500">{kind}:</span>
                  <span>{value}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Inline Evidence X-Ray */}
        {sourceText && sourceText.trim().length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h4 className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-slate-500">
                <ScanSearch className="w-4 h-4 text-red-600" />
                Evidence X-Ray
              </h4>
              <button
                type="button"
                onClick={() => setShowEvidence((prev) => !prev)}
                className="text-xs font-bold text-slate-600 hover:text-slate-900 underline underline-offset-2"
              >
                {showEvidence ? 'Hide' : 'Show'}
              </button>
            </div>
            {showEvidence && <HighlightedMessage text={sourceText} entities={entities} />}
          </div>
        )}

        {/* Flagged Reasons */}
        {reasons.length > 0 && (
          <div>
            <h4 className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-slate-500 mb-3">
              <AlertCircle className="w-4 h-4 text-red-600" />
              {t('why_this_verdict')}
            </h4>
            <div className="space-y-2">
              {reasons.map((r, idx) => (
                <div
                  key={`${r}-${idx}`}
                  className="flex items-start gap-3 p-3.5 rounded-xl bg-red-50/60 border border-red-100 text-red-950 text-sm font-bold leading-relaxed"
                >
                  <span className="w-2 h-2 rounded-full bg-red-600 mt-2 shrink-0" />
                  <span>{t(r)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Next 5-Minute Action Steps */}
        <div className="pt-4 border-t border-slate-100">
          <h4 className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-slate-500 mb-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {t('next_steps')}
          </h4>
          <div className="grid gap-2">
            {translatedSteps.map((step, idx) => (
              <div
                key={idx}
                className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 text-slate-800 text-sm font-bold"
              >
                <span className="w-6 h-6 rounded-full bg-red-100 text-red-700 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Secondary Shortcuts */}
        {(onOpenEmergency || onShareFamilyCard) && (
          <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
            {onShareFamilyCard && (
              <button
                type="button"
                onClick={onShareFamilyCard}
                className="flex-1 py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-black text-sm min-h-[48px] transition-colors"
              >
                {t('family_card_title')}
              </button>
            )}
            {onOpenEmergency && (
              <button
                type="button"
                onClick={onOpenEmergency}
                className="flex-1 py-3 px-4 rounded-2xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-black text-sm min-h-[48px] transition-colors"
              >
                {t('tab_emergency')} &amp; Report
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
};