const corsHeaders=(origin,allowedOrigin)=>({"Access-Control-Allow-Origin":origin===allowedOrigin?allowedOrigin:"null","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, X-Admin-Key","Access-Control-Max-Age":"86400","Vary":"Origin"});
export default {async fetch(request,env){
 const origin=request.headers.get("Origin")||"",cors=corsHeaders(origin,env.ALLOWED_ORIGIN||"");
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 const url=new URL(request.url),headers={...cors,"Content-Type":"application/json; charset=utf-8"},reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(url.pathname!=="/api/send"||request.method!=="POST")return reply({ok:false,error:"Not found"},404);
 if(!env.BOT_TOKEN||!env.CHANNEL_ID||!env.ADMIN_KEY)return reply({ok:false,error:"Worker secrets are not configured."},500);
 if(!origin||origin!==env.ALLOWED_ORIGIN)return reply({ok:false,error:"Origin is not allowed."},403);
 const suppliedKey=request.headers.get("X-Admin-Key")||"";
 if(suppliedKey.length!==env.ADMIN_KEY.length||!timingSafeEqual(suppliedKey,env.ADMIN_KEY))return reply({ok:false,error:"Access denied. Check ADMIN_KEY."},401);
 let body;try{body=await request.json()}catch{return reply({ok:false,error:"Invalid JSON."},400)}
 const html=typeof body.html==="string"?body.html:"";if(!html||html.length>3900)return reply({ok:false,error:"Message is empty or too long (max 3900 characters)."},400);
 try{const telegramResponse=await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:env.CHANNEL_ID,text:html,parse_mode:"HTML",disable_web_page_preview:true})});const result=await telegramResponse.json();if(!telegramResponse.ok||!result.ok)return reply({ok:false,error:result.description||"Telegram API error."},502);return reply({ok:true,message_id:result.result?.message_id})}
 catch{return reply({ok:false,error:"Could not reach Telegram API from Worker."},502)}
}};
function timingSafeEqual(a,b){let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}