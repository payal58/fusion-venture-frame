-- Ensure business_stage has updated_at (required by code).

ALTER TABLE public.business_stage
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

-- If column is newly added, initialize existing rows.
UPDATE public.business_stage
SET updated_at = created_at
WHERE updated_at IS NULL;

-- Basic default for future updates.
ALTER TABLE public.business_stage
  ALTER COLUMN updated_at SET DEFAULT NOW();

