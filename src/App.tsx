import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ShieldCheck,
  MessageSquare,
  Link2,
  History as HistoryIcon,
  AlertOctagon,
  Trash2,
  Camera,
  ShieldAlert,
  ExternalLink,
  Zap,
  PhoneCall,
  Mic,
  MicOff,
  BookOpen,
  Type,
  X,
  RotateCcw,
} from 'lucide-react';
import { recognizeImageOffline } from './lib/ocr';
import { scoreMessage, type ScanResult, type Verdict } from './engine/score';
import { analyzeLink, type LinkAnalysis } from './engine/links';
import { analyzeUpi, type UpiAnalysis } from './engine/upi';
import { analyzePhone, type PhoneAnalysis } from './engine/phone';
import { createSpeechRecognizer } from './lib/stt';
import { stopSpeaking } from './lib/tts';
import { SegmentedNav, type NavTabItem } from './components/SegmentedNav';
import { ResultCard } from './components/ResultCard';
import { CallGuard } from './components/CallGuard';
import { ComplaintHelper } from './components/ComplaintHelper';
import { PracticeMode } from './components/PracticeMode';
import { FamilyShareCard } from './components/FamilyShareCard';
import { db, normalizeVerdict, type HistoryItem } from './lib/db';
import './i18n';

type TabId = 'message' | 'entity' | 'callguard' | 'practice' | 'emergency' | 'history';
type EntityResultType = (LinkAnalysis | UpiAnalysis | PhoneAnalysis) & { reminderNotice?: string };
type HistoryFilter = 'all' | Verdict;

const HISTORY_FILTERS: readonly HistoryFilter[] = [
  'all',
  'Critical',
  'Likely Scam',
  'Suspicious',
  'No known red flags',
];

const QUICK_SAMPLES = [
  {
    labelKey: 'sample_elec',
    text: 'Dear customer your electricity power will be disconnected tonight at 9:30 PM from EB office call 9876543210 immediately',
  },
  {
    labelKey: 'sample_kyc',
    text: 'Dear SBI User, your YONO account is suspended today. Click here to update PAN and KYC: http://bit.ly/sbi-kyc-fix',
  },
  {
    labelKey: 'sample_cashback',
    text: 'Congratulations! You received cashback of Rs 4,999 in PhonePe. Enter UPI PIN to claim money.',
  },
  {
    labelKey: 'sample_arrest',
    text: 'Mumbai Police Customs. Illegal parcel seized on your ID. Digital arrest warrant issued. Stay on Skype video call.',
  },
  {
    labelKey: 'sample_apk',
    text: 'You are cordially invited to our wedding! Download and install Wedding_Invitation.apk to view venue details.',
  },
  {
    labelKey: 'sample_invest',
    text: 'SEBI Institutional VIP Stock Group: Guaranteed 300% profit in Upper Circuit IPO! Join https://vip-ipo-tips.xyz to withdraw profits.',
  },
  {
    labelKey: 'sample_safe',
    text: 'Dear Customer, A/c XX4821 is debited by Rs. 1,250.00 on 30-12-26 via UPI Ref 634918274612. Do not share OTP with anyone.',
  },
] as const;

const LANGUAGES = [
  { code: 'en', label: 'EN' },
  { code: 'te', label: 'తె' },
  { code: 'hi', label: 'हि' },
] as const;

function getVerdictBadgeStyle(verdict: Verdict): string {
  switch (verdict) {
    case 'Critical':
      return 'bg-rose-950 text-white ring-1 ring-red-400';
    case 'Likely Scam':
      return 'bg-red-600 text-white';
    case 'Suspicious':
      return 'bg-amber-500 text-white';
    case 'No known red flags':
    default:
      return 'bg-emerald-600 text-white';
  }
}

export default function App() {
  const { t, i18n } = useTranslation();
  const [tab, setTab] = useState<TabId>('message');

  const [inputText, setInputText] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [textSize, setTextSize] = useState<'normal' | 'large' | 'xlarge'>('normal');

  const [entityInput, setEntityInput] = useState('');
  const [entityType, setEntityType] = useState<'link' | 'upi' | 'phone'>('link');
  const [entityResult, setEntityResult] = useState<EntityResultType | null>(null);

  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');

  const recognizerRef = useRef<ReturnType<typeof createSpeechRecognizer> | null>(null);
  const familyCardRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(true);

  const stopActiveVoice = useCallback(() => {
    stopSpeaking();
    if (recognizerRef.current) {
      recognizerRef.current.stopListening();
      recognizerRef.current = null;
    }
    setIsListening(false);
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const all = await db.history.reverse().limit(50).toArray();
      if (mountedRef.current) {
        setHistoryItems(all);
      }
    } catch (err) {
      console.error('Failed to load scan history:', err);
    }
  }, []);

  const handleMessageScan = useCallback(async (textToScan?: string) => {
    const target = (textToScan ?? inputText).trim();
    if (!target) return;

    stopSpeaking();
    setOcrError(null);
    const scan = scoreMessage(target);
    setResult(scan);

    try {
      await db.history.add({
        text: target.slice(0, 120),
        verdict: scan.verdict,
        score: scan.score,
        timestamp: new Date(),
      });
      if (mountedRef.current) {
        void loadHistory();
      }
    } catch (err) {
      console.error('Failed to persist scan history:', err);
    }
  }, [inputText, loadHistory]);

  useEffect(() => {
    mountedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const sharedText = params.get('text') || params.get('title') || params.get('url');
    if (sharedText) {
      setInputText(sharedText);
      void handleMessageScan(sharedText);
    }
    void loadHistory();

    return () => {
      mountedRef.current = false;
      stopActiveVoice();
    };
  }, [handleMessageScan, loadHistory, stopActiveVoice]);

  useEffect(() => {
    if (tab === 'history') {
      void loadHistory();
    }
  }, [tab, loadHistory]);

  const handleTabChange = (nextTab: TabId) => {
    stopActiveVoice();
    setTab(nextTab);
  };

  const handleVoiceInput = () => {
    if (isListening) {
      stopActiveVoice();
      return;
    }

    const recognizer = createSpeechRecognizer(i18n.language);
    if (!recognizer.isSupported) {
      alert(
        t(
          'voice_unsupported',
          "Voice recognition is not supported in this browser. Try Google Chrome on Android or Desktop (speech audio is processed by your browser's speech service)."
        )
      );
      return;
    }

    recognizerRef.current = recognizer;
    setIsListening(true);
    recognizer.startListening(
      (transcript) => {
        if (!mountedRef.current) return;
        setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        recognizerRef.current = null;
        setIsListening(false);
      },
      () => {
        if (!mountedRef.current) return;
        recognizerRef.current = null;
        setIsListening(false);
      }
    );
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setOcrLoading(true);
    setOcrError(null);
    try {
      const ocrLang = i18n.language.startsWith('te')
        ? 'tel'
        : i18n.language.startsWith('hi')
        ? 'hin'
        : 'eng';
      const rawText = await recognizeImageOffline(file, ocrLang);
      const cleanedOcr = rawText.replace(/\s+\n/g, '\n').trim();
      if (!mountedRef.current) return;

      if (!cleanedOcr) {
        setOcrError(
          t('ocr_no_text', 'No readable text was found in that image. Try a sharper screenshot.')
        );
        return;
      }

      setInputText(cleanedOcr);
      await handleMessageScan(cleanedOcr);
    } catch (err) {
      console.error('Offline OCR failed:', err);
      if (mountedRef.current) {
        setOcrError(
          t('ocr_failed', 'Could not read text from this image offline. Try cropping and retrying.')
        );
      }
    } finally {
      if (mountedRef.current) {
        setOcrLoading(false);
      }
    }
  };

  const handleEntityScan = () => {
    const trimmed = entityInput.trim();
    if (!trimmed) return;
    if (entityType === 'link') setEntityResult(analyzeLink(trimmed));
    if (entityType === 'upi') setEntityResult(analyzeUpi(trimmed));
    if (entityType === 'phone') setEntityResult(analyzePhone(trimmed, true));
  };

  const clearHistory = async () => {
    try {
      await db.history.clear();
      if (mountedRef.current) {
        setHistoryItems([]);
      }
    } catch (err) {
      console.error('Failed to clear history:', err);
    }
  };

  const getVerdictLabel = useCallback(
    (verdict: Verdict): string => {
      switch (verdict) {
        case 'Critical':
          return t('verdict_critical', 'CRITICAL THREAT');
        case 'Likely Scam':
          return t('verdict_scam');
        case 'Suspicious':
          return t('verdict_suspicious');
        case 'No known red flags':
        default:
          return t('verdict_no_red_flags', 'No known red flags');
      }
    },
    [t]
  );

  const normalizedHistory = useMemo(
    () =>
      historyItems.map((item) => ({
        ...item,
        normalizedVerdict: normalizeVerdict(item.verdict),
      })),
    [historyItems]
  );

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'all') return normalizedHistory;
    return normalizedHistory.filter((item) => item.normalizedVerdict === historyFilter);
  }, [normalizedHistory, historyFilter]);

  const navTabs: NavTabItem<TabId>[] = useMemo(
    () => [
      { id: 'message', label: t('tab_scan'), icon: <MessageSquare className="w-5 h-5" /> },
      { id: 'entity', label: t('tab_target'), icon: <Link2 className="w-5 h-5" /> },
      { id: 'callguard', label: t('tab_callguard'), icon: <ShieldAlert className="w-5 h-5" /> },
      { id: 'practice', label: t('tab_quiz'), icon: <BookOpen className="w-5 h-5" /> },
      { id: 'emergency', label: t('tab_emergency'), icon: <AlertOctagon className="w-5 h-5" /> },
      { id: 'history', label: t('tab_history'), icon: <HistoryIcon className="w-5 h-5" /> },
    ],
    [t]
  );

  const textScaleClass =
    textSize === 'xlarge'
      ? 'text-lg sm:text-xl'
      : textSize === 'large'
      ? 'text-base sm:text-lg'
      : 'text-sm sm:text-base';

  const isHighRiskResult =
    result !== null && (result.verdict === 'Likely Scam' || result.verdict === 'Critical');

  const entityTypeLabel =
    entityType === 'link'
      ? t('target_type_link')
      : entityType === 'upi'
      ? t('target_type_upi')
      : t('target_type_phone');

  const entityPlaceholder =
    entityType === 'link'
      ? t('target_ph_link')
      : entityType === 'upi'
      ? t('target_ph_upi')
      : t('target_ph_phone');

  return (
    <div className={`min-h-dvh bg-[#f8fafc] text-slate-900 pb-[max(5rem,env(safe-area-inset-bottom))] ${textScaleClass}`}>
        {/* Sticky Header */}
      <header className="bg-white/95 backdrop-blur border-b-2 border-red-600/20 shadow-sm sticky top-0 z-50">
      <div className="w-full max-w-5xl xl:max-w-6xl mx-auto px-3 sm:px-6 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 landscape:py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-red-600 text-white rounded-xl shadow-md shadow-red-200 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-base sm:text-lg font-black tracking-tight text-slate-900 truncate">
                  {t('app_title')}
                </span>
                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 shrink-0">
                  {t('badge_offline')}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 font-semibold truncate hidden sm:block">
                {t('badge_sub')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setTextSize((s) => (s === 'normal' ? 'large' : s === 'large' ? 'xlarge' : 'normal'))
              }
              className="ss-btn-tactile h-8 px-2.5 bg-slate-100 rounded-lg text-slate-700 font-black text-[11px] flex items-center gap-1 border border-slate-200"
              title="Change Text Size"
              aria-label="Toggle text size"
            >
              <Type className="w-3.5 h-3.5 text-slate-600" />
              <span>{textSize === 'xlarge' ? 'A++' : textSize === 'large' ? 'A+' : 'A'}</span>
            </button>

            <div className="ss-lang-group" role="group" aria-label="Language switcher">
              {LANGUAGES.map((lang) => {
                const isActive = i18n.language.startsWith(lang.code);
                return (
                  <button
                    key={lang.code}
                    type="button"
                    data-active={isActive}
                    onClick={() => {
                      stopSpeaking();
                      void i18n.changeLanguage(lang.code);
                    }}
                    className="ss-lang-btn"
                  >
                    {lang.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full max-w-5xl mx-auto px-2.5 sm:px-6 pt-4 sm:pt-6">
        <div className="mb-5">
          <SegmentedNav tabs={navTabs} activeTab={tab} onChange={handleTabChange} />
        </div>

        <div key={tab} className="ss-tab-panel">
          {/* Tab 1: Message Scanner */}
          {tab === 'message' && (
            <div className="space-y-4">
              <div>
                <p className="text-[10px] sm:text-xs font-black text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-red-600" /> {t('one_tap_heading')}
                </p>
                <div className="grid grid-cols-1 min-[390px]:grid-cols-2 sm:grid-cols-4 gap-2">
                  {QUICK_SAMPLES.map((s) => (
                    <button
                      key={s.labelKey}
                      type="button"
                      onClick={() => {
                        setInputText(s.text);
                        void handleMessageScan(s.text);
                      }}
                      className="ss-btn-tactile p-2.5 sm:p-3 text-[11px] sm:text-xs font-bold rounded-xl sm:rounded-2xl bg-white border border-slate-200 text-slate-800 hover:border-red-600 hover:text-red-600 text-left shadow-sm"
                    >
                      {t(s.labelKey)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white border-2 border-slate-200 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xl space-y-4">
                <div className="relative">
                  <textarea
                    rows={4}
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={t('input_placeholder')}
                    className="w-full p-3.5 sm:p-4 pr-10 bg-slate-50 border border-slate-200 rounded-xl sm:rounded-2xl placeholder-slate-400 font-medium focus:outline-none focus:border-red-600 focus:bg-white transition-all resize-none leading-relaxed text-sm sm:text-base"
                  />
                  {inputText && (
                    <button
                      type="button"
                      onClick={() => {
                        stopActiveVoice();
                        setOcrError(null);
                        setInputText('');
                        setResult(null);
                      }}
                      className="ss-btn-tactile absolute top-3 right-3 p-1.5 rounded-lg bg-slate-200 text-slate-600 hover:bg-slate-300"
                      title={t('clear_input')}
                      aria-label={t('clear_input')}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {ocrError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-bold"
                  >
                    {ocrError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleMessageScan()}
                      className="ss-btn-tactile ss-btn-primary w-full sm:flex-1 font-black py-3.5 sm:py-4 rounded-xl sm:rounded-2xl min-h-[48px] text-sm sm:text-base"
                    >
                      {t('check_btn')}
                    </button>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleVoiceInput}
                        className={`ss-btn-tactile flex-1 sm:flex-none flex items-center justify-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-3 rounded-xl sm:rounded-2xl font-bold min-h-[48px] border-2 ${
                          isListening
                            ? 'bg-red-600 text-white border-red-600 animate-pulse'
                            : 'bg-white text-slate-800 border-slate-200'
                        }`}
                        title={t('btn_voice')}
                      >
                        {isListening ? (
                          <MicOff className="w-4 h-4" />
                        ) : (
                          <Mic className="w-4 h-4 text-red-600" />
                        )}
                        <span className="text-xs">
                          {isListening ? t('btn_listening') : t('btn_voice')}
                        </span>
                      </button>

                      <label className="ss-btn-tactile flex-1 sm:flex-none flex items-center justify-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-3 bg-white text-slate-800 font-bold rounded-xl sm:rounded-2xl cursor-pointer min-h-[48px] border-2 border-slate-200 shadow-sm">
                        <Camera className="w-4 h-4 text-red-600" />
                        <span className="text-xs">
                          {ocrLoading ? t('btn_scanning') : t('btn_ocr')}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageUpload}
                          disabled={ocrLoading}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 font-medium text-right">
                    {t(
                      'voice_privacy_notice',
                      'Voice input may send audio to your browser or OS speech service.'
                    )}
                  </p>
                </div>
              </div>

              {result && (
                <>
                  <ResultCard
                    score={result.score}
                    verdict={result.verdict}
                    reasons={result.reasons}
                    matchedCategories={result.matchedCategories}
                    sourceText={inputText}
                    entities={result.entities}
                    onOpenEmergency={() => handleTabChange('emergency')}
                    onShareFamilyCard={
                      isHighRiskResult
                        ? () =>
                            familyCardRef.current?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            })
                        : undefined
                    }
                  />
                  {isHighRiskResult && (
                    <div ref={familyCardRef}>
                      <FamilyShareCard
                        scamText={inputText}
                        category={result.matchedCategories[0] || 'Scam Alert'}
                        reasons={result.reasons}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Tab 2: Target Checker */}
          {tab === 'entity' && (
            <div className="bg-white p-4 sm:p-8 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl space-y-5">
              <div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900">
                  {t('target_title')}
                </h2>
                <p className="text-xs text-slate-500 font-semibold mt-0.5">{t('target_sub')}</p>
              </div>

              <div className="flex p-1 bg-slate-100 rounded-xl sm:rounded-2xl border border-slate-200 gap-1">
                {(['link', 'upi', 'phone'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setEntityType(type);
                      setEntityResult(null);
                    }}
                    className={`ss-btn-tactile flex-1 py-2.5 sm:py-3 rounded-lg sm:rounded-xl font-black uppercase text-xs ${
                      entityType === type
                        ? 'bg-red-600 text-white shadow-md hover:bg-red-700'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {type === 'link'
                      ? t('target_type_link')
                      : type === 'upi'
                      ? t('target_type_upi')
                      : t('target_type_phone')}
                  </button>
                ))}
              </div>

              <div className="space-y-3 sm:space-y-4">
                <input
                  type="text"
                  value={entityInput}
                  onChange={(e) => setEntityInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleEntityScan();
                  }}
                  placeholder={entityPlaceholder}
                  className="w-full p-3.5 sm:p-4 bg-slate-50 border border-slate-200 rounded-xl sm:rounded-2xl text-slate-900 placeholder-slate-400 font-medium focus:border-red-600 focus:bg-white outline-none text-sm sm:text-base transition-colors"
                />

                <button
                  type="button"
                  onClick={handleEntityScan}
                  className="ss-btn-tactile w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3.5 sm:py-4 rounded-xl sm:rounded-2xl min-h-[48px] shadow-md text-sm"
                >
                  {t('target_analyze_btn')} {entityTypeLabel}
                </button>
              </div>

              {entityResult && (
                <div
                  className={`p-4 sm:p-6 rounded-xl sm:rounded-2xl border-2 ${
                    entityResult.isSuspicious
                      ? 'bg-red-50 border-red-500 text-red-950'
                      : 'bg-emerald-50 border-emerald-500 text-emerald-950'
                  }`}
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="font-black text-base sm:text-lg">
                      {entityResult.isSuspicious
                        ? t('target_suspicious')
                        : t('verdict_no_red_flags', 'No known red flags')}
                    </span>
                    <span
                      className={`text-xs font-black px-2.5 py-1 rounded-full ${
                        entityResult.isSuspicious
                          ? 'bg-red-600 text-white'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {t('target_risk_label')}: {entityResult.riskScore}/100
                    </span>
                  </div>

                  {!entityResult.isSuspicious && (
                    <p className="mt-2 text-xs font-bold text-emerald-900">
                      {t(
                        'verdict_verify_sender',
                        'Still verify with the sender through an official channel.'
                      )}
                    </p>
                  )}

                  {entityResult.reminderNotice && (
                    <p className="mt-2 text-xs sm:text-sm font-bold text-red-700">
                      {t(entityResult.reminderNotice)}
                    </p>
                  )}

                  {entityResult.reasons.length > 0 && (
                    <ul className="mt-2.5 space-y-1 list-disc list-inside text-xs font-bold text-slate-700">
                      {entityResult.reasons.map((r: string, idx: number) => (
                        <li key={`${r}-${idx}`}>{t(r)}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Call Guard */}
          {tab === 'callguard' && <CallGuard />}

          {/* Tab 4: Practice Quiz */}
          {tab === 'practice' && <PracticeMode />}

          {/* Tab 5: Emergency Action Hub & Complaint Helper */}
          {tab === 'emergency' && (
            <div className="space-y-5">
              <div className="bg-white p-4 sm:p-8 rounded-2xl sm:rounded-3xl border-2 border-red-600 shadow-xl">
                <div className="flex items-center gap-2.5 text-red-600 mb-2">
                  <AlertOctagon className="w-6 h-6 sm:w-8 sm:h-8 shrink-0" />
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                    {t('emergency_title')}
                  </h2>
                </div>
                <p className="text-xs sm:text-sm font-semibold text-slate-600 mb-4 sm:mb-6">
                  {t('emergency_sub')}
                </p>

                <div className="space-y-3">
                  <a
                    href="tel:1930"
                    className="ss-btn-tactile ss-btn-primary flex items-center justify-center gap-2 p-3.5 sm:p-4 font-black text-center text-sm sm:text-base rounded-xl sm:rounded-2xl min-h-[48px]"
                  >
                    <PhoneCall className="w-5 h-5 shrink-0" />
                    <span>{t('emergency_1930')}</span>
                  </a>

                  <div className="p-3.5 sm:p-4 bg-slate-50 border border-slate-200 rounded-xl sm:rounded-2xl">
                    <p className="font-bold text-xs sm:text-sm text-slate-900">
                      {t('emergency_step1_title')}
                    </p>
                    <p className="text-[11px] sm:text-xs text-slate-500 font-semibold mt-1">
                      {t('emergency_step1_desc')}
                    </p>
                  </div>

                  <a
                    href="https://cybercrime.gov.in"
                    target="_blank"
                    rel="noreferrer"
                    className="ss-btn-tactile flex items-center justify-center gap-2 p-3.5 sm:p-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-center rounded-xl sm:rounded-2xl min-h-[48px] shadow-sm text-xs sm:text-sm"
                  >
                    <span>{t('emergency_portal')}</span>
                    <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                  </a>
                </div>
              </div>

              <ComplaintHelper />
            </div>
          )}

          {/* Tab 6: On-Device Storage History */}
          {tab === 'history' && (
            <div className="bg-white p-4 sm:p-8 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 flex-wrap gap-2">
                <div>
                  <h3 className="font-black text-base sm:text-lg text-slate-900">
                    {t('history_title')}
                  </h3>
                  <p className="text-[10px] sm:text-xs text-slate-500 font-semibold">
                    {t('history_sub')}
                  </p>
                </div>
                {historyItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void clearHistory()}
                    className="ss-btn-tactile flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-black"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('clear_history')}</span>
                  </button>
                )}
              </div>

              {historyItems.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {HISTORY_FILTERS.map((filter) => (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => setHistoryFilter(filter)}
                      className={`ss-btn-tactile px-3 py-1.5 rounded-xl text-xs font-black border transition-colors ${
                        historyFilter === filter
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {filter === 'all'
                        ? `All (${historyItems.length})`
                        : getVerdictLabel(filter)}
                    </button>
                  ))}
                </div>
              )}

              {filteredHistory.length === 0 ? (
                <div className="p-8 text-center text-slate-400 font-bold border-2 border-dashed border-slate-200 rounded-2xl text-xs sm:text-sm">
                  {t('history_empty')}
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredHistory.map((item) => (
                    <div
                      key={item.id ?? `${item.timestamp}-${item.text}`}
                      className="p-3 sm:p-4 bg-slate-50 border border-slate-200 rounded-xl sm:rounded-2xl flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                          {item.text}
                        </p>
                        <span className="text-[10px] text-slate-500 font-semibold">
                          {new Date(item.timestamp).toLocaleString()} • {item.score}/100
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setInputText(item.text);
                            handleTabChange('message');
                            void handleMessageScan(item.text);
                          }}
                          className="ss-btn-tactile p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-red-600"
                          title="Re-scan message"
                          aria-label="Re-scan message"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>

                        <span
                          className={`text-[9px] sm:text-[10px] font-black uppercase px-2.5 sm:px-3 py-1 rounded-full ${getVerdictBadgeStyle(
                            item.normalizedVerdict
                          )}`}
                        >
                          {getVerdictLabel(item.normalizedVerdict)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <footer className="w-full max-w-5xl mx-auto px-4 mt-8 text-center text-slate-400 text-[10px] sm:text-xs font-semibold leading-relaxed">
        {t('footer_disclaimer')}
      </footer>
    </div>
  );
}