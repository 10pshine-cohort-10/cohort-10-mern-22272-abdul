import regularFontUrl from '../assets/fonts/NotoSansSC-Regular.ttf';
import boldFontUrl from '../assets/fonts/NotoSansSC-Bold.ttf';
import italicFontUrl from '../assets/fonts/NotoSansSC-Italic.ttf';
import boldItalicFontUrl from '../assets/fonts/NotoSansSC-BoldItalic.ttf';

export const PDF_FONT_FAMILY = 'NotoSansSC';

const FONT_FILES = [
  { fileName: 'NotoSansSC-Regular.ttf', style: 'normal', url: regularFontUrl },
  { fileName: 'NotoSansSC-Bold.ttf', style: 'bold', url: boldFontUrl },
  { fileName: 'NotoSansSC-Italic.ttf', style: 'italic', url: italicFontUrl },
  { fileName: 'NotoSansSC-BoldItalic.ttf', style: 'bolditalic', url: boldItalicFontUrl },
];

let fontsPromise;

const bytesToBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
};

const fetchFontBase64 = async (url) => {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load PDF font: ${url}`);
  }
  return bytesToBase64(await response.arrayBuffer());
};

export const loadPdfFonts = () => {
  if (!fontsPromise) {
    fontsPromise = Promise.all(
      FONT_FILES.map(async ({ fileName, style, url }) => ({
        fileName,
        style,
        base64: await fetchFontBase64(url),
      }))
    ).catch((error) => {
      fontsPromise = undefined;
      throw error;
    });
  }
  return fontsPromise;
};

export const applyPdfFonts = (doc, fonts) => {
  fonts.forEach(({ fileName, style, base64 }) => {
    doc.addFileToVFS(fileName, base64);
    doc.addFont(fileName, PDF_FONT_FAMILY, style);
  });
  doc.setFont(PDF_FONT_FAMILY, 'normal');
};
