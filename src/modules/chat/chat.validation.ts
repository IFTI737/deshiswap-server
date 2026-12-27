import { z } from 'zod';

/** The browser keeps the conversation and sends the last few turns with every message. */
export const chatMessageSchema = z.strictObject({
  message: z.string().trim().min(1, 'Write a message first').max(500, 'Please keep your message under 500 characters'),
  history: z
    .array(z.strictObject({ role: z.enum(['user', 'assistant']), text: z.string().trim().min(1).max(1500) }))
    .max(8)
    .default([]),
});

export type ChatMessageInput = z.infer<typeof chatMessageSchema>;
export type ChatTurn = ChatMessageInput['history'][number];
