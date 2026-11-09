export type TimeOfDay = "lateNight" | "morning" | "afternoon" | "evening";

const GREETINGS: Record<TimeOfDay, ((name: string) => string)[]> = {
  lateNight: [(name) => `Up late, ${name}?`, (name) => `Still up, ${name}?`],
  morning: [(name) => `Good morning, ${name}`],
  afternoon: [(name) => `Good afternoon, ${name}`],
  evening: [(name) => `Good evening, ${name}`],
};

function getCurrentHour(timezone: string): number | null {
  try {
    const hour = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: timezone,
    }).format(new Date());
    return Number(hour);
  } catch {
    return null; // Unknown timezone
  }
}

function getTimeOfDay(hour: number): TimeOfDay {
  if (hour < 5) return "lateNight";
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

export function getGreeting(
  name: string,
  timezone: string | undefined,
): { text: string; timeOfDay: TimeOfDay | null } {
  const hour = timezone ? getCurrentHour(timezone) : null;
  if (hour === null) return { text: `Hello, ${name}`, timeOfDay: null };

  const timeOfDay = getTimeOfDay(hour);
  const options = GREETINGS[timeOfDay];
  const greet = options[Math.floor(Math.random() * options.length)];
  return { text: greet(name), timeOfDay };
}
