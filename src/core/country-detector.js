/**
 * Country Detector
 * Maps phone numbers (dialing prefixes) and panel country/range metadata
 * to ISO code, Country Name, and Flag Emoji.
 */

const COUNTRY_LIST = [
  { iso: 'US', dial: '1', name: 'United States', flag: '🇺🇸', defaultLang: 'English (US)' },
  { iso: 'UK', dial: '44', name: 'United Kingdom', flag: '🇬🇧', defaultLang: 'English (UK)' },
  { iso: 'SD', dial: '249', name: 'Sudan', flag: '🇸🇩', defaultLang: 'Arabic' },
  { iso: 'BD', dial: '880', name: 'Bangladesh', flag: '🇧🇩', defaultLang: 'Bengali' },
  { iso: 'IN', dial: '91', name: 'India', flag: '🇮🇳', defaultLang: 'English (IN)' },
  { iso: 'ID', dial: '62', name: 'Indonesia', flag: '🇮🇩', defaultLang: 'Indonesian' },
  { iso: 'PK', dial: '92', name: 'Pakistan', flag: '🇵🇰', defaultLang: 'Urdu' },
  { iso: 'SA', dial: '966', name: 'Saudi Arabia', flag: '🇸🇦', defaultLang: 'Arabic' },
  { iso: 'EG', dial: '20', name: 'Egypt', flag: '🇪🇬', defaultLang: 'Arabic' },
  { iso: 'AE', dial: '971', name: 'UAE', flag: '🇦🇪', defaultLang: 'Arabic' },
  { iso: 'IQ', dial: '964', name: 'Iraq', flag: '🇮🇶', defaultLang: 'Arabic' },
  { iso: 'JO', dial: '962', name: 'Jordan', flag: '🇯🇴', defaultLang: 'Arabic' },
  { iso: 'YE', dial: '967', name: 'Yemen', flag: '🇾🇪', defaultLang: 'Arabic' },
  { iso: 'SY', dial: '963', name: 'Syria', flag: '🇸🇾', defaultLang: 'Arabic' },
  { iso: 'LY', dial: '218', name: 'Libya', flag: '🇱🇾', defaultLang: 'Arabic' },
  { iso: 'DZ', dial: '213', name: 'Algeria', flag: '🇩🇿', defaultLang: 'Arabic' },
  { iso: 'MA', dial: '212', name: 'Morocco', flag: '🇲🇦', defaultLang: 'Arabic' },
  { iso: 'TN', dial: '216', name: 'Tunisia', flag: '🇹🇳', defaultLang: 'Arabic' },
  { iso: 'LB', dial: '961', name: 'Lebanon', flag: '🇱🇧', defaultLang: 'Arabic' },
  { iso: 'KW', dial: '965', name: 'Kuwait', flag: '🇰🇼', defaultLang: 'Arabic' },
  { iso: 'QA', dial: '974', name: 'Qatar', flag: '🇶🇦', defaultLang: 'Arabic' },
  { iso: 'OM', dial: '968', name: 'Oman', flag: '🇴🇲', defaultLang: 'Arabic' },
  { iso: 'BH', dial: '973', name: 'Bahrain', flag: '🇧🇭', defaultLang: 'Arabic' },
  { iso: 'PS', dial: '970', name: 'Palestine', flag: '🇵🇸', defaultLang: 'Arabic' },
  { iso: 'FR', dial: '33', name: 'France', flag: '🇫🇷', defaultLang: 'French' },
  { iso: 'ES', dial: '34', name: 'Spain', flag: '🇪🇸', defaultLang: 'Spanish' },
  { iso: 'PT', dial: '351', name: 'Portugal', flag: '🇵🇹', defaultLang: 'Portuguese' },
  { iso: 'BR', dial: '55', name: 'Brazil', flag: '🇧🇷', defaultLang: 'Portuguese' },
  { iso: 'MX', dial: '52', name: 'Mexico', flag: '🇲🇽', defaultLang: 'Spanish' },
  { iso: 'AR', dial: '54', name: 'Argentina', flag: '🇦🇷', defaultLang: 'Spanish' },
  { iso: 'CO', dial: '57', name: 'Colombia', flag: '🇨🇴', defaultLang: 'Spanish' },
  { iso: 'DE', dial: '49', name: 'Germany', flag: '🇩🇪', defaultLang: 'German' },
  { iso: 'IT', dial: '39', name: 'Italy', flag: '🇮🇹', defaultLang: 'Italian' },
  { iso: 'NL', dial: '31', name: 'Netherlands', flag: '🇳🇱', defaultLang: 'Dutch' },
  { iso: 'BE', dial: '32', name: 'Belgium', flag: '🇧🇪', defaultLang: 'French' },
  { iso: 'PL', dial: '48', name: 'Poland', flag: '🇵🇱', defaultLang: 'Polish' },
  { iso: 'RO', dial: '40', name: 'Romania', flag: '🇷🇴', defaultLang: 'Romanian' },
  { iso: 'SE', dial: '46', name: 'Sweden', flag: '🇸🇪', defaultLang: 'Swedish' },
  { iso: 'NO', dial: '47', name: 'Norway', flag: '🇳🇴', defaultLang: 'Norwegian' },
  { iso: 'DK', dial: '45', name: 'Denmark', flag: '🇩🇰', defaultLang: 'Danish' },
  { iso: 'FI', dial: '358', name: 'Finland', flag: '🇫🇮', defaultLang: 'Finnish' },
  { iso: 'TR', dial: '90', name: 'Turkey', flag: '🇹🇷', defaultLang: 'Turkish' },
  { iso: 'RU', dial: '7', name: 'Russia', flag: '🇷🇺', defaultLang: 'Russian' },
  { iso: 'UA', dial: '380', name: 'Ukraine', flag: '🇺🇦', defaultLang: 'Ukrainian' },
  { iso: 'NG', dial: '234', name: 'Nigeria', flag: '🇳🇬', defaultLang: 'English (NG)' },
  { iso: 'KE', dial: '254', name: 'Kenya', flag: '🇰🇪', defaultLang: 'English' },
  { iso: 'GH', dial: '233', name: 'Ghana', flag: '🇬🇭', defaultLang: 'English' },
  { iso: 'ZA', dial: '27', name: 'South Africa', flag: '🇿🇦', defaultLang: 'English' },
  { iso: 'ET', dial: '251', name: 'Ethiopia', flag: '🇪🇹', defaultLang: 'Amharic' },
  { iso: 'SN', dial: '221', name: 'Senegal', flag: '🇸🇳', defaultLang: 'French' },
  { iso: 'CI', dial: '225', name: 'Ivory Coast', flag: '🇨🇮', defaultLang: 'French' },
  { iso: 'CM', dial: '237', name: 'Cameroon', flag: '🇨🇲', defaultLang: 'French' },
  { iso: 'PH', dial: '63', name: 'Philippines', flag: '🇵🇭', defaultLang: 'English' },
  { iso: 'VN', dial: '84', name: 'Vietnam', flag: '🇻🇳', defaultLang: 'Vietnamese' },
  { iso: 'TH', dial: '66', name: 'Thailand', flag: '🇹🇭', defaultLang: 'Thai' },
  { iso: 'MY', dial: '60', name: 'Malaysia', flag: '🇲🇾', defaultLang: 'Malay' },
  { iso: 'SG', dial: '65', name: 'Singapore', flag: '🇸🇬', defaultLang: 'English' },
  { iso: 'AU', dial: '61', name: 'Australia', flag: '🇦🇺', defaultLang: 'English' },
  { iso: 'CA', dial: '1', name: 'Canada', flag: '🇨🇦', defaultLang: 'English (CA)' },
  { iso: 'JP', dial: '81', name: 'Japan', flag: '🇯🇵', defaultLang: 'Japanese' },
  { iso: 'KR', dial: '82', name: 'South Korea', flag: '🇰🇷', defaultLang: 'Korean' },
  { iso: 'CN', dial: '86', name: 'China', flag: '🇨🇳', defaultLang: 'Chinese' },
  { iso: 'AF', dial: '93', name: 'Afghanistan', flag: '🇦🇫', defaultLang: 'Persian' },
  { iso: 'IR', dial: '98', name: 'Iran', flag: '🇮🇷', defaultLang: 'Persian' },
  { iso: 'KH', dial: '855', name: 'Cambodia', flag: '🇰🇭', defaultLang: 'Khmer' },
  { iso: 'MM', dial: '95', name: 'Myanmar', flag: '🇲🇲', defaultLang: 'Burmese' },
  { iso: 'NP', dial: '977', name: 'Nepal', flag: '🇳🇵', defaultLang: 'Nepali' },
  { iso: 'LK', dial: '94', name: 'Sri Lanka', flag: '🇱🇰', defaultLang: 'Sinhala' },
  { iso: 'UZ', dial: '998', name: 'Uzbekistan', flag: '🇺🇿', defaultLang: 'Uzbek' },
  { iso: 'KZ', dial: '7', name: 'Kazakhstan', flag: '🇰🇿', defaultLang: 'Russian' },
  { iso: 'VE', dial: '58', name: 'Venezuela', flag: '🇻🇪', defaultLang: 'Spanish' },
  { iso: 'PE', dial: '51', name: 'Peru', flag: '🇵🇪', defaultLang: 'Spanish' },
  { iso: 'CL', dial: '56', name: 'Chile', flag: '🇨🇱', defaultLang: 'Spanish' },
  { iso: 'EC', dial: '593', name: 'Ecuador', flag: '🇪🇨', defaultLang: 'Spanish' },
  { iso: 'DO', dial: '1809', name: 'Dominican Republic', flag: '🇩🇴', defaultLang: 'Spanish' },
  { iso: 'CU', dial: '53', name: 'Cuba', flag: '🇨🇺', defaultLang: 'Spanish' },
  { iso: 'HT', dial: '509', name: 'Haiti', flag: '🇭🇹', defaultLang: 'French' },
  { iso: 'ML', dial: '223', name: 'Mali', flag: '🇲🇱', defaultLang: 'French' },
  { iso: 'BF', dial: '226', name: 'Burkina Faso', flag: '🇧🇫', defaultLang: 'French' },
  { iso: 'NE', dial: '227', name: 'Niger', flag: '🇳🇪', defaultLang: 'French' },
  { iso: 'TD', dial: '235', name: 'Chad', flag: '🇹🇩', defaultLang: 'Arabic' },
  { iso: 'SO', dial: '252', name: 'Somalia', flag: '🇸🇴', defaultLang: 'Somali' },
  { iso: 'TZ', dial: '255', name: 'Tanzania', flag: '🇹🇿', defaultLang: 'Swahili' },
  { iso: 'UG', dial: '256', name: 'Uganda', flag: '🇺🇬', defaultLang: 'English' },
  { iso: 'ZW', dial: '263', name: 'Zimbabwe', flag: '🇿🇼', defaultLang: 'English' },
  { iso: 'ZM', dial: '260', name: 'Zambia', flag: '🇿🇲', defaultLang: 'English' },
  { iso: 'AO', dial: '244', name: 'Angola', flag: '🇦🇴', defaultLang: 'Portuguese' },
  { iso: 'MZ', dial: '258', name: 'Mozambique', flag: '🇲🇿', defaultLang: 'Portuguese' },
  { iso: 'MG', dial: '261', name: 'Madagascar', flag: '🇲🇬', defaultLang: 'French' },
  { iso: 'CD', dial: '243', name: 'DR Congo', flag: '🇨🇩', defaultLang: 'French' },
  { iso: 'CG', dial: '242', name: 'Congo', flag: '🇨🇬', defaultLang: 'French' },
  { iso: 'AZ', dial: '994', name: 'Azerbaijan', flag: '🇦🇿', defaultLang: 'Azerbaijani' },
  { iso: 'GE', dial: '995', name: 'Georgia', flag: '🇬🇪', defaultLang: 'Georgian' },
  { iso: 'AM', dial: '374', name: 'Armenia', flag: '🇦🇲', defaultLang: 'Armenian' },
  { iso: 'BY', dial: '375', name: 'Belarus', flag: '🇧🇾', defaultLang: 'Russian' },
  { iso: 'MD', dial: '373', name: 'Moldova', flag: '🇲🇩', defaultLang: 'Romanian' },
  { iso: 'GN', dial: '224', name: 'Guinea', flag: '🇬🇳', defaultLang: 'French' },
  { iso: 'GW', dial: '245', name: 'Guinea-Bissau', flag: '🇬🇼', defaultLang: 'Portuguese' },
  { iso: 'GM', dial: '220', name: 'Gambia', flag: '🇬🇲', defaultLang: 'English' },
  { iso: 'MR', dial: '222', name: 'Mauritania', flag: '🇲🇷', defaultLang: 'Arabic' },
  { iso: 'CV', dial: '238', name: 'Cabo Verde', flag: '🇨🇻', defaultLang: 'Portuguese' },
  { iso: 'MW', dial: '265', name: 'Malawi', flag: '🇲🇼', defaultLang: 'English' },
  { iso: 'BJ', dial: '229', name: 'Benin', flag: '🇧🇯', defaultLang: 'French' },
  { iso: 'KG', dial: '996', name: 'Kyrgyzstan', flag: '🇰🇬', defaultLang: 'Russian' },
  { iso: 'PA', dial: '507', name: 'Panama', flag: '🇵🇦', defaultLang: 'Spanish' },
  { iso: 'SL', dial: '232', name: 'Sierra Leone', flag: '🇸🇱', defaultLang: 'English' },
  { iso: 'TJ', dial: '992', name: 'Tajikistan', flag: '🇹🇯', defaultLang: 'Russian' },
  { iso: 'SV', dial: '503', name: 'El Salvador', flag: '🇸🇻', defaultLang: 'Spanish' },
  { iso: 'BO', dial: '591', name: 'Bolivia', flag: '🇧🇴', defaultLang: 'Spanish' },
  { iso: 'LA', dial: '856', name: 'Laos', flag: '🇱🇦', defaultLang: 'Lao' },
  { iso: 'TT', dial: '1868', name: 'Trinidad & Tobago', flag: '🇹🇹', defaultLang: 'English' }
];

// Sort longest dial prefix first for accurate matching
const DIAL_SORTED = [...COUNTRY_LIST].sort((a, b) => b.dial.length - a.dial.length);

/**
 * Detect country from phone number and optional panel metadata (country/range)
 * @param {string} number
 * @param {string} [countryHint]
 * @param {string} [rangeHint]
 * @returns {{ iso: string, name: string, flag: string, defaultLang: string }}
 */
function detectCountry(number, countryHint = '', rangeHint = '') {
  const hint = `${countryHint || ''} ${rangeHint || ''}`.trim().toLowerCase();

  // 1. Check explicit ISO or country name in panel metadata first (helps disambiguate +1 US/CA, +7 RU/KZ)
  if (hint) {
    if (hint.includes('democratic republic of the congo') || hint.includes('dr congo')) {
      return COUNTRY_LIST.find(c => c.iso === 'CD');
    }
    if (hint.includes('guinea-bissau') || hint.includes('guinea bissau')) {
      return COUNTRY_LIST.find(c => c.iso === 'GW');
    }
    for (const c of COUNTRY_LIST) {
      const isoLower = c.iso.toLowerCase();
      const nameLower = c.name.toLowerCase();
      if (
        hint === isoLower ||
        hint.includes(nameLower) ||
        (isoLower === 'uk' && (hint.includes('gb') || hint.includes('united kingdom') || hint.includes('britain'))) ||
        (isoLower === 'us' && (hint.includes('usa') || hint.includes('united states')))
      ) {
        return c;
      }
    }
  }

  // 2. Match by dialing prefix
  const digits = String(number || '').replace(/\D/g, '');
  if (digits.length >= 6) {
    for (const c of DIAL_SORTED) {
      if (digits.startsWith(c.dial)) {
        return c;
      }
    }
  }

  return { iso: 'UN', name: 'Unknown', flag: '🌐', defaultLang: 'Unknown' };
}

module.exports = {
  COUNTRY_LIST,
  detectCountry
};
