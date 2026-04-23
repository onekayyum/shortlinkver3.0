"use client";

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const getIntensityClass = (value: number, maxValue: number) => {
  if (!value || !maxValue) return 'bg-secondary/40 text-muted-foreground';
  const ratio = value / maxValue;
  if (ratio > 0.75) return 'bg-primary text-primary-foreground';
  if (ratio > 0.5) return 'bg-primary/70 text-foreground';
  if (ratio > 0.25) return 'bg-primary/40 text-foreground';
  return 'bg-primary/15 text-muted-foreground';
};

export default function AnalyticsHeatmap({ data = [] }: { data?: Array<{ dayOfWeek: number; hourOfDay: number; clicks: number }> }) {
  const maxValue = data.reduce((max, item) => Math.max(max, item.clicks || 0), 0);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[64px_repeat(24,minmax(0,1fr))] gap-1 text-[10px] text-muted-foreground">
        <div />
        {Array.from({ length: 24 }, (_, hour) => (
          <div key={hour} className="text-center">{hour}</div>
        ))}
      </div>
      <div className="space-y-1.5">
        {DAYS.map((label, dayOfWeek) => (
          <div key={label} className="grid grid-cols-[64px_repeat(24,minmax(0,1fr))] gap-1 items-center">
            <div className="text-xs text-muted-foreground">{label}</div>
            {Array.from({ length: 24 }, (_, hourOfDay) => {
              const cell = data.find((item) => item.dayOfWeek === dayOfWeek && item.hourOfDay === hourOfDay);
              const clicks = cell?.clicks || 0;
              return (
                <div
                  key={`${dayOfWeek}-${hourOfDay}`}
                  title={`${label} ${hourOfDay}:00 • ${clicks} clicks`}
                  className={`h-7 rounded-md border border-border/50 flex items-center justify-center text-[10px] ${getIntensityClass(clicks, maxValue)}`}
                >
                  {clicks > 0 ? clicks : ''}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
