import {NextRequest,NextResponse} from "next/server";
export const runtime="nodejs";
export async function POST(req:NextRequest){
 const apiKey=process.env.AI_API_KEY||process.env.GROQ_API_KEY;
 const endpoint=(process.env.AI_BASE_URL||"https://api.groq.com/openai/v1").replace(/\/$/,"");
 const model=process.env.AI_MODEL||process.env.GROQ_MODEL||"llama-3.1-8b-instant";
 if(!apiKey)return NextResponse.json({error:"AI belum dikonfigurasi. Tambahkan AI_API_KEY dan AI_BASE_URL di Environment Variables Vercel."},{status:503});
 try{const body=await req.json();const messages=Array.isArray(body.messages)?body.messages:[];const safe=messages.filter((m:any)=>["user","assistant"].includes(m?.role)&&typeof m?.content==="string").slice(-10).map((m:any)=>({role:m.role,content:m.content.slice(0,2500)}));if(!safe.length)return NextResponse.json({error:"Masukkan pertanyaan terlebih dahulu."},{status:400});
 const r=await fetch(`${endpoint}/chat/completions`,{method:"POST",headers:{Authorization:`Bearer ${apiKey}`,"Content-Type":"application/json"},body:JSON.stringify({model,temperature:.35,max_tokens:700,messages:[{role:"system",content:"Kamu METEORA AI, asisten berbahasa Indonesia untuk monitoring cuaca dan IoT. Jawab ringkas, jelas, praktis. Jangan mengaku melihat data sensor live kecuali data disertakan. Bedakan pengukuran aktual, simulasi, dan prediksi. Beri peringatan jika data tidak cukup."},...safe]})});
 const data=await r.json();if(!r.ok)return NextResponse.json({error:data?.error?.message||"Provider AI menolak permintaan. Periksa endpoint, model, dan API key."},{status:r.status===429?429:502});const reply=data?.choices?.[0]?.message?.content;if(typeof reply!=="string"||!reply.trim())return NextResponse.json({error:"AI tidak memberikan jawaban."},{status:502});return NextResponse.json({reply:reply.trim()});
 }catch{return NextResponse.json({error:"Koneksi AI gagal. Coba lagi."},{status:500})}
}
