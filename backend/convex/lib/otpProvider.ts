/**
 * OTP Delivery Provider Interface (Email & SMS)
 *
 * No paid external provider is activated or selected without explicit owner approval.
 * Configure `EMAIL_PROVIDER_API_KEY` / `SMS_PROVIDER_API_KEY` inside the Convex Dashboard
 * before connecting a real transport adapter.
 *
 * Never log, return, or expose raw OTP codes to browsers or public API responses.
 */

export interface OtpDispatchResult {
  delivered: boolean;
  status: 'sent' | 'provider_not_configured' | 'failed';
  message: string;
}

export function getOtpProviderAvailability(): { emailConfigured: boolean; smsConfigured: boolean } {
  const emailConfigured = Boolean(
    typeof process !== 'undefined' && process.env?.EMAIL_PROVIDER_API_KEY?.trim()
  );
  const smsConfigured = Boolean(
    typeof process !== 'undefined' && process.env?.SMS_PROVIDER_API_KEY?.trim()
  );
  return { emailConfigured, smsConfigured };
}

