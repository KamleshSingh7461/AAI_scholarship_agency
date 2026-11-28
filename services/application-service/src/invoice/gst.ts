/** GST helpers for tax invoices: state codes, place of supply, tax split, financial year, amount in words. */

/** GST state / UT codes (first two digits of a GSTIN). */
export const GST_STATES: Record<string, string> = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
};

const ALIASES: Record<string, string> = {
  newdelhi: '07',
  nctofdelhi: '07',
  nationalcapitalterritoryofdelhi: '07',
  orissa: '21',
  pondicherry: '34',
  jammukashmir: '01',
  andamannicobar: '35',
  andamanandnicobar: '35',
  uttaranchal: '05',
  daman: '26',
  damananddiu: '26',
  dadranagarhaveli: '26',
  dadraandnagarhaveli: '26',
};

const key = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z]/g, '');

/** GST state code for a state name as typed in a profile ("Madhya Pradesh", "MP" is not guessed). */
export function stateCode(state: string | null | undefined): string | null {
  if (!state?.trim()) return null;
  const k = key(state);
  for (const [code, name] of Object.entries(GST_STATES)) if (key(name) === k) return code;
  return ALIASES[k] ?? null;
}

/**
 * Place of supply for services to an unregistered recipient (IGST Act s.12(2)(b)): the recipient's state when an
 * address is on record, otherwise the supplier's state. Same state → CGST + SGST; different → IGST.
 */
export function placeOfSupply(supplierCode: string, recipientState: string | null | undefined) {
  const code = stateCode(recipientState) ?? supplierCode;
  return { code, name: GST_STATES[code] ?? code, intra: code === supplierCode };
}

/** Splits the total tax (paise) into CGST/SGST halves or IGST. */
export function splitTax(taxInr: number, rateBps: number, intra: boolean) {
  if (!intra) return { cgstBps: 0, sgstBps: 0, igstBps: rateBps, cgstInr: 0, sgstInr: 0, igstInr: taxInr };
  const cgst = Math.round(taxInr / 2);
  return { cgstBps: rateBps / 2, sgstBps: rateBps / 2, igstBps: 0, cgstInr: cgst, sgstInr: taxInr - cgst, igstInr: 0 };
}

/** Indian financial year (April-March) of a date, in IST: "2026-27". */
export function financialYear(d: Date): string {
  const ist = new Date(d.getTime() + 330 * 60_000);
  const y = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}

/** "ACI/26-27/00001" — at most 16 characters, unique within the financial year (Rule 46(b)). */
export function invoiceNumber(prefix: string, fy: string, seq: number): string {
  const no = `${prefix}/${fy.slice(2)}/${String(seq).padStart(5, '0')}`;
  if (no.length > 16) throw new Error(`Invoice number ${no} exceeds 16 characters; shorten INVOICE_PREFIX`);
  return no;
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} Hundred`);
  if (r) parts.push(r < 20 ? ONES[r] : `${TENS[Math.floor(r / 10)]}${r % 10 ? ` ${ONES[r % 10]}` : ''}`);
  return parts.join(' ');
}

/** Indian numbering in words: 2832000 paise → "Rupees Twenty Eight Thousand Three Hundred Twenty Only". */
export function inrInWords(paise: number): string {
  const rupees = Math.floor(paise / 100);
  const p = Math.round(paise % 100);
  const words = (n: number): string => {
    if (n === 0) return 'Zero';
    const crore = Math.floor(n / 1e7);
    const lakh = Math.floor((n % 1e7) / 1e5);
    const thousand = Math.floor((n % 1e5) / 1e3);
    const rest = n % 1e3;
    return [crore && `${words(crore)} Crore`, lakh && `${below1000(lakh)} Lakh`, thousand && `${below1000(thousand)} Thousand`, rest && below1000(rest)]
      .filter(Boolean)
      .join(' ');
  };
  return `Rupees ${words(rupees)}${p ? ` and ${below1000(p)} Paise` : ''} Only`;
}

/** ₹ amount from paise with Indian grouping and two decimals: 2832000 → "28,320.00". */
export function inr(paise: number): string {
  return (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
