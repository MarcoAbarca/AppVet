const RUT_INPUT_PATTERN = /^[0-9kK.\-\s]*$/;

export function isChileanRutInput(value: string): boolean {
  return RUT_INPUT_PATTERN.test(value);
}

export function normalizeChileanRut(value: string): string {
  if (!isChileanRutInput(value)) return value;
  const compact = value.toUpperCase().replace(/[.\-\s]/g, '');
  const hasVerifierK = compact.includes('K');
  const digits = compact.replace(/K/g, '');
  if (digits.length > (hasVerifierK ? 8 : 9)) return value;
  return `${digits.slice(0, hasVerifierK ? 8 : 9)}${hasVerifierK ? 'K' : ''}`;
}

export function formatChileanRut(value: string): string {
  const normalized = normalizeChileanRut(value);
  if (!isChileanRutInput(value) || normalized.length > 9 || !/^[0-9K]*$/.test(normalized)) {
    return value;
  }

  if (normalized.length < 8) {
    return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  const body = normalized.slice(0, -1);
  const verifier = normalized.slice(-1);
  const groupedBody = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${groupedBody}-${verifier}`;
}

export function getRutCaretPosition(formattedValue: string, rawCharacterCount: number): number {
  if (rawCharacterCount <= 0) return 0;

  let seenCharacters = 0;
  for (let index = 0; index < formattedValue.length; index += 1) {
    if (/[0-9K]/.test(formattedValue[index])) {
      seenCharacters += 1;
      if (seenCharacters === rawCharacterCount) return index + 1;
    }
  }

  return formattedValue.length;
}
