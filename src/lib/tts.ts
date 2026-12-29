export interface SpeakResult {
  supported: boolean;
  needsVoiceHint: boolean;
}

const LANG_TAG_MAP: Record<string, string> = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
};

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function findMatchingVoice(voices: SpeechSynthesisVoice[], lang: string, targetLang: string) {
  const baseLang = lang.split('-')[0].toLowerCase();
  const targetLower = targetLang.toLowerCase();

  return (
    voices.find((v) => v.lang.replace('_', '-').toLowerCase() === targetLower) ||
    voices.find((v) => v.lang.replace('_', '-').toLowerCase().startsWith(targetLower)) ||
    voices.find((v) => v.lang.replace('_', '-').toLowerCase().startsWith(baseLang)) ||
    voices.find((v) => {
      const name = v.name.toLowerCase();
      if (baseLang === 'hi') return name.includes('hindi') || name.includes('lekha') || name.includes('google हिन्दी');
      if (baseLang === 'te') return name.includes('telugu') || name.includes('google తెలుగు');
      return name.includes('india') || name.includes('english');
    })
  );
}

export function speakText(text: string, lang: string = 'en'): SpeakResult {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { supported: false, needsVoiceHint: false };
  }

  const synth = window.speechSynthesis;
  synth.cancel();

  const baseLang = lang.split('-')[0].toLowerCase();
  const targetLang = LANG_TAG_MAP[baseLang] || 'en-IN';

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = targetLang;
  utterance.rate = 0.95;
  utterance.pitch = 1.0;

  const voices = synth.getVoices();
  const matchedVoice = findMatchingVoice(voices, baseLang, targetLang);

  let needsVoiceHint = false;
  if (matchedVoice) {
    utterance.voice = matchedVoice;
  } else if (baseLang !== 'en') {
    needsVoiceHint = true;
  }

  synth.speak(utterance);
  return { supported: true, needsVoiceHint };
}