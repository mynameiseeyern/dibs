/**
 * The EU and UK representatives named on the privacy and terms pages (GDPR Art 27, UK GDPR Art 27,
 * DSA Art 13). Set once Ee has appointed them, as "Name, address, email" in each. Until then the
 * pages say nothing about them rather than show a placeholder.
 */
export const EU_REPRESENTATIVE = process.env.EU_REPRESENTATIVE?.trim() || null;
export const UK_REPRESENTATIVE = process.env.UK_REPRESENTATIVE?.trim() || null;

/** When the privacy policy and terms last changed. */
export const LEGAL_UPDATED = "11 December 2026";
