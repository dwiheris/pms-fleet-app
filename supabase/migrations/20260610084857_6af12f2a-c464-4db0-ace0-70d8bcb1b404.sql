
CREATE TYPE public.class_society AS ENUM ('BKI', 'ABS', 'NK', 'KR', 'LR', 'DNV', 'RINA', 'CCS', 'OTHER');
CREATE TYPE public.survey_category AS ENUM ('Class', 'Statutory', 'CMS', 'Cargo Gear', 'Other');
CREATE TYPE public.survey_status AS ENUM ('Not Due', 'Due', 'Due Soon', 'Overdue', 'Postponed', 'Completed');

CREATE TABLE public.vessels (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  class_society class_society NOT NULL,
  class_number TEXT,
  imo_number TEXT,
  flag TEXT,
  port_of_registry TEXT,
  call_sign TEXT,
  vessel_type TEXT,
  owner TEXT,
  manager TEXT,
  built_date DATE,
  notes TEXT,
  source_pdf_name TEXT,
  report_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX vessels_name_idx ON public.vessels (name);
CREATE INDEX vessels_class_society_idx ON public.vessels (class_society);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.vessels TO anon, authenticated;
GRANT ALL ON public.vessels TO service_role;
ALTER TABLE public.vessels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public access vessels" ON public.vessels FOR ALL USING (true) WITH CHECK (true);

CREATE TABLE public.surveys (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  vessel_id UUID NOT NULL REFERENCES public.vessels(id) ON DELETE CASCADE,
  category survey_category NOT NULL DEFAULT 'Class',
  code TEXT,
  name TEXT NOT NULL,
  last_date DATE,
  next_date DATE,
  range_start DATE,
  range_end DATE,
  interval_months INTEGER,
  status survey_status,
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX surveys_vessel_idx ON public.surveys (vessel_id);
CREATE INDEX surveys_next_date_idx ON public.surveys (next_date);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.surveys TO anon, authenticated;
GRANT ALL ON public.surveys TO service_role;
ALTER TABLE public.surveys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public access surveys" ON public.surveys FOR ALL USING (true) WITH CHECK (true);

CREATE TABLE public.findings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  vessel_id UUID NOT NULL REFERENCES public.vessels(id) ON DELETE CASCADE,
  condition_no TEXT,
  status TEXT,
  finding_type TEXT,
  asset TEXT,
  description TEXT,
  date_created DATE,
  due_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX findings_vessel_idx ON public.findings (vessel_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.findings TO anon, authenticated;
GRANT ALL ON public.findings TO service_role;
ALTER TABLE public.findings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public access findings" ON public.findings FOR ALL USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER trg_vessels_updated BEFORE UPDATE ON public.vessels
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_surveys_updated BEFORE UPDATE ON public.surveys
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_findings_updated BEFORE UPDATE ON public.findings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
