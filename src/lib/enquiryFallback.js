export function makeEnquiryFallback(fields, date) {
  const rows = [
    ['Name', fields.name], ['Email', fields.email], ['Phone', fields.phone],
    ['Event category', fields.eventCategory], ['Organisation', fields.organisation],
    ['Organisation type', fields.organisationType], ['Estimated pax', fields.expectedAttendees],
    ['Expected date', date], ['Customisation', fields.additionalCustomisation],
    ['Game customisation', fields.gameCustomisation], ['Add-ons', fields.addOnServices?.join(', ')],
    ['Additional details', fields.additionalDetails],
  ];
  const brief = rows.filter(([, value]) => value?.trim()).map(([name,value]) => `${name}: ${value}`).join('\n');
  const emailBase = `mailto:info@elluminate.sg?subject=${encodeURIComponent('Elluminate event enquiry')}`;
  const withBody = `${emailBase}&body=${encodeURIComponent(brief)}`;
  const includedInEmail = withBody.length <= 1800;
  return { brief, emailHref: includedInEmail ? withBody : emailBase, includedInEmail, whatsappHref:'https://api.whatsapp.com/send?phone=6588352482' };
}
