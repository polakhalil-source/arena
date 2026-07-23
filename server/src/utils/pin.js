import { customAlphabet } from 'nanoid';

const pinAlphabet = '0123456789';
const generate = customAlphabet(pinAlphabet, 6);

export function generatePin() {
  return generate();
}
