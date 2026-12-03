'use strict';
// Private intake preview only. Call with authenticated first-party provider envelope;
// never trust source, identity, controller, permissions or consent from the message itself.
const {createHash}=require('node:crypto');
const VERSION='IMP-VOICE-20261109/connect-v3';
const TAB={dm:'Druzina_Enrollment_Pipeline',osvc:'Leads'};
const sizes=[8,8,7,6,6], max=[2,2,2,2,1], exclusive=[7,7,6,5,-1];
const keys=['answers','employmentAssessment','language','marketingOptIn','purpose','recipient','version'].sort();
function preview(envelope,existingSourceKeys=new Set()){
  const hold=(reason)=>({status:'HOLD',reason,write:false});
  if(!envelope||envelope.verifiedInbound!==true||envelope.directParticipantMessage!==true||envelope.forwarded!==false)return hold('UNVERIFIED_INBOUND');
  if(envelope.privacyNoticeVerified!==true||envelope.processingAuthorityVerified!==true||envelope.ageOrGuardianGateVerified!==true)return hold('AUTHORITY_NOT_VERIFIED');
  if(envelope.stop===true||envelope.optOut===true)return hold('STOP_OR_OPTOUT');
  const {channel,accountKey,conversationKey,messageKey,existingContactId,controller,body,receivedAt}=envelope;
  if(!['telegram','whatsapp','instagram','messenger'].includes(channel)||!Object.hasOwn(TAB,controller))return hold('UNRECOGNISED_CHANNEL_OR_CONTROLLER');
  if(![accountKey,conversationKey,messageKey,existingContactId].every(v=>typeof v==='string'&&/^[a-zA-Z0-9._:-]{1,160}$/.test(v))||envelope.contactController!==controller)return hold('NO_SAME_CONTROLLER_CONTACT_MATCH');
  if(typeof receivedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(receivedAt)||!Number.isFinite(Date.parse(receivedAt)))return hold('INVALID_RECEIPT_TIME');
  if(typeof body!=='string'||body.length>8000||!body.startsWith('IMPERION Connect\n'))return hold('NOT_CONNECT_RESPONSE');
  let p;try{p=JSON.parse(body.trimEnd().split('\n').at(-1))}catch{return hold('INVALID_PAYLOAD')}
  if(!p||Array.isArray(p)||Object.keys(p).sort().join('|')!==keys.join('|')||p.version!==VERSION||p.purpose!=='opportunity_discussion'||p.recipient!==controller||p.marketingOptIn!==false||p.employmentAssessment!==false||!['en','cs','ru','uk'].includes(p.language))return hold('PAYLOAD_SCOPE_MISMATCH');
  if(!Array.isArray(p.answers)||p.answers.length!==5||!p.answers.some(a=>Array.isArray(a)&&a.length)||!p.answers.every((a,q)=>Array.isArray(a)&&a.length<=max[q]&&new Set(a).size===a.length&&a.every(i=>Number.isInteger(i)&&i>=0&&i<sizes[q])&&(!a.includes(exclusive[q])||a.length===1)))return hold('INVALID_ANSWERS');
  if(controller==='osvc'&&p.answers[3].includes(2))return hold('NONPROFIT_VOLUNTEERING_MISMATCH');
  const sourceKey=createHash('sha256').update(JSON.stringify([VERSION,controller,channel,accountKey,conversationKey,messageKey])).digest('hex');
  if(existingSourceKeys.has(sourceKey))return hold('DUPLICATE');
  return {status:'REVIEW_PREVIEW_ONLY',write:false,sourceKey,targetExistingTab:TAB[controller],existingContactId,receivedAt,preferences:{instrument:VERSION,language:p.language,answers:p.answers.map(a=>[...a].sort((a,b)=>a-b)),evidence:'participant_self_report'},marketingOptIn:false,employmentAssessment:false};
}
module.exports={preview};
