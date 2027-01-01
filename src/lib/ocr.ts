import { createWorker } from 'tesseract.js';

export async function recognizeImageOffline(
  image: File | Blob | string,
  lang: 'eng' | 'hin' | 'tel' = 'eng'
) {
  const baseUrl = window.location.origin;

  const worker = await createWorker(lang, 1, {
    workerPath: `${baseUrl}/tesseract/worker.min.js`,
    corePath: `${baseUrl}/tesseract`,
    langPath: `${baseUrl}/tesseract/lang-data`,
    gzip: true,
    // Keep traineddata inside Cache Storage / IndexedDB cleanly without remote fallback
    cacheMethod: 'readOnly',
  });

  try {
    const { data } = await worker.recognize(image);
    return data.text;
  } finally {
    await worker.terminate();
  }
}