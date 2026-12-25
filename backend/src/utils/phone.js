// Emergency contacts are matched to rider accounts by phone number, so numbers
// must be stored in ONE format. Sri Lankan numbers become +94XXXXXXXXX.
function normalizePhone(input) {
  if (!input) return '';
  let p = String(input).replace(/[\s\-()]/g, '');
  if (p.startsWith('00')) p = `+${p.slice(2)}`;
  if (/^0\d{9}$/.test(p)) p = `+94${p.slice(1)}`; // 0771234567 -> +94771234567
  if (/^94\d{9}$/.test(p)) p = `+${p}`;            // 94771234567 -> +94771234567
  if (/^7\d{8}$/.test(p)) p = `+94${p}`;           // 771234567   -> +94771234567
  return p;
}

const isValidPhone = (p) => /^\+\d{9,15}$/.test(p);

module.exports = { normalizePhone, isValidPhone };
