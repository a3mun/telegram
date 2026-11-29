(() => {
"use strict";
const $=id=>document.getElementById(id);
const state={groups:[],htmlMessages:[],plainMessages:[],configs:[]};
const TAGS=["#فیلترشکن","#کانفیگ_رایگان","#v2ray","#v2rayng","#vpn","#اینترنت_آزاد","#کانفیگ_تست","#کانفیگ_جدید","#فیلترشکن_قوی","#vless","#vmess","#trojan","#سرور_رایگان","#آپدیت_کانفیگ","#کانفیگ_روز","#اینترنت_بدون_فیلتر","#کانفیگ_موبایل","#اندروید","#ios","#proxy"];
const OP_TAG={"ایرانسل":"#ایرانسل","مخابرات":"#مخابرات","رایتل":"#رایتل","همراه_اول":"#همراه_اول"};
function escapeHtml(s){return String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")}
function persianDate(){return new Intl.DateTimeFormat("fa-IR-u-ca-persian",{day:"numeric",month:"long"}).format(new Date())}
function extractConfigs(raw){
 const normalized=raw.replace(/\\+(?=:\/\/)/g,"");
 const starts=[...normalized.matchAll(/(?:vmess|vless|trojan|ss):\/\//gi)],found=[];
 for(let i=0;i<starts.length;i++){const begin=starts[i].index,end=i+1<starts.length?starts[i+1].index:normalized.length;let item=normalized.slice(begin,end).trim().replace(/[),،؛;]+$/g,"");item=item.replace(/^["'<]+|[>"']+$/g,"");if(item&&!found.includes(item))found.push(item)}
 return found;
}
function pickTags(){const pool=[...TAGS],picked=[];for(let i=0;i<5&&pool.length;i++){const index=Math.floor(Math.random()*pool.length);picked.push(pool.splice(index,1)[0])}return picked}
function buildOne(configs,startNumber,date,operator,channelTitle){
 const opTag=OP_TAG[operator]||"#ایرانسل",channel=channelTitle.trim()||"V2Ray Configs",channelId="@v2rayng_configsss",lines=[],htmlLines=[];
 configs.forEach((config,i)=>{const number=startNumber+i,meta=`${opTag} #تست_شده | ${date} | ${channel} (${number})`;lines.push(`❯ ${config}\n${meta}`);htmlLines.push(`<blockquote>${escapeHtml(config)}</blockquote>\n${escapeHtml(meta)}`)});
 const tags=pickTags(),footer=`${tags.join(" ")}\n${channelId}`;lines.push(footer);htmlLines.push(`${tags.map(escapeHtml).join(" ")}\n${channelId}`);return {plain:lines.join("\n\n"),html:htmlLines.join("\n\n")};
}
function splitIntoGroups(configs,operator,channelTitle,date,firstNumber){
 const result=[];let current=[],number=firstNumber;
 for(const config of configs){const candidate=[...current,config],built=buildOne(candidate,number,date,operator,channelTitle);
 if(candidate.length>8||(current.length&&built.html.length>3900)){const ready=buildOne(current,number,date,operator,channelTitle);result.push({...ready,count:current.length});number+=current.length;current=[config]}else current=candidate}
 if(current.length)result.push({...buildOne(current,number,date,operator,channelTitle),count:current.length});return result;
}
function renderMessages(){
 const host=$("messages");host.innerHTML="";
 if(!state.plainMessages.length){host.className="messages empty";host.textContent="هنوز پیامی ساخته نشده است.";return}
 host.className="messages";
 state.plainMessages.forEach((message,i)=>{const card=document.createElement("article");card.className="message";const head=document.createElement("div");head.className="message-head";head.textContent=`پیام ${i+1} · ${state.groups[i].count} کانفیگ`;const pre=document.createElement("pre");pre.textContent=message;const row=document.createElement("div");row.className="row";const copy=document.createElement("button");copy.className="secondary";copy.textContent="کپی پیام";copy.addEventListener("click",async()=>{await navigator.clipboard.writeText(message);copy.textContent="کپی شد ✓"});row.append(copy);card.append(head,pre,row);host.append(card)});
}
function build(){
 const configs=extractConfigs($("configsInput").value);
 if(!configs.length){$("parseStatus").textContent="کانفیگ معتبری پیدا نشد. لینک‌های vmess، vless، trojan یا ss را وارد کنید.";return}
 const date=persianDate(),key=`v2ray-seq-${new Intl.DateTimeFormat("en-CA").format(new Date())}`,first=Number(localStorage.getItem(key)||"0")+1,operator=$("operator").value,title=$("channelTitle").value,built=splitIntoGroups(configs,operator,title,date,first);
 state.configs=configs;state.plainMessages=built.map(x=>x.plain);state.htmlMessages=built.map(x=>x.html);state.groups=built;localStorage.setItem(key,String(first+configs.length-1));
 $("parseStatus").textContent=`${configs.length} کانفیگ شناسایی شد؛ شماره‌گذاری از ${first} شروع شد.`;$("countBadge").textContent=`${built.length} پیام · ${configs.length} کانفیگ`;$("copyAllBtn").disabled=false;$("sendAllBtn").disabled=false;renderMessages();
}
async function sendMessage(index){
 const workerUrl=$("workerUrl").value.trim().replace(/\/+$/,""),adminKey=$("adminKey").value;if(!workerUrl||!adminKey)throw new Error("آدرس Worker و کلید دسترسی را کامل کنید.");
 const response=await fetch(`${workerUrl}/api/send`,{method:"POST",headers:{"Content-Type":"application/json","X-Admin-Key":adminKey},body:JSON.stringify({html:state.htmlMessages[index]})}),data=await response.json().catch(()=>({}));
 if(!response.ok||!data.ok)throw new Error(data.error||`خطای ارسال (${response.status})`);return data;
}
$("buildBtn").addEventListener("click",build);
$("clearBtn").addEventListener("click",()=>{$("configsInput").value="";$("parseStatus").textContent=""});
$("copyAllBtn").addEventListener("click",async()=>{await navigator.clipboard.writeText(state.plainMessages.join("\n\n────────────\n\n"));$("sendStatus").textContent="همه پیام‌ها کپی شدند."});
$("sendAllBtn").addEventListener("click",async()=>{if(!state.htmlMessages.length)return;if(!confirm(`تمام ${state.htmlMessages.length} پیام به کانال ارسال شوند؟`))return;$("sendAllBtn").disabled=true;$("sendStatus").textContent="ارسال شروع شد…";try{for(let i=0;i<state.htmlMessages.length;i++){$("sendStatus").textContent=`در حال ارسال پیام ${i+1} از ${state.htmlMessages.length}…`;await sendMessage(i);if(i<state.htmlMessages.length-1)await new Promise(resolve=>setTimeout(resolve,1100))}$("sendStatus").textContent="همه پیام‌ها با موفقیت ارسال شدند ✓"}catch(error){$("sendStatus").textContent=`ارسال متوقف شد: ${error.message}`}finally{$("sendAllBtn").disabled=false}});
$("offlineBadge").textContent=navigator.onLine?"آنلاین":"آفلاین";window.addEventListener("online",()=>$("offlineBadge").textContent="آنلاین");window.addEventListener("offline",()=>$("offlineBadge").textContent="آفلاین");
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
})();