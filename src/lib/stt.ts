export interface SpeechRecognitionResultState {
  isSupported: boolean;
  isLocalSpeech: boolean;
  startListening: (onResult: (text: string) => void, onError: (err: string) => void) => void;
  stopListening: () => void;
}

export function createSpeechRecognizer(lang: string = 'en-IN'): SpeechRecognitionResultState {
  const SpeechRecognition =
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

  if (!SpeechRecognition) {
    return {
      isSupported: false,
      isLocalSpeech: false,
      startListening: () => {},
      stopListening: () => {},
    };
  }

  const recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = lang.startsWith('te')
    ? 'te-IN'
    : lang.startsWith('hi')
    ? 'hi-IN'
    : 'en-IN';

  let isLocalSpeech = false;
  if ('processLocally' in recognition) {
    try {
      recognition.processLocally = true;
      isLocalSpeech = true;
    } catch {
      isLocalSpeech = false;
    }
  }

  return {
    isSupported: true,
    isLocalSpeech,
    startListening: (onResult: (text: string) => void, onError: (err: string) => void) => {
      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        onResult(transcript);
      };
      recognition.onerror = (event: any) => {
        onError(event.error);
      };
      recognition.start();
    },
    stopListening: () => {
      recognition.stop();
    },
  };
}