import { pool } from '../database/pool.js';
const norm=s=>s.toLowerCase().replace(/[₹,]/g,' ');
function fallbackParse(text){
 const t=norm(text), amountMatch=t.match(/(?:rs\.?|rupees?|₹)?\s*(\d+(?:\.\d{1,2})?)/i), amount=amountMatch?Number(amountMatch[1]):null;
 const repaymentName=text.match(/^\s*([\p{L}][\p{L}.'-]*(?:\s+[\p{L}][\p{L}.'-]*){0,2})\s+(?:gave|returned|repaid|sent|transferred)\s+(?:(?:me|back)\s+)*(?:back\s+)?(?:₹\s*|rs\.?\s*|rupees?\s+)?\d/iu)
  || text.match(/^\s*([\p{L}][\p{L}.'-]*(?:\s+[\p{L}][\p{L}.'-]*){0,2})\s+paid\s+(?:(?:me|back)\s+)*(?:₹\s*|rs\.?\s*|rupees?\s+)?\d/iu);
 const nameMatch=repaymentName
  || text.match(/^\s*how much (?:does|is)\s+([\p{L}][\p{L}.'-]*(?:\s+[\p{L}][\p{L}.'-]*){0,2}?)\s+(?:still\s+)?(?:owe|owes)\b/iu)
  || text.match(/^\s*([\p{L}][\p{L}.'-]*(?:\s+[\p{L}][\p{L}.'-]*){0,2}?)\s+(?:still\s+)?(?:owe|owes)\b/iu)
  || text.match(/(?:from|to|for|customer|ki|ko|of|pending\s+from)\s+([\p{L}][\p{L}\s.'-]{0,35}?)(?=\s+(?:bought|buy|paid|pay|owe|owes|on|worth|rupees?|rs|₹|for|udhaar|credit|ke|ka|ki|par)|[,.!?]|$)/iu)
  || text.match(/^\s*([\p{L}][\p{L}.'-]*(?:\s+[\p{L}][\p{L}.'-]*){0,2})\s+(?:bought|purchased|paid|owes)/iu)
  || text.match(/^\s*([\p{L}][\p{L}.'-]*)\s+ki\s+\d/iu)
  || text.match(/(?:owe|owes|balance\s+(?:for|of))\s+([\p{L}][\p{L}.'-]*(?:\s+[\p{L}][\p{L}.'-]*){0,2})/iu);
 let intent='unknown';
 if(/who owes.*(?:most|highest)|who owes|सबसे ज्यादा|ఎవరికి.*ఎక్కువ/.test(t))intent='report';
 else if(/\b(owe|owes|pending|balance|how much.*(?:owe|pending)|kitna.*(?:baaki|udhaar)|कितना.*बाकी|ఎంత.*బాకీ)\b/.test(t))intent='balance';
 else if(/\b(total sales|sales today|earn today|collected today|expenses? (?:this month|today|monthly)|this month|report|how much did i earn|कितनी बिक्री|మొత్తం అమ్మకాలు)\b/.test(t)||/इस महीने.*खर्च|ఈ నెల.*ఖర్చు|ఈ నెల.*అమ్మకాలు|इस महीने.*बिक्री/.test(t))intent='report';
 else if(/\b(expense|spent|paid for|electricity|transport|stock kharid|kharch|खर्च|ఖర్చు)\b/.test(t))intent='expense';
 else if(/\b(collect|received|repaid|repayment|paid me|paid back|returned|gave back|gave me|jama|vasool|वापस|दिया|చెల్లించాడు)\b/.test(t)||/^[\p{L}].*\b(?:paid\s+(?:me\s+)?(?:back\s+)?|gave\s+(?:(?:me|back)\s+)*|returned\s+|sent\s+|transferred\s+)\s*(?:₹\s*|rs\.?\s*|rupees?\s+)?\d/iu.test(text))intent='repayment';
 else if(/\b(bought|purchase|sold|sale|udhaar|credit|cash sale|upi|खरीदा|उधार|అప్పు|కొన్నాడు)\b/.test(t))intent='sale';
 else if(/\b(yes|confirm|save it|do it|हाँ|హా|अवును)\b/.test(t))intent='confirm';
 const customer=nameMatch?.[1]?.trim().replace(/\s+/g,' ')||null;
 const description=text.replace(amountMatch?.[0]||'','').trim();
 return {intent,amount,customer,description,paymentMethod:/\bupi\b/.test(t)?'upi':(/cash|नकद|నగదు/.test(t)?'cash':(/udhaar|credit|उधार|అప్పు/.test(t)?'credit':null)),category:/electric/.test(t)?'Utilities':/transport/.test(t)?'Transport':/stock|grocer/.test(t)?'Stock':'Other'};
}
export async function parseMessage(text, language='en'){
 const fallback=fallbackParse(text);
 if(!process.env.GEMINI_API_KEY)return fallback;
 try {
  const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL||'gemini-3.8-flash'}:generateContent?key=${process.env.GEMINI_API_KEY}`,{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(15000),body:JSON.stringify({system_instruction:{parts:[{text:'Extract shop bookkeeping intent. Return JSON only with intent (sale, repayment, expense, balance, report, confirm, unknown), amount (number or null), customer (name or null), description, paymentMethod (cash, upi, credit, or null), category. Never calculate balances or invent amounts. For questions classify intent only.'}]},contents:[{parts:[{text:`Language: ${language}. Message: ${text}`}]}],generationConfig:{responseMimeType:'application/json',temperature:0}})});
  if(!response.ok) throw new Error(`Gemini HTTP ${response.status}`);
  const data=await response.json(), parsed=JSON.parse(data.candidates?.[0]?.content?.parts?.[0]?.text||'{}');
  return {...fallback,...parsed,intent:fallback.intent==='repayment'?fallback.intent:(parsed.intent||fallback.intent),amount:parsed.amount??fallback.amount,customer:parsed.customer||fallback.customer};
 } catch(error){console.warn('Gemini unavailable; using local parser:',error.message);return fallback;}
}
export async function getCustomer(userId,name){const r=await pool.query('SELECT id,name FROM customers WHERE user_id=$1 AND lower(name)=lower($2)',[userId,name]);return r.rows[0]||null;}
export async function financialAnswer(userId, parsed, language='en'){
 const t=parsed.text?.toLowerCase()||'';
 if(parsed.intent==='balance'){
  if(parsed.customer){const customer=await getCustomer(userId,parsed.customer);if(!customer)return {reply:language==='hi'?`${parsed.customer} ग्राहक नहीं मिले। पहले Customers में जोड़ें।`:language==='te'?`${parsed.customer} కస్టమర్ కనిపించలేదు. ముందుగా Customers లో చేర్చండి.`:`I couldn't find ${parsed.customer}. Add them in Customers first.`,needsClarification:false};const r=await pool.query(`SELECT COALESCE(SUM(CASE WHEN transaction_type='sale' AND payment_method='credit' THEN amount ELSE 0 END)-SUM(CASE WHEN transaction_type='repayment' THEN amount ELSE 0 END),0) AS balance FROM transactions WHERE user_id=$1 AND customer_id=$2`,[userId,customer.id]);const amount=Number(r.rows[0].balance).toFixed(2);return {reply:language==='hi'?`${customer.name} का बकाया ₹${amount} है।`:language==='te'?`${customer.name} బాకీ ₹${amount}.`:`${customer.name}'s outstanding balance is ₹${amount}.`,needsClarification:false};}
  const r=await pool.query(`SELECT COALESCE(SUM(CASE WHEN transaction_type='sale' AND payment_method='credit' THEN amount ELSE 0 END)-SUM(CASE WHEN transaction_type='repayment' THEN amount ELSE 0 END),0) AS balance FROM transactions WHERE user_id=$1`,[userId]);const amount=Number(r.rows[0].balance).toFixed(2);return {reply:language==='hi'?`ग्राहकों से कुल बकाया ₹${amount} है।`:language==='te'?`కస్టమర్ల నుంచి మొత్తం బాకీ ₹${amount}.`:`Total customer credit outstanding is ₹${amount}.`,needsClarification:false};
 }
 const month=/month|monthly|this month|इस महीने|ఈ నెల/.test(t);
 const period=month?`date_trunc('month', now())`:`CURRENT_DATE`;
 if(/who owes|most|सबसे ज्यादा|ఎక్కువ/.test(t)){const r=await pool.query(`SELECT c.name, SUM(CASE WHEN t.transaction_type='sale' AND t.payment_method='credit' THEN t.amount ELSE 0 END)-SUM(CASE WHEN t.transaction_type='repayment' THEN t.amount ELSE 0 END) AS balance FROM transactions t JOIN customers c ON c.id=t.customer_id WHERE t.user_id=$1 GROUP BY c.name HAVING SUM(CASE WHEN t.transaction_type='sale' AND t.payment_method='credit' THEN t.amount ELSE 0 END)>SUM(CASE WHEN t.transaction_type='repayment' THEN t.amount ELSE 0 END) ORDER BY balance DESC LIMIT 1`,[userId]);const reply=r.rows[0]?(language==='hi'?`${r.rows[0].name} पर सबसे ज़्यादा ₹${Number(r.rows[0].balance).toFixed(2)} बकाया है।`:language==='te'?`${r.rows[0].name} నుంచి అత్యధిక బాకీ ₹${Number(r.rows[0].balance).toFixed(2)}.`:`${r.rows[0].name} owes the most: ₹${Number(r.rows[0].balance).toFixed(2)}.`):(language==='hi'?'किसी ग्राहक का उधार बाकी नहीं है।':language==='te'?'కస్టమర్ల నుంచి బాకీ లేదు.':'No customers currently have pending credit.');return {reply,needsClarification:false};}
 const [sales,expenses,collected]=await Promise.all([
  pool.query(`SELECT COALESCE(SUM(amount),0) n FROM transactions WHERE user_id=$1 AND transaction_type='sale' AND created_at >= ${period}`,[userId]),
  pool.query(`SELECT COALESCE(SUM(amount),0) n FROM expenses WHERE user_id=$1 AND created_at >= ${period}`,[userId]),
  pool.query(`SELECT COALESCE(SUM(amount),0) n FROM transactions WHERE user_id=$1 AND transaction_type='repayment' AND created_at >= ${period}`,[userId])
 ]);
 const sale=Number(sales.rows[0].n).toFixed(2),expense=Number(expenses.rows[0].n).toFixed(2),collection=Number(collected.rows[0].n).toFixed(2);const reply=language==='hi'?`${month?'इस महीने':'आज'}: बिक्री ₹${sale}, खर्च ₹${expense}, और वसूली ₹${collection}।`:language==='te'?`${month?'ఈ నెల':'ఈరోజు'}: అమ్మకాలు ₹${sale}, ఖర్చులు ₹${expense}, వసూళ్లు ₹${collection}.`:`${month?'This month':'Today'}: sales ₹${sale}, expenses ₹${expense}, and collections ₹${collection}.`;return {reply,needsClarification:false};
}
