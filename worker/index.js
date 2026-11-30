const jsonHeaders={"Content-Type":"application/json; charset=utf-8"};
function json(data,status=200,extra={}){return new Response(JSON.stringify(data),{status,headers:{...jsonHeaders,...extra}})}
function corsHeaders(origin,allowedOrigin){return {"Access-Control-Allow-Origin":origin===allowedOrigin?allowedOrigin:"null","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, X-Admin-Key","Access-Control-Max-Age":"86400","Vary":"Origin"}}
function timingSafeEqual(a,b){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get("Origin")||"",cors=corsHeaders(origin,env.ALLOWED_ORIGIN||"");
 if(request.method==="OPTIONS"){if(origin&&origin!==env.ALLOWED_ORIGIN)return new Response(null,{status:403,headers:cors});return new Response(null,{status:204,headers:cors})}
 if(url.pathname==="/"||url.pathname==="/health"){
  if(request.method!=="GET")return json({ok:false,error:"Method not allowed"},405,cors);
  const configured=Boolean(env.BOT_TOKEN&&env.ADMIN_KEY&&env.CHANNEL_ID&&env.ALLOWED_ORIGIN);
  return json({ok:true,service:"telegram-publisher",configured},200,cors);
 }
 if(url.pathname!=="/api/send")return json({ok:false,error:"Not found"},404,cors);
 if(request.method!=="POST")return json({ok:false,error:"Method not allowed"},405,cors);
 if(!origin||origin!==env.ALLOWED_ORIGIN)return json({ok:false,error:"Origin is not allowed."},403,cors);
 if(!env.BOT_TOKEN||!env.CHANNEL_ID||!env.ADMIN_KEY)return json({ok:false,error:"Worker secrets are not configured."},500,cors);
 const suppliedKey=request.headers.get("X-Admin-Key")||"";
 if(!timingSafeEqual(suppliedKey,env.ADMIN_KEY))return json({ok:false,error:"Access denied. Check ADMIN_KEY."},401,cors);
 let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid JSON."},400,cors)}
 const html=typeof body.html==="string"?body.html:"";
 if(!html.trim()||html.length>3900)return json({ok:false,error:"Message is empty or too long (max 3900 characters)."},400,cors);
 try{
  const telegramResponse=await fetch("https://api.telegram.org/bot"+env.BOT_TOKEN+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:env.CHANNEL_ID,text:html,parse_mode:"HTML",disable_web_page_preview:true,disable_notification:true})});
  const result=await telegramResponse.json();
  if(!telegramResponse.ok||!result.ok)return json({ok:false,error:result.description||"Telegram API error."},502,cors);
  const sent=result.result||{};
  return json({ok:true,message_id:sent.message_id,chat:{id:sent.chat?.id,title:sent.chat?.title||"",username:sent.chat?.username||""},date:sent.date||null},200,cors);
 }catch{return json({ok:false,error:"Could not reach Telegram API from Worker."},502,cors)}
}};