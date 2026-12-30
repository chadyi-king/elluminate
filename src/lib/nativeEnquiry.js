// Blank until the approved Google Workspace mail-enabled Apps Script deployment and real inbox receipt have been verified.
export const GOOGLE_WORKSPACE_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwgq1blmQH8VUR_-U5066B93G7S4i5rROGldmKlRbHGgucurnjSOHRHch-Dm0G1dpRLbA/exec';
export const nativeEnquiriesEnabled = Boolean(GOOGLE_WORKSPACE_ENDPOINT);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const isTeamActivity = category => ['Physical Team Building','Virtual Team Building'].includes(category);
const trimmed = value => typeof value === 'string' ? value.trim() : '';
export function buildNativeEnquiry(fields, privacyConsent, website, pageSource) {
  const category = trimmed(fields.event_category);
  return {
    brand: 'elluminate',
    name: trimmed(fields.name), email: trimmed(fields.email), phone: trimmed(fields.phone),
    company: trimmed(fields.organisation), eventType: category,
    eventDate: trimmed(fields.expected_date), guestCount: trimmed(fields.expected_attendees), budgetRange: '',
    privacyConsent, website, pageSource: (pageSource || '/').split(/[?#]/,1)[0],
    message: [
      fields.organisation_type && `Organisation type: ${fields.organisation_type}`,
      fields.additional_customisation && `Custom planning: ${fields.additional_customisation}`,
      isTeamActivity(category) && fields.game_customisation && `Team activity format: ${fields.game_customisation}`,
      fields.add_on_services?.length && `Support requested: ${fields.add_on_services.join(', ')}`,
      fields.additional_details && `Additional details: ${fields.additional_details}`,
    ].filter(Boolean).join('\n\n'),
  };
}
const attempts = new Map();
const accepted = new Set();
function browserStorage() { try { return globalThis.sessionStorage; } catch { return undefined; } }
export async function getAttemptKey(payload, storage = browserStorage()) {
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload))))].map(x=>x.toString(16).padStart(2,'0')).join('');
  const storageKey = 'el-native-enquiry-v1:' + digest;
  const now=Date.now();
  let record=attempts.get(digest);
  if(!record) { try { record=JSON.parse(storage?.getItem(storageKey) ?? 'null'); } catch { /* memory fallback */ } }
  if(!record || typeof record.key!=='string' || !uuid.test(record.key) || !Number.isFinite(record.createdAt) || record.createdAt > now || now-record.createdAt>=86400000) {
    record={key:crypto.randomUUID(),createdAt:now};
    try { storage?.setItem(storageKey,JSON.stringify(record)); } catch { /* memory fallback */ }
  }
  attempts.set(digest,record);
  return record.key;
}
export function claimAcceptedConversion(reference, storage=browserStorage(), browser=globalThis.navigator) {
  if(!uuid.test(reference)||browser?.doNotTrack==='1'||browser?.globalPrivacyControl===true)return false;
  const marker='el-native-conversion-v1:'+reference;
  if(accepted.has(reference))return false;
  try{if(storage?.getItem(marker))return false; storage?.setItem(marker,'1');}catch{/* same page de-duplication still applies */}
  accepted.add(reference);return true;
}
export async function submitNativeEnquiry(payload, submissionKey, fetcher=globalThis.fetch, endpoint=GOOGLE_WORKSPACE_ENDPOINT) {
  const fields = new Set(['brand','name','email','phone','company','eventType','eventDate','guestCount','budgetRange','privacyConsent','website','pageSource','message']);
  if(payload.brand!=='elluminate' || Object.keys(payload).some(field=>!fields.has(field)) || payload.privacyConsent!==true || payload.website!=='' || !uuid.test(submissionKey))throw new Error('Please review your details and consent before sending.');
  if(payload.message.length>4000)throw new Error('Please use the email option for this longer brief.');
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint))throw new Error('Automatic delivery is unavailable. Please use the email option below.');
  let response;
  try{response=await fetcher(endpoint,{method:'POST',credentials:'omit',redirect:'follow',referrerPolicy:'no-referrer',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({...payload,submissionKey}),signal:AbortSignal.timeout(20000)});}catch{throw new Error('We could not confirm receipt. Your details are still here; retry the same enquiry or contact us directly.');}
  if(response.type==='opaque' || response.type==='opaqueredirect' || response.type==='error')throw new Error('We could not confirm receipt. Your details are still here.');
  if(response.url && !/^https:\/\/(?:script\.google\.com|script\.googleusercontent\.com)\//.test(response.url))throw new Error('We could not confirm receipt. Your details are still here.');
  if(response.status===429)throw new Error('There have been several attempts. Please contact us directly or try again later.');
  if(response.status===409)throw new Error('This retry differs from the original enquiry. Please contact us directly.');
  const result=await response.json().catch(()=>null);
  if(response.status!==200||result?.ok!==true||result.accepted!==true||result.reference!==submissionKey||typeof result.duplicate!=='boolean'||/queued|pending|unconfirmed|failed/i.test(String(result.status ?? '')))throw new Error('We could not confirm receipt. Your details are still here.');
  return {reference:result.reference,duplicate:result.duplicate};
}
