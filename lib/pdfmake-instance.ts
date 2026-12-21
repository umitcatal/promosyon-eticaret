import type {
  BufferOptions,
  TCreatedPdf,
  TDocumentDefinitions,
  TFontDictionary,
} from "pdfmake/interfaces";

export type PdfmakeInstance = {
  setFonts(fonts: TFontDictionary): void;
  createPdf(
    documentDefinitions: TDocumentDefinitions,
    options?: BufferOptions
  ): TCreatedPdf;
  setLocalAccessPolicy(callback: ((path: string) => boolean) | undefined): void;
  setUrlAccessPolicy(callback: ((url: string) => boolean) | undefined): void;
};

// pdfmake 0.3.x çalışma zamanında singleton bir instance export eder;
// @types/pdfmake ise eski modül seviyesi fonksiyon API'sini tanımladığı için
// namespace/default farkını köprüleyen yardımcı.
export function pdfmakeInstanceFrom(moduleValue: unknown): PdfmakeInstance {
  const instance =
    (moduleValue as { default?: unknown }).default ?? moduleValue;
  return instance as PdfmakeInstance;
}
