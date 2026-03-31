'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { authHeaders } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';
import { PageHeader } from '@/components/PageHeader';
import { RoadmapTimeline } from '@/components/RoadmapTimeline';

interface RoadmapItem {
  id: string;
  completed: boolean;
  completed_at: string | null;
  personalized_title?: string | null;
  personalized_description?: string | null;
  personalized_timeframe?: string | null;
  subtasks?: string[];
  template?: { title: string; description: string | null; timeframe: string | null };
}

export default function RoadmapPage() {
  const { user, profile, loading, getAccessToken } = useAuth();
  const [items, setItems] = useState<RoadmapItem[]>([]);
  const [loadingRoadmap, setLoadingRoadmap] = useState(true);

  const fetchRoadmap = useCallback(async () => {
    const token = await getAccessToken();
    const res = await fetch('/api/roadmap', { headers: authHeaders(token) });
    if (res.ok) {
      const data = await res.json();
      setItems(Array.isArray(data) ? data : []);
    }
    setLoadingRoadmap(false);
  }, [getAccessToken]);

  useEffect(() => {
    if (!user) return;
    fetchRoadmap();
  }, [user, fetchRoadmap]);

  const handleToggle = useCallback(
    async (taskId: string, completed: boolean) => {
      const token = await getAccessToken();
      const res = await fetch(`/api/roadmap/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ completed }),
      });
      if (res.ok) {
        setItems((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? { ...t, completed, completed_at: completed ? new Date().toISOString() : null }
              : t
          )
        );
      }
    },
    [getAccessToken]
  );

  if (loading || !user) {
    return <LoadingState label="Loading roadmap…" />;
  }
  if (profile?.role !== 'founder') {
    return (
      <div className="vf-card max-w-lg p-8 text-center">
        <p className="text-[#666666]">Access denied.</p>
      </div>
    );
  }

  const timelineItems = items.map((t) => ({
    id: t.id,
    title: t.personalized_title || t.template?.title || 'Milestone',
    description: t.personalized_description || t.template?.description || null,
    timeframe: t.personalized_timeframe || t.template?.timeframe || null,
    subtasks: Array.isArray(t.subtasks) ? t.subtasks : [],
    completed: t.completed,
    completed_at: t.completed_at,
  }));

  return (
    <div className="w-full">
      <PageHeader
        eyebrow="Direction"
        title="Roadmap"
        description="Long-term milestones for your stage. Mark items complete as you ship — your timeline stays honest."
      />
      {loadingRoadmap ? (
        <LoadingState label="Loading roadmap…" className="min-h-[20vh] py-8" />
      ) : (
        <div className="mt-2">
          {timelineItems.length > 0 ? (
            <RoadmapTimeline items={timelineItems} onToggle={handleToggle} />
          ) : (
            <div className="vf-card p-8 text-center">
              <p className="text-[#666666]">No roadmap yet. Complete the questionnaire to generate one.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
