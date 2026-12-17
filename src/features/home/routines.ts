import type { IconName } from '@/ui/primitives';

export interface Routine {
  id: string;
  title: string;
  summary: string;
  minutes: number;
  icon: IconName;
  pro: boolean;
}

/** Sample content for the demo app. */
export const ROUTINES: readonly Routine[] = [
  {
    id: 'morning',
    title: 'Morning reset',
    summary: 'Water, light, one priority',
    minutes: 10,
    icon: 'sunrise',
    pro: false,
  },
  { id: 'focus', title: 'Deep work block', summary: 'Two 25 minute sprints', minutes: 55, icon: 'target', pro: false },
  { id: 'walk', title: 'Thinking walk', summary: 'No phone, one question', minutes: 20, icon: 'wind', pro: true },
  { id: 'review', title: 'Weekly review', summary: 'Wins, misses, next week', minutes: 30, icon: 'layers', pro: true },
  { id: 'wind-down', title: 'Wind down', summary: 'Screens off, plan tomorrow', minutes: 15, icon: 'moon', pro: true },
];
