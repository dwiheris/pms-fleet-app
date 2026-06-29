import { supabase } from "@/integrations/supabase/client";

export type Vessel = {
  id: string;
  name: string;
  class_society: "BKI" | "ABS" | "NK" | "KR" | "LR" | "DNV" | "RINA" | "CCS" | "OTHER";
  class_number: string | null;
  imo_number: string | null;
  flag: string | null;
  port_of_registry: string | null;
  call_sign: string | null;
  vessel_type: string | null;
  owner: string | null;
  manager: string | null;
  built_date: string | null;
  notes: string | null;
  source_pdf_name: string | null;
  report_date: string | null;
  created_at: string;
  updated_at: string;
};

export type Survey = {
  id: string;
  vessel_id: string;
  category: "Class" | "Statutory" | "CMS" | "Cargo Gear" | "Other";
  code: string | null;
  name: string;
  last_date: string | null;
  next_date: string | null;
  range_start: string | null;
  range_end: string | null;
  interval_months: number | null;
  status: string | null;
  remarks: string | null;
};

export type Finding = {
  id: string;
  vessel_id: string;
  condition_no: string | null;
  status: string | null;
  finding_type: string | null;
  asset: string | null;
  description: string | null;
  date_created: string | null;
  due_date: string | null;
};

export function normalizeSurveyDatesForSociety(
  survey: Survey,
  classSociety: Vessel["class_society"] | undefined,
): Survey {
  if (
    classSociety === "NK" &&
    survey.last_date &&
    survey.next_date &&
    survey.last_date > survey.next_date
  ) {
    return {
      ...survey,
      last_date: survey.next_date,
      next_date: survey.last_date,
    };
  }
  return survey;
}

export async function listVessels(): Promise<Vessel[]> {
  const { data, error } = await supabase.from("vessels").select("*").order("name");
  if (error) throw error;
  return (data ?? []) as Vessel[];
}

export async function listSurveysAll(): Promise<Survey[]> {
  const { data, error } = await supabase
    .from("surveys")
    .select("*")
    .order("next_date", { ascending: true, nullsFirst: false });
  if (error) throw error;
  return (data ?? []) as Survey[];
}

export async function listFindingsAll(): Promise<Finding[]> {
  const { data, error } = await supabase
    .from("findings")
    .select("*")
    .order("due_date", { ascending: true, nullsFirst: false });
  if (error) throw error;
  return (data ?? []) as Finding[];
}

export async function getVessel(id: string): Promise<Vessel | null> {
  const { data, error } = await supabase.from("vessels").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as Vessel | null;
}

export async function listSurveys(vesselId: string): Promise<Survey[]> {
  const { data, error } = await supabase
    .from("surveys")
    .select("*")
    .eq("vessel_id", vesselId)
    .order("next_date", { ascending: true, nullsFirst: false });
  if (error) throw error;
  return (data ?? []) as Survey[];
}

export async function listFindings(vesselId: string): Promise<Finding[]> {
  const { data, error } = await supabase.from("findings").select("*").eq("vessel_id", vesselId);
  if (error) throw error;
  return (data ?? []) as Finding[];
}
