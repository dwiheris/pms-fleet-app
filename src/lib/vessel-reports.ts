import {
  listVessels,
  listSurveysAll,
  listFindingsAll,
  normalizeSurveyDatesForSociety,
  type Finding,
  type Survey,
} from "@/lib/data";
import { listDefectReports, type DefectItem } from "@/lib/defects";
import {
  listOutstandingReqReports,
  isReqCompleted,
  type OutstandingReqItem,
} from "@/lib/outstanding-reqs";
import {
  listPmsFleet,
  listPmsOverdueJobs,
  listPmsPeriods,
  type PmsFleetOverdueJob,
  type PmsVesselSummary,
} from "@/lib/pms";
import { bucketFromDate, type Bucket } from "@/lib/status-utils";

export type VesselReportType = "SUMMARY" | "CLASS" | "PMS" | "DEFECT" | "REQ" | "COMPLETE";

export type VesselReportSurvey = Survey & {
  vesselName: string;
  followUpStatus: Bucket;
};

export type VesselReportFinding = Finding & {
  vesselName: string;
};

export type VesselReportDefect = DefectItem & {
  vesselName: string;
};

export type VesselReportReq = OutstandingReqItem & {
  vesselName: string;
};

export type VesselReportData = {
  key: string;
  vesselName: string;
  aliases: string[];
  classSurveys: VesselReportSurvey[];
  classFindings: VesselReportFinding[];
  pmsSummary: PmsVesselSummary | null;
  pmsJobs: PmsFleetOverdueJob[];
  defects: VesselReportDefect[];
  requisitions: VesselReportReq[];
};

export type VesselReportDataset = {
  vessels: VesselReportData[];
  unavailableSources: string[];
};

const VESSEL_PREFIXES = new Set(["MT", "MV", "KM", "TB", "LCT", "GAS", "MTS", "SS", "BKS"]);

const NOISE_WORDS = new Set(["OUTSTANDING", "OUTSTADING", "PR", "REQ", "REQUISITION"]);

const FLEET_VESSELS = [
  { name: "Rosa XVIII", aliases: ["Rosa XVIII", "Rosa VIII"] },
  { name: "Gas Camellia", aliases: ["Gas Camellia"] },
  { name: "Irena XVII", aliases: ["Irena XVII", "Irena XVIII"] },
  { name: "Jasmine XXXVII", aliases: ["Jasmine XXXVII"] },
  { name: "Gas Aurora", aliases: ["Gas Aurora"] },
  { name: "Sunrise Warrior", aliases: ["Sunrise Warrior"] },
  { name: "Gas Althea", aliases: ["Gas Althea"] },
  { name: "Malala VII", aliases: ["Malala VII"] },
  { name: "Michelle XXV", aliases: ["Michelle XXV"] },
] as const;

export function vesselNameTokens(value: string) {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .filter((token) => !VESSEL_PREFIXES.has(token) && !NOISE_WORDS.has(token));
}

export function normalizeVesselReportName(value: string) {
  return vesselNameTokens(value).join(" ");
}

export function sameVesselName(left: string, right: string) {
  const leftTokens = vesselNameTokens(left);
  const rightTokens = vesselNameTokens(right);
  if (!leftTokens.length || !rightTokens.length) return false;
  if (leftTokens.join(" ") === rightTokens.join(" ")) return true;
  if (leftTokens[0] !== rightTokens[0]) return false;
  const shorter = leftTokens.length <= rightTokens.length ? leftTokens : rightTokens;
  const longer = leftTokens.length > rightTokens.length ? leftTokens : rightTokens;
  return shorter.every((token) => longer.includes(token));
}

function isFindingClosed(status: string | null) {
  return /closed|complete|completed|done|cleared/i.test(status ?? "");
}

function isReqFollowUp(item: OutstandingReqItem) {
  return !isReqCompleted(item) && !/cancelled|canceled|rejected|void/i.test(item.status);
}

function createFleetReports(): VesselReportData[] {
  return FLEET_VESSELS.map((vessel) => ({
    key: normalizeVesselReportName(vessel.name),
    vesselName: vessel.name,
    aliases: [...vessel.aliases],
    classSurveys: [],
    classFindings: [],
    pmsSummary: null,
    pmsJobs: [],
    defects: [],
    requisitions: [],
  }));
}

function findFleetReport(reports: VesselReportData[], vesselName: string) {
  return (
    reports.find((report) => report.aliases.some((alias) => sameVesselName(alias, vesselName))) ??
    null
  );
}

async function loadLatestPmsByVessel() {
  const periods = await listPmsPeriods();
  const periodData = await Promise.all(
    periods.map(async (period) => ({
      period,
      fleet: await listPmsFleet(period),
      overdueJobs: await listPmsOverdueJobs(period),
    })),
  );
  const latestFleet: PmsVesselSummary[] = [];
  const latestJobs: PmsFleetOverdueJob[] = [];
  const matchedVessels: string[] = [];

  for (const data of periodData) {
    for (const summary of data.fleet) {
      if (matchedVessels.some((name) => sameVesselName(name, summary.name))) continue;
      matchedVessels.push(summary.name);
      latestFleet.push(summary);
      latestJobs.push(
        ...data.overdueJobs.filter((job) => sameVesselName(job.vesselName, summary.name)),
      );
    }
  }
  return [latestFleet, latestJobs] as const;
}

export async function loadVesselReportDataset(): Promise<VesselReportDataset> {
  const [classResult, pmsResult, defectResult, reqResult] = await Promise.allSettled([
    Promise.all([listVessels(), listSurveysAll(), listFindingsAll()]),
    loadLatestPmsByVessel(),
    listDefectReports(),
    listOutstandingReqReports(),
  ]);
  const reports = createFleetReports();
  const unavailableSources: string[] = [];

  if (classResult.status === "fulfilled") {
    const [vessels, surveys, findings] = classResult.value;
    const vesselById = new Map(vessels.map((vessel) => [vessel.id, vessel]));
    for (const rawSurvey of surveys) {
      const sourceVessel = vesselById.get(rawSurvey.vessel_id);
      if (!sourceVessel) continue;
      const report = findFleetReport(reports, sourceVessel.name);
      if (!report) continue;
      const survey = normalizeSurveyDatesForSociety(rawSurvey, sourceVessel.class_society);
      const vessel = vesselById.get(survey.vessel_id);
      if (!vessel) continue;
      const followUpStatus = bucketFromDate(survey.next_date);
      if (followUpStatus !== "overdue" && followUpStatus !== "due_soon") continue;
      report.classSurveys.push({
        ...survey,
        vesselName: vessel.name,
        followUpStatus,
      });
    }
    for (const finding of findings) {
      const vessel = vesselById.get(finding.vessel_id);
      if (!vessel || isFindingClosed(finding.status)) continue;
      const report = findFleetReport(reports, vessel.name);
      if (!report) continue;
      report.classFindings.push({
        ...finding,
        vesselName: vessel.name,
      });
    }
  } else {
    unavailableSources.push("Class Status");
  }

  if (pmsResult.status === "fulfilled") {
    const [fleet, overdueJobs] = pmsResult.value;
    for (const summary of fleet) {
      const report = findFleetReport(reports, summary.name);
      if (!report) continue;
      if (
        summary.status === "CRITICAL" ||
        summary.status === "WARNING" ||
        summary.overdueJobs > 0
      ) {
        report.pmsSummary = summary;
      }
    }
    for (const job of overdueJobs) {
      findFleetReport(reports, job.vesselName)?.pmsJobs.push(job);
    }
  } else {
    unavailableSources.push("PMS");
  }

  if (defectResult.status === "fulfilled") {
    for (const source of defectResult.value) {
      const report = findFleetReport(reports, source.vesselName);
      if (!report) continue;
      report.defects.push(
        ...source.defects
          .filter((item) => item.status !== "CLOSED")
          .map((item) => ({ ...item, vesselName: source.vesselName })),
      );
    }
  } else {
    unavailableSources.push("Defect List");
  }

  if (reqResult.status === "fulfilled") {
    for (const source of reqResult.value) {
      const report = findFleetReport(reports, source.vesselName);
      if (!report) continue;
      report.requisitions.push(
        ...source.items
          .filter(isReqFollowUp)
          .map((item) => ({ ...item, vesselName: source.vesselName })),
      );
    }
  } else {
    unavailableSources.push("Outstanding REQ");
  }

  return {
    vessels: reports,
    unavailableSources,
  };
}
