// An Arabic or Hebrew letter with no Latin letter before it.
const STARTS_RTL = /^[^A-Za-z]*[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/;

/**
 * The reading direction of a question. Its answers are laid out that way as a whole: in an Arabic
 * question the first answer is on the right, with its shape in front of the text, numbers included.
 */
export const dirOf = (question) => (STARTS_RTL.test(question.prompt) ? 'rtl' : 'ltr');
