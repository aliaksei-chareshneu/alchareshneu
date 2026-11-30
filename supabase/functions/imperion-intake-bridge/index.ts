import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.112.3";

/**
 * Privileged, pull-only Google Apps Script intake bridge.
 * Credentials live in Supabase Vault and Google Script Properties, NEVER in
 * public registration pages, source control or a spreadsheet cell.
 */
const S_URL=Deno.env.get("SUPABASE_URL")||"";
const S_KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const HEADER={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"};
function reply(value:unknown,status=200):Response{
  return new Response(JSON.stringify(value),{status,headers:HEADER});
}
function validIds(input:unknown):string[]|null{
  if(!Array.isArray(input)||input.length>100)return null;
  const ids=input.map(v=>typeof v==="string"?v:"");
  if(ids.some(id=>!/^[-0-9a-f]{36}$/i.test(id)))return null;
  return Array.from(new Set(ids));
}
Deno.serve(async (req:Request):Promise<Response>=>{
  if(!["GET","POST"].includes(req.method))return reply({error:"method_not_allowed"},405);
  if(!S_URL||!S_KEY)return reply({error:"server_configuration"},503);
  const auth=req.headers.get("authorization")||"";
  if(!auth.startsWith("Bearer ")||auth.length!==71)return reply({error:"unauthorized"},401);
  const key=auth.slice(7);
  if(!/^[0-9a-f]{64}$/i.test(key))return reply({error:"unauthorized"},401);
  const api=createClient(S_URL,S_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  // Legacy bound Google Script still works but MUST NOT ACK evidence updates.
  // V2 opt-in is enabled only after the live importer's in-place update is deployed.
  const proofProtocolV2=req.headers.get("x-imperion-intake-protocol")==="payment-v2";
  // Academy is strictly opt-in for the upgraded bound CRM importer.
  // Older existing GAS stays byte-for-byte compatible without the header.
  const academyProtocolV1=req.headers.get("x-imperion-intake-academy")==="v1";
  const verified=await api.rpc("verify_imperion_intake_bridge_token",{p_token:key});
  if(verified.error||verified.data!==true)return reply({error:"forbidden"},403);

  try{
    if(req.method==="GET"){
      const [rsvp,enquiry,b2b]=await Promise.all([
        (proofProtocolV2
          ? api.from("imperion_rsvp_submissions")
             .select("id,event_id,first_name,last_name,email,phone,age_group,guardian_name,guardian_phone,rsvp_status,safety_acknowledged,safety_version,photo_choice,marketing_requested,data_controller,language,source,status,created_at,retention_until,discovery_source,utm_source,utm_medium,utm_campaign,training_requested_tier,training_authorized_at,quoted_tier,quoted_base_czk,quoted_late_fee_czk,quoted_total_czk,quoted_confirmed_count,quoted_late_48h,payment_evidence_status,payment_evidence_received_at,bank_verified_at,payment_variable_symbol,fio_bank_review_code,payment_pdf_review_status")
             .or("crm_synced_at.is.null,and(payment_evidence_status.in.(PROOF_RECEIVED,BANK_VERIFIED),payment_crm_synced_at.is.null)")
          : api.from("imperion_rsvp_submissions")
             .select("id,event_id,first_name,last_name,email,phone,age_group,guardian_name,guardian_phone,rsvp_status,safety_acknowledged,safety_version,photo_choice,marketing_requested,data_controller,language,source,status,created_at,retention_until,discovery_source,utm_source,utm_medium,utm_campaign")
             .is("crm_synced_at",null))
          .neq("status","PAYMENT_DRAFT")
          .order("created_at",{ascending:true}).limit(40),
        api.from("imperion_rsvp_enquiries")
          .select("id,first_name,last_name,contact,contact_kind,visit_type,preferred_day,preferred_date,adult_confirmed,safety_acknowledged,safety_version,language,data_controller,source,status,created_at,retention_until")
          .is("crm_synced_at",null).order("created_at",{ascending:true}).limit(40),
        // OSVC enquiries are returned only to the existing privately authenticated CRM importer.
        api.from("imperion_b2b_inquiries")
          .select("id,created_at,company,contact_name,email,phone,offer,summary,budget_band,preferred_timeframe,team_size,source,status,retention_until")
          .neq("offer","MEDIA_SPONSOR") // Temporary isolation: deployed GAS importer lacks this offer until separately updated.
          .is("crm_synced_at",null).order("created_at",{ascending:true}).limit(40),
      ]);
      if(rsvp.error||enquiry.error||b2b.error)throw Error("pending read");
      const academy=academyProtocolV1
        ? await api.from("imperion_academy_inquiries")
           .select("id,created_at,first_name,email,product_code,goal,deadline,locale,utm_source,utm_medium,utm_campaign,source,status,retention_until")
           .is("crm_synced_at",null).order("created_at",{ascending:true}).limit(40)
        : null;
      if(academy?.error)throw Error("academy pending read");
      return reply({
        ok:true,protocol:"imperion-intake-bridge-v1",
        rsvps:rsvp.data||[],enquiries:enquiry.data||[],b2b:b2b.data||[],
        ...(academyProtocolV1?{academy:academy?.data||[]}:{}),
        max_per_type:40,read_only:true
      });
    }

    const length=Number(req.headers.get("content-length")||"0");
    if(length>10000)return reply({error:"payload_too_large"},413);
    const payload=await req.json().catch(()=>null);
    const rsvps=validIds(payload?.rsvps),enquiries=validIds(payload?.enquiries),
      b2b=validIds(payload?.b2b??[]), // Backwards-compatible ACK for older GAS clients.
      academy=academyProtocolV1?validIds(payload?.academy??[]):[];
    // Do not allow a legacy importer to silently acknowledge Academy rows.
    if(!academyProtocolV1&&Object.prototype.hasOwnProperty.call(payload||{},"academy"))
      return reply({error:"academy_protocol_required"},400);
    if(payload?.action!=="ack"||rsvps===null||enquiries===null||b2b===null||academy===null)
      return reply({error:"invalid_ack"},400);
    const now=new Date().toISOString();
    let ra=0,ea=0,ba=0,aa=0;
    if(rsvps.length){
      let q=api.from("imperion_rsvp_submissions").update({
        crm_synced_at:now,...(proofProtocolV2?{payment_crm_synced_at:now}:{})
      }).in("id",rsvps).neq("status","PAYMENT_DRAFT");
      q=proofProtocolV2?q.or("crm_synced_at.is.null,and(payment_evidence_status.in.(PROOF_RECEIVED,BANK_VERIFIED),payment_crm_synced_at.is.null)"):
        q.is("crm_synced_at",null);
      const out=await q.select("id");
      if(out.error)throw Error("rsvp ack");
      ra=out.data?.length||0;
    }
    if(enquiries.length){
      const out=await api.from("imperion_rsvp_enquiries").update({crm_synced_at:now})
        .in("id",enquiries).is("crm_synced_at",null).select("id");
      if(out.error)throw Error("enquiry ack");
      ea=out.data?.length||0;
    }
    if(b2b.length){
      const out=await api.from("imperion_b2b_inquiries").update({crm_synced_at:now})
        .in("id",b2b).is("crm_synced_at",null).select("id");
      if(out.error)throw Error("b2b ack");
      ba=out.data?.length||0;
    }
    if(academy.length){
      const out=await api.from("imperion_academy_inquiries")
        .update({crm_synced_at:now}).in("id",academy).is("crm_synced_at",null).select("id");
      if(out.error)throw Error("academy ack");
      aa=out.data?.length||0;
    }
    return reply({ok:true,acked:{rsvps:ra,enquiries:ea,b2b:ba,
      ...(academyProtocolV1?{academy:aa}:{})},idempotent:true});
  }catch(error){
    console.error("intake_bridge_error",error instanceof Error?error.message:"unknown");
    return reply({error:"intake_unavailable"},503);
  }
});
