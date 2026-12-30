import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => (existsSync(path) ? readFileSync(path, "utf8") : "");

const indexHtml = read("index.html");
const contactModal = read("src/components/ContactModal.tsx");
const contactModalContext = read("src/contexts/ContactModalContext.tsx");
const routeTracker = read("src/components/AnalyticsRouteTracker.tsx");
const app = read("src/App.tsx");
const googleTag = read("src/lib/googleTag.ts");
const conversionDispatch = read("src/lib/conversionDispatch.js");
const leadSubmission = read("src/lib/leadSubmission.ts");
const nativeEnquiry = read("src/lib/nativeEnquiry.js");
const main = read("src/main.tsx");
const tracking = read("src/lib/tracking.ts");
const trackingConfig = read("src/lib/trackingConfig.ts");
const attribution = read("src/lib/attribution.ts");
const portfolioPage = read("src/pages/PortfolioPage.tsx");
const teamBuilding = read("src/pages/TeamBuildingHubPage.tsx");
const thankYou = read("src/pages/ThankYouPage.tsx");

test("site bootstraps the environment-driven Google tag and correct Ads destination", () => {
  assert.match(main, /bootstrapGoogleTags\(\)/);
  assert.match(trackingConfig, /VITE_GA4_MEASUREMENT_ID/);
  assert.match(trackingConfig, /G-DW7WKD7NFX/);
  assert.doesNotMatch(trackingConfig, /G-R4S0RLKQ67/);
  assert.match(trackingConfig, /AW-704277198\/24mXCJ2Q_s8cEM7V6c8C/);
  assert.doesNotMatch(trackingConfig, /AW-18084927892/);
  assert.match(googleTag, /googletagmanager\.com\/gtag\/js\?id=/);
  assert.match(googleTag, /getGoogleAdsConversionId/);
  assert.match(googleTag, /const googleTagBootstrapId = googleAdsConversionId \|\| ga4MeasurementId/);
  assert.match(googleTag, /encodeURIComponent\(googleTagBootstrapId\)/);
  assert.match(googleTag, /send_page_view: false/);
  assert.match(googleTag, /gtag\("config", googleAdsConversionId\)/);
  assert.doesNotMatch(indexHtml, /G-R4S0RLKQ67/);
});

test("SPA navigation and lead-form funnel events are sent to Elluminate GA4 without PII", () => {
  assert.match(app, /<AnalyticsRouteTracker \/>/);
  assert.match(routeTracker, /trackAnalyticsEvent\("page_view"/);
  assert.match(routeTracker, /trackAnalyticsEvent\("scroll_depth"/);
  assert.match(contactModalContext, /trackAnalyticsEvent\("service_cta_click"/);

  for (const eventName of [
    "lead_form_open",
    "lead_form_start",
    "lead_form_validation_error",
    "lead_form_submit_attempt",
    "lead_form_submit_error",
    "contact_channel_click",
  ]) {
    assert.match(contactModal, new RegExp(eventName));
  }

  assert.match(tracking, /send_to: ga4MeasurementId/);
  assert.match(contactModal, /form_session_id/);
  assert.match(leadSubmission, /const tracking = \{[\s\S]*form_session_id: input\.formSessionId/);
  assert.doesNotMatch(routeTracker, /\b(?:email|phone|customer_name)\s*:/);
});

test("physical team-building enquiries keep their campaign-specific service key", () => {
  assert.match(contactModal, /"Physical Team Building": "corporate_physical_team_building"/);
  assert.match(contactModal, /service: activeService/);
  assert.doesNotMatch(contactModal, /service: formData\.eventCategory[\s\S]*company_experiences/);
});

test("lead conversion helper sends GA4 and Ads once with one transaction ID", () => {
  assert.match(tracking, /export async function trackLeadConversion/);
  assert.match(tracking, /gtag\("event", "generate_lead"/);
  assert.match(tracking, /dispatchGoogleAdsConversion/);
  assert.match(conversionDispatch, /gtag\("event", "conversion"/);
  assert.match(conversionDispatch, /send_to: sendTo/);
  assert.match(conversionDispatch, /transaction_id: leadId/);
  assert.match(conversionDispatch, /event_callback/);
  assert.match(conversionDispatch, /event_timeout/);
  assert.equal((tracking.match(/gtag\("event", "generate_lead"/g) ?? []).length, 1);
  assert.equal((conversionDispatch.match(/gtag\("event", "conversion"/g) ?? []).length, 1);
  assert.doesNotMatch(tracking, /DEFAULT_VALUE|value:\s*150/);
});

test("lead completion records Ads callback status and whether click attribution exists", () => {
  assert.match(tracking, /elluminate_ads_conversion_dispatch/);
  assert.match(tracking, /ads_conversion_dispatch/);
  assert.match(tracking, /dispatch_status/);
  assert.match(tracking, /has_google_click_id/);
  assert.match(tracking, /send_to: ga4MeasurementId/);
});

test("all enquiry entry points use the shared Plan My Event post-mail-receipt flow", () => {
  assert.match(contactModal, /submitLead\(\{/);
  assert.match(contactModal, /formName: "plan_my_event"/);
  assert.match(teamBuilding, /useContactModal/);
  assert.match(teamBuilding, /openContactModal\(\{/);
  assert.doesNotMatch(teamBuilding, /submitLead\(\{/);
  assert.doesNotMatch(teamBuilding, /formName: "team_building_quote_brief"/);
  assert.match(leadSubmission, /await submitNativeEnquiry\(payload, submissionKey\)/);
  assert.match(leadSubmission, /claimAcceptedConversion\(receipt.reference\)/);
  assert.doesNotMatch(leadSubmission, /supabase\.from|functions\.invoke|contact_submissions/);
  assert.match(nativeEnquiry, /result\.accepted!==true/);
  assert.match(nativeEnquiry, /result\.reference!==submissionKey/);
  assert.match(nativeEnquiry, /response\.status!==200/);
});

test("conversion retains attribution; the mail request excludes campaign identifiers", () => {
  for (const key of [
    "gclid",
    "gbraid",
    "wbraid",
    "gad_source",
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "referrer",
    "landing_page",
  ]) {
    assert.match(attribution, new RegExp(key));
    assert.doesNotMatch(nativeEnquiry, new RegExp(`\\b${key}\\s*:`));
    assert.match(tracking, new RegExp(key));
  }
});

test("portfolio CTA uses the shared contact modal conversion path", () => {
  assert.match(portfolioPage, /useContactModal/);
  assert.match(portfolioPage, /onOpenContact=\{openContactModal\}/);
  assert.doesNotMatch(portfolioPage, /components\/portfolio\/ContactModal/);
});

test("thank-you page stays diagnostic-only", () => {
  assert.match(thankYou, /thank_you_view/);
  assert.doesNotMatch(thankYou, /generate_lead|trackLeadConversion|"conversion"/);
});
