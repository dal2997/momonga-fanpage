export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({
    id: "/s/invest",
    name: "내 투자 · 모몽가",
    short_name: "내 투자",
    lang: "ko",
    start_url: "/s/invest",
    scope: "/s/invest",
    display: "standalone",
    background_color: "#f7f8fa",
    theme_color: "#3182f6",
    prefer_related_applications: false,
    icons: [
      { src: "/s/invest/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
      { src: "/s/invest/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
    ],
  }, { headers: {
    "Content-Type": "application/manifest+json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
  } });
}
