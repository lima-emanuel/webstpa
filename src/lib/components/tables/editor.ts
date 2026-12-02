export type Option = { value: string; label: string };
export type Values = Record<string, string | string[] | boolean>;
export type Field = {
  name: string;
  label: string;
  kind?: 'text' | 'textarea' | 'select' | 'multi' | 'checkbox';
  options?: Option[];
  required?: boolean;
  placeholder?: string;
};
export interface Editor {
  title: string;
  fields: Field[];
  initial?: Values;
  save: (values: Values) => Promise<unknown>;
  remove?: () => Promise<unknown>;
  submit?: string;
  message?: string;
}
export const value = (fields: Values, key: string) => String(fields[key] ?? '').trim();
export const selected = (fields: Values, key: string) => Array.isArray(fields[key]) ? fields[key] as string[] : [];
export const options = <T extends { id: string }>(rows: T[], label: (row: T) => string): Option[] =>
  rows.map((row) => ({ value: row.id, label: label(row) }));
export const choices = (values: readonly string[], label: (value: string) => string = (item) => item.replaceAll('_', ' ')): Option[] =>
  values.map((item) => ({ value: item, label: label(item) }));
