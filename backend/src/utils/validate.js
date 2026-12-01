import { z } from 'zod';
export const positiveAmount=z.coerce.number().positive().max(100000000).refine(v=>Number.isFinite(v), 'Enter a valid amount');
export const messageSchema=z.object({text:z.string().trim().min(1).max(1500), language:z.enum(['en','hi','te']).optional()});
