const UNITS = [
  'cero',
  'uno',
  'dos',
  'tres',
  'cuatro',
  'cinco',
  'seis',
  'siete',
  'ocho',
  'nueve',
];

const TEENS_AND_TWENTIES: Record<number, string> = {
  10: 'diez',
  11: 'once',
  12: 'doce',
  13: 'trece',
  14: 'catorce',
  15: 'quince',
  16: 'dieciséis',
  17: 'diecisiete',
  18: 'dieciocho',
  19: 'diecinueve',
  20: 'veinte',
  21: 'veintiuno',
  22: 'veintidós',
  23: 'veintitrés',
  24: 'veinticuatro',
  25: 'veinticinco',
  26: 'veintiséis',
  27: 'veintisiete',
  28: 'veintiocho',
  29: 'veintinueve',
};

const TENS: Record<number, string> = {
  3: 'treinta',
  4: 'cuarenta',
  5: 'cincuenta',
  6: 'sesenta',
  7: 'setenta',
  8: 'ochenta',
  9: 'noventa',
};

export function numberToSpanishWords(n: number): string {
  const clean = Math.floor(n);
  if (clean < 0 || clean > 99) return String(clean);
  if (clean < 10) return UNITS[clean];
  if (clean <= 29) return TEENS_AND_TWENTIES[clean];

  const ten = Math.floor(clean / 10);
  const unit = clean % 10;
  const tenWord = TENS[ten] || String(ten * 10);
  return unit === 0 ? tenWord : `${tenWord} y ${UNITS[unit]}`;
}

export interface BingoSpeechCallout {
  number: number;
  fullWords: string;
  digitsWords: string | null;
  spokenText: string;
  displayText: string;
}

function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Formats a Bingo ball (1–90) announcing both the full number and each digit individually.
 * Example: 33 -> spokenText: "treinta y tres, tres, tres"
 */
export function formatBingoSpeechCallout(n: number): BingoSpeechCallout {
  const clean = Math.floor(n);
  const fullWords = numberToSpanishWords(clean);

  if (clean >= 10) {
    const tensDigit = Math.floor(clean / 10);
    const onesDigit = clean % 10;
    const digitsWords = `${UNITS[tensDigit]}, ${UNITS[onesDigit]}`;
    return {
      number: clean,
      fullWords,
      digitsWords,
      spokenText: `${fullWords}, ${digitsWords}`,
      displayText: `${capitalizeFirst(fullWords)} · ${digitsWords}`,
    };
  }

  return {
    number: clean,
    fullWords,
    digitsWords: null,
    spokenText: fullWords,
    displayText: capitalizeFirst(fullWords),
  };
}
