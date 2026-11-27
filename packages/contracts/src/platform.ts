import { z } from 'zod';
import { uuidSchema } from './common';

export const platformOrganisationSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  practiceCount: z.number().int(),
  userCount: z.number().int(),
  createdAt: z.string(),
  /** True for the organisation the platform owner's own account belongs to. */
  isHome: z.boolean(),
  /** True when this session is currently acting in this organisation. */
  isActive: z.boolean(),
});
export type PlatformOrganisation = z.infer<typeof platformOrganisationSchema>;

export const createOrganisationRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
});
export type CreateOrganisationRequest = z.infer<typeof createOrganisationRequestSchema>;
