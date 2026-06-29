CREATE TABLE public.pms_vessels (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.pms_reports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  vessel_id UUID NOT NULL REFERENCES public.pms_vessels(id) ON DELETE CASCADE,
  period TEXT NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  source_file_name TEXT,
  report_date DATE,
  total_jobs INTEGER NOT NULL DEFAULT 0,
  overdue_jobs INTEGER NOT NULL DEFAULT 0,
  completed_jobs INTEGER NOT NULL DEFAULT 0,
  overdue_pct NUMERIC(7,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'NO DATA'
    CHECK (status IN ('OK', 'WARNING', 'CRITICAL', 'NO DATA')),
  me_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  ae_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  components JSONB NOT NULL DEFAULT '[]'::jsonb,
  me_running_hours JSONB NOT NULL DEFAULT '{}'::jsonb,
  ae_running_hours JSONB NOT NULL DEFAULT '{}'::jsonb,
  me_overdue_count INTEGER NOT NULL DEFAULT 0,
  ae_overdue_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (vessel_id, period)
);

CREATE TABLE public.pms_jobs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  report_id UUID NOT NULL REFERENCES public.pms_reports(id) ON DELETE CASCADE,
  vessel_id UUID NOT NULL REFERENCES public.pms_vessels(id) ON DELETE CASCADE,
  engine_type TEXT NOT NULL CHECK (engine_type IN ('ME', 'AE')),
  ae_unit TEXT,
  description TEXT NOT NULL,
  item_count INTEGER NOT NULL DEFAULT 1,
  interval_label TEXT NOT NULL DEFAULT '-',
  max_overdue_hours NUMERIC(12,1) NOT NULL DEFAULT 0,
  min_overdue_hours NUMERIC(12,1) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'OVERDUE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX pms_reports_period_idx ON public.pms_reports (period DESC);
CREATE INDEX pms_reports_vessel_idx ON public.pms_reports (vessel_id);
CREATE INDEX pms_jobs_report_idx ON public.pms_jobs (report_id);
CREATE INDEX pms_jobs_vessel_idx ON public.pms_jobs (vessel_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.pms_vessels TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pms_reports TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pms_jobs TO anon, authenticated;
GRANT ALL ON public.pms_vessels, public.pms_reports, public.pms_jobs TO service_role;

ALTER TABLE public.pms_vessels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pms_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pms_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public access pms vessels"
  ON public.pms_vessels FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public access pms reports"
  ON public.pms_reports FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public access pms jobs"
  ON public.pms_jobs FOR ALL USING (true) WITH CHECK (true);

CREATE TRIGGER trg_pms_vessels_updated BEFORE UPDATE ON public.pms_vessels
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_pms_reports_updated BEFORE UPDATE ON public.pms_reports
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
