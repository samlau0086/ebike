import { getCountries, getCountryCallingCode } from 'libphonenumber-js';

const names = new Intl.DisplayNames(['en'], { type: 'region' });
const pinned = ['US', 'DE', 'FR', 'GB', 'ES'];
export const countries = getCountries().map(code => ({
  code, name: names.of(code) || code, callingCode: `+${getCountryCallingCode(code)}`,
})).sort((a, b) => {
  const ai = pinned.indexOf(a.code), bi = pinned.indexOf(b.code);
  return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.name.localeCompare(b.name, 'en');
});

export const normalizeCountry = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
