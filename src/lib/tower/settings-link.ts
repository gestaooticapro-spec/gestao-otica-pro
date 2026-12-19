import { z } from 'zod'

const weight = z.number().int().min(0).max(5)
const level = z.enum(['baixo', 'medio', 'alto'])
const name = z.string().min(1).max(300)
const booleans = z.record(z.string(), z.boolean())
export const settingsSchema = z.object({
  base: z.string().regex(/^[a-f0-9]{64}$/),
  menu: z.object({ experiences: booleans, information: booleans, interface: booleans }),
  installedVersionIds: z.array(z.string().uuid()).max(100),
  ai: z.object({
    lab_preferences: z.array(z.object({ versionId: z.string().uuid(), laboratorio: name, weight })).max(100),
    rigid_laboratories: z.array(name).max(2),
    store_profile: z.object({
      investment_profile: z.enum(['economico','equilibrado','premium']),
      tech_adoption: level, aesthetic_priority: level,
    }),
    category_brand_preferences: z.record(z.string(), z.array(z.object({ brand: name, weight }))),
  }),
})
export type TowerSettings = z.infer<typeof settingsSchema>
export type CatalogOption = { versionId: string; laboratorio: string; versao: string; publishedAt?: string | null }
export type SettingsView = TowerSettings & {
  installed: CatalogOption[]
  brands: {category: string; categoryLabel: string; brands: string[]}[]
}
export const nextDevicePhases: Record<string, string> = { connect: 'key', verify: 'ready', apply: 'saved' }
export const nextPortalPhases: Record<string, string> = { key: 'verify', ready: 'apply', saved: 'apply' }
