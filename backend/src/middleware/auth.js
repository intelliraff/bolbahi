import jwt from 'jsonwebtoken';
export function authenticate(req,res,next){
 const token=req.headers.authorization?.replace(/^Bearer\s+/i,'');
 if(!token) return res.status(401).json({error:'Please sign in to continue.'});
 try { req.user=jwt.verify(token, process.env.JWT_SECRET || 'development-only-change-me'); next(); }
 catch { return res.status(401).json({error:'Your session expired. Please sign in again.'}); }
}
