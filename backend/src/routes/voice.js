import { Router } from 'express';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { pool } from '../database/pool.js';

const router=Router();
const languageCodes={en:'en-IN',hi:'hi-IN',te:'te-IN'};
async function transcribeWithWhisper(audio,language){
 const whisperUrl=(process.env.WHISPER_URL||'http://whisper:5000/transcribe').replace(/\/$/,'');
 const response=await fetch(whisperUrl,{method:'POST',headers:{'Content-Type':'audio/wav','X-Voice-Language':language},body:audio,signal:AbortSignal.timeout(180000)});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(result.error||'Whisper could not transcribe this recording.');
 if(typeof result.transcript!=='string'||!result.transcript.trim())throw new Error('Whisper returned an empty transcript.');
 return {transcript:result.transcript.trim(),language:result.language||language};
}
async function transcribeWithSarvam(audio,language,userId){
 const customers=await pool.query('SELECT name FROM customers WHERE user_id=$1 ORDER BY created_at DESC LIMIT 45',[userId]);
 const form=new FormData();
 form.append('file',new Blob([audio],{type:'audio/wav'}),'bolbahi-recording.wav');
 form.append('model','saaras:v4');form.append('mode','codemix');form.append('language_code',languageCodes[language]);
 const keyterms=['BolBahi','rupees','udhaar',...customers.rows.map(row=>row.name)].filter((value,index,array)=>value&&array.indexOf(value)===index).slice(0,50);
 form.append('keyterms',JSON.stringify(keyterms));
 const response=await fetch('https://api.sarvam.ai/speech-to-text',{method:'POST',headers:{'api-subscription-key':process.env.SARVAM_API_KEY},body:form,signal:AbortSignal.timeout(30000)});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(response.status===403?'Sarvam rejected the API key.':response.status===429?'Sarvam is busy.':'Sarvam could not transcribe this recording.');
 if(typeof result.transcript!=='string'||!result.transcript.trim())throw new Error('Sarvam returned an empty transcript.');
 return {transcript:result.transcript.trim(),language:result.language_code||languageCodes[language]};
}
router.post('/transcribe',authenticate,rateLimit({windowMs:15*60*1000,limit:40,standardHeaders:true,legacyHeaders:false}),express.raw({type:['audio/wav','audio/x-wav'],limit:'20mb'}),async(req,res)=>{
 try{
  if(!Buffer.isBuffer(req.body)||req.body.length<44)return res.status(400).json({error:'The recording is empty or is not a WAV audio file.'});
  if(req.body.toString('ascii',0,4)!=='RIFF'||req.body.toString('ascii',8,12)!=='WAVE')return res.status(400).json({error:'The recording must be a WAV file.'});
  const language=z.enum(['en','hi','te']).catch('en').parse(String(req.headers['x-voice-language']||'en'));
  const provider=process.env.VOICE_TRANSCRIPTION_PROVIDER||'auto';
  if(provider==='whisper')return res.json(await transcribeWithWhisper(req.body,language));
  if(!process.env.SARVAM_API_KEY){
   if(provider==='sarvam')return res.status(503).json({error:'Add SARVAM_API_KEY to .env to enable Sarvam transcription.'});
   return res.json(await transcribeWithWhisper(req.body,language));
  }
  try{return res.json(await transcribeWithSarvam(req.body,language,req.user.id));}
  catch(error){
   console.warn('Sarvam transcription failed; trying Whisper:',error.message);
   if(provider==='sarvam')return res.status(error.message.includes('busy')?429:502).json({error:`${error.message} Please try again.`});
   return res.json(await transcribeWithWhisper(req.body,language));
  }
 }catch(error){console.error('Voice transcription request failed:',error.name==='TimeoutError'?'Transcription request timed out':error.message);res.status(error.name==='TimeoutError'?504:502).json({error:error.name==='TimeoutError'?'Transcription took too long. Please try a shorter recording.':'Could not transcribe this recording. Check the voice service and try again.'});}
});
export default router;
