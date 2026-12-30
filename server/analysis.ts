import { GoogleGenAI } from '@google/genai';

export interface TestResultRow {
  id: number;
  parameter_name: string;
  measured_value: number | null;
  measured_text: string;
  min_limit: number | null;
  max_limit: number | null;
  unit: string;
  status: string;
  explanation: string;
  notes: string;
  test_date: string;
}

export interface BatchContext {
  medicine_name: string;
  manufacturer: string;
  category: string;
  batch_number: string;
  manufacturing_date: string;
  expiry_date: string;
  status: string;
  verification_id: string;
}

export interface AnalysisResult {
  engine: 'Gemini AI (gemini-helium)' | 'Rule-Based Analytical Engine';
  usedFallback: boolean;
  fallbackReason?: string;
  riskLevel: 'Low' | 'Moderate' | 'High' | 'Critical';
  summary: string;
  anomalies: string[];
  flaggedResults: Array<{
    parameter: string;
    status: string;
    reason: string;
    marginNote: string;
  }>;
  recommendations: string[];
  parameterMetrics: Array<{
    parameter: string;
    valueDisplay: string;
    limitsDisplay: string;
    status: string;
    positionPct: number | null;
    proximityFlag: 'Out of range' | 'Near boundary' | 'Within nominal band';
  }>;
  disclaimer: string;
}

const DISCLAIMER =
  'Decision-support output only. Software range comparison and automated anomaly summaries do not constitute physical laboratory testing, clinical advice, or regulatory certification.';

export function runRuleBasedAnalysis(batch: BatchContext, tests: TestResultRow[]): AnalysisResult {
  const flaggedResults: AnalysisResult['flaggedResults'] = [];
  const anomalies: string[] = [];
  const parameterMetrics: AnalysisResult['parameterMetrics'] = [];
  let failCount = 0;
  let nearBoundaryCount = 0;

  for (const t of tests) {
    const isQualitative = t.unit === 'Grade';
    const hasBounds = t.min_limit !== null && t.max_limit !== null && t.measured_value !== null;

    let valueDisplay = t.measured_text || (t.measured_value !== null ? `${t.measured_value.toFixed(2)} ${t.unit}` : 'N/A');
    let limitsDisplay = isQualitative
      ? 'Conforms (Grade 1)'
      : t.min_limit !== null && t.max_limit !== null
        ? `${t.min_limit.toFixed(2)} – ${t.max_limit.toFixed(2)} ${t.unit}`
        : 'Not configured';

    let positionPct: number | null = null;
    let proximityFlag: AnalysisResult['parameterMetrics'][number]['proximityFlag'] = 'Within nominal band';
    let marginNote = 'Within configured limits.';

    if (isQualitative) {
      if (t.status === 'FAIL') {
        failCount++;
        proximityFlag = 'Out of range';
        marginNote = 'Marked non-conforming during visual inspection.';
        flaggedResults.push({
          parameter: t.parameter_name,
          status: t.status,
          reason: t.measured_text || 'Qualitative visual appearance deviation reported.',
          marginNote,
        });
      }
      positionPct = t.status === 'PASS' ? 50 : 100;
    } else if (hasBounds) {
      const val = t.measured_value as number;
      const min = t.min_limit as number;
      const max = t.max_limit as number;
      const span = max - min;
      positionPct = span > 0 ? Math.max(-20, Math.min(120, Math.round(((val - min) / span) * 100))) : 50;

      if (val < min) {
        failCount++;
        const diff = (min - val).toFixed(2);
        proximityFlag = 'Out of range';
        marginNote = `${diff} ${t.unit} below minimum limit (${min.toFixed(2)} ${t.unit}).`;
        flaggedResults.push({
          parameter: t.parameter_name,
          status: t.status,
          reason: `Measured ${val.toFixed(2)} ${t.unit} falls below configured lower limit.`,
          marginNote,
        });
      } else if (val > max) {
        failCount++;
        const diff = (val - max).toFixed(2);
        proximityFlag = 'Out of range';
        marginNote = `${diff} ${t.unit} above maximum limit (${max.toFixed(2)} ${t.unit}).`;
        flaggedResults.push({
          parameter: t.parameter_name,
          status: t.status,
          reason: `Measured ${val.toFixed(2)} ${t.unit} exceeds configured upper limit.`,
          marginNote,
        });
      } else if (span > 0) {
        const minDist = Math.min(val - min, max - val);
        const relMargin = minDist / span;
        if (relMargin < 0.15) {
          nearBoundaryCount++;
          proximityFlag = 'Near boundary';
          const edge = val - min < max - val ? 'lower' : 'upper';
          marginNote = `Within ${(relMargin * 100).toFixed(1)}% of the ${edge} limit boundary.`;
          flaggedResults.push({
            parameter: t.parameter_name,
            status: 'PASS (Watch)',
            reason: `Value passes range check but sits close to the ${edge} reference limit.`,
            marginNote,
          });
        } else {
          marginNote = `Centered with ${minDist.toFixed(2)} ${t.unit} clearance from nearest limit.`;
        }
      }
    }

    parameterMetrics.push({
      parameter: t.parameter_name,
      valueDisplay,
      limitsDisplay,
      status: t.status,
      positionPct,
      proximityFlag,
    });
  }

  // Cross-parameter pattern observations
  const failedNames = new Set(tests.filter((t) => t.status === 'FAIL').map((t) => t.parameter_name));
  if (failedNames.has('Moisture Content') && failedNames.has('Dissolution')) {
    anomalies.push('Moisture Content and Dissolution both failed — elevated humidity can correlate with reduced release performance or packaging seal degradation.');
  }
  if (failedNames.has('Assay') && failedNames.has('Visual Inspection')) {
    anomalies.push('Concurrent Assay and Visual Inspection non-conformance suggests possible stability degradation or formulation variance requiring accredited re-testing.');
  }
  if (failedNames.size >= 2 && anomalies.length === 0) {
    anomalies.push(`${failedNames.size} distinct parameters failed simultaneously, indicating a systemic batch discrepancy rather than an isolated entry outlier.`);
  }
  if (nearBoundaryCount > 0) {
    anomalies.push(`${nearBoundaryCount} passing parameter${nearBoundaryCount > 1 ? 's sit' : ' sits'} within 15% of a reference limit boundary and may warrant tighter monitoring over shelf life.`);
  }

  // Expiry check
  const daysToExpiry = Math.ceil((new Date(batch.expiry_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (daysToExpiry < 0) {
    anomalies.push(`Batch passed its recorded expiry date ${Math.abs(daysToExpiry)} days ago.`);
  } else if (daysToExpiry <= 30) {
    anomalies.push(`Batch expires in ${daysToExpiry} days; any remaining verification checks should account for short remaining shelf life.`);
  }

  let riskLevel: AnalysisResult['riskLevel'] = 'Low';
  if (batch.status === 'Recalled' || failCount >= 3) riskLevel = 'Critical';
  else if (failCount >= 1) riskLevel = 'High';
  else if (nearBoundaryCount >= 1 || daysToExpiry <= 30) riskLevel = 'Moderate';

  const summary =
    tests.length === 0
      ? `No screening parameters have been recorded yet for ${batch.medicine_name} (batch ${batch.batch_number}). Record parameter measurements to generate an automated review.`
      : failCount === 0
        ? `All ${tests.length} recorded parameters for ${batch.medicine_name} (batch ${batch.batch_number}) fall within configured reference limits.${nearBoundaryCount > 0 ? ` Note that ${nearBoundaryCount} parameter(s) are within 15% of a boundary threshold.` : ''}`
        : `${failCount} of ${tests.length} recorded parameters for ${batch.medicine_name} (batch ${batch.batch_number}) fell outside configured reference limits. Manual review and accredited laboratory verification are advised.`;

  const recommendations: string[] = [];
  if (failCount > 0) {
    recommendations.push('Place batch under hold or quarantine review until accredited physical laboratory confirmation is completed.');
    recommendations.push('Verify raw measurement entries against original laboratory instrument sheets to rule out transcription error.');
  }
  if (failedNames.has('Moisture Content')) {
    recommendations.push('Inspect blister/foil moisture-barrier integrity and warehouse humidity records.');
  }
  if (nearBoundaryCount > 0) {
    recommendations.push('Flag near-boundary parameters for periodic re-check as the batch approaches expiry.');
  }
  if (daysToExpiry < 0) {
    recommendations.push('Remove expired batch from active inventory tracking and document disposal or retention status.');
  }
  if (recommendations.length === 0 && tests.length > 0) {
    recommendations.push('Archive the generated verification report and retain batch QR link for supply-chain traceability.');
    recommendations.push('Continue scheduled shelf-life monitoring according to internal quality SOPs.');
  }

  return {
    engine: 'Rule-Based Analytical Engine',
    usedFallback: true,
    riskLevel,
    summary,
    anomalies,
    flaggedResults,
    recommendations,
    parameterMetrics,
    disclaimer: DISCLAIMER,
  };
}

export async function analyzeBatchWithAI(batch: BatchContext, tests: TestResultRow[]): Promise<AnalysisResult> {
  const baseline = runRuleBasedAnalysis(batch, tests);

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || tests.length === 0) {
    return {
      ...baseline,
      fallbackReason:
        tests.length === 0
          ? 'No recorded test parameters available for AI review.'
          : 'GEMINI_API_KEY is not configured in the server environment; displaying transparent rule-based analysis.',
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const promptData = {
      medicine: batch.medicine_name,
      manufacturer: batch.manufacturer,
      category: batch.category,
      batchNumber: batch.batch_number,
      manufacturingDate: batch.manufacturing_date,
      expiryDate: batch.expiry_date,
      batchStatus: batch.status,
      recordedTests: tests.map((t) => ({
        parameter: t.parameter_name,
        measuredValue: t.measured_value,
        measuredText: t.measured_text,
        minLimit: t.min_limit,
        maxLimit: t.max_limit,
        unit: t.unit,
        status: t.status,
        notes: t.notes,
        testDate: t.test_date,
      })),
    };

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a pharmaceutical quality assurance decision-support analyst for MediCheck. ' +
        'Review only the provided software-recorded screening measurements against configured reference limits. ' +
        'Never invent lab values, never claim regulatory certification, and never give medical treatment advice. ' +
        'Highlight anomalies, cross-parameter patterns, near-boundary values, and concise actionable QA next steps in plain, authoritative prose.',
      input: `Analyze this batch screening dataset and respond strictly matching the JSON schema:\n${JSON.stringify(promptData, null, 2)}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            riskLevel: { type: 'string', enum: ['Low', 'Moderate', 'High', 'Critical'] },
            summary: { type: 'string' },
            anomalies: { type: 'array', items: { type: 'string' } },
            flaggedResults: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  parameter: { type: 'string' },
                  status: { type: 'string' },
                  reason: { type: 'string' },
                  marginNote: { type: 'string' },
                },
                required: ['parameter', 'status', 'reason', 'marginNote'],
              },
            },
            recommendations: { type: 'array', items: { type: 'string' } },
          },
          required: ['riskLevel', 'summary', 'anomalies', 'flaggedResults', 'recommendations'],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error('Empty model response');
    const parsed = JSON.parse(raw) as {
      riskLevel: AnalysisResult['riskLevel'];
      summary: string;
      anomalies: string[];
      flaggedResults: AnalysisResult['flaggedResults'];
      recommendations: string[];
    };

    return {
      engine: 'Gemini AI (gemini-helium)',
      usedFallback: false,
      riskLevel: parsed.riskLevel ?? baseline.riskLevel,
      summary: parsed.summary || baseline.summary,
      anomalies: Array.isArray(parsed.anomalies) ? parsed.anomalies : baseline.anomalies,
      flaggedResults: Array.isArray(parsed.flaggedResults) ? parsed.flaggedResults : baseline.flaggedResults,
      recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : baseline.recommendations,
      parameterMetrics: baseline.parameterMetrics,
      disclaimer: DISCLAIMER,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upstream AI service error';
    return {
      ...baseline,
      fallbackReason: `Gemini API unavailable (${message.slice(0, 120)}); displaying transparent rule-based fallback.`,
    };
  }
}
