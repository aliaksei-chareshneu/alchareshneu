// Campaign routing only; never grants authorization or opens payment.
export function requiresDruzinaScope(body) {
  return body?.registrationScope==='druzina' ||
    String(body?.utmCampaign||'').trim()==='ct_dobre_rano_20261201';
}
export function isDruzinaEvent(event) {
  return event?.community==='Družina Moravy' &&
    event?.data_controller==='Družina Moravy, z. s.';
}
