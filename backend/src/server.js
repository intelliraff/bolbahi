import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import api from './routes/api.js';
import voice from './routes/voice.js';

const app=express();
app.use(helmet());
app.use(cors({origin:true}));
app.use(express.json({limit:'32kb'}));
app.use('/api/auth',rateLimit({windowMs:15*60*1000,limit:60,standardHeaders:true,legacyHeaders:false}));
app.get('/api/health',(_req,res)=>res.json({status:'ok'}));
app.use('/api/voice',voice);
app.use('/api',api);
app.use((err,_req,res,_next)=>{console.error(err);res.status(500).json({error:'Something went wrong. Please try again.'});});

const port=Number(process.env.PORT)||4000;
app.listen(port,'0.0.0.0',()=>console.log(`BolBahi API listening on ${port}`));
