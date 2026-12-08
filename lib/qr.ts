import QRCode from "qrcode";

/**
 * A QR code as a vector SVG: black on white, error correction level M, a 4-module quiet zone (the standard). No size is set in the SVG itself, so the
 * page decides it (the printed documents use 29 mm). The generator already sets shape-rendering="crispEdges", which keeps the squares sharp in print and PDF.
 */
export async function qrSvg(text: string): Promise<string> {
  const svg = await QRCode.toString(text, { type: "svg", errorCorrectionLevel: "M", margin: 4, color: { dark: "#000000", light: "#ffffff" } });
  return svg.replace("<svg ", '<svg role="img" aria-label="QR code" ');
}
