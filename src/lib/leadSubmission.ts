import { getAttribution, type Attribution } from "@/lib/attribution";
import { trackLeadConversion } from "@/lib/tracking";
import { buildNativeEnquiry, submitNativeEnquiry, getAttemptKey, claimAcceptedConversion, nativeEnquiriesEnabled } from "@/lib/nativeEnquiry.js";

// The form no longer inserts into Lovable Cloud or invokes its mail queue.
export interface LeadSubmissionFields {
  name: string; email: string; phone: string | null; event_category: string | null;
  organisation: string | null; organisation_type: string | null; expected_attendees: string | null;
  additional_customisation: string | null; game_customisation: string | null;
  add_on_services: string[] | null; additional_details: string | null; expected_date: string | null;
}
export interface SubmitLeadInput {
  fields: LeadSubmissionFields;
  formName: "plan_my_event" | "team_building_quote_brief";
  service: string; submissionPage?: string | null;
  attribution?: Attribution; formSessionId?: string;
  privacyConsent: boolean; website: string;
}
export interface SubmitLeadResult { submissionId: string; duplicate: boolean }
export async function submitLead(input: SubmitLeadInput): Promise<SubmitLeadResult> {
  if (!nativeEnquiriesEnabled) throw new Error("Automatic delivery is unavailable. Please use the email option below.");
  const page = (input.submissionPage || '/').split(/[?#]/,1)[0];
  const payload = buildNativeEnquiry(input.fields, input.privacyConsent, input.website, page);
  const submissionKey = await getAttemptKey(payload);
  const receipt = await submitNativeEnquiry(payload, submissionKey);
  // Only the matching Google Workspace accepted receipt (including first-seen accepted replay) can count.
  if (claimAcceptedConversion(receipt.reference)) {
    try {
      const tracking = {
        lead_id: receipt.reference, form_session_id: input.formSessionId,
        form_name: input.formName, brand: "elluminate", service: input.service,
        event_category: input.fields.event_category, page_path: page,
        attribution: input.attribution ?? getAttribution(),
      };
      await trackLeadConversion(tracking);
    } catch { /* The accepted message must not be lost due to optional analytics. */ }
  }
  return { submissionId: receipt.reference, duplicate: receipt.duplicate };
}
