import React from 'react';

interface EvidenceHighlighterProps {
  text: string;
  urls?: string[];
  upis?: string[];
  phones?: string[];
}

const HIGH_RISK_TERMS = [
  'digital arrest',
  'upi pin',
  'collect request',
  'anydesk',
  'teamviewer',
  'quicksupport',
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

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const EvidenceHighlighter: React.FC<EvidenceHighlighterProps> = ({
  text,
  urls = [],
  upis = [],
  phones = [],
}) => {
  if (!text.trim()) return null;

  const entityTokens = [...urls, ...upis, ...phones]
    .filter(Boolean)
    .map((t) => escapeRegex(t.trim()));

  const combinedPattern = [...HIGH_RISK_TERMS, ...entityTokens].join('|');
  if (!combinedPattern) {
    return <p className="text-sm text-slate-700 whitespace-pre-wrap">{text}</p>;
  }

  const regex = new RegExp(`(${combinedPattern})`, 'gi');
  const parts = text.split(regex);

  return (
    <div className="p-4 rounded-2xl bg-slate-900 text-slate-100 text-sm leading-relaxed font-medium whitespace-pre-wrap border border-slate-800">
      {parts.map((part, i) => {
        if (!part) return null;
        const isMatch = regex.test(part);
        regex.lastIndex = 0;

        if (!isMatch) {
          return <React.Fragment key={i}>{part}</React.Fragment>;
        }

        const isCritical = /(\.apk|digital arrest|upi pin|anydesk|teamviewer|\*401\*|##002#)/i.test(
          part
        );

        return (
          <mark
            key={i}
            className={`px-1.5 py-0.5 rounded-md font-bold ${
              isCritical
                ? 'bg-red-600 text-white'
                : 'bg-amber-400/90 text-slate-950'
            }`}
          >
            {part}
          </mark>
        );
      })}
    </div>
  );
};