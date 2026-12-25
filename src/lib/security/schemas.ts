import { z } from 'zod';

import { MAX_CHAT_MESSAGES, MAX_CHAT_MESSAGE_CHARS } from '@/lib/ai/chatHistory';

export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export const askRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(MAX_CHAT_MESSAGE_CHARS),
      })
    )
    .max(MAX_CHAT_MESSAGES)
    .optional(),
  query: z.string().trim().min(1).max(MAX_CHAT_MESSAGE_CHARS).optional(),
  stream: z.boolean().optional(),
});

export const contactRequestSchema = z.object({
  name: z.string().trim().min(1, 'Please fill in your name, email, and message.').max(120),
  email: z.string().trim().email('Please provide a valid email address.').max(160),
  phone: z.string().trim().max(40).optional().default(''),
  companyName: z.string().trim().max(140).optional(),
  company: z.string().trim().max(140).optional(),
  service: z.string().trim().max(120).optional().default('General Inquiry'),
  message: z.string().trim().min(1, 'Please fill in your name, email, and message.').max(3000),
  website: z.string().trim().max(200).optional().default(''),
});

const hexColorField = z
  .string()
  .trim()
  .max(20)
  .refine((v) => v === '' || HEX_COLOR_RE.test(v), 'Color must be a #RRGGBB hex value.');

export const generateDemoSchema = z.object({
  businessName: z.string().trim().min(1, 'Business Name and Industry are required.').max(80),
  industry: z.string().trim().min(1, 'Business Name and Industry are required.').max(60),
  description: z.string().trim().max(400).optional().default(''),
  services: z.string().trim().max(300).optional().default(''),
  contact: z.string().trim().max(120).optional().default(''),
  referenceUrl: z.string().trim().max(300).optional().default(''),
  referenceMode: z.enum(['preserve', 'rewrite']).optional().default('preserve'),
  primaryColor: hexColorField.optional().default('#2563eb'),
  accentColor: hexColorField.optional().default('#06b6d4'),
  theme: z.enum(['light', 'dark']).default('light'),
});

export function normalizeHex(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : fallback;
}
