/* Official adapters for IMPERION Social Publisher.
 * Telegram existing channel bot, Facebook PAGES (never personal profiles),
 * Instagram professional IMAGE publishing, small YouTube videos.
 * WhatsApp and personal Facebook stay owner-confirmed share/manual.
 * Do not expose OAuth/Script Properties or enable before live tests.
 */
function spSetEventReceipt_(event,field,value) {
 var sheet=SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(EVENTS_SHEET_NAME);
 var map=getHeaderMap(sheet);
 if(map[field] && event.row) sheet.getRange(event.row,map[field]).setValue(value);
}
/* Read-only provider identity proof; never include token or response in errors. */
function spTelegramVerifyChat_(release){
 if(!TELEGRAM_BOT_TOKEN)throw Error('Telegram bot not configured');
 var r,v;
 try{
   r=UrlFetchApp.fetch('https://api.telegram.org/bot'+TELEGRAM_BOT_TOKEN+'/getChat',{
     method:'post',payload:{chat_id:release.route},muteHttpExceptions:true,followRedirects:false});
   if(r.getResponseCode()!==200)throw Error('HTTP');
   v=JSON.parse(r.getContentText());
 }catch(_){throw Error('TELEGRAM_CHAT_READBACK_UNAVAILABLE');}
 if(!v||v.ok!==true||!v.result||v.result.type!=='channel'||
    String(v.result.id)!==release.account_id||
    '@'+String(v.result.username||'').toLowerCase()!==release.route.toLowerCase())
   throw Error('TELEGRAM_CHAT_IDENTITY_MISMATCH');
 return true;
}
function spSend_(event,job) {
 if(SP_AUTO.indexOf(job.Channel)<0)
   throw Error('Automatic publishing not supported for '+job.Channel);
 var release=spReleaseGate_(event,job); // cannot bypass the dispatcher by calling this adapter directly
 switch(job.Channel) {
  case 'telegram':
   if(event.Community!=='Brnowalkers'&&event.Community!=='Družina Moravy'){
    throw Error('Unsupported Telegram community: fail closed');
   }
   var chat=getChannelId(event.Community),safe=String(chat).replace(/^@/,'');
   if(event.Telegram_Post_ID)return {
    existing:true,id:String(event.Telegram_Post_ID),
    url:'https://t.me/'+safe+'/'+event.Telegram_Post_ID
   };
   if(!release||release.route!==String(chat)||!release.account_id)
    throw Error('TELEGRAM_RELEASE_BINDING_MISSING');
   spTelegramVerifyChat_(release);
   // Recheck the exact approval after readback and immediately before the effect.
   var checked=spReleaseGate_(event,job);
   if(!checked||checked.sha256!==release.sha256||checked.account_id!==release.account_id||
      checked.route!==release.route||checked.text!==release.text)
    throw Error('TELEGRAM_RELEASE_CHANGED_BEFORE_SEND');
   var r;
   try{r=sendTelegramMessage(checked.account_id,checked.text,null,null);}
   catch(_){throw Error('TELEGRAM_SEND_UNCERTAIN_RECONCILE');}
   if(!r||r.ok!==true||!r.result||!r.result.message_id||!r.result.chat||
      String(r.result.chat.id)!==checked.account_id)
    throw Error('TELEGRAM_RECEIPT_UNVERIFIED_RECONCILE');
   spSetEventReceipt_(event,'Telegram_Post_ID',r.result.message_id);
   return {id:String(r.result.message_id),url:'https://t.me/'+safe+'/'+r.result.message_id};
  case 'facebook_page':
   if(event.Facebook_Post_ID)return {
    existing:true,id:String(event.Facebook_Post_ID),
    url:'https://www.facebook.com/'+encodeURIComponent(String(event.Facebook_Post_ID))
   };
   if(!FACEBOOK_ENABLED)throw Error('FACEBOOK_ENABLED is false');
   var page=spFacebookPageEffect_(event,job,release);
   spSetEventReceipt_(event,'Facebook_Post_ID',page.id);
   return {id:String(page.id),url:'https://www.facebook.com/'+encodeURIComponent(String(page.id))};
  case 'instagram':return spInstagram_(event,job);
  case 'youtube':return spYoutube_(event,job);
  default:throw Error('Automatic publishing not supported for '+job.Channel);
 }
}
/* Verify the actual Page token, then use the same verified token and exact page ID.
 * No token, provider response, or raw provider error is written into the queue. */
function spFacebookPageEffect_(event,job,release){
 if(!release||!release.account_id||!release.sha256)
   throw Error('FACEBOOK_RELEASE_BINDING_MISSING');
 var route=getFacebookRoute(event.Community);
 if(!route||String(route.pageId||'')!==release.account_id||!route.token)
   throw Error('FACEBOOK_ROUTE_OR_CREDENTIALS_UNVERIFIED');
 var token=route.token,identity;
 try{identity=spMeta_('me?fields=id',null,token);}
 catch(_){throw Error('FACEBOOK_PAGE_READBACK_UNAVAILABLE');}
 if(!identity||String(identity.id||'')!==release.account_id)
   throw Error('FACEBOOK_PAGE_IDENTITY_MISMATCH');
 var checked=spReleaseGate_(event,job);
 if(!checked||checked.sha256!==release.sha256||checked.account_id!==release.account_id||
    checked.text!==release.text||!FACEBOOK_ENABLED)
   throw Error('FACEBOOK_RELEASE_CHANGED_BEFORE_SEND');
 var page;
 try{page=spMeta_(encodeURIComponent(checked.account_id)+'/feed',{message:checked.text},token);}
 catch(_){throw Error('FACEBOOK_SEND_UNCERTAIN_RECONCILE');}
 var id=String(page&&page.id||'');
 if(!/^[0-9]+_[0-9]+$/.test(id)||id.split('_')[0]!==checked.account_id)
   throw Error('FACEBOOK_RECEIPT_UNVERIFIED_RECONCILE');
 return {id:id};
}

function spMeta_(path,body,token) {
 var opt={method:body?'post':'get',muteHttpExceptions:true,followRedirects:false,
  headers:{Authorization:'Bearer '+token}};
 if(body)opt.payload=body;
 var response=UrlFetchApp.fetch(
  'https://graph.facebook.com/'+FACEBOOK_GRAPH_VERSION+'/'+path,opt);
 var v;
 try{v=JSON.parse(response.getContentText());}
 catch(x){throw Error('Invalid Meta API response HTTP '+response.getResponseCode());}
 if(response.getResponseCode()>=300||v.error){
  throw Error('Meta API '+response.getResponseCode()+': '+
    (v.error&&v.error.message||'unknown error'));
 }
 return v;
}
function spInstagram_(event,job){
 var p=PropertiesService.getScriptProperties();
 if(p.getProperty('SOCIAL_INSTAGRAM_ENABLED')!=='true')
   throw Error('SOCIAL_INSTAGRAM_ENABLED not configured');
 // Never cross-post a club image to a different connected personal account.
 var key=event.Community==='Brnowalkers'?'BRNOWALKERS':
   event.Community==='Družina Moravy'?'DRUZINA':'';
 if(!key)throw Error('Instagram community has no authorised brand route');
 var id=p.getProperty('SOCIAL_IG_USER_ID_'+key);
 var tok=p.getProperty('SOCIAL_IG_ACCESS_TOKEN_'+key);
 if(!id||!tok)throw Error('Brand-specific Instagram credentials missing for '+key);
 var container=spMeta_(encodeURIComponent(id)+'/media',
  {image_url:String(job.Media_URL),caption:String(job.Caption)},tok);
 if(!container.id)throw Error('Meta media container missing; verify before retry');
 var out=spMeta_(encodeURIComponent(id)+'/media_publish',
  {creation_id:container.id},tok);
 if(!out.id)throw Error('Instagram publish ID missing; verify remote status');
 var link=spMeta_(encodeURIComponent(out.id)+'?fields=permalink',null,tok);
 return {id:String(out.id),url:link.permalink||''};
}
/* YouTube short uploader using official videos.insert, for small Drive video blobs
 * only (<=20 MiB). The user must explicitly authorize youtube.upload scope.
 * Larger files go to existing local ShortFactory worker, not Apps Script memory.
 */
/* OAuth upload follows the ACTIVE account. Verify that account against the
 * expected brand-specific YouTube channel before any video blob is loaded.
 * channels.list?mine=true needs owner OAuth authorization; no API keys, no
 * assumption that the Apps Script owner uploads to the intended NGO channel.
 */
function spYoutubeOwnerChannel_(event,token,props){
 var key=event.Community==='Družina Moravy'?'DRUZINA':
  event.Community==='Brnowalkers'?'BRNOWALKERS':
  event.Community==='OSVC'?'OSVC':'';
 if(!key)throw Error('YouTube publishing has no approved legal entity route');
 var expected=String(props.getProperty('SOCIAL_YOUTUBE_CHANNEL_ID_'+key)||'');
 if(!/^UC[a-zA-Z0-9_-]{22}$/.test(expected))
  throw Error('Expected brand-specific YouTube channel ID not configured');
 var r=UrlFetchApp.fetch('https://www.googleapis.com/youtube/v3/channels?part=id&mine=true',{
   method:'get',muteHttpExceptions:true,followRedirects:false,
   headers:{Authorization:'Bearer '+token}
 });
 if(r.getResponseCode()!==200)
  throw Error('YouTube owner channel OAuth readback unavailable');
 var response;
 try{response=JSON.parse(r.getContentText());}
 catch(_){throw Error('YouTube owner channel API response invalid');}
 var found=response&&Array.isArray(response.items)?response.items:[];
 if(found.length!==1||!found[0]||String(found[0].id)!==expected)
  throw Error('YouTube OAuth channel identity mismatch: do not upload');
 return expected;
}
function spYoutube_(event,job){
 var props=PropertiesService.getScriptProperties();
 if(props.getProperty('SOCIAL_YOUTUBE_ENABLED')!=='true')
   throw Error('YouTube upload disabled. Add OAuth youtube.upload and enable only after test.');
 if(String(job.Visibility)==='public' &&
    props.getProperty('SOCIAL_YOUTUBE_PUBLIC_ENABLED')!=='true')
   throw Error('Public automatic YouTube posts not approved in Script Properties');
 var youtubeToken=ScriptApp.getOAuthToken();
 spYoutubeOwnerChannel_(event,youtubeToken,props);
 var file=DriveApp.getFileById(String(job.Video_Drive_ID));
 if(!/^video\//.test(file.getMimeType()))throw Error('Drive file is not a video');
 if(file.getSize()>20*1024*1024)throw Error('Video >20MiB: use existing ShortFactory uploader');
 var blob=file.getBlob();
 var boundary='imperion'+Utilities.getUuid().replace(/-/g,'');
 var metadata={
  snippet:{title:String(event.Title).slice(0,100),
   description:String(job.Caption).slice(0,4800),categoryId:'22'},
  status:{privacyStatus:String(job.Visibility),
   selfDeclaredMadeForKids:String(job.Made_For_Kids).toUpperCase()==='YES'}
 };
 var start='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'
   +JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: '+blob.getContentType()+'\r\n\r\n';
 var end='\r\n--'+boundary+'--';
 var bytes=Utilities.newBlob(start).getBytes()
   .concat(blob.getBytes(),Utilities.newBlob(end).getBytes());
 var r=UrlFetchApp.fetch('https://www.googleapis.com/upload/youtube/v3/videos'
   +'?uploadType=multipart&part=snippet,status',{
   method:'post',payload:bytes,muteHttpExceptions:true,
   contentType:'multipart/related; boundary='+boundary,
   headers:{Authorization:'Bearer '+youtubeToken}
 });
 var v;try{v=JSON.parse(r.getContentText());}
 catch(e){throw Error('YouTube returned unreadable HTTP '+r.getResponseCode());}
 if(r.getResponseCode()>=300||v.error||!v.id)
   throw Error('YouTube API '+r.getResponseCode()+': '+
      (v.error&&v.error.message||'no post ID; check Studio before retry'));
 return {id:String(v.id),url:'https://www.youtube.com/watch?v='+encodeURIComponent(v.id)};
}
