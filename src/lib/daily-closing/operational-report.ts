import { z } from 'zod'

export const lostSaleSchema = z.object({
  client_type: z.string().default(''),
  approached_by: z.string().default(''),
  prescription_info: z.string().default(''),
  requested_lens: z.string().default(''),
  offered_lens: z.string().default(''),
  total_value: z.string().default(''),
  observations: z.string().default(''),
})

export const reportSchema = z.object({
  withdrawalAmount1: z.string().default(''),
  withdrawalAmount2: z.string().default(''),
  withdrawalAmount3: z.string().default(''),
  withdrawalObservations: z.string().default(''),
  smallExpenses: z.string().default(''),
  smallExpensesObservations: z.string().default(''),
  depositAmountCash: z.string().default(''),
  depositAmountCheck: z.string().default(''),
  finalCashAmount: z.string().default(''),
  finalCheckAmount: z.string().default(''),
  depositedBy: z.string().default(''),
  lunchCoveredBy: z.string().default(''),
  warrantyDetails: z.string().default(''),
  observations: z.string().default(''),
  revisedBy: z.string().default(''),
  hadWarranty: z.boolean().nullable().default(null),
  lostSales: z.array(lostSaleSchema).default([]),
})

export type OperationalReport = z.infer<typeof reportSchema>
