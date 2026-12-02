export function clearZeroForEditing(value: string): string {
  return value.trim() !== '' && Number(value) === 0 ? '' : value;
}

export function restoreNumericDefault(value: string, defaultValue: string): string {
  return value === '' ? defaultValue : value;
}
