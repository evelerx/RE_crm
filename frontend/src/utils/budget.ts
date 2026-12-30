// Parses budgets the way Indian brokers write them into rupee amounts:
// "80L", "1.2 Cr", "80L - 1.2 Cr", "50 lakh", "75-90 L", "1 to 1.5 crore", "12500000".

const UNITS: Record<string, number> = {
  cr: 1e7,
  crs: 1e7,
  crore: 1e7,
  crores: 1e7,
  c: 1e7,
  l: 1e5,
  lac: 1e5,
  lacs: 1e5,
  lakh: 1e5,
  lakhs: 1e5,
  lk: 1e5,
  k: 1e3,
  thousand: 1e3,
};

type Part = { value: number; unit: number | null };

function parsePart(raw: string): Part | null {
  const match = raw.trim().match(/^(?:rs\.?|inr|₹)?\s*([\d,]*\.?\d+)\s*([a-z]*)\.?$/);
  if (!match) return null;
  const value = Number(match[1].replace(/,/g, ""));
  if (!Number.isFinite(value)) return null;
  const unitText = match[2];
  if (!unitText) return { value, unit: null };
  const unit = UNITS[unitText];
  return unit ? { value, unit } : null;
}

/** Returns [min, max] in rupees, or null when the text isn't a recognisable budget. */
export function parseBudgetRange(text: string | null | undefined): [number, number] | null {
  const cleaned = (text || "").toLowerCase().replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  const pieces = cleaned.split(/\s*(?:-|\bto\b)\s*/).filter(Boolean);
  if (pieces.length < 1 || pieces.length > 2) return null;
  const parts = pieces.map(parsePart);
  if (parts.some((part) => part === null)) return null;
  // "75-90 L": a unit given only on the last number applies to the earlier one too.
  const lastUnit = parts[parts.length - 1]!.unit;
  const amounts = parts.map((part) => part!.value * (part!.unit ?? lastUnit ?? 1));
  const min = Math.min(...amounts);
  const max = Math.max(...amounts);
  return min > 0 ? [min, max] : null;
}

/** Budget window widened by ±tolerance (0.2 = 20%). */
export function budgetWindow(text: string | null | undefined, tolerance = 0.2): [number, number] | null {
  const range = parseBudgetRange(text);
  if (!range) return null;
  return [range[0] * (1 - tolerance), range[1] * (1 + tolerance)];
}

export function formatInr(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return "-";
  if (amount >= 1e7) return `${+(amount / 1e7).toFixed(2)} Cr`;
  if (amount >= 1e5) return `${+(amount / 1e5).toFixed(2)} L`;
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}
