import type { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

type Icon = ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Icon for each sport name used in the catalogue (names come from the API; unknown sports get a trophy). */
const BY_KEYWORD: [RegExp, Icon][] = [
  [/athletic|track|sprint/i, 'run-fast'],
  [/archery/i, 'bow-arrow'],
  [/aquatic|swim|diving|water polo/i, 'swim'],
  [/badminton/i, 'badminton'],
  [/baseball|softball/i, 'baseball'],
  [/basketball/i, 'basketball'],
  [/kickbox|wushu|taekwondo|mma|mixed martial/i, 'mixed-martial-arts'],
  [/boxing/i, 'boxing-glove'],
  [/canoe|kayak/i, 'kayaking'],
  [/rowing/i, 'rowing'],
  [/chess/i, 'chess-knight'],
  [/cricket/i, 'cricket'],
  [/cycl/i, 'bike'],
  [/fencing/i, 'fencing'],
  [/football|soccer/i, 'soccer'],
  [/gymnast/i, 'gymnastics'],
  [/handball|netball/i, 'handball'],
  [/hockey/i, 'hockey-sticks'],
  [/karate|judo/i, 'karate'],
  [/kabaddi|kho/i, 'kabaddi'],
  [/table tennis/i, 'table-tennis'],
  [/tennis/i, 'tennis'],
  [/squash|racquet/i, 'racquetball'],
  [/volleyball/i, 'volleyball'],
  [/weight|power/i, 'weight-lifter'],
  [/wrestl/i, 'account-group'],
  [/rugby/i, 'rugby'],
  [/shoot/i, 'target'],
];

export function sportIcon(name: string): Icon {
  return BY_KEYWORD.find(([re]) => re.test(name))?.[1] ?? 'trophy-outline';
}

/** Short label for a chip: "Aquatics (Swimming, Diving and Water Polo)" -> "Aquatics". */
export const shortSport = (name: string) => name.replace(/\s*\(.*\)\s*$/, '').replace(/ & /g, ' & ');
