export const TYPE_LABELS = {
  mcq: 'Multiple choice', truefalse: 'True / False', multi: 'Multiple select', typing: 'Type answer', poll: 'Poll',
  ordering: 'Ordering', match: 'Match pairs', fillblank: 'Fill in the blank', hotspot: 'Hotspot', classify: 'Classify',
  draw: 'Drawing', slide: 'Slide',
};
export const CHOICE_TYPES = ['mcq', 'truefalse', 'multi', 'poll'];

/** Which of the six colours and shapes answer number `i` wears. True is blue and false is red, not the other way around. */
export const lookOf = (type, i) => (type === 'truefalse' ? 1 - i : i);
