import * as FileSystem from 'expo-file-system';

export async function readFileAsBase64(uri: string): Promise<string> {
  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return base64;
}

export async function extractTextFromPdfBase64(base64: string): Promise<string> {
  // Send to our Edge Function which handles PDF text extraction server-side
  // Returns raw text extracted from PDF
  return base64; // Pass-through; Edge Function does the extraction
}
