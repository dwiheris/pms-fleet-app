export type LocalParseResult = {
  vessel: {
    name: string;
    class_society: "BKI" | "ABS" | "NK" | "KR" | "LR" | "DNV" | "RINA" | "CCS" | "OTHER";
    class_number?: string | null;
    imo_number?: string | null;
    flag?: string | null;
    port_of_registry?: string | null;
    call_sign?: string | null;
    vessel_type?: string | null;
    owner?: string | null;
    manager?: string | null;
    built_date?: string | null;
    report_date?: string | null;
  };
  surveys: Array<{
    category: "Class" | "Statutory" | "CMS" | "Cargo Gear" | "Other";
    code?: string | null;
    name: string;
    last_date?: string | null;
    next_date?: string | null;
    range_start?: string | null;
    range_end?: string | null;
    status?: string | null;
    remarks?: string | null;
  }>;
  findings: Array<{
    condition_no?: string | null;
    status?: string | null;
    finding_type?: string | null;
    asset?: string | null;
    description?: string | null;
    date_created?: string | null;
    due_date?: string | null;
  }>;
  warnings: string[];
};

const MONTHS: Record<string, string> = {
  jan: "01",
  january: "01",
  feb: "02",
  february: "02",
  mar: "03",
  march: "03",
  apr: "04",
  april: "04",
  may: "05",
  jun: "06",
  june: "06",
  jul: "07",
  july: "07",
  aug: "08",
  august: "08",
  sep: "09",
  sept: "09",
  september: "09",
  oct: "10",
  october: "10",
  nov: "11",
  november: "11",
  dec: "12",
  december: "12",
};

const DATE_PATTERN = String.raw`(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{4}|\d{1,2}[\s-]+[A-Za-z]{3,9}[\s,-]+\d{4}|[A-Za-z]{3,9}[\s-]+\d{1,2},?\s*\d{4})`;
const MONTH_DATE_PATTERN = String.raw`\d{4}-\d{1,2}`;
const CANONICAL_VESSEL_NAMES = [
  "ROSA XVIII",
  "GAS CAMELLIA",
  "IRENA XVII",
  "JASMINE XXXVII",
  "GAS AURORA",
  "SUNRISE WARRIOR",
  "GAS ALTHEA",
  "MALALA VII",
  "MICHELLE XXV",
];

function clean(value: string | undefined) {
  return value?.replace(/\s+/g, " ").trim() || null;
}

function collapseRepeatedPairs(value: string | null) {
  if (!value || value.length % 2 !== 0) return value;
  let collapsed = "";
  for (let index = 0; index < value.length; index += 2) {
    if (value[index] !== value[index + 1]) return value;
    collapsed += value[index];
  }
  return collapsed;
}

function normalizeVesselName(value: string) {
  const cleaned = value
    .replace(/\.pdf$/i, "")
    .replace(/^Vessel Status Report[-\s]*/i, "")
    .replace(/^BKI\s+/i, "")
    .replace(/\s+(?:BKI|ABS|NK|KR)$/i, "")
    .replace(
      /\s+(?:JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUN(?:E)?|JUL(?:Y)?|AUG(?:UST)?|SEP(?:TEMBER)?|OCT(?:OBER)?|NOV(?:EMBER)?|DEC(?:EMBER)?)(?:\s+\d{4})?$/i,
      "",
    )
    .replace(/\s+\d{4}$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const compact = cleaned.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const collapsedCompact = collapseRepeatedPairs(compact);

  return (
    CANONICAL_VESSEL_NAMES.find((name) => {
      const canonicalCompact = name.replace(/[^A-Z0-9]/g, "");
      return canonicalCompact === compact || canonicalCompact === collapsedCompact;
    }) ?? cleaned
  );
}

function firstMatch(text: string, patterns: RegExp[]) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) return clean(match[1]);
  }
  return null;
}

function normalizeDate(value: string | null | undefined) {
  if (!value) return null;
  const input = value.replace(/,/g, " ").replace(/\s+/g, " ").trim();

  let match = input.match(/^(\d{4})-(\d{1,2})$/);
  if (match) return `${match[1]}-${match[2].padStart(2, "0")}-01`;

  match = input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;

  match = input.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (match) return `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;

  match = input.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s-]+(\d{4})$/);
  if (match) {
    const month = MONTHS[match[2].toLowerCase()];
    return month ? `${match[3]}-${month}-${match[1].padStart(2, "0")}` : null;
  }

  match = input.match(/^([A-Za-z]{3,9})[\s-]+(\d{1,2})[\s-]+(\d{4})$/);
  if (match) {
    const month = MONTHS[match[1].toLowerCase()];
    return month ? `${match[3]}-${month}-${match[2].padStart(2, "0")}` : null;
  }

  return null;
}

function addQualityWarnings(
  result: Omit<LocalParseResult, "warnings">,
  extraWarnings: string[] = [],
) {
  const warnings = [...extraWarnings];
  if (!result.vessel.name.trim()) warnings.push("Vessel name was not found.");
  if (!result.vessel.imo_number || !/^\d{7}$/.test(result.vessel.imo_number)) {
    warnings.push("IMO number is missing or invalid.");
  }
  if (!result.vessel.class_number) warnings.push("Class number was not found.");
  if (!result.vessel.report_date) warnings.push("Report date was not found.");
  if (result.surveys.length === 0) warnings.push("No survey items were found.");
  for (const survey of result.surveys) {
    if (!survey.last_date && !survey.next_date && !survey.range_start && !survey.range_end) {
      warnings.push(`Survey "${survey.name}" has no date information.`);
    }
  }
  return { ...result, warnings: Array.from(new Set(warnings)) };
}

function datesFrom(value: string) {
  return Array.from(value.matchAll(new RegExp(DATE_PATTERN, "gi")))
    .map((match) => normalizeDate(match[0]))
    .filter((date): date is string => Boolean(date));
}

function parseStatus(segment: string) {
  if (/\bOverdue\b/i.test(segment)) return "Overdue";
  if (/\bDue within \d+ Days\b|\bDue Soon\b|\b90 Days\b/i.test(segment)) return "Due Soon";
  if (/\bNot Due\b/i.test(segment)) return "Not Due";
  if (/\bPostponed\b/i.test(segment)) return "Postponed";
  if (/\bCompleted\b/i.test(segment)) return "Completed";
  if (/\bDue\b/i.test(segment)) return "Due";
  return null;
}

function parseDateFields(segment: string) {
  const dates = datesFrom(segment);
  const rangeMatch = segment.match(
    new RegExp(`(${DATE_PATTERN})\\s+(?:to|-)\\s+(${DATE_PATTERN})`, "i"),
  );
  const rangeStart = normalizeDate(rangeMatch?.[1]);
  const rangeEnd = normalizeDate(rangeMatch?.[2]);
  const status = parseStatus(segment);
  const datesOutsideRange = dates.filter((date) => date !== rangeStart && date !== rangeEnd);
  const onlyOutsideDate = datesOutsideRange.length === 1 ? datesOutsideRange[0] : null;
  const outsideDateIsWithinRange =
    Boolean(onlyOutsideDate && rangeStart && rangeEnd) &&
    onlyOutsideDate! >= rangeStart! &&
    onlyOutsideDate! <= rangeEnd!;

  return {
    last_date: outsideDateIsWithinRange ? null : (datesOutsideRange[0] ?? null),
    next_date: outsideDateIsWithinRange
      ? onlyOutsideDate
      : (datesOutsideRange[1] ?? rangeEnd ?? null),
    range_start: rangeStart,
    range_end: rangeEnd,
    status,
  };
}

function segmentBetween(text: string, start: string, end: string) {
  const startIndex = text.indexOf(start);
  if (startIndex < 0) return "";
  const endIndex = text.indexOf(end, startIndex + start.length);
  return text.slice(startIndex, endIndex < 0 ? undefined : endIndex);
}

function segmentBetweenLast(text: string, start: string, end: string) {
  const startIndex = text.lastIndexOf(start);
  if (startIndex < 0) return "";
  const endIndex = text.indexOf(end, startIndex + start.length);
  return text.slice(startIndex, endIndex < 0 ? undefined : endIndex);
}

function segmentBetweenPatterns(text: string, start: RegExp, end: RegExp) {
  const startMatch = start.exec(text);
  if (!startMatch) return "";
  const sectionStart = startMatch.index + startMatch[0].length;
  const remainder = text.slice(sectionStart);
  const endMatch = end.exec(remainder);
  return remainder.slice(0, endMatch ? endMatch.index : undefined);
}

function segmentBetweenLastPatterns(text: string, start: RegExp, end: RegExp) {
  const matches = Array.from(
    text.matchAll(new RegExp(start.source, `${start.flags.replace("g", "")}g`)),
  );
  const startMatch = matches.at(-1);
  if (!startMatch) return "";
  const sectionStart = startMatch.index! + startMatch[0].length;
  const remainder = text.slice(sectionStart);
  const endMatch = end.exec(remainder);
  return remainder.slice(0, endMatch ? endMatch.index : undefined);
}

function parseNamedSurveys(
  section: string,
  category: LocalParseResult["surveys"][number]["category"],
  names: string[],
) {
  const surveys: LocalParseResult["surveys"] = [];

  for (let index = 0; index < names.length; index++) {
    const name = names[index];
    const start = section.toLowerCase().indexOf(name.toLowerCase());
    if (start < 0) continue;

    const followingStarts = names
      .slice(index + 1)
      .map((nextName) => section.toLowerCase().indexOf(nextName.toLowerCase(), start + name.length))
      .filter((position) => position >= 0);
    const end = followingStarts.length > 0 ? Math.min(...followingStarts) : section.length;
    const segment = section.slice(start + name.length, end);
    surveys.push({ category, name, ...parseDateFields(segment) });
  }

  return surveys;
}

function parseAbsNamedSurveys(
  section: string,
  category: LocalParseResult["surveys"][number]["category"],
  names: string[],
) {
  const surveys: LocalParseResult["surveys"] = [];

  for (let index = 0; index < names.length; index++) {
    const name = names[index];
    const start = section.toLowerCase().indexOf(name.toLowerCase());
    if (start < 0) continue;

    const followingStarts = names
      .slice(index + 1)
      .map((nextName) => section.toLowerCase().indexOf(nextName.toLowerCase(), start + name.length))
      .filter((position) => position >= 0);
    const end = followingStarts.length > 0 ? Math.min(...followingStarts) : section.length;
    const segment = section.slice(start + name.length, end);
    const dates = datesFrom(segment);
    const rangeMatch = segment.match(
      new RegExp(`(${DATE_PATTERN})\\s+(?:to|-)\\s+(${DATE_PATTERN})`, "i"),
    );
    const rangeStart = normalizeDate(rangeMatch?.[1]);
    const rangeEnd = normalizeDate(rangeMatch?.[2]);
    const nextDate = dates[0] ?? null;
    const remainingDates = dates
      .slice(1)
      .filter((date) => date !== rangeStart && date !== rangeEnd);

    surveys.push({
      category,
      name,
      last_date: remainingDates[0] ?? null,
      next_date: nextDate,
      range_start: rangeStart,
      range_end: rangeEnd,
      status: parseStatus(segment),
    });
  }

  return surveys;
}

function absSurveyNameKey(name: string) {
  return name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

function isAbsSurveyNoise(line: string) {
  return (
    !line ||
    /^(?:--- Page|Class Survey|Statutory Survey|Survey Description|Survey Name|Survey Type|Status|Due Date|Range Date|Last Survey|Last Date|Attendance|Vessel Status|Page \d+|American Bureau of Shipping|ABS Plaza)/i.test(
      line,
    ) ||
    /^(?:Survey Status|Survey Date|Window From|Window To|Credit Date|Completion Date)$/i.test(line)
  );
}

function parseAbsSurveyBlock(
  block: string,
  category: LocalParseResult["surveys"][number]["category"],
) {
  const firstDate = block.search(new RegExp(DATE_PATTERN, "i"));
  const firstStatus = block.search(
    /\s(?:Not Due|Due Soon|Overdue|Postponed|Completed|Complete|Due|Open|Closed)\b/i,
  );
  const markers = [firstDate, firstStatus].filter((position) => position > 0);
  if (markers.length === 0) return null;

  const firstMarker = Math.min(...markers);
  const name = clean(
    block
      .slice(0, firstMarker)
      .replace(/^\d+(?:\.\d+)*\s+/, "")
      .replace(/\s+/g, " "),
  );
  if (!name || name.length < 3 || !/[A-Za-z]/.test(name) || isAbsSurveyNoise(name)) return null;

  const rangeMatch = block.match(
    new RegExp(`(${DATE_PATTERN})\\s+(?:to|-)\\s+(${DATE_PATTERN})`, "i"),
  );
  const rangeStart = normalizeDate(rangeMatch?.[1]);
  const rangeEnd = normalizeDate(rangeMatch?.[2]);
  const datesOutsideRange = datesFrom(block).filter(
    (date) => date !== rangeStart && date !== rangeEnd,
  );
  const nextDate = datesOutsideRange[0] ?? rangeEnd ?? null;
  const lastDate = datesOutsideRange.length > 1 ? datesOutsideRange.at(-1)! : null;
  const rawStatus =
    block.match(/\b(Not Due|Due Soon|Overdue|Postponed|Completed|Complete|Due)\b/i)?.[1] ?? null;

  return {
    category,
    name,
    last_date: lastDate,
    next_date: nextDate,
    range_start: rangeStart,
    range_end: rangeEnd,
    status: rawStatus
      ? rawStatus.toLowerCase() === "complete"
        ? "Completed"
        : rawStatus.replace(/\b\w/g, (letter) => letter.toUpperCase())
      : null,
  } satisfies LocalParseResult["surveys"][number];
}

function parseAbsSurveyTable(
  section: string,
  category: LocalParseResult["surveys"][number]["category"],
) {
  const lines = section
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => !isAbsSurveyNoise(line));
  const surveys: LocalParseResult["surveys"] = [];
  let pendingName = "";

  for (const line of lines) {
    const hasDate = new RegExp(DATE_PATTERN, "i").test(line);
    const hasStatus = /\b(?:Not Due|Due Soon|Overdue|Postponed|Completed|Complete|Due)\b/i.test(
      line,
    );

    if (!hasDate && !hasStatus) {
      if (/[A-Za-z]/.test(line) && line.length < 180) {
        pendingName = clean(`${pendingName} ${line}`) ?? "";
      }
      continue;
    }

    const marker = line.search(
      new RegExp(
        `(?:${DATE_PATTERN}|\\bNot Due\\b|\\bDue Soon\\b|\\bOverdue\\b|\\bPostponed\\b|\\bCompleted?\\b|\\bDue\\b)`,
        "i",
      ),
    );
    const prefix = marker > 0 ? line.slice(0, marker).trim() : "";
    const block =
      pendingName && (!prefix || prefix.split(/\s+/).length <= 3) ? `${pendingName} ${line}` : line;
    pendingName = "";

    const survey = parseAbsSurveyBlock(block, category);
    if (survey) surveys.push(survey);
  }

  return surveys;
}

const ABS_INSPECTION_PATTERN = String.raw`(?:Internal Examination|External Examination|Visual Examination|Operational Test|Thickness Measurement|Pressure Test|Function Test|Close-up Survey|General Examination|Nondestructive Testing|Non-destructive Testing|Ultrasonic Examination|Examination|Ops\.?\s*Test|Thk\.?\s*Meas|Gauging|Testing|UWILD|NDT|NDE)`;

function isAbsAssetTableNoise(line: string) {
  return (
    !line ||
    /^(?:--- Page|Page \d+|American Bureau of Shipping|ABS Plaza|Vessel Status|ASSETUID\b|Asset Name\b|Inspection Type\b|Done Date\b|Prev Surveyed By\b|ABS Program\b|CE Eligible\b|Due Date\/Ext\. Date\b|Next Due Date\b)/i.test(
      line,
    )
  );
}

function isAbsAssetGroupCandidate(line: string) {
  return (
    line.length >= 3 &&
    line.length <= 90 &&
    /[A-Za-z]/.test(line) &&
    !new RegExp(DATE_PATTERN, "i").test(line) &&
    !/^(?:Survey Type|Due Date|Vessel Compartments|Contents|Notes?|Legend|Status)\b/i.test(line)
  );
}

function parseAbsAssetSurveys(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const surveys: LocalParseResult["surveys"] = [];
  let surveyType: string | null = null;
  let surveyDueDate: string | null = null;
  let groupCandidate: string | null = null;
  let assetGroup: string | null = null;
  let pending:
    | {
        code: string;
        parts: string[];
        surveyType: string | null;
        surveyDueDate: string | null;
        assetGroup: string | null;
      }
    | undefined;

  const flush = () => {
    if (!pending) return;

    const block = pending.parts.join(" ").replace(/\s+/g, " ").trim();
    const inspectionMatch = block.match(new RegExp(`\\b(${ABS_INSPECTION_PATTERN})\\b`, "i"));
    const firstDateIndex = block.search(new RegExp(DATE_PATTERN, "i"));
    const inspectionIndex = inspectionMatch?.index ?? -1;
    const nameEndCandidates = [inspectionIndex, firstDateIndex].filter((index) => index > 0);
    const nameEnd = nameEndCandidates.length > 0 ? Math.min(...nameEndCandidates) : block.length;
    const name =
      clean(
        block
          .slice(0, nameEnd)
          .replace(new RegExp(`^${pending.code}\\s*`), "")
          .replace(/\b(?:CE|ABS Program)\s*$/i, ""),
      ) ?? `ABS Asset ${pending.code}`;
    const dates = datesFrom(block);
    let lastDate: string | null = null;
    let nextDate: string | null = null;
    let dueOrExtendedDate: string | null = null;

    if (dates.length === 1) {
      nextDate = dates[0];
    } else if (dates.length === 2) {
      lastDate = dates[0];
      nextDate = dates[1];
    } else if (dates.length >= 3) {
      lastDate = dates[0];
      dueOrExtendedDate = dates.at(-2) ?? null;
      nextDate = dates.at(-1) ?? null;
    }

    const inspectionType = clean(inspectionMatch?.[1]);
    const details = [
      pending.surveyType && `Survey type: ${pending.surveyType}`,
      pending.assetGroup && `Asset group: ${pending.assetGroup}`,
      inspectionType && `Inspection: ${inspectionType}`,
      /\bCE\b/i.test(block) && "CE eligible",
      /\bABS Program\b/i.test(block) && "ABS program",
      dueOrExtendedDate && `Due/extended date: ${dueOrExtendedDate}`,
      pending.surveyDueDate && `Survey due: ${pending.surveyDueDate}`,
    ].filter(Boolean);

    surveys.push({
      category: /machinery|continuous/i.test(pending.surveyType ?? "") ? "CMS" : "Class",
      code: pending.code,
      name,
      last_date: lastDate,
      next_date: nextDate ?? pending.surveyDueDate,
      status: null,
      remarks: details.join("; ") || null,
    });
    pending = undefined;
  };

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    const nextLine = lines[lineIndex + 1] ?? "";
    const surveyTypeMatch = line.match(
      new RegExp(String.raw`^Survey Type:\s*(.+?)(?:\s+Due Date:\s*(${DATE_PATTERN}))?\s*$`, "i"),
    );
    if (surveyTypeMatch) {
      flush();
      surveyType = clean(surveyTypeMatch[1]);
      surveyDueDate = normalizeDate(surveyTypeMatch[2]);
      groupCandidate = null;
      assetGroup = null;
      continue;
    }

    if (/^ASSETUID\b/i.test(line)) {
      flush();
      assetGroup = groupCandidate;
      continue;
    }

    const assetStart = line.match(/^(\d{6,12})(?:\s+(.+))?$/);
    if (assetGroup && assetStart) {
      flush();
      pending = {
        code: assetStart[1],
        parts: [line],
        surveyType,
        surveyDueDate,
        assetGroup,
      };
      continue;
    }

    if (pending) {
      if (/^ASSETUID\b/i.test(nextLine) && isAbsAssetGroupCandidate(line)) {
        flush();
        groupCandidate = line;
        continue;
      }
      if (isAbsAssetTableNoise(line)) {
        flush();
      } else {
        pending.parts.push(line);
      }
      continue;
    }

    if (isAbsAssetGroupCandidate(line)) groupCandidate = line;
  }
  flush();

  return surveys.filter(
    (survey) =>
      survey.code &&
      survey.name &&
      (survey.last_date || survey.next_date || survey.remarks?.includes("Inspection:")),
  );
}

function mergeAbsSurveys(
  primary: LocalParseResult["surveys"],
  fallback: LocalParseResult["surveys"],
) {
  const merged = new Map<string, LocalParseResult["surveys"][number]>();
  for (const survey of [...primary, ...fallback]) {
    const key = survey.code
      ? `${survey.category}|CODE:${survey.code}`
      : `${survey.category}|${absSurveyNameKey(survey.name)}`;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, survey);
      continue;
    }
    merged.set(key, {
      ...existing,
      code: existing.code ?? survey.code,
      last_date: existing.last_date ?? survey.last_date,
      next_date: existing.next_date ?? survey.next_date,
      range_start: existing.range_start ?? survey.range_start,
      range_end: existing.range_end ?? survey.range_end,
      status: existing.status ?? survey.status,
      remarks: existing.remarks ?? survey.remarks,
    });
  }
  return [...merged.values()];
}

function parseNkNamedSurveys(
  section: string,
  category: LocalParseResult["surveys"][number]["category"],
  names: string[],
) {
  const surveys: LocalParseResult["surveys"] = [];

  for (let index = 0; index < names.length; index++) {
    const name = names[index];
    const start = section.toLowerCase().indexOf(name.toLowerCase());
    if (start < 0) continue;

    const followingStarts = names
      .slice(index + 1)
      .map((nextName) => section.toLowerCase().indexOf(nextName.toLowerCase(), start + name.length))
      .filter((position) => position >= 0);
    const end = followingStarts.length > 0 ? Math.min(...followingStarts) : section.length;
    const segment = section.slice(start + name.length, end);
    const rangeMatch = segment.match(
      new RegExp(`(${DATE_PATTERN})\\s+(?:to|-)\\s+(${DATE_PATTERN})`, "i"),
    );
    const rangeStart = normalizeDate(rangeMatch?.[1]);
    const rangeEnd = normalizeDate(rangeMatch?.[2]);
    const datesOutsideRange = datesFrom(segment).filter(
      (date) => date !== rangeStart && date !== rangeEnd,
    );
    const outOfUse = /\bOut of Use\b/i.test(segment);

    // ClassNK column order is Due Date, Range Date, Postponed, then Last Date.
    const nextDate = outOfUse ? null : (datesOutsideRange[0] ?? null);
    const lastDate =
      datesOutsideRange.length > 1
        ? datesOutsideRange.at(-1)!
        : outOfUse
          ? (datesOutsideRange[0] ?? null)
          : null;

    surveys.push({
      category,
      name,
      last_date: lastDate,
      next_date: nextDate,
      range_start: rangeStart,
      range_end: rangeEnd,
      status: outOfUse ? "Out of Use" : parseStatus(segment),
    });
  }

  return surveys;
}

function nkSurveyNameKey(name: string) {
  return name
    .toUpperCase()
    .replace(/\(\*\d+\)/g, "")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

function isNkSurveyNoise(line: string) {
  return (
    !line ||
    /^(?:--- Page|Survey Status|Kind of Survey|Status|Due Date|Range Date|Postponed|Last Date|Current Statutory Certificates|Certificate|Kind|Expiry Date|Extended|Note|e-Cert|General|Condition|NK-SHIPS|Page \d+)/i.test(
      line,
    ) ||
    /^\(\*\d+\)\s*:/i.test(line) ||
    /For the details of status|Last Partial Survey Date|Last Simplified Partial Survey Date/i.test(
      line,
    )
  );
}

function parseNkSurveyBlock(
  block: string,
  category: LocalParseResult["surveys"][number]["category"],
) {
  const firstDate = block.search(new RegExp(DATE_PATTERN, "i"));
  const markerPositions = [
    firstDate,
    block.search(/\s--(?:\s|$)/),
    block.search(/\sOut of Use\b/i),
    block.search(/\sPostponed\b/i),
  ].filter((position) => position > 0);
  if (markerPositions.length === 0) return null;

  const firstMarker = Math.min(...markerPositions);
  const name = clean(
    block
      .slice(0, firstMarker)
      .replace(/\s+\*+\s*$/, "")
      .replace(/\s+/g, " "),
  );
  if (!name || name.length < 3 || !/[A-Za-z]/.test(name) || isNkSurveyNoise(name)) return null;

  const rangeMatch = block.match(
    new RegExp(`(${DATE_PATTERN})\\s+(?:to|-)\\s+(${DATE_PATTERN})`, "i"),
  );
  const rangeStart = normalizeDate(rangeMatch?.[1]);
  const rangeEnd = normalizeDate(rangeMatch?.[2]);
  const datesOutsideRange = datesFrom(block).filter(
    (date) => date !== rangeStart && date !== rangeEnd,
  );
  const outOfUse = /\bOut of Use\b/i.test(block);
  const postponed = /\bPostponed\b/i.test(block);

  return {
    category,
    name,
    last_date:
      datesOutsideRange.length > 1
        ? datesOutsideRange.at(-1)!
        : outOfUse
          ? (datesOutsideRange[0] ?? null)
          : null,
    next_date: outOfUse ? null : (datesOutsideRange[0] ?? null),
    range_start: rangeStart,
    range_end: rangeEnd,
    status: outOfUse ? "Out of Use" : postponed ? "Postponed" : parseStatus(block),
  } satisfies LocalParseResult["surveys"][number];
}

function parseNkSurveyTable(
  section: string,
  category: LocalParseResult["surveys"][number]["category"],
) {
  const lines = section
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => !isNkSurveyNoise(line));
  const surveys: LocalParseResult["surveys"] = [];
  let pendingName = "";

  for (const line of lines) {
    const hasDate = new RegExp(DATE_PATTERN, "i").test(line);
    const hasTableValue = hasDate || /\s--(?:\s|$)|\bOut of Use\b|\bPostponed\b/i.test(line);

    if (!hasTableValue) {
      if (/[A-Za-z]/.test(line) && !/^(?:or\s+)?\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}/i.test(line)) {
        pendingName = clean(`${pendingName} ${line}`) ?? "";
      }
      continue;
    }

    let block = line;
    const marker = line.search(
      new RegExp(`(?:${DATE_PATTERN}|\\s--(?:\\s|$)|\\sOut of Use\\b|\\sPostponed\\b)`, "i"),
    );
    const prefix = marker > 0 ? line.slice(0, marker) : "";
    if (pendingName && (!prefix || prefix.split(/\s+/).length <= 3)) {
      block = `${pendingName} ${line}`;
    }
    pendingName = "";

    const survey = parseNkSurveyBlock(block, category);
    if (survey) surveys.push(survey);
  }

  return surveys;
}

function mergeNkSurveys(
  primary: LocalParseResult["surveys"],
  fallback: LocalParseResult["surveys"],
) {
  const merged = new Map<string, LocalParseResult["surveys"][number]>();
  for (const survey of [...primary, ...fallback]) {
    const key = `${survey.category}|${nkSurveyNameKey(survey.name)}`;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, survey);
      continue;
    }
    merged.set(key, {
      ...existing,
      code: existing.code ?? survey.code,
      last_date: existing.last_date ?? survey.last_date,
      next_date: existing.next_date ?? survey.next_date,
      range_start: existing.range_start ?? survey.range_start,
      range_end: existing.range_end ?? survey.range_end,
      status: existing.status ?? survey.status,
      remarks: existing.remarks ?? survey.remarks,
    });
  }
  return [...merged.values()];
}

function parseBki(text: string, fileName: string): LocalParseResult {
  const classification = segmentBetween(text, "CLASSIFICATION", "STATUTORY");
  const statutory = segmentBetween(text, "STATUTORY", "RECOMMENDATION");
  const classSurveyNames = [
    "Special Survey",
    "Annual Survey",
    "Docking Survey",
    "Intermediate Survey",
    "Propeller Shaft (center-aft), Method 4",
    "Propeller Shaft (starboard-aft), Method 4",
    "Propeller Shaft (port-aft), Method 4",
    "Boiler Survey (No.1)",
    "Boiler Survey (No.2)",
    "CMS Mesin Utama",
  ];
  const statutoryNames = [
    "LOAD LINE ANNUAL",
    "LOAD LINE ADDITIONAL ILLC 88",
    "LOAD LINE RENEWAL (PM 39)",
    "LOAD LINE RENEWAL ILLC 88",
  ];
  const recommendationSection = segmentBetween(text, "RECOMMENDATION", "MEMORANDA");
  const memorandaSection = segmentBetweenLast(
    text,
    "No. Memoranda Date Created",
    "ISSUED CERTIFICATE",
  );

  const name = normalizeVesselName(
    firstMatch(text, [
      /Nama Kapal \(Name of Ship\)\s+(.+?)\s+Nama Sebelumnya/i,
      /VESSEL STATUS FOR SHIP'S OWNER\s+(.+?)\s+Register Number/i,
    ]) ?? fileName,
  );

  const surveys = [
    ...parseNamedSurveys(classification, "Class", classSurveyNames),
    ...parseNamedSurveys(statutory, "Statutory", statutoryNames),
  ].map((survey) => {
    if (!survey.range_start && survey.last_date && survey.next_date) {
      return {
        ...survey,
        last_date: survey.next_date,
        next_date: survey.last_date,
      };
    }
    return survey;
  });
  const findings = Array.from(
    recommendationSection.matchAll(
      new RegExp(String.raw`(\d+)\s+(.+?)\s+(${DATE_PATTERN})(?=\s+\d+\s+|\s*$)`, "gi"),
    ),
  ).map((match) => ({
    condition_no: match[1],
    status: "Open",
    finding_type: "Recommendation",
    description: clean(match[2]),
    due_date: normalizeDate(match[3]),
  }));
  const memoranda = Array.from(
    memorandaSection.matchAll(
      new RegExp(String.raw`(\d+)\s+(.+?)\s+(${DATE_PATTERN})(?=\s+\d+\s+|\s*$)`, "gi"),
    ),
  ).map((match) => ({
    condition_no: match[1],
    status: "Open",
    finding_type: "Memorandum",
    description: clean(match[2]),
    date_created: normalizeDate(match[3]),
  }));

  return addQualityWarnings({
    vessel: {
      name,
      class_society: "BKI",
      class_number: firstMatch(text, [
        /No\.?\s*Register\s*\(Register No\.?\)\s*:?\s*(\d+)/i,
        /Register Number\s*:?\s*(\d+)/i,
        /Register Number\s+IMO Number\s+Printed On\s+:\s*(\d+)/i,
      ]),
      imo_number: firstMatch(text, [
        /No\.?\s*IMO\s*\(IMO No\.?\)\s*:?\s*(\d{7})/i,
        /IMO Number\s*:?\s*(\d{7})/i,
        /Register Number\s+IMO Number\s+Printed On\s+:\s*\d+\s+:\s*(\d{7})/i,
      ]),
      flag: firstMatch(text, [/Bendera \(Flag\)\s+(.+?)\s+Dual Kelas/i]),
      port_of_registry: firstMatch(text, [
        /Pelabuhan Pendaftaran \(Port Of Register\)\s+(.+?)\s+Bendera/i,
      ]),
      call_sign: firstMatch(text, [
        /Tanda Pengenal \(Distinctive Number\)\s+(.+?)\s+Pelabuhan Pendaftaran/i,
      ]),
      vessel_type: firstMatch(text, [/Jenis Kapal \(Kind Of Ship\)\s+(.+?)\s+Status/i]),
      owner: firstMatch(text, [/Pemilik \(Owner\)\s+(.+?)\s+Alamat \(Address\)/i]),
      built_date: firstMatch(text, [/Tanggal Peluncuran \(Date of Launch\)\s+(.+?)\s+LOA/i])
        ? normalizeDate(firstMatch(text, [/Tanggal Peluncuran \(Date of Launch\)\s+(.+?)\s+LOA/i]))
        : null,
      report_date: normalizeDate(
        firstMatch(text, [
          /Printed On\s+:\s*\d+\s+:\s*\d+\s+:\s*([A-Za-z]+ \d{1,2},\s*\d{4})/i,
          /Printed On\s*:\s*([A-Za-z]+ \d{1,2},\s*\d{4})/i,
        ]),
      ),
    },
    surveys,
    findings: [...findings, ...memoranda],
  });
}

function parseKr(text: string, fileName: string): LocalParseResult {
  const classSection = segmentBetween(text, "Class Surveys", "Cargo Handling Appliances");
  const statutorySection = segmentBetween(text, "Statutory Surveys", "Surveys for Acts");
  const classSurveyNames = [
    "Special Survey",
    "Intermediate Survey",
    "Annual Survey",
    "Docking Survey",
    "No.1 Propeller Shaft Survey",
  ];
  const statutorySurveyNames = ["Renewal Survey", "Annual Survey"];

  const name = normalizeVesselName(
    firstMatch(text, [/Ship Name\s+(.+?)\s+Work ID/i, /KOREAN REGISTER\s+(.+?)\s+Class No/i]) ??
      fileName,
  );

  const cmsItems = Array.from(
    text.matchAll(
      new RegExp(
        String.raw`\b(\d+)\s+([A-Z]\d{5,})\s+(.+?)\s+(${MONTH_DATE_PATTERN})\s+\([A-Z]\)\s+(${MONTH_DATE_PATTERN})\s+\([A-Z]\)(?:\s+(Due|Postponed))?`,
        "gi",
      ),
    ),
  ).map((match) => ({
    category: "CMS" as const,
    code: match[2],
    name: clean(match[3]) ?? match[2],
    last_date: normalizeDate(match[4]),
    next_date: normalizeDate(match[5]),
    status: parseStatus(match[6] ?? ""),
    remarks: match[6] ?? null,
  }));
  const parsedCmsCodes = new Set(cmsItems.map((item) => item.code));
  const unnamedCmsItems = Array.from(
    text.matchAll(
      new RegExp(
        String.raw`\b(\d+)\s+([A-Z]\d{5,})\s+(${MONTH_DATE_PATTERN})\s+\([A-Z]\)\s+(${MONTH_DATE_PATTERN})\s+\([A-Z]\)(?:\s+(Due|Postponed))?`,
        "gi",
      ),
    ),
  )
    .filter((match) => !parsedCmsCodes.has(match[2]))
    .map((match) => ({
      category: "CMS" as const,
      code: match[2],
      name: `CMS Item ${match[2]}`,
      last_date: normalizeDate(match[3]),
      next_date: normalizeDate(match[4]),
      status: parseStatus(match[5] ?? ""),
      remarks: "Item description was blank in the PDF text layer.",
    }));
  cmsItems.push(...unnamedCmsItems);
  const declaredCmsCount = Number(firstMatch(text, [/Total Item No\.\s*:\s*(\d+)/i]) ?? 0);
  const conditionSection = segmentBetween(
    text,
    "Condition of Class / Statutory Condition",
    "Shaft Survey History",
  );
  const conditionText = /- Nil -/i.test(conditionSection)
    ? null
    : clean(
        conditionSection
          .replace(/Condition of Class \/ Statutory Condition/gi, "")
          .replace(/Conditions/gi, ""),
      );
  const findings = conditionText
    ? [
        {
          status: "Open",
          finding_type: "Condition of Class / Statutory Condition",
          description: conditionText,
        },
      ]
    : [];
  const warnings =
    declaredCmsCount > 0 && declaredCmsCount !== cmsItems.length
      ? [
          `CMS item count mismatch: report declares ${declaredCmsCount}, parser found ${cmsItems.length}.`,
        ]
      : [];
  if (unnamedCmsItems.length > 0) {
    warnings.push(
      `${unnamedCmsItems.length} CMS item descriptions were blank; their codes were retained as item names.`,
    );
  }

  return addQualityWarnings(
    {
      vessel: {
        name,
        class_society: "KR",
        class_number: firstMatch(text, [/Class No\s*:\s*(\d+)/i, /Class No\.\s+(\d+)/i]),
        imo_number: firstMatch(text, [/IMO No\s*:\s*(\d{7})/i, /IMO No\.\s+(\d{7})/i]),
        flag: firstMatch(text, [/General\s+Flag\s+(.+?)\s+IMO Number/i]),
        port_of_registry: firstMatch(text, [/Port of Registry\s+(.+?)\s+ITC Tons/i]),
        call_sign: firstMatch(text, [/Call Sign\s+(.+?)\s+Gross Tons/i]),
        vessel_type: firstMatch(text, [/Class Notation\s+(.+?)\s+\+?KRM1/i]),
        owner: firstMatch(text, [/\+?KRM1\s+Owner\s+(.+?)\s+Manager\/Charterer/i]),
        manager: firstMatch(text, [/Technical Manager\s+(.+?)\s+Particulars/i]),
        built_date: normalizeDate(firstMatch(text, [/Built\s+(\d{4}-\d{2}-\d{2})/i])),
        report_date: normalizeDate(firstMatch(text, [/Printed on\s+(.+?)\s+https?:/i])),
      },
      surveys: [
        ...parseNamedSurveys(classSection, "Class", classSurveyNames),
        ...parseNamedSurveys(statutorySection, "Statutory", statutorySurveyNames),
        ...cmsItems,
      ],
      findings,
    },
    warnings,
  );
}

function parseAbs(text: string, fileName: string): LocalParseResult {
  const classSection =
    segmentBetweenLastPatterns(text, /\bClass Survey\b/i, /\bStatutory Survey\b/i) ||
    segmentBetweenLast(text, "Class Survey", "Statutory Survey");
  const statutorySection =
    segmentBetweenLastPatterns(
      text,
      /\bStatutory Survey\b/i,
      /(?:\bAttendance\b|Vessel Findings|Engineering Findings|Conditions? of Class)/i,
    ) || segmentBetweenLast(text, "Statutory Survey", "Attendance");
  const classSurveyNames = [
    "Annual Hull Survey 5",
    "Annual Machinery Survey 5",
    "Boiler Survey - Exhaust Gas Economizer",
    "Boiler Survey - Vertical Auxiliary Boiler",
    "Drydocking Survey",
    "Special Continuous Survey - Machinery",
    "Special Periodical Survey - Hull",
    "Tailshaft Propeller Connection - Survey",
    "Tailshaft Survey - Tail Shaft",
  ];
  const statutorySurveyNames = ["Renewal Load Line Survey 2"];
  const findingsSection = segmentBetweenLast(
    text,
    "Vessel Findings Record Only Comments",
    "Engineering Findings",
  );
  const findings = Array.from(
    findingsSection.matchAll(
      new RegExp(
        String.raw`(\d+(?:\.\d+)?)\s+(Open|Closed)\s+(.+?)\s+Record Only Comment\s+(${DATE_PATTERN})\s+Found\s+(.+?)(?=Condition No\.|Page \d+ of|$)`,
        "gi",
      ),
    ),
  ).map((match) => ({
    condition_no: match[1],
    status: match[2],
    finding_type: "Record Only Comment",
    asset: clean(match[3]),
    description: clean(match[5]),
    date_created: normalizeDate(match[4]),
  }));
  if (findings.length === 0) {
    const conditionMatches = Array.from(
      findingsSection.matchAll(
        new RegExp(
          String.raw`\b(\d+(?:\.\d+)?)\s+\d+\s+(${DATE_PATTERN})\s+([\s\S]*?)(?=Condition Due|Page \d+ of|$)`,
          "gi",
        ),
      ),
    );
    for (const match of conditionMatches) {
      const description = firstMatch(match[3], [/Found\s+([\s\S]+)/i]);
      findings.push({
        condition_no: match[1],
        status: "Open",
        finding_type: "Record Only Comment",
        description,
        date_created: normalizeDate(match[2]),
      });
    }
  }

  const dynamicClassSurveys = parseAbsSurveyTable(classSection, "Class");
  const dynamicStatutorySurveys = parseAbsSurveyTable(statutorySection, "Statutory");
  const fallbackClassSurveys = parseAbsNamedSurveys(
    classSection.replace(/\s+/g, " "),
    "Class",
    classSurveyNames,
  );
  const fallbackStatutorySurveys = parseAbsNamedSurveys(
    statutorySection.replace(/\s+/g, " "),
    "Statutory",
    statutorySurveyNames,
  );
  const summarySurveys = mergeAbsSurveys(
    [...dynamicClassSurveys, ...dynamicStatutorySurveys],
    [...fallbackClassSurveys, ...fallbackStatutorySurveys],
  );
  const assetSurveys = parseAbsAssetSurveys(text);
  const surveys = mergeAbsSurveys(summarySurveys, assetSurveys);
  const warnings: string[] = [];
  if (dynamicClassSurveys.length === 0 && fallbackClassSurveys.length > 0) {
    warnings.push("ABS Class table used fallback parsing because row layout was not detected.");
  }
  if (dynamicStatutorySurveys.length === 0 && fallbackStatutorySurveys.length > 0) {
    warnings.push("ABS Statutory table used fallback parsing because row layout was not detected.");
  }
  if (/Survey Type:\s*.+?Due Date:/i.test(text) && assetSurveys.length === 0) {
    warnings.push("ABS asset survey tables were detected, but no ASSETUID rows could be parsed.");
  }

  return addQualityWarnings(
    {
      vessel: {
        name: normalizeVesselName(
          firstMatch(text, [
            /Vessel Name:\s+(.+?)\s+Class Number:/i,
            /REPORT \(FOR OWNER\)\s+(.+?)\s+Class Number:/i,
          ]) ?? fileName,
        ),
        class_society: "ABS",
        class_number: firstMatch(text, [/Class Number:\s*(\d+)/i]),
        imo_number: firstMatch(text, [/IMO Number:\s*(\d{7})/i]),
        flag: firstMatch(text, [
          /Flag State:\s+(.+?)\s+Call Sign:/i,
          /Flag:\s+(.+?)\s+Call Sign:/i,
        ]),
        port_of_registry: firstMatch(text, [/Port of Registry:\s+(.+?)\s+Flag/i]),
        call_sign: firstMatch(text, [/Call Sign:\s+(.+?)\s+Official Number:/i]),
        vessel_type: firstMatch(text, [/Vessel Description:\s+(.+?)\s+SOLAS Category:/i]),
        owner: firstMatch(text, [/Registered Owner\s+Name:\s+(.+?)\s+Address:/i]),
        manager: firstMatch(text, [/Vessel Manager\s+Name:\s+(.+?)\s+Address:/i]),
        built_date: normalizeDate(
          firstMatch(text, [new RegExp(`Delivery Date:\\s+(${DATE_PATTERN})`, "i")]),
        ),
        report_date: normalizeDate(
          firstMatch(text, [new RegExp(`Date of Report:\\s+(${DATE_PATTERN})`, "i")]),
        ),
      },
      surveys,
      findings,
    },
    warnings,
  );
}

function parseNk(text: string, fileName: string): LocalParseResult {
  const classSection = segmentBetweenPatterns(
    text,
    /Survey\s*Status\s*:\s*Class/i,
    /Survey\s*Status\s*:\s*Statutory/i,
  );
  const statutorySection = segmentBetweenPatterns(
    text,
    /Survey\s*Status\s*:\s*Statutory/i,
    /(?:Condition\s*&\s*Note|Planned Machinery Survey|Survey Status\s*:)/i,
  );
  const classNames = [
    "Special Survey",
    "Intermediate Survey",
    "Annual Survey",
    "No.1 Boiler Survey",
    "Docking Survey",
    "No.1 Prop. Shaft Svy Ordinary Svy.",
    "Svy. once every 15 years",
  ];
  const statutoryNames = ["LL Renewal Survey", "LL Annual Survey"];
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const cmsItems: LocalParseResult["surveys"] = [];

  for (let index = 0; index < lines.length; index++) {
    const start = lines[index].match(/^([A-Z0-9-]{4,12})\s+(.+?)\s+CMS(?:\s+\d+)?\s+/);
    if (!start) continue;
    const block = [lines[index]];
    let cursor = index + 1;
    while (cursor < lines.length && !/^[A-Z0-9]{6}\s+/.test(lines[cursor])) {
      if (
        /^(?:-?to be continued-?|System applied:|NK-SHIPS|Page \d+|CodeSurveyItem)/i.test(
          lines[cursor],
        )
      ) {
        break;
      }
      block.push(lines[cursor]);
      cursor++;
    }
    const flat = block.join(" ");
    const dates = datesFrom(flat);
    if (dates.length === 0) continue;
    const continuation = block
      .slice(1)
      .filter(
        (line) =>
          !/^(?:[A-Z]|\d+|Survey|Confirmatory Survey|-+|[A-Z][a-z]+(?:&|,).*)$/.test(line) &&
          !new RegExp(DATE_PATTERN, "i").test(line),
      )
      .join(" ");
    const name = clean(`${start[2]} ${continuation}`) ?? start[2];
    const confirmatory = /Confirmatory/i.test(flat);
    cmsItems.push({
      category: "CMS",
      code: start[1],
      name,
      last_date: dates[0],
      next_date: dates[1] ?? null,
      status: confirmatory ? "Due" : null,
      remarks: confirmatory ? "Confirmatory Survey" : null,
    });
  }

  const noteMatch = text.match(/At owner's request,[\s\S]+?\(DueDate:\s*(.*?)\s*\)/i);
  const findings = noteMatch
    ? [
        {
          status: "Open",
          finding_type: "Class Note",
          description: clean(noteMatch[0].replace(/\(DueDate:[\s\S]*$/i, "")),
          due_date: normalizeDate(noteMatch[1]),
        },
      ]
    : [];
  const printedOn = text.match(/Printed\s*on\s*(\d{1,2})[.\s-]+([A-Za-z]+)[.\s-]+(\d{4})/i);
  const reportDate = printedOn
    ? normalizeDate(`${printedOn[1]} ${printedOn[2]} ${printedOn[3]}`)
    : null;
  const compactParticularDates = Array.from(
    text.matchAll(/^D(\d{1,2})([A-Za-z]{3,9})(\d{4})$/gim),
    (match) => normalizeDate(`${match[1]} ${match[2]} ${match[3]}`),
  ).filter(Boolean);
  const vesselType = firstMatch(text, [/\bT([A-Z/ ]+CARRIER)\b/i])?.replace(
    /CHEMICALCARRIER/i,
    "CHEMICAL CARRIER",
  );

  const dynamicClassSurveys = parseNkSurveyTable(classSection, "Class");
  const dynamicStatutorySurveys = parseNkSurveyTable(statutorySection, "Statutory");
  const fallbackClassSurveys = parseNkNamedSurveys(
    classSection.replace(/\s+/g, " "),
    "Class",
    classNames,
  );
  const fallbackStatutorySurveys = parseNkNamedSurveys(
    statutorySection.replace(/\s+/g, " "),
    "Statutory",
    statutoryNames,
  );
  const classSurveys = mergeNkSurveys(dynamicClassSurveys, fallbackClassSurveys);
  const statutorySurveys = mergeNkSurveys(dynamicStatutorySurveys, fallbackStatutorySurveys);
  const allSurveys = mergeNkSurveys([...classSurveys, ...statutorySurveys], cmsItems);
  const warnings: string[] = [];
  if (dynamicClassSurveys.length === 0 && fallbackClassSurveys.length > 0) {
    warnings.push("NK Class table used fallback parsing because row layout was not detected.");
  }
  if (dynamicStatutorySurveys.length === 0 && fallbackStatutorySurveys.length > 0) {
    warnings.push("NK Statutory table used fallback parsing because row layout was not detected.");
  }

  return addQualityWarnings(
    {
      vessel: {
        name: normalizeVesselName(
          firstMatch(text, [
            /Name of Ship:\s*(.+?)\s+Class No\.?/i,
            /Ship's Name:\s*(.+?)(?:\r?\n|Former Name)/i,
            /Name of Ship:\s*([A-Z][A-Z ]+?)(?:\s+(?:Class No|C:)|\r?\n)/i,
          ]) ?? fileName.replace(/-\d+\.pdf$/i, ""),
        ),
        class_society: "NK",
        class_number: firstMatch(text, [/\bNK\s*(\d{6})\b/i]),
        imo_number: firstMatch(text, [/\b(9\d{6})\b/]),
        flag: firstMatch(text, [/\bF(?:lag:)?\s*(Indonesia)\b/i]),
        port_of_registry: firstMatch(text, [/\bP(?:ort of Registry:)?\s*(Makassar)\b/i]),
        call_sign: collapseRepeatedPairs(
          firstMatch(text, [/(?:Signal Letters:|Official No\.:)\s*([A-Z0-9 ]+)/i])?.replace(
            /\s/g,
            "",
          ) ?? null,
        ),
        vessel_type: vesselType,
        owner: firstMatch(text, [/Registered Owner Name:\s*([^\r\n]+)/i]),
        manager: firstMatch(text, [/Management Company Name:\s*([^\r\n]+)/i]),
        built_date:
          normalizeDate(firstMatch(text, [/Date of Build:\s*([^\r\n]+)/i])) ??
          compactParticularDates.at(-1) ??
          null,
        report_date: reportDate,
      },
      surveys: allSurveys,
      findings,
    },
    warnings,
  );
}

export function parseVesselPdfLocally(text: string, fileName: string): LocalParseResult {
  const normalizedText = text.replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ");
  const flatText = normalizedText.replace(/\s+/g, " ").trim();

  if (/ABS ASSUMES NO RESPONSIBILITY|Additional ABS Notations/i.test(normalizedText)) {
    return parseAbs(normalizedText, fileName);
  }

  if (/NIPPON KAIJI KYOKAI|NK-SHIPS/i.test(normalizedText)) {
    return parseNk(normalizedText, fileName);
  }

  if (/KOREAN REGISTER/i.test(normalizedText) || /\bKR\b/i.test(fileName)) {
    return parseKr(flatText, fileName);
  }

  if (
    /Nama Kapal \(Name of Ship\)|REGISTERED SHIP/i.test(normalizedText) ||
    /\bBKI\b/i.test(fileName)
  ) {
    return parseBki(flatText, fileName);
  }

  throw new Error(
    "Format PDF belum dikenali. Parser lokal saat ini mendukung laporan BKI, KR, ABS, dan NK.",
  );
}
