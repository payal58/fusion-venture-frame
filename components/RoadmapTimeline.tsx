'use client';

interface RoadmapItem {
  id: string;
  title: string;
  description: string | null;
  timeframe: string | null;
  subtasks?: string[];
  completed: boolean;
  completed_at: string | null;
}

interface RoadmapTimelineProps {
  items: RoadmapItem[];
  onToggle?: (taskId: string, completed: boolean) => Promise<void>;
}

export function RoadmapTimeline({ items, onToggle }: RoadmapTimelineProps) {
  return (
    <div className="space-y-0">
      {items.map((item, i) => (
        <div key={item.id} className="flex gap-4">
          <div className="flex flex-col items-center">
            <div
              className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold shadow-sm ${
                item.completed
                  ? 'bg-gradient-to-br from-[#1E5F8E] to-[#0F4C75] text-white ring-2 ring-[#F2D016]/50'
                  : 'border-2 border-[#d8dee8] bg-white text-[#999]'
              }`}
            >
              {item.completed ? '✓' : i + 1}
            </div>
            {i < items.length - 1 && (
              <div
                className="mt-0 w-0.5 flex-1 bg-gradient-to-b from-[#c5d5e3] to-[#e8ecf2]"
                style={{ minHeight: 48 }}
              />
            )}
          </div>
          <div className="min-w-0 flex-1 pb-8">
            <div className="vf-card-interactive p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-[#062C4A]">{item.title}</h3>
                  {item.description && (
                    <p className="mt-1.5 text-sm leading-relaxed text-[#666666]">{item.description}</p>
                  )}
                  {Array.isArray(item.subtasks) && item.subtasks.length > 0 && (
                    <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-[#4b5563]">
                      {item.subtasks.map((s, idx) => (
                        <li key={`${item.id}-subtask-${idx}`}>{s}</li>
                      ))}
                    </ul>
                  )}
                  {item.timeframe && (
                    <p className="mt-2 inline-flex items-center rounded-full bg-[#e8f4fc] px-2.5 py-1 text-xs font-medium text-[#1E5F8E] ring-1 ring-[#1E5F8E]/15">
                      {item.timeframe}
                    </p>
                  )}
                </div>
                {onToggle && (
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#e0e4ea] bg-white px-2 py-1.5 shadow-sm transition hover:border-[#1E5F8E]/40">
                    <input
                      type="checkbox"
                      checked={item.completed}
                      onChange={(e) => onToggle(item.id, e.target.checked)}
                      className="h-4 w-4 rounded border-[#1E5F8E] text-[#1E5F8E] focus:ring-[#1E5F8E]"
                    />
                    <span className="text-sm font-medium text-[#555555]">Done</span>
                  </label>
                )}
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
