/**
 * Normalise un numéro de téléphone au format international sans "+"
 * (format MSISDN attendu par MoMo : ex. 242069371929).
 *
 * Accepte : "+242 06 937 19 29", "00242069371929", "242069371929",
 * et le format national "069371929" si `defaultDialCode` est fourni.
 */
export function normalizeMsisdn(raw: string, defaultDialCode?: string): string | null {
    if (!raw) return null;

    let digits = raw.replace(/[\s.\-()]/g, "");
    if (digits.startsWith("+")) digits = digits.slice(1);
    else if (digits.startsWith("00")) digits = digits.slice(2);
    else if (defaultDialCode && digits.startsWith("0")) digits = `${defaultDialCode}${digits}`;

    if (!/^\d{8,15}$/.test(digits)) return null;

    return digits;
}
