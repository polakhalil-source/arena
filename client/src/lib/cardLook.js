import { AlarmClockPlus, Dices, HandCoins, Scissors, Shield, Snowflake } from 'lucide-react';

/** The picture and colour of each power card. What a card is called and does comes from the server. */
export const CARD_LOOK = {
  extra_time: { Icon: AlarmClockPlus, color: 'choice-4' },
  fifty_fifty: { Icon: Scissors, color: 'choice-5' },
  shield: { Icon: Shield, color: 'choice-3' },
  steal_points: { Icon: HandCoins, color: 'choice-0' },
  freeze: { Icon: Snowflake, color: 'choice-1' },
  double_or_nothing: { Icon: Dices, color: 'choice-2' },
};
