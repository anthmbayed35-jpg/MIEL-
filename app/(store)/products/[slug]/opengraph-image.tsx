import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { getCatalog } from "@/lib/catalog";
import { packshot } from "@/config/products";
import { primaryPngDataUrl } from "@/lib/og-primary";

export const alt = "MIEL+ product";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export const dynamic = "force-dynamic";

// Per-product Open Graph image: M+ logo, product name and flavour glow on #23201C.
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = (await getCatalog()).products.find((x) => x.slug === slug);
  // The share image follows the primary photo: the ready-made file while the primary is the carton front from the config, a generated one otherwise
  // (the admin set another photo as primary, or uploaded its own).
  const primary = p ? packshot(p) : undefined;
  const defaultPrimary = !primary || /-carton-front$/.test(primary.src);
  if (p?.ogImage?.startsWith("/images/og/") && defaultPrimary) {
    // Ready-made 1200x630 share image (see scripts/make-images.mjs)
    const file = await readFile(path.join(process.cwd(), "public", p.ogImage));
    return new Response(new Uint8Array(file), { headers: { "Content-Type": "image/png" } });
  }
  const shot = primary && !defaultPrimary ? await primaryPngDataUrl(primary.src) : null;
  const logo = await readFile(path.join(process.cwd(), "public/brand/miel-m-plus.png"));
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#23201C",
          color: "#F2EFE8",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            right: -120,
            top: -120,
            width: 720,
            height: 720,
            borderRadius: 360,
            background: `radial-gradient(circle, ${p?.glow ?? "rgba(218,252,105,0.3)"} 0%, rgba(35,32,28,0) 70%)`,
          }}
        />
        {shot && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shot} alt="" height={520} style={{ position: "absolute", right: 70, top: 55, height: 520 }} />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoSrc} alt="" width={196} height={125} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 28, letterSpacing: 4, color: "#DAFC69", textTransform: "uppercase" }}>
            {p?.pageCopy?.tagline ?? p?.descriptor ?? "Performance Honey"}
          </div>
          <div style={{ fontSize: 140, fontWeight: 900, lineHeight: 1.05, textTransform: "uppercase" }}>
            {p?.name ?? "MIEL+"}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
