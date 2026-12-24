/** Who won: usually one player or team, more if they are level, nobody if there are no points. The list is best first. */
export const winnersOf = (standings) => standings.filter((s) => s.score > 0 && s.score === standings[0].score);

/** The place of a score in a list of standings. Level scores share it. */
export const placeOf = (standings, score) => 1 + standings.filter((s) => s.score > score).length;
