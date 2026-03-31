import type { SupabaseClient } from '@supabase/supabase-js';

/** Human-readable block from structured startup profile + profile segmentation (for AI prompts). */
export async function getMergedFounderContextForAi(
  supabase: SupabaseClient,
  userId: string
): Promise<{ startupProfileText: string; profileHints: string }> {
  const [{ data: startup }, { data: prof }] = await Promise.all([
    supabase.from('founder_startup_profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('profiles')
      .select('faculty, program, degree_level, skills, past_startups_count, startup_idea_status')
      .eq('id', userId)
      .maybeSingle(),
  ]);

  const lines: string[] = [];
  if (startup) {
    const s = startup as Record<string, unknown>;
    if (s.startup_name) lines.push(`Startup name: ${s.startup_name}`);
    if (s.industry) lines.push(`Industry: ${s.industry}`);
    if (s.problem_statement) lines.push(`Problem: ${String(s.problem_statement).slice(0, 4000)}`);
    if (s.target_customer) lines.push(`Target customer: ${s.target_customer}`);
    if (typeof s.team_size === 'number') lines.push(`Team size: ${s.team_size}`);
    if (s.founder_structure) lines.push(`Founder structure: ${s.founder_structure}`);
    if (s.revenue_status) lines.push(`Revenue status: ${s.revenue_status}`);
  }
  const startupProfileText = lines.length ? lines.join('\n') : '';

  const hints: string[] = [];
  if (prof) {
    const p = prof as Record<string, unknown>;
    if (p.faculty) hints.push(`Faculty: ${p.faculty}`);
    if (p.program) hints.push(`Program: ${p.program}`);
    if (p.degree_level) hints.push(`Degree level: ${p.degree_level}`);
    if (typeof p.past_startups_count === 'number') hints.push(`Past startups (count): ${p.past_startups_count}`);
    if (p.startup_idea_status !== null && p.startup_idea_status !== undefined) {
      hints.push(`Has startup idea (self-reported): ${p.startup_idea_status ? 'yes' : 'no'}`);
    }
    const skills = p.skills as string[] | null | undefined;
    if (skills && skills.length) hints.push(`Skills: ${skills.join(', ')}`);
  }
  const profileHints = hints.length ? hints.join(' · ') : '';

  return { startupProfileText, profileHints };
}
