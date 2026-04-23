import countries from 'i18n-iso-countries';
import enLocale from 'i18n-iso-countries/langs/en.json';

export type CountryOption = {
  code: string;
  name: string;
  flag: string;
};

countries.registerLocale(enLocale);

const toFlagEmoji = (countryCode: string) =>
  countryCode
    .toUpperCase()
    .split('')
    .map((char) => String.fromCodePoint(127397 + char.charCodeAt(0)))
    .join('');

export const COUNTRY_OPTIONS: CountryOption[] = Object.entries(countries.getNames('en', { select: 'official' }))
  .map(([code, name]) => ({
    code,
    name,
    flag: toFlagEmoji(code)
  }))
  .sort((a, b) => a.name.localeCompare(b.name));
