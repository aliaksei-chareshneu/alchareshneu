'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
function load(extra={}){
 const context={Date,Error,JSON,String,Number,RegExp,Object,Array,encodeURIComponent,
  TELEGRAM_BOT_TOKEN:'',FACEBOOK_ENABLED:false,FACEBOOK_GRAPH_VERSION:'v26.0',
  formatDateForPost:v=>String(v),escapeHtml:s=>String(s),
  ...extra};
 vm.createContext(context);
 for(const file of ['SocialPublisher.gs','SocialPublisherAdapters.gs']){
  vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
 }
 return context;
}
function event(overrides={}){
 return {Status:'Active',Category:'Free Event',Community:'Brnowalkers',
  Event_ID:'DEMO',Title:'Test Hike',Description:'Bring walking shoes',
  Start_DateTime:'2099-02-01 10:00',Location_Address:'Brno',Price_CZK:0,
  Tally_Form_URL:'https://example.org/registration',...overrides};
}
function job(overrides={}){
 return {Duplicate_Checked:'YES',Channel:'telegram',Entity:'Družina Moravy z.s.',Grant_Funded:'NO',
  Grant_Text:'',Caption:'Only verified contents',Rights_OK:'',
  Visibility:'private',Made_For_Kids:'NO',...overrides};
}
test('all public channels require reviewed legal entity and grant decision',()=>{
 const s=load();
 assert.equal(s.spValidate_(event(),job()),true);
 assert.throws(()=>s.spValidate_(event(),job({Entity:''})),/legal entity/);
 assert.throws(()=>s.spValidate_(event(),job({Duplicate_Checked:''})),/Duplicate_Checked/);
 assert.throws(()=>s.spValidate_(event(),job({Grant_Funded:''})),/Grant_Funded/);
 assert.throws(()=>s.spValidate_(event(),job({Grant_Funded:'YES'})),/grant attribution/);
});
test('refuses Corporate/cancelled, disallows arbitrary destinations',()=>{
 const s=load();
 assert.throws(()=>s.spValidate_(event({Category:'Corporate'}),job()),/active public/);
 assert.throws(()=>s.spValidate_(event({Status:'Archived'}),job()),/active public/);
 assert.throws(()=>s.spValidate_(event(),job({Channel:'facebook_personal_auto'})),/Invalid/);
});
test('instagram needs licensed public HTTPS image; videos need verified rights',()=>{
 const s=load();
 assert.throws(()=>s.spValidate_(event(),job({Channel:'instagram'})),/HTTPS/);
 assert.throws(()=>s.spValidate_(event(),job({Channel:'instagram',Media_URL:'https://example.org/a.jpg'})),/rights/);
 assert.equal(s.spValidate_(event(),job({Channel:'instagram',Media_URL:'https://example.org/a.jpg',Rights_OK:'YES'})),true);
 assert.throws(()=>s.spValidate_(event(),job({Channel:'youtube',Rights_OK:'YES',Video_Drive_ID:'id',Made_For_Kids:''})),/Made_For_Kids/);
});
test('public grant text appears in prepared content',()=>{
 const s=load();
 const text=s.spCaption_(event(),job({Grant_Funded:'YES',Grant_Text:'Mandatory partner acknowledgement'}));
 assert.match(text,/FREE \/ ZDARMA/);
 assert.match(text,/Mandatory partner acknowledgement/);
 assert.match(text,/https:\/\/example.org\/registration/);
});
test('manual targets are never in auto-adapter dispatch',()=>{
 const s=load();
 assert.equal(s.spManual_('facebook_profile'),true);
 assert.equal(s.spManual_('whatsapp'),true);
 assert.equal(s.SP_AUTO.includes('facebook_profile'),false);
 assert.equal(s.SP_AUTO.includes('whatsapp'),false);
 assert.throws(()=>s.spSend_(event(),job({Channel:'facebook_profile'})),/Automatic publishing not supported/);
});
test('Telegram and Page existing receipts prevent duplicate API calls',()=>{
 const s=load({getChannelId:()=> '@example_channel',
  sendTelegramMessage:()=>{throw Error('should not send Telegram');},
  postToFacebookPage:()=>{throw Error('should not send Facebook');}});
 s.spReleaseGate_=()=>true; // synthetic adapter-only test; separate owner release tests below
 const tg=s.spSend_(event({Telegram_Post_ID:'14'}),job());
 assert.equal(tg.existing,true);assert.match(tg.url,/example_channel\/14/);
 const fb=s.spSend_(event({Facebook_Post_ID:'12_34'}),job({Channel:'facebook_page'}));
 assert.equal(fb.existing,true);
});
test('does not bypass global disabled Facebook Page setting',()=>{
 const s=load();s.spReleaseGate_=()=>true;
 assert.throws(()=>s.spSend_(event(),job({Channel:'facebook_page'})),/disabled|FACEBOOK_ENABLED/);
});

test('YouTube upload cannot cross OAuth legal entity or proceed without owner channel proof',()=>{
 const s=load();
 const personal='UC'+'P'.repeat(22),club='UC'+'C'.repeat(22);
 const props={SOCIAL_YOUTUBE_ENABLED:'true',SOCIAL_YOUTUBE_CHANNEL_ID_DRUZINA:club,
   SOCIAL_YOUTUBE_CHANNEL_ID_BRNOWALKERS:personal};
 s.PropertiesService={getScriptProperties:()=>({getProperty:k=>props[k]||''})};
 s.ScriptApp={getOAuthToken:()=> 'synthetic-oauth-token'};
 // Adapter-only identity boundary test; separate tests below exercise the real GO.
 s.spReleaseGate_=()=>({account_id:club,sha256:'synthetic-adapter-only'});
 let providerId=personal,code=200,fetches=0,driveReads=0;
 s.UrlFetchApp={fetch:(url,opts)=>{
   fetches++;assert.equal(url,'https://www.googleapis.com/youtube/v3/channels?part=id&mine=true');
   assert.equal(opts.method,'get');assert.equal(opts.headers.Authorization,'Bearer synthetic-oauth-token');
   return {getResponseCode:()=>code,getContentText:()=>JSON.stringify({items:[{id:providerId}]})};
 }};
 s.DriveApp={getFileById:()=>{driveReads++;throw Error('TEST_NO_FILE_OR_UPLOAD');}};
 const e=event({Community:'Družina Moravy'});
 const j=job({Channel:'youtube',Video_Drive_ID:'syntheticDriveId_111',Rights_OK:'YES',
   Made_For_Kids:'NO',Visibility:'private'});
 assert.throws(()=>s.spYoutube_(e,j),/YouTube OAuth channel identity mismatch/);
 assert.equal(driveReads,0);
 providerId=club;
 assert.throws(()=>s.spYoutube_(e,j),/TEST_NO_FILE_OR_UPLOAD/);
 assert.equal(driveReads,1);
 delete props.SOCIAL_YOUTUBE_CHANNEL_ID_DRUZINA;
 assert.throws(()=>s.spYoutube_(e,j),/Expected brand-specific YouTube channel ID/);
 assert.equal(driveReads,1);
 props.SOCIAL_YOUTUBE_CHANNEL_ID_DRUZINA=club;
 code=403;
 assert.throws(()=>s.spYoutube_(e,j),/OAuth readback unavailable/);
 assert.equal(driveReads,1);
 assert.equal(fetches,3);
});

test('owner-private release is mandatory, not a SocialPublishing APPROVED flag',()=>{
 const s=load(),e=event(),j=job({Job_ID:'J-PRIVATE-001',Status:'APPROVED',Approved_At:new Date()});
 assert.throws(()=>s.spReleaseGate_(e,j),/OWNER_RELEASE_NOT_CONFIGURED/);
 let sends=0;s.spSend_=()=>{sends++;return{id:'unsafe'};};
 j.row=2;j.Scheduled_At=new Date(0);
 const cols={Status:1,Attempted_At:2,Post_ID:3,Post_URL:4,Error:5};
 const rev=Object.fromEntries(Object.entries(cols).map(([k,v])=>[v,k]));
 s.spJobs_=()=>({getRange(row,col){return{setValue(v){j[rev[col]]=v}}}});
 s.spMap_=()=>cols;s.spItems_=()=>[j];
 s.LockService={getDocumentLock:()=>({tryLock:()=>true,releaseLock(){}})};
 s.SpreadsheetApp={flush(){}};
 s.spSource_=()=>e;
 s.spRunDue();
 assert.equal(sends,0);
 assert.equal(j.Status,'REVIEW_REQUIRED');
 assert.match(j.Error,/OWNER_RELEASE_NOT_CONFIGURED/);
});
test('scoped release requires independently configured account, timely quota and no unsafe capacity',()=>{
 const s=load({getChannelId:()=> '@synthetic_channel',Utilities:{DigestAlgorithm:{SHA_256:'sha256'},
  Charset:{UTF_8:'utf8'},computeDigest:(alg,v,cs)=>Array.from(crypto.createHash(alg).update(v,cs).digest())}});
 const e=event({Community:'Družina Moravy',Category:'HEMA Training'});
 const t=new Date(),past=new Date(t.getTime()-3600000).toISOString(),future=new Date(t.getTime()+86400000).toISOString();
 const j=job({Job_ID:'J-CLUB-001',Entity:'Družina Moravy z.s.',Status:'APPROVED',Approved_At:t,Scheduled_At:t,Event_ID:e.Event_ID,Channel:'telegram'});
 const approval={state:'ACTIVE',owner_verified:true,approval_ref:'GO-SYNTHETIC-20261113',
  job_id:j.Job_ID,channel:j.Channel,entity:j.Entity,account_id:'-1001234567890',telegram_route:'@synthetic_channel',
  valid_from:past,valid_until:future,provider_quota_verified:true,
  provider_posts_last_24h:0,max_posts_per_24h:1,quota_readback_at:t.toISOString(),
  recent_posts_reconciled:true,cta_verified:true,legal_and_grant_terms_verified:true,
  opt_out_checked:true,safety_verified:true,safe_capacity:30,confirmed_persons:20,
  promised_places:10,pending_requests:0};
 approval.payload_sha256=s.spTelegramReleasePayload_(e,j,approval.account_id).sha256;
 const settings={SOCIAL_PUBLISHER_ENABLED:'true',SOCIAL_PUBLISHER_KILL_SWITCH:'false',
  SOCIAL_ACCOUNT_ID_Dru_ina_Moravy_z_s__telegram:'-1001234567890',
  ['SOCIAL_GO_'+j.Job_ID]:JSON.stringify(approval)};
 s.PropertiesService={getScriptProperties:()=>({getProperty:k=>settings[k]||''})};
 assert.throws(()=>s.spReleaseGate_(e,j),/SAFETY_CAPACITY/);
 approval.promised_places=2;
 settings['SOCIAL_GO_'+j.Job_ID]=JSON.stringify(approval);
 assert.equal(s.spReleaseGate_(e,j).account_id,'-1001234567890');
 approval.account_id='different-channel';
 settings['SOCIAL_GO_'+j.Job_ID]=JSON.stringify(approval);
 assert.throws(()=>s.spReleaseGate_(e,j),/OWNER_ACCOUNT_ID/);
 approval.account_id='-1001234567890';approval.provider_quota_verified=false;
 settings['SOCIAL_GO_'+j.Job_ID]=JSON.stringify(approval);
 assert.throws(()=>s.spReleaseGate_(e,j),/PROVIDER_QUOTA/);
});

test('owner installer includes SocialPublisher only as dry-run-safe source',()=>{
 const content=fs.readFileSync(path.join(root,'ops','install-imperion-agent-owner.ps1'),'utf8');
 for(const name of ['ImperionAgentSnapshot','ImperionClosedLoopAudit','ImperionAgentRuntime',
    'SocialPublisher','SocialPublisherAdapters','SocialPublisherCommunity','SocialPublisherManual'])
   assert.ok(content.includes("'"+name+"'"),'Installer missing '+name);
 assert.match(content,/\[switch\]\$Apply/);
 assert.match(content,/if\(-not \$Apply\)/);
 assert.match(content,/DRY_RUN_DONE/);
 assert.match(content,/SOURCE_INSTALLED_READBACK_VERIFIED/);
 assert.doesNotMatch(content,/newTrigger\(/);
});


// Synthetic-only regressions of the exact Telegram release and queue boundary.
function telegramFixture(){
 const now=new Date(), id='-1001234567890', route='@synthetic_channel';
 const e={Event_ID:'SYN-EVT',Status:'Active',Category:'Community Info',Community:'Družina Moravy',Title:'Synthetic',Description:'Test only'};
 const j={Job_ID:'SYN-JOB',Event_ID:e.Event_ID,Channel:'telegram',Entity:'Družina Moravy z.s.',Caption:'A & B',Duplicate_Checked:'YES',Grant_Funded:'NO',Approved_At:now,Scheduled_At:now};
 const go={state:'ACTIVE',owner_verified:true,approval_ref:'GO-SYNTHETIC-123',job_id:j.Job_ID,channel:j.Channel,entity:j.Entity,account_id:id,telegram_route:route,valid_from:new Date(+now-60000).toISOString(),valid_until:new Date(+now+60000).toISOString(),provider_quota_verified:true,provider_posts_last_24h:0,max_posts_per_24h:1,quota_readback_at:now.toISOString(),recent_posts_reconciled:true,cta_verified:true,legal_and_grant_terms_verified:true,opt_out_checked:true};
 const props={SOCIAL_PUBLISHER_ENABLED:'true',SOCIAL_PUBLISHER_KILL_SWITCH:'false',SOCIAL_ACCOUNT_ID_Dru_ina_Moravy_z_s__telegram:id};
 const st={route,providerId:id,providerType:'channel',code:200,reads:0,sends:0,receipts:0,sent:null,onRead:null,failSend:false,badReceipt:false};
 const s=load({TELEGRAM_BOT_TOKEN:'TEST_ONLY',getChannelId:()=>st.route,escapeHtml:x=>x.replaceAll('&','&amp;'),Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(alg,v,cs)=>Array.from(crypto.createHash(alg).update(v,cs).digest())},PropertiesService:{getScriptProperties:()=>({getProperty:k=>k==='SOCIAL_GO_'+j.Job_ID?JSON.stringify(go):props[k]})},UrlFetchApp:{fetch:(u,o)=>{st.reads++;assert.match(u,/\/getChat$/);assert.equal(o.payload.chat_id,st.route);if(st.onRead)st.onRead();return{getResponseCode:()=>st.code,getContentText:()=>JSON.stringify({ok:true,result:{id:Number(st.providerId),type:st.providerType,username:st.route.slice(1)}})}}},sendTelegramMessage:(...args)=>{st.sends++;st.sent=args;if(st.failSend)throw Error('TEST_SECRET');return{ok:true,result:{message_id:123,chat:{id:st.badReceipt?1:Number(id)}}}}});
 s.spSetEventReceipt_=()=>{st.receipts++};
 go.payload_sha256=s.spTelegramReleasePayload_(e,j,id).sha256;
 return {s,e,j,go,props,st,id,route};
}
test('exact approved payload sends once to stable numeric account, receipt verified',()=>{let {s,e,j,st,id}=telegramFixture();assert.equal(s.spSend_(e,j).id,'123');assert.equal(st.reads,1);assert.equal(st.sends,1);assert.equal(st.receipts,1);assert.deepEqual(st.sent,[id,'A &amp; B',null,null])});
for(const [name,mutate,re] of [
 ['caption changed',x=>x.j.Caption='changed',/PAYLOAD_GO_MISMATCH/],
 ['source price changed',x=>x.e.Price_CZK=100,/PAYLOAD_GO_MISMATCH/],
 ['route changed',x=>x.st.route='@other_channel',/PAYLOAD_GO_MISMATCH/],
 ['source id changed',x=>x.e.Event_ID='OTHER',/SOURCE_MISMATCH/],
 ['legacy approval',x=>delete x.go.payload_sha256,/PAYLOAD_GO_MISMATCH/],
 ['missing stable channel identity',x=>{x.go.account_id='synthetic_channel';x.props.SOCIAL_ACCOUNT_ID_Dru_ina_Moravy_z_s__telegram='synthetic_channel'},/STABLE_CHANNEL_ID_REQUIRED/],
 ['kill switch',x=>x.props.SOCIAL_PUBLISHER_KILL_SWITCH='true',/OWNER_RELEASE_DISABLED/],
 ['quota failure',x=>x.go.provider_quota_verified=false,/QUOTA/],
 ['provider identity differs',x=>x.st.providerId='-1009999999999',/IDENTITY_MISMATCH/],
 ['provider is not a channel',x=>x.st.providerType='group',/IDENTITY_MISMATCH/],
 ['provider readback unavailable',x=>x.st.code=403,/READBACK_UNAVAILABLE/],
 ['approval revoked during readback',x=>x.st.onRead=()=>x.go.state='REVOKED',/NO_EXACT_SCOPED_OWNER_GO/],
 ['caption changed during readback',x=>x.st.onRead=()=>x.j.Caption='other',/PAYLOAD_GO_MISMATCH/]
])test('Telegram '+name,()=>{let x=telegramFixture();mutate(x);assert.throws(()=>x.s.spSend_(x.e,x.j),re);assert.equal(x.st.sends,0);assert.equal(x.st.receipts,0)});
test('ambiguous send does not log token or create receipt',()=>{let x=telegramFixture();x.st.failSend=true;assert.throws(()=>x.s.spSend_(x.e,x.j),/TELEGRAM_SEND_UNCERTAIN_RECONCILE/);assert.equal(x.st.sends,1);assert.equal(x.st.receipts,0)});
test('wrong account in receipt cannot become confirmed',()=>{let x=telegramFixture();x.st.badReceipt=true;assert.throws(()=>x.s.spSend_(x.e,x.j),/TELEGRAM_RECEIPT_UNVERIFIED_RECONCILE/);assert.equal(x.st.sends,1);assert.equal(x.st.receipts,0)});
function telegramDispatcher(x,rows=[x.j]){
 const {s,e}=x,cols={Status:1,Attempted_At:2,Post_ID:3,Post_URL:4,Error:5};
 const rev=Object.fromEntries(Object.entries(cols).map(([k,v])=>[v,k]));
 rows.forEach((j,i)=>{j.row=i+2;j.Status='APPROVED';});
 s.spJobs_=()=>({getRange(row,col){return{setValue(v){rows[row-2][rev[col]]=v}}}});
 s.spMap_=()=>cols;s.spItems_=()=>rows;
 s.LockService={getDocumentLock:()=>({tryLock:()=>true,releaseLock(){}})};
 s.SpreadsheetApp={flush(){}};s.spSource_=()=>e;s.spValidate_=()=>true;
}
test('duplicate Job_ID cannot claim or send either row',()=>{let x=telegramFixture();let duplicate={...x.j};telegramDispatcher(x,[x.j,duplicate]);x.s.spRunDue();assert.equal(x.st.sends,0);assert.match(x.j.Error,/DUPLICATE/);assert.match(duplicate.Error,/DUPLICATE/)});
test('ambiguous send cannot be retried by resetting APPROVED alone',()=>{let x=telegramFixture();telegramDispatcher(x);x.st.failSend=true;x.s.spRunDue();assert.equal(x.st.sends,1);assert.equal(x.j.Status,'REVIEW_REQUIRED');assert.ok(x.j.Attempted_At);x.j.Status='APPROVED';x.st.failSend=false;x.s.spRunDue();assert.equal(x.st.sends,1);assert.match(x.j.Error,/PRIOR_ATTEMPT/)});
test('existing receipt cannot be silently reissued',()=>{let x=telegramFixture();telegramDispatcher(x);x.j.Post_ID='123';x.s.spRunDue();assert.equal(x.st.sends,0);assert.match(x.j.Error,/PRIOR_ATTEMPT/)});

/* Facebook Page text only: all provider effects are synthetic mocks. */
function facebookFixture(){
 const x=telegramFixture(), {s,e,j,go,props,st}=x;
 const id='123456789012345';
 j.Channel='facebook_page';j.Caption='Exact approved text';
 go.channel=j.Channel;go.account_id=id;go.facebook_same_destination_posts_72h=0;
 go.facebook_rules_verified=true;go.facebook_effect='PAGE_FEED_TEXT_ONLY';
 go.facebook_first_comment_required=false;
 props.SOCIAL_ACCOUNT_ID_Dru_ina_Moravy_z_s__facebook_page=id;
 st.pageId=id;st.providerId=id;st.pageKey='DRUZINA';st.token='SYNTHETIC_PAGE_TOKEN';
 st.reads=0;st.sends=0;st.receipts=0;
 s.FACEBOOK_ENABLED=true;
 s.getFacebookRoute=()=>({pageId:st.pageId,key:st.pageKey,token:st.token});
 s.postToFacebookPage=()=>{throw Error('LEGACY_ROUTE_MUST_NOT_BE_USED')};
 s.spMeta_=(path,body,token)=>{
  assert.equal(token,st.token);
  if(path==='me?fields=id'){
   st.reads++;assert.equal(body,null);
   if(st.code!==200)throw Error('SYNTHETIC_SECRET');
   if(st.onRead)st.onRead();
   return{id:st.providerId};
  }
  st.sends++;assert.equal(path,id+'/feed');st.sent={path,body:{...body}};
  if(st.failSend)throw Error('SYNTHETIC_SECRET');
  return{id:st.badReceipt?'999999999_42':id+'_42'};
 };
 go.payload_sha256=s.spFacebookReleasePayload_(e,j,id).sha256;
 return {...x,id};
}
test('Facebook Page sends exactly approved text to the verified numeric page, not legacy routing',()=>{
 const x=facebookFixture();
 assert.equal(x.s.spSend_(x.e,x.j).id,x.id+'_42');
 assert.equal(x.st.reads,1);assert.equal(x.st.sends,1);assert.equal(x.st.receipts,1);
 assert.deepEqual(x.st.sent,{path:x.id+'/feed',body:{message:'Exact approved text'}});
});
for(const [name,mutate,re] of [
 ['caption changed',x=>x.j.Caption='different',/PAYLOAD_GO_MISMATCH/],
 ['source price changed',x=>x.e.Price_CZK=100,/PAYLOAD_GO_MISMATCH/],
 ['source ID changed',x=>x.e.Event_ID='OTHER',/SOURCE_MISMATCH/],
 ['route page changed',x=>x.st.pageId='999999999',/PAGE_ID_MISMATCH/],
 ['route legal brand changed',x=>x.st.pageKey='BRNOWALKERS',/PAGE_ID_MISMATCH/],
 ['missing exact hash',x=>delete x.go.payload_sha256,/PAYLOAD_GO_MISMATCH/],
 ['missing effect',x=>delete x.go.facebook_effect,/UNSUPPORTED_OR_UNAPPROVED_EFFECT/],
 ['first comment required',x=>x.go.facebook_first_comment_required=true,/UNSUPPORTED_OR_UNAPPROVED_EFFECT/],
 ['body CTA exception not approved',x=>{x.j.Caption='https://example.test/';x.go.payload_sha256=x.s.spFacebookReleasePayload_(x.e,x.j,x.id).sha256},/BODY_LINK_NOT_APPROVED/],
 ['media is not a text-only effect',x=>{x.j.Media_URL='https://example.test/image.jpg';x.j.Rights_OK='YES';x.go.media_rights_verified=true;x.go.media_binding=x.j.Media_URL},/TEXT_ONLY_EFFECT_REQUIRED/],
 ['72-hour duplicate rule',x=>x.go.facebook_same_destination_posts_72h=1,/FACEBOOK_72H/],
 ['wrong provider page identity',x=>x.st.providerId='999999999',/PAGE_IDENTITY_MISMATCH/],
 ['missing Page token',x=>x.st.token='',/ROUTE_OR_CREDENTIALS_UNVERIFIED/],
 ['readback unavailable',x=>x.st.code=403,/PAGE_READBACK_UNAVAILABLE/],
 ['approval revoked during readback',x=>x.st.onRead=()=>x.go.state='REVOKED',/NO_EXACT_SCOPED_OWNER_GO/],
 ['caption changed during readback',x=>x.st.onRead=()=>x.j.Caption='changed',/PAYLOAD_GO_MISMATCH/]
])test('Facebook '+name,()=>{const x=facebookFixture();mutate(x);assert.throws(()=>x.s.spSend_(x.e,x.j),re);assert.equal(x.st.sends,0);assert.equal(x.st.receipts,0)});
test('Facebook explicit body-link exception is still bound to the exact approved message',()=>{
 const x=facebookFixture();x.j.Caption='https://example.test/';
 x.go.facebook_link_in_body_allowed=true;
 x.go.payload_sha256=x.s.spFacebookReleasePayload_(x.e,x.j,x.id).sha256;
 assert.equal(x.s.spSend_(x.e,x.j).id,x.id+'_42');assert.equal(x.st.sends,1);
});
test('Facebook uncertain provider send never becomes a receipt',()=>{const x=facebookFixture();x.st.failSend=true;assert.throws(()=>x.s.spSend_(x.e,x.j),/FACEBOOK_SEND_UNCERTAIN_RECONCILE/);assert.equal(x.st.sends,1);assert.equal(x.st.receipts,0)});
test('Facebook mismatched receipt page never becomes a confirmed receipt',()=>{const x=facebookFixture();x.st.badReceipt=true;assert.throws(()=>x.s.spSend_(x.e,x.j),/FACEBOOK_RECEIPT_UNVERIFIED_RECONCILE/);assert.equal(x.st.sends,1);assert.equal(x.st.receipts,0)});


function mockDigestAndBlob(s){
 s.Utilities={...s.Utilities,computeDigest:(alg,v,cs)=>Array.from(crypto.createHash(alg).update(typeof v==='string'?v:Buffer.from(v),cs).digest()),getUuid:()=> 'synthetic-boundary',newBlob:v=>({getBytes:()=>Array.from(Buffer.from(v))})};
}
function byteHash(v){return crypto.createHash('sha256').update(Buffer.from(v)).digest('hex')}
function mediaFixture(channel){
 const x=telegramFixture(),{s,e,j,go,props,st}=x;
 mockDigestAndBlob(s);
 j.Channel=channel;j.Rights_OK='YES';go.channel=channel;go.media_rights_verified=true;
 st.sends=0;st.reads=0;st.creates=0;st.fileReads=0;st.imageReads=0;
 const id=channel==='instagram'?'123456789012345':'UC'+'C'.repeat(22);
 go.account_id=id;st.providerId=id;
 props['SOCIAL_ACCOUNT_ID_Dru_ina_Moravy_z_s__'+channel]=id;
 if(channel==='instagram'){
  const url='https://raw.githubusercontent.com/aliaksei-chareshneu/alchareshneu/'+'a'.repeat(40)+'/images/synthetic.jpg';
  j.Media_URL=url;go.media_binding=url;go.media_mime_type='image/jpeg';
  st.bytes=[255,216,1,2,255,217];go.media_sha256=byteHash(st.bytes);
  go.instagram_effect='CREATE_AND_PUBLISH_IMAGE';
  props.SOCIAL_INSTAGRAM_ENABLED='true';props.SOCIAL_IG_USER_ID_DRUZINA=id;
  props.SOCIAL_IG_ACCESS_TOKEN_DRUZINA='SYNTHETIC_IG_TOKEN';
  st.mime='image/jpeg';
  s.UrlFetchApp={fetch:(u,o)=>{
   st.imageReads++;assert.equal(u,url);assert.equal(o.method,'get');assert.equal(o.followRedirects,false);
   return{getResponseCode:()=>200,getBlob:()=>({getContentType:()=>st.mime,getBytes:()=>st.bytes.slice()})}
  }};
  s.spMeta_=(path,body,token)=>{
   assert.equal(token,'SYNTHETIC_IG_TOKEN');
   if(path===id+'?fields=id'){st.reads++;if(st.onRead)st.onRead();return{id:st.providerId}}
   if(path===id+'/media'){st.creates++;st.created={...body};if(st.onCreate)st.onCreate();return{id:'123456789'}}
   if(path===id+'/media_publish'){st.sends++;assert.equal(body.creation_id,'123456789');if(st.failSend)throw Error('SYNTHETIC_SECRET');return{id:'987654321'}}
   assert.equal(path,'987654321?fields=id,permalink');if(st.badReceipt)throw Error('SYNTHETIC_SECRET');
   return{id:'987654321',permalink:'https://www.instagram.com/p/Synthetic/'}
  };
 }else{
  j.Video_Drive_ID='syntheticVideoId_12345';j.Visibility='private';j.Made_For_Kids='NO';
  go.media_binding=j.Video_Drive_ID;go.media_mime_type='video/mp4';go.youtube_effect='VIDEO_INSERT';
  st.bytes=[1,2,3,4,5];go.media_sha256=byteHash(st.bytes);st.mime='video/mp4';
  props.SOCIAL_YOUTUBE_ENABLED='true';props.SOCIAL_YOUTUBE_CHANNEL_ID_DRUZINA=id;
  s.ScriptApp={getOAuthToken:()=> 'SYNTHETIC_YT_TOKEN'};
  s.DriveApp={getFileById:v=>{st.fileReads++;assert.equal(v,j.Video_Drive_ID);return{
   getMimeType:()=>st.mime,getSize:()=>st.bytes.length,getBlob:()=>({getContentType:()=>st.mime,getBytes:()=>st.bytes.slice()})
  }}};
  s.UrlFetchApp={fetch:(u,o)=>{
   assert.equal(o.headers.Authorization,'Bearer SYNTHETIC_YT_TOKEN');
   if(u.includes('channels?')){
    st.reads++;assert.equal(o.method,'get');if(st.onRead)st.onRead();
    return{getResponseCode:()=>200,getContentText:()=>JSON.stringify({items:[{id:st.providerId}]})};
   }
   assert.match(u,/\/upload\/youtube\/v3\/videos/);st.sends++;st.upload=Buffer.from(o.payload);
   if(st.failSend)throw Error('SYNTHETIC_SECRET');
   return{getResponseCode:()=>200,getContentText:()=>JSON.stringify({id:'Synthetic01',snippet:{channelId:st.badReceipt?'WRONG':id}})};
  }};
 }
 go.payload_sha256=s.spMediaReleasePayload_(e,j,id,go.media_sha256,go.media_mime_type).sha256;
 return {...x,id};
}
test('Instagram exact pinned JPEG, account, container and post readback',()=>{
 const x=mediaFixture('instagram'),out=x.s.spSend_(x.e,x.j);
 assert.equal(out.id,'987654321');assert.equal(x.st.reads,1);assert.equal(x.st.imageReads,1);
 assert.equal(x.st.creates,1);assert.equal(x.st.sends,1);
 assert.deepEqual(x.st.created,{image_url:x.j.Media_URL,caption:x.j.Caption});
});
for(const [name,mutate,re] of [
 ['caption changed',x=>x.j.Caption='different',/PAYLOAD_GO_MISMATCH/],
 ['mutable or arbitrary image URL',x=>{x.j.Media_URL='https://example.test/image.jpg';x.go.media_binding=x.j.Media_URL},/IMMUTABLE_IMAGE_URL_REQUIRED/],
 ['wrong route account',x=>x.props.SOCIAL_IG_USER_ID_DRUZINA='999999999',/ROUTE_ACCOUNT_MISMATCH/],
 ['wrong provider account',x=>x.st.providerId='999999999',/ACCOUNT_IDENTITY_MISMATCH/],
 ['image bytes changed',x=>x.st.bytes=[255,216,5,6,255,217],/IMAGE_BYTES_MISMATCH/],
 ['wrong image MIME',x=>x.st.mime='image/png',/IMAGE_READBACK_UNAVAILABLE/],
 ['missing media hash',x=>delete x.go.media_sha256,/MEDIA_SHA256_REQUIRED/],
 ['missing effect',x=>delete x.go.instagram_effect,/UNAPPROVED_MEDIA_EFFECT/],
 ['revoked after account readback',x=>x.st.onRead=()=>x.go.state='REVOKED',/NO_EXACT_SCOPED_OWNER_GO/]
])test('Instagram '+name,()=>{const x=mediaFixture('instagram');mutate(x);assert.throws(()=>x.s.spSend_(x.e,x.j),re);assert.equal(x.st.creates,0);assert.equal(x.st.sends,0)});
test('Instagram revocation after container prevents publish and preserves reconciliation ID',()=>{
 const x=mediaFixture('instagram');x.st.onCreate=()=>x.go.state='REVOKED';
 assert.throws(()=>x.s.spSend_(x.e,x.j),/CONTAINER_REVIEW_REQUIRED:123456789/);
 assert.equal(x.st.creates,1);assert.equal(x.st.sends,0);
});
test('Instagram uncertain publish and missing post readback remain reconciliation cases',()=>{
 let x=mediaFixture('instagram');x.st.failSend=true;
 assert.throws(()=>x.s.spSend_(x.e,x.j),/PUBLISH_UNCERTAIN_RECONCILE:123456789/);
 assert.equal(x.st.sends,1);
 x=mediaFixture('instagram');x.st.badReceipt=true;
 assert.throws(()=>x.s.spSend_(x.e,x.j),/POST_READBACK_REQUIRED:987654321/);
 assert.equal(x.st.sends,1);
});
test('YouTube sends exact approved metadata and the same hashed bytes to verified channel',()=>{
 const x=mediaFixture('youtube'),out=x.s.spSend_(x.e,x.j);
 assert.equal(out.id,'Synthetic01');assert.equal(x.st.reads,1);assert.equal(x.st.fileReads,1);
 assert.equal(x.st.sends,1);assert.ok(x.st.upload.includes(Buffer.from(x.st.bytes)));
 const p=x.s.spMediaReleasePayload_(x.e,x.j,x.id,x.go.media_sha256,x.go.media_mime_type);
 assert.ok(x.st.upload.includes(Buffer.from(p.metadata_json)));
});
for(const [name,mutate,re] of [
 ['caption changed',x=>x.j.Caption='different',/PAYLOAD_GO_MISMATCH/],
 ['title changed',x=>x.e.Title='different',/PAYLOAD_GO_MISMATCH/],
 ['visibility changed',x=>x.j.Visibility='unlisted',/PAYLOAD_GO_MISMATCH/],
 ['child-directed setting changed',x=>x.j.Made_For_Kids='YES',/PAYLOAD_GO_MISMATCH/],
 ['wrong provider channel',x=>x.st.providerId='UC'+'X'.repeat(22),/OAuth channel identity mismatch/],
 ['wrong configured channel',x=>x.props.SOCIAL_YOUTUBE_CHANNEL_ID_DRUZINA='UC'+'X'.repeat(22),/ROUTE_ACCOUNT_MISMATCH/],
 ['video bytes changed',x=>x.st.bytes=[9,2,3,4,5],/VIDEO_BYTES_MISMATCH/],
 ['wrong video MIME',x=>x.st.mime='video/webm',/VIDEO_MIME_MISMATCH/],
 ['missing hash',x=>delete x.go.media_sha256,/MEDIA_SHA256_REQUIRED/],
 ['missing effect',x=>delete x.go.youtube_effect,/UNAPPROVED_MEDIA_EFFECT/],
 ['revoked after channel readback',x=>x.st.onRead=()=>x.go.state='REVOKED',/NO_EXACT_SCOPED_OWNER_GO/]
])test('YouTube '+name,()=>{const x=mediaFixture('youtube');mutate(x);assert.throws(()=>x.s.spSend_(x.e,x.j),re);assert.equal(x.st.sends,0)});
test('YouTube explicitly approved public effect still requires separate enabled property',()=>{
 const x=mediaFixture('youtube');x.j.Visibility='public';
 x.go.payload_sha256=x.s.spMediaReleasePayload_(x.e,x.j,x.id,x.go.media_sha256,x.go.media_mime_type).sha256;
 assert.throws(()=>x.s.spSend_(x.e,x.j),/Public automatic YouTube posts not approved/);assert.equal(x.st.sends,0);
});
test('YouTube ambiguous upload and wrong-channel response never become confirmed receipts',()=>{
 let x=mediaFixture('youtube');x.st.failSend=true;
 assert.throws(()=>x.s.spSend_(x.e,x.j),/UPLOAD_UNCERTAIN_RECONCILE/);assert.equal(x.st.sends,1);
 x=mediaFixture('youtube');x.st.badReceipt=true;
 assert.throws(()=>x.s.spSend_(x.e,x.j),/RECEIPT_UNVERIFIED_RECONCILE/);assert.equal(x.st.sends,1);
});
