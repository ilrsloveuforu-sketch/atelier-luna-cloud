const CHAT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
const TTS_MODELS = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"];
const TTS_VOICES = new Set(["Kore","Leda","Aoede","Zephyr","Despina","Achernar","Callirrhoe","Laomedeia"]);
const MAX_HISTORY = 20;
const MAX_IMAGE_BASE64 = 7 * 1024 * 1024;
const JSON_HEADERS = {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:JSON_HEADERS});}
function isModelUnavailable(status,data){
 const message=String(data?.error?.message||"").toLowerCase();
 return status===404 || (status===400 && /(model|generatecontent|not found|not supported|unsupported)/.test(message));
}
async function callGemini(env,model,payload){
 const url=`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
 const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
 const data=await response.json().catch(()=>({}));
 return {response,data};
}
export async function onRequestPost({request,env}){
 try{
  if(!env.GEMINI_API_KEY)return json({error:"На сервере ещё не настроен ключ Gemini API."},503);
  if(!env.LUNA_ACCESS_CODE)return json({error:"Владелец сайта ещё не настроил код доступа."},503);
  const body=await request.json();
  if(String(body.accessCode||"")!==env.LUNA_ACCESS_CODE)return json({error:"Неверный код доступа."},401);
  if(body.action==="diagnose"){
   const model=CHAT_MODELS[0];
   const url=`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
   const probe=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contents:[{role:"user",parts:[{text:"Ответь одним словом: работает."}]}],generationConfig:{maxOutputTokens:16}})});
   const result=await probe.json().catch(()=>({}));
   if(!probe.ok)return json({ok:false,stage:"generateContent",model,httpStatus:probe.status,status:result?.error?.status||"",error:result?.error?.message||"Gemini не вернул описание ошибки."},503);
   const answer=(result.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("").trim();
   if(!answer)return json({ok:false,stage:"generateContent",model,httpStatus:probe.status,error:"Gemini принял запрос, но не вернул текст."},503);
   return json({ok:true,model,message:"Связь с Gemini работает.",sample:answer});
  }
  if(body.action==="tts"){
   const text=String(body.text||"").trim().slice(0,3500);
   if(!text)return json({error:"Нет текста для озвучивания."},400);
   const voice=TTS_VOICES.has(body.voice)?body.voice:"Kore";
   let lastError="Gemini TTS временно недоступен.";
   for(const model of TTS_MODELS){
    const {response,data}=await callGemini(env,model,{
     contents:[{role:"user",parts:[{text,speechMetadata:{style:"Speak Russian naturally, warmly and expressively, like a friendly young female art tutor. Clear pronunciation, gentle and lively intonation."}}]}],
     generationConfig:{responseModalities:["AUDIO"],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:voice}}}}
    });
    if(response.ok){
     const audioPart=(data.candidates?.[0]?.content?.parts||[]).find(p=>p.inlineData?.data);
     if(audioPart)return json({audio:audioPart.inlineData.data,mimeType:audioPart.inlineData.mimeType||"audio/wav",voice,model});
     lastError="Gemini не вернул аудиоданные.";
    }else{
     lastError=data?.error?.message||`Gemini TTS вернул ошибку ${response.status}`;
     if(![429,500,502,503,504].includes(response.status)&&!isModelUnavailable(response.status,data))break;
    }
   }
   return json({error:lastError},503);
  }
  const contents=Array.isArray(body.contents)?body.contents.slice(-MAX_HISTORY):[];
  if(!contents.length||!contents.some(x=>x.role==="user"))return json({error:"Напиши сообщение для Луны."},400);
  const safeContents=[];
  for(const item of contents){
   const role=item?.role==="model"?"model":"user",parts=[];
   for(const part of (Array.isArray(item?.parts)?item.parts:[])){
    if(typeof part?.text==="string")parts.push({text:part.text.slice(0,5000)});
    else if(part?.inlineData?.data){
     const mimeType=String(part.inlineData.mimeType||"").toLowerCase(),data=String(part.inlineData.data);
     if(!["image/png","image/jpeg","image/webp"].includes(mimeType))return json({error:"Поддерживаются только PNG, JPG и WebP."},400);
     if(data.length>MAX_IMAGE_BASE64)return json({error:"Изображение слишком большое для анализа. Уменьши его до 5 МБ."},413);
     parts.push({inlineData:{mimeType,data}});
    }
   }
   if(parts.length)safeContents.push({role,parts});
  }
  if(!safeContents.some(x=>x.role==="user"))return json({error:"Не удалось прочитать сообщение."},400);
  const systemInstruction=String(body.system||"Ты Луна, дружелюбная наставница по рисованию. Отвечай по-русски.").slice(0,3000);
  let lastError="Модель временно недоступна.";
  for(const model of CHAT_MODELS){
   const {response,data}=await callGemini(env,model,{systemInstruction:{parts:[{text:systemInstruction}]},contents:safeContents,generationConfig:{maxOutputTokens:1100}});
   if(response.ok){
    const answer=(data.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("\n").trim();
    if(answer)return json({text:answer,model});
    lastError="Модель не вернула текст. Попробуй ещё раз.";
   }else{
    lastError=data?.error?.message||`Gemini API вернул ошибку ${response.status}`;
    if(![429,500,502,503,504].includes(response.status)&&!isModelUnavailable(response.status,data))break;
   }
  }
  return json({error:lastError},503);
 }catch(error){return json({error:error?.message||"Внутренняя ошибка."},500);}
}
