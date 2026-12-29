/** قيمة سطر كما يحسبها الخادم: الكمية × السعر بمنزلتين */
export const lineTotal = (
  quantity: number | null | undefined,
  unitPrice: number | null | undefined,
) => Math.round((quantity ?? 0) * (unitPrice ?? 0) * 100) / 100;
