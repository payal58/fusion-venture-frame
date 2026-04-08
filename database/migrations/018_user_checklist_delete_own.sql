-- Allow founders to delete their own checklist rows (e.g. clearing not-started tasks on assessment retake)
CREATE POLICY "Users can delete own user_checklist_tasks"
  ON public.user_checklist_tasks
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
