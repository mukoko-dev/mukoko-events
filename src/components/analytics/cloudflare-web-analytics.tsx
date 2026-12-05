import Script from "next/script";

/**
 * Cloudflare Web Analytics beacon for events.mukoko.com.
 *
 * The site is registered in the Nyuchi Web Services Cloudflare account, but
 * Vercel serves this app, so Cloudflare cannot inject the beacon itself: it has
 * to be in the page. The token is public by design (it ships in every page's
 * HTML); override it per environment with NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN,
 * or set that to "off" to disable the beacon (e.g. on previews).
 *
 * Cookieless and privacy-first: no personal data, no consent banner needed.
 */
const DEFAULT_TOKEN = "bf72fadaf5ea4481ad28007cbca621e7";

export function cloudflareAnalyticsToken(
  env: string | undefined = process.env.NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN,
): string | null {
  const value = (env ?? DEFAULT_TOKEN).trim();
  if (!value || value === "off") return null;
  return /^[a-f0-9]{32}$/i.test(value) ? value : null;
}

export function CloudflareWebAnalytics() {
  const token = cloudflareAnalyticsToken();
  if (!token) return null;
  return (
    <Script
      id="cf-web-analytics"
      strategy="afterInteractive"
      src="https://static.cloudflareinsights.com/beacon.min.js"
      data-cf-beacon={JSON.stringify({ token, spa: true })}
    />
  );
}
