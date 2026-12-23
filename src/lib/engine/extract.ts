import type { TextItem } from "unpdf/pdfjs";

export class ExtractError extends Error {}

const MAX_CHARS = 60_000;

export async function extractText(data: Uint8Array, filename: string): Promise<{ text: string; mime: string }> {
  // Trust the file's own bytes over its extension.
  const head = String.fromCharCode(...data.slice(0, 5));
  let text = "", mime = "text/plain";
  try {
    if (head.startsWith("%PDF-")) {
      mime = "application/pdf";
      text = await fromPdf(data);
    } else if (head.startsWith("PK")) {
      mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      const { default: mammoth } = await import("mammoth");
      const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(data) });
      text = htmlToText(value);
    } else if (/\.(txt|md|text)$/i.test(filename)) {
      text = new TextDecoder("utf-8").decode(data);
    } else throw new ExtractError("Unsupported file. Upload a PDF, DOCX or TXT resume.");
  } catch (error) {
    if (error instanceof ExtractError) throw error;
    throw new ExtractError("This file could not be read. It may be damaged or password-protected.");
  }
  text = text.replace(/\u0000/g, "").slice(0, MAX_CHARS).trim();
  if (text.length < 40) {
    throw new ExtractError(mime === "application/pdf"
      ? "No text found in this PDF. It looks like a scan, so paste the resume text instead."
      : "This file has too little text to analyse.");
  }
  return { text, mime };
}

async function fromPdf(data: Uint8Array): Promise<string> {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(data));
  let out = "";
  for (let p = 1; p <= Math.min(pdf.numPages, 12); p++) {
    const { items } = await (await pdf.getPage(p)).getTextContent();
    let y: number | null = null, right = 0;
    for (const item of items as TextItem[]) {
      if (typeof item.str !== "string") continue;
      const [x, top] = [item.transform[4], item.transform[5]];
      if (y !== null && Math.abs(top - y) > 2.5) out += "\n";
      else if (y !== null && item.str && x - right > 12) out += "   ";
      else if (y !== null && item.str && x - right > 1 && !/\s$/.test(out) && !item.str.startsWith(" ")) out += " ";
      out += item.str;
      if (item.str) [y, right] = [top, x + item.width];
    }
    out += "\n";
  }
  return out;
}

function htmlToText(html: string): string {
  return html
    .replace(/<li[^>]*>/g, "\n• ").replace(/<br\s*\/?>|<\/(?:p|h\d|li|tr|div)>/g, "\n").replace(/<\/t[dh]>/g, "   ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}
