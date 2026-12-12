import fs from "node:fs";
import path from "node:path";

let cachedLogoDataUri: string | null | undefined;

export function getPdfLogoDataUri(): string | null {
  if (cachedLogoDataUri !== undefined) return cachedLogoDataUri;
  try {
    const logoPath = path.join(process.cwd(), "public", "webscope-logo.jpeg");
    const buf = fs.readFileSync(logoPath);
    cachedLogoDataUri = `data:image/jpeg;base64,${buf.toString("base64")}`;
  } catch {
    cachedLogoDataUri = null;
  }
  return cachedLogoDataUri;
}

export function renderPdfLogoImgHtml(): string {
  const uri = getPdfLogoDataUri();
  if (!uri) return "";
  return `<img class="header-logo" src="${uri}" alt="WebScope Analyzer" />`;
}
