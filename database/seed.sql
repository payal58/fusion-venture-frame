-- VentureFrame Seed Data
-- Run after schema.sql.

-- 1) Questionnaire
INSERT INTO public.questionnaires (title, description, is_active) VALUES
  ('Startup Readiness Assessment', 'Assess your startup stage across idea, validation, early revenue, and growth.', true);

-- 2) Questions (scale 1-5; total max 100. Stage: Idea 0-20, Validation 21-40, Early Revenue 41-60, Growth 61-80)
INSERT INTO public.questions (questionnaire_id, order_index, question_text, question_type, options, max_score)
SELECT q.id, o.ord, o.txt, 'scale', '[1,2,3,4,5]', 5
FROM public.questionnaires q
CROSS JOIN (VALUES
  (1, 'Have you clearly defined your problem and target customer?'),
  (2, 'Do you have a written business plan or one-pager?'),
  (3, 'Have you validated demand (e.g. interviews, waitlist, letters of intent)?'),
  (4, 'Do you have a working MVP or prototype?'),
  (5, 'Have you acquired your first paying customer?'),
  (6, 'What is your monthly recurring revenue (MRR) range?'),
  (7, 'Do you have a defined pricing and packaging model?'),
  (8, 'Have you established key metrics (e.g. CAC, LTV, churn)?'),
  (9, 'Are you actively scaling customer acquisition?'),
  (10, 'Do you have a team or key hires in place?'),
  (11, 'Have you raised external funding or are you bootstrapped with traction?'),
  (12, 'Do you have legal structure and IP considerations in place?'),
  (13, 'Is your product-market fit validated by repeat usage or retention?'),
  (14, 'Do you have a scalable go-to-market strategy?'),
  (15, 'Have you built systems for operations and support?'),
  (16, 'Do you track financials (P&L, runway) regularly?'),
  (17, 'Have you defined your competitive advantage?'),
  (18, 'Are you iterating on product based on user feedback?'),
  (19, 'Do you have a clear vision and 12–24 month roadmap?'),
  (20, 'Have you established partnerships or channel distribution?')
) AS o(ord, txt)
WHERE q.title = 'Startup Readiness Assessment';

-- 3) Checklist templates by stage (Idea 0-20)
INSERT INTO public.checklist_templates (stage, order_index, title, description) VALUES
  ('idea', 1, 'Define problem and customer', 'Document the problem you solve and who your ideal customer is.'),
  ('idea', 2, 'Draft one-pager or business plan', 'Create a one-page summary of your idea, solution, and market.'),
  ('idea', 3, 'Conduct 10+ customer interviews', 'Talk to at least 10 potential users to validate the problem.'),
  ('idea', 4, 'Create a simple MVP or prototype', 'Build the smallest version of your product to test demand.'),
  ('idea', 5, 'Set up legal entity (optional)', 'Decide on structure (LLC, corp) and register if needed.');

-- Validation (21-40)
INSERT INTO public.checklist_templates (stage, order_index, title, description) VALUES
  ('validation', 1, 'Validate with letters of intent or waitlist', 'Get written interest or sign-ups from potential customers.'),
  ('validation', 2, 'Refine value proposition', 'Sharpen your messaging based on feedback.'),
  ('validation', 3, 'Build and test MVP', 'Ship a minimal version and measure usage.'),
  ('validation', 4, 'Define pricing hypothesis', 'Test willingness to pay with surveys or early offers.'),
  ('validation', 5, 'Document key assumptions', 'List and prioritize assumptions to validate next.');

-- Early Revenue (41-60)
INSERT INTO public.checklist_templates (stage, order_index, title, description) VALUES
  ('early_revenue', 1, 'Acquire first 10 paying customers', 'Focus on early adopters and feedback.'),
  ('early_revenue', 2, 'Set up billing and pricing', 'Implement pricing and payment collection.'),
  ('early_revenue', 3, 'Track basic metrics', 'Define and track CAC, LTV, churn, or key KPIs.'),
  ('early_revenue', 4, 'Establish support process', 'Define how you handle customer questions and issues.'),
  ('early_revenue', 5, 'Formalize legal and contracts', 'Use simple terms of service and contracts where needed.');

-- Growth (61-80)
INSERT INTO public.checklist_templates (stage, order_index, title, description) VALUES
  ('growth', 1, 'Scale acquisition channels', 'Double down on channels that work; test new ones.'),
  ('growth', 2, 'Improve retention and product', 'Reduce churn and ship features that drive retention.'),
  ('growth', 3, 'Build financial model and runway', 'Maintain P&L and runway; plan for next funding or profitability.'),
  ('growth', 4, 'Hire key roles', 'Identify and fill critical team gaps.'),
  ('growth', 5, 'Document playbooks', 'Create repeatable processes for sales, onboarding, and support.');

-- 4) Roadmap templates by stage
INSERT INTO public.roadmap_templates (stage, order_index, title, description, timeframe) VALUES
  ('idea', 1, 'Problem-solution fit', 'Validate that your solution addresses a real problem.', '0-1 month'),
  ('idea', 2, 'Customer discovery', 'Interview 20+ potential customers.', '1-2 months'),
  ('idea', 3, 'MVP scope', 'Define and build minimal MVP.', '2-3 months'),
  ('validation', 1, 'MVP launch', 'Ship MVP and get first users.', '0-2 months'),
  ('validation', 2, 'Pricing tests', 'Test pricing and packaging.', '1-3 months'),
  ('validation', 3, 'Pilot customers', 'Onboard 3-5 pilot or beta customers.', '2-4 months'),
  ('early_revenue', 1, 'First revenue', 'Convert pilots to paying; hit first $1K MRR.', '0-2 months'),
  ('early_revenue', 2, 'Repeatable sales', 'Document what works and systematize.', '1-3 months'),
  ('early_revenue', 3, 'Unit economics', 'Achieve positive or path to positive unit economics.', '2-4 months'),
  ('growth', 1, 'Scale acquisition', '2x traffic or pipeline in 6 months.', '0-3 months'),
  ('growth', 2, 'Retention focus', 'Improve retention and NPS.', '1-4 months'),
  ('growth', 3, 'Team and ops', 'Hire and build ops to support scale.', '2-6 months');
