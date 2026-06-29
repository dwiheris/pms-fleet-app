import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const InputSchema = z.object({
  text: z.string().min(20),
  fileName: z.string().optional(),
});

const SurveySchema = z.object({
  category: z.enum(["Class", "Statutory", "CMS", "Cargo Gear", "Other"]).default("Class"),
  code: z.string().nullable().optional(),
  name: z.string(),
  last_date: z.string().nullable().optional(),
  next_date: z.string().nullable().optional(),
  range_start: z.string().nullable().optional(),
  range_end: z.string().nullable().optional(),
  status: z.string().nullable().optional(),
  remarks: z.string().nullable().optional(),
});

const FindingSchema = z.object({
  condition_no: z.string().nullable().optional(),
  status: z.string().nullable().optional(),
  finding_type: z.string().nullable().optional(),
  asset: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  date_created: z.string().nullable().optional(),
  due_date: z.string().nullable().optional(),
});

const ResultSchema = z.object({
  vessel: z.object({
    name: z.string(),
    class_society: z.enum(["BKI", "ABS", "NK", "KR", "LR", "DNV", "RINA", "CCS", "OTHER"]),
    class_number: z.string().nullable().optional(),
    imo_number: z.string().nullable().optional(),
    flag: z.string().nullable().optional(),
    port_of_registry: z.string().nullable().optional(),
    call_sign: z.string().nullable().optional(),
    vessel_type: z.string().nullable().optional(),
    owner: z.string().nullable().optional(),
    manager: z.string().nullable().optional(),
    built_date: z.string().nullable().optional(),
    report_date: z.string().nullable().optional(),
  }),
  surveys: z.array(SurveySchema).default([]),
  findings: z.array(FindingSchema).default([]),
});

const SYSTEM_PROMPT = `You extract structured vessel class survey data from PDF reports issued by classification societies (BKI, ABS, NK/ClassNK, KR/Korean Register, LR, DNV, RINA, CCS).

Return ONLY valid JSON matching this shape:
{
  "vessel": { "name": string, "class_society": "BKI"|"ABS"|"NK"|"KR"|"LR"|"DNV"|"RINA"|"CCS"|"OTHER",
              "class_number"?: string, "imo_number"?: string, "flag"?: string,
              "port_of_registry"?: string, "call_sign"?: string, "vessel_type"?: string,
              "owner"?: string, "manager"?: string, "built_date"?: "YYYY-MM-DD", "report_date"?: "YYYY-MM-DD" },
  "surveys": [{ "category": "Class"|"Statutory"|"CMS"|"Cargo Gear"|"Other",
                "code"?: string, "name": string,
                "last_date"?: "YYYY-MM-DD", "next_date"?: "YYYY-MM-DD",
                "range_start"?: "YYYY-MM-DD", "range_end"?: "YYYY-MM-DD",
                "status"?: string, "remarks"?: string }],
  "findings": [{ "condition_no"?: string, "status"?: string, "finding_type"?: string,
                 "asset"?: string, "description"?: string,
                 "date_created"?: "YYYY-MM-DD", "due_date"?: "YYYY-MM-DD" }]
}

Rules:
- Dates MUST be ISO YYYY-MM-DD. Convert "13-Aug-2026" -> "2026-08-13", "2026-05" -> "2026-05-01".
- Include ALL survey rows: Annual, Intermediate, Special, Renewal, Docking, Tailshaft, Boiler, CMS items, Load Line, etc.
- class_society inferred from issuer (ABS, Korean Register=KR, ClassNK=NK, BKI=Biro Klasifikasi Indonesia).
- Output JSON only, no markdown fences, no commentary.`;

function getOpenAiApiKey() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Layanan OpenAI belum dikonfigurasi. Tambahkan OPENAI_API_KEY ke file .env, lalu restart server.",
    );
  }
  return apiKey;
}

export const checkPdfParserConfig = createServerFn({ method: "GET" }).handler(async () => {
  getOpenAiApiKey();
  return { ready: true };
});

export const parseVesselPdf = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => InputSchema.parse(data))
  .handler(async ({ data }) => {
    const apiKey = getOpenAiApiKey();

    // Truncate very long texts
    const text = data.text.length > 60000 ? data.text.slice(0, 60000) : data.text;

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: `PDF file: ${data.fileName ?? "report.pdf"}\n\nPDF TEXT:\n${text}`,
          },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      let errorCode: string | undefined;
      let errorMessage: string | undefined;

      try {
        const errorBody = JSON.parse(errText);
        errorCode = errorBody.error?.code ?? errorBody.error?.type;
        errorMessage = errorBody.error?.message;
      } catch {
        // Keep the generic provider error when the response is not JSON.
      }

      if (res.status === 401) {
        throw new Error(
          "OPENAI_AUTH_ERROR: API key tidak valid atau sudah expired. Periksa OPENAI_API_KEY di .env dan restart server.",
        );
      }

      if (res.status === 429 && errorCode === "insufficient_quota") {
        throw new Error(
          "OPENAI_QUOTA_EXHAUSTED: Kredit atau quota OpenAI API tidak tersedia. Aktifkan billing atau tambahkan kredit API, lalu coba kembali.",
        );
      }

      if (res.status === 404 && errorCode === "model_not_found") {
        throw new Error(
          "OPENAI_MODEL_ERROR: Model gpt-4o-mini tidak tersedia untuk akun ini. Gunakan model lain atau upgrade akun OpenAI.",
        );
      }

      throw new Error(`OpenAI API error ${res.status}: ${errorMessage || errText.slice(0, 200)}`);
    }

    const json = await res.json();
    const content: string = json.choices?.[0]?.message?.content ?? "{}";
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      // Try to extract JSON from possible code fences
      const m = content.match(/\{[\s\S]*\}/);
      parsed = m ? JSON.parse(m[0]) : {};
    }
    const result = ResultSchema.parse(parsed);
    return result;
  });
