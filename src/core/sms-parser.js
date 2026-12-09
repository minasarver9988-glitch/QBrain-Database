/**
 * SMS & OTP Parser
 * - Exact Facebook & Instagram platform signature detection
 * - Service detection (Facebook, Instagram, WhatsApp, Telegram, Google, etc.)
 * - OTP extraction & Account Type classification:
 *     * 5 digits  -> New Account
 *     * 6+ digits -> Forget Account
 * - Language detection from SMS text & country context
 */

const { detectCountry } = require('./country-detector');

const PLATFORM_SIGNATURES = [
  // Facebook exact signatures (unmasked + IVA Live Test Feed X-masked)
  { token: 'H29Q+Fsn4Sr', service: 'Facebook', platform: 'Facebook Lite' },
  { token: 'HXXQ+FsnXSr', service: 'Facebook', platform: 'Facebook Lite' },
  { token: 'LaznxCarLW', service: 'Facebook', platform: 'Facebook Official' },
  { token: 'Laz+nxCarLW', service: 'Facebook', platform: 'Facebook Official' },
  { token: '@m.facebook.com', service: 'Facebook', platform: 'Browser' },
  { token: 'jMNXnpjFPrL', service: 'Facebook', platform: 'Messenger' },
  // Instagram exact signatures
  { token: 'GdDGcwrWHVm', service: 'Instagram', platform: 'Instagram Lite' },
  { token: 'SIYRxKrru1t', service: 'Instagram', platform: 'Instagram Official' },
  { token: 'SIYRxKrruXt', service: 'Instagram', platform: 'Instagram Official' }
];

/**
 * Detect Service and Platform from SMS body & sender ID
 * @param {string} message
 * @param {string} [senderId]
 * @returns {{ service: string, platform: string, matchedSignature: string|null }}
 */
function detectServiceAndPlatform(message, senderId = '') {
  const msg = String(message || '');
  const sender = String(senderId || '');
  const combined = `${sender} ${msg}`;
  const lower = combined.toLowerCase();

  // 1. Exact signature match (priority)
  for (const sig of PLATFORM_SIGNATURES) {
    if (msg.includes(sig.token) || lower.includes(sig.token.toLowerCase())) {
      return {
        service: sig.service,
        platform: sig.platform,
        matchedSignature: sig.token
      };
    }
  }

  // 2. Fallback keyword/sender match
  if (lower.includes('messenger')) {
    return { service: 'Facebook', platform: 'Messenger', matchedSignature: null };
  }
  if (lower.includes('facebook lite') || lower.includes('fb lite')) {
    return { service: 'Facebook', platform: 'Facebook Lite', matchedSignature: null };
  }
  if (lower.includes('facebook') || /\bfb[-\s:]?\d{5,8}\b/i.test(msg) || sender.toLowerCase() === 'fb') {
    return { service: 'Facebook', platform: 'Facebook Official', matchedSignature: null };
  }
  if (lower.includes('instagram lite') || lower.includes('ig lite')) {
    return { service: 'Instagram', platform: 'Instagram Lite', matchedSignature: null };
  }
  if (lower.includes('instagram') || /\big\b/i.test(sender)) {
    return { service: 'Instagram', platform: 'Instagram Official', matchedSignature: null };
  }
  if (lower.includes('whatsapp business')) {
    return { service: 'WhatsApp', platform: 'WhatsApp Business', matchedSignature: null };
  }
  if (lower.includes('whatsapp')) {
    return { service: 'WhatsApp', platform: 'WhatsApp Official', matchedSignature: null };
  }
  if (lower.includes('telegram')) {
    return { service: 'Telegram', platform: 'Telegram', matchedSignature: null };
  }
  if (lower.includes('tiktok')) {
    return { service: 'TikTok', platform: 'TikTok', matchedSignature: null };
  }
  if (/\bg-\d{5,6}\b/i.test(msg) || lower.includes('google')) {
    return { service: 'Google', platform: 'Google', matchedSignature: null };
  }

  return {
    service: sender ? sender.slice(0, 24) : 'Other',
    platform: sender ? sender.slice(0, 24) : 'Unknown',
    matchedSignature: null
  };
}

/**
 * Extract OTP code and classify Account Type by digit count:
 * - 5 digits -> New Account
 * - 6+ digits -> Forget Account
 * @param {string} message
 * @param {string} [explicitOtp]
 * @returns {{ otpCode: string, otpDigits: number, accountType: string }}
 */
function extractOtpAndAccountType(message, explicitOtp = '') {
  const msg = String(message || '').trim();
  let otpCode = '';

  const cleanExplicit = String(explicitOtp || '').replace(/\D/g, '');
  if (cleanExplicit.length >= 4 && cleanExplicit.length <= 10) {
    otpCode = cleanExplicit;
  }

  if (!otpCode && msg) {
    // 1. FB-12345 / G-123456
    const prefixMatch = msg.match(/\b(?:fb|g)[-\s:]*(\d{5,8})\b/i);
    if (prefixMatch) otpCode = prefixMatch[1];

    // 2. Hyphenated like 123-456 (WhatsApp / IG)
    if (!otpCode) {
      const hyphenMatch = msg.match(/\b(\d{3})-(\d{3})\b/);
      if (hyphenMatch) otpCode = `${hyphenMatch[1]}${hyphenMatch[2]}`;
    }

    // 3. Digits near code/OTP keywords
    if (!otpCode) {
      const kwBefore = msg.match(/(?:code|otp|código|codigo|رمز|كود|код|pin|verification)\s*(?:is|é|es|:|=)?\s*(\d{5,8})\b/i);
      if (kwBefore) otpCode = kwBefore[1];
    }
    if (!otpCode) {
      const kwAfter = msg.match(/\b(\d{5,8})\b\s*(?:is your|é o seu|es tu|código|codigo|code|adalah|untuk|pour|رمز|كود)/i);
      if (kwAfter) otpCode = kwAfter[1];
    }

    // 4. Standalone 5-8 digit number (avoiding signature tokens)
    if (!otpCode) {
      const standalone = msg.match(/(?:^|\s)(\d{5,8})(?=\s|$|[.,!])/);
      if (standalone) otpCode = standalone[1];
    }

    // 5. IVA Live Test Feed X-masked OTPs (e.g. XXXXX = 5 digits, XXXXXX = 6 digits, XXX-XXX)
    if (!otpCode) {
      const maskedPrefix = msg.match(/\b(?:fb|g)[-\s:]*(X{5,8})\b/i);
      if (maskedPrefix) {
        otpCode = maskedPrefix[1].toUpperCase();
      } else {
        const maskedHyphen = msg.match(/\b(X{3})-(X{3})\b/);
        if (maskedHyphen) {
          otpCode = `${maskedHyphen[1]}${maskedHyphen[2]}`;
        } else {
          const maskedStandalone = msg.match(/(?:^|\s|:)(X{5,8})(?=\s|$|[.,!])/);
          if (maskedStandalone) otpCode = maskedStandalone[1];
        }
      }
    }
  }

  const otpDigits = otpCode.length;
  let accountType = 'Unknown';
  if (otpDigits === 5) {
    accountType = 'New Account';
  } else if (otpDigits >= 6) {
    accountType = 'Forget Account';
  } else if (otpDigits === 4) {
    accountType = '4-Digit OTP';
  }

  return { otpCode, otpDigits, accountType };
}

/**
 * Detect SMS language from message script/keywords and country context
 * @param {string} message
 * @param {{ iso: string, defaultLang: string }} country
 * @returns {string}
 */
function detectLanguage(message, country) {
  const msg = String(message || '');
  const lower = msg.toLowerCase();

  if (/[\u0600-\u06FF]/.test(msg)) return 'Arabic';
  if (/[\u0980-\u09FF]/.test(msg)) return 'Bengali';
  if (/[\u0400-\u04FF]/.test(msg)) return 'Russian';
  if (/[\u0900-\u097F]/.test(msg)) return 'Hindi';
  if (/[\u4E00-\u9FFF]/.test(msg)) return 'Chinese';
  if (/[\u3040-\u30FF]/.test(msg)) return 'Japanese';
  if (/[\uAC00-\uD7AF]/.test(msg)) return 'Korean';

  if (/\b(votre code|ne le partagez|confirmation facebook|pour réinitialiser)\b/i.test(lower)) return 'French';
  if (/\b(tu código|es tu código|no lo compartas|para restablecer)\b/i.test(lower)) return 'Spanish';
  if (/\b(seu código|é o seu|não compartilhe|para redefinir)\b/i.test(lower)) return 'Portuguese';
  if (/\b(adalah kode|kode konfirmasi|jangan bagikan|untuk mengatur ulang)\b/i.test(lower)) return 'Indonesian';
  if (/\b(doğrulama kodun|kimseyle paylaşma|onay kodun)\b/i.test(lower)) return 'Turkish';
  if (/\b(dein code|nicht weitergeben|bestätigungscode)\b/i.test(lower)) return 'German';
  if (/\b(il tuo codice|non condividerlo|codice di conferma)\b/i.test(lower)) return 'Italian';

  // English detection with US vs UK distinction
  if (/\b(is your|your code|confirmation code|do not share|don't share|enter this code|log in|reset)\b/i.test(lower)) {
    if (country && country.iso === 'UK') return 'English (UK)';
    if (country && country.iso === 'US') return 'English (US)';
    if (country && country.defaultLang && country.defaultLang.startsWith('English')) {
      return country.defaultLang;
    }
    return 'English (US)';
  }

  return (country && country.defaultLang && country.defaultLang !== 'Unknown')
    ? country.defaultLang
    : 'English (US)';
}

/**
 * Parse a raw SMS record from any panel into normalized DB record
 */
function parseSmsRecord(raw, panelMeta) {
  const number = String(raw.number || '').replace(/[^\d+]/g, '').replace(/^\+/, '');
  const message = String(raw.message || '').trim();
  const senderId = String(raw.sender || '').trim();
  const country = detectCountry(number, raw.country || '', raw.range || '');
  const { service, platform } = detectServiceAndPlatform(message, senderId);
  const { otpCode, otpDigits, accountType } = extractOtpAndAccountType(message, raw.otp || '');
  const language = raw.language ? String(raw.language).trim() : detectLanguage(message, country);
  const receivedAt = raw.receivedAt || Date.now();

  return {
    panelId: panelMeta.id,
    panelName: panelMeta.name,
    number,
    countryIso: country.iso,
    countryName: country.name,
    countryFlag: country.flag,
    language,
    service,
    platform,
    otpCode,
    otpDigits,
    accountType,
    rawMessage: message,
    senderId,
    rangeName: String(raw.range || '').trim(),
    receivedAt
  };
}

module.exports = {
  PLATFORM_SIGNATURES,
  detectServiceAndPlatform,
  extractOtpAndAccountType,
  detectLanguage,
  parseSmsRecord
};
