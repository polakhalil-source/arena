/** Arabic phone keyboards type ٠-٩ (and Persian ones ۰-۹), also on the number pad. */
export const latinDigits = (text) => String(text ?? '')
  .replace(/[\u0660-\u0669]/g, (d) => d.charCodeAt(0) - 0x0660)
  .replace(/[\u06F0-\u06F9]/g, (d) => d.charCodeAt(0) - 0x06F0);

const PIN_LENGTH = 6;
export const cleanPin = (text) => latinDigits(text).replace(/\D/g, '').slice(0, PIN_LENGTH);
export const isPin = (text) => text.length === PIN_LENGTH;
