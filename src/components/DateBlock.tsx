import { useState } from 'react';
import { formatDate } from '@/utils/misc';

interface DateBlockProps {
  date?: Date | string;
}

export function DateBlock({ date }: DateBlockProps) {
  const [today] = useState(() => new Date());
  // date-only strings parse as UTC midnight, so read a given date in UTC; today is the visitor's local day
  const format = (pattern: string) =>
    formatDate(date || today, { format: pattern, timeZone: date ? 'UTC' : undefined });

  const YYYY = format('YYYY').split('');
  const MMM = format('MMM').toUpperCase().split('');
  const DD = format('DD').split('');

  const isoDate = format('YYYY-MM-DD');

  return (
    <time
      dateTime={isoDate}
      className="flex flex-col max-w-fit mx-auto tabular-nums tracking-tight
      font-inter font-light text-content-700/50 dark:text-content-600/50"
    >
      <span className="flex justify-between text-base leading-none">
        {YYYY.map((char, idx) => <span key={idx}>{char}</span>)}
      </span>

      <span className="flex justify-between text-xl leading-[1.65rem]">
        {MMM.map((char, idx) => <span key={idx}>{char}</span>)}
      </span>

      <span className="flex justify-between text-[1.875rem] leading-[1.8rem]">
        {DD.map((char, idx) => <span key={idx}>{char}</span>)}
      </span>
    </time>
  );
}
