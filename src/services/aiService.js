import { appendAuditLog } from '../db/repositories.js';
import { getSettings } from './settingsService.js';

/**
 * Provider configuration in fallback order:
 * Groq -> Cerebras -> Gemini -> Mistral -> OpenRouter
 * Keep current valid model names here for easy updates.
 */
export const AI_PROVIDER_CONFIG = [
  {
    id: 'groq',
    name: 'Groq',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'llama-3.3-70b-versatile',
    envKeyName: 'VITE_GROQ_API_KEY',
    format: 'openai',
  },
  {
    id: 'cerebras',
    name: 'Cerebras',
    endpoint: 'https://api.cerebras.ai/v1/chat/completions',
    model: 'llama-3.3-70b',
    envKeyName: 'VITE_CEREBRAS_API_KEY',
    format: 'openai',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
    model: 'gemini-2.0-flash',
    envKeyName: 'VITE_GEMINI_API_KEY',
    format: 'gemini',
  },
  {
    id: 'mistral',
    name: 'Mistral',
    endpoint: 'https://api.mistral.ai/v1/chat/completions',
    model: 'mistral-small-latest',
    envKeyName: 'VITE_MISTRAL_API_KEY',
    format: 'openai',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    envKeyName: 'VITE_OPENROUTER_API_KEY',
    format: 'openai',
  },
];

const TIMEOUT_MS = 8000;

function getApiKey(envKeyName) {
  const val = import.meta.env?.[envKeyName];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : '';
}

export function getProviderStatuses() {
  return AI_PROVIDER_CONFIG.map((p) => ({
    id: p.id,
    name: p.name,
    model: p.model,
    envKeyName: p.envKeyName,
    configured: Boolean(getApiKey(p.envKeyName)),
  }));
}

async function callSingleProvider(provider, systemPrompt, userPrompt) {
  const apiKey = getApiKey(provider.envKeyName);
  if (!apiKey) {
    throw new Error(`${provider.name} API key is not configured.`);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    let response;
    if (provider.format === 'gemini') {
      response = await fetch(provider.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 450,
          },
        }),
        signal: controller.signal,
      });
    } else {
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      };
      if (provider.id === 'openrouter') {
        headers['HTTP-Referer'] = window.location.origin;
        headers['X-Title'] = 'CyberTriage AI';
      }

      response = await fetch(provider.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: provider.model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.2,
          max_tokens: 450,
        }),
        signal: controller.signal,
      });
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} (${response.statusText || 'request failed'})`);
    }

    const data = await response.json();
    let text = '';
    if (provider.format === 'gemini') {
      text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('\n') || '';
    } else {
      text = data?.choices?.[0]?.message?.content || '';
    }

    if (!text.trim()) {
      throw new Error('Provider returned an empty response.');
    }

    return text.trim();
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(`${provider.name} request timed out after 8s.`);
    }
    throw new Error(`${provider.name} error: ${err.message}`);
  } finally {
    clearTimeout(timer);
  }
}

async function runWithFallback(systemPrompt, userPrompt) {
  const errors = [];
  for (const provider of AI_PROVIDER_CONFIG) {
    const configured = Boolean(getApiKey(provider.envKeyName));
    if (!configured) {
      errors.push(`${provider.name}: not configured`);
      continue;
    }
    try {
      const content = await callSingleProvider(provider, systemPrompt, userPrompt);
      return {
        ok: true,
        provider: provider.name,
        model: provider.model,
        content,
        errors,
      };
    } catch (err) {
      errors.push(err.message);
    }
  }
  return {
    ok: false,
    provider: null,
    model: null,
    content: null,
    errors,
  };
}

/**
 * Generates an advisory AI explanation for a single finding.
 * Sends ONLY rule names, matched indicators, and short excerpts — never whole files.
 * Never modifies score, IOC match, or finding status.
 */
export async function generateFindingAiExplanation({
  finding,
  investigationId,
  investigatorName = 'Investigator',
}) {
  const settings = getSettings();
  if (!settings.aiEnabled) {
    throw new Error('AI assistant is disabled in Settings. Enable it to generate AI explanations.');
  }

  const systemPrompt =
    'You are an advisory digital forensics assistant inside CyberTriage AI. ' +
    'Provide a concise, objective plain-language narrative and 3 concrete investigator review steps. ' +
    'Never invent facts beyond the provided rule names, indicators, and excerpts. ' +
    'Note that indicators marked TEST INDICATOR or documentation IPs are synthetic test data.';

  const payloadSummary = {
    findingId: finding.findingId,
    title: finding.title,
    category: finding.category,
    deterministicScore: finding.score,
    priority: finding.priority,
    triggeredRules: (finding.triggeredRules || []).map((r) => ({
      name: r.name,
      contribution: r.contribution,
      detail: r.detail,
    })),
    matchedIndicators: (finding.matchedIndicators || []).map((m) => ({
      value: m.value,
      type: m.type,
      validationStatus: m.validationStatus,
    })),
    shortExcerpts: (finding.supportingEvidence || []).slice(0, 3).map((e) => ({
      ref: e.sourceRef,
      timestamp: e.timestamp,
      excerpt: String(e.excerpt || '').slice(0, 180),
    })),
  };

  const userPrompt =
    `Summarize this forensic triage finding for the analyst and suggest verification steps:\n` +
    JSON.stringify(payloadSummary, null, 2);

  const result = await runWithFallback(systemPrompt, userPrompt);

  await appendAuditLog({
    investigationId,
    evidenceId: finding.evidenceId,
    action: 'AI_EXPLANATION_REQUEST',
    actor: investigatorName,
    result: result.ok ? `SUCCESS (${result.provider})` : 'FAILED',
    details: result.ok
      ? `Advisory narrative generated for ${finding.findingId} via ${result.provider} (${result.model}).`
      : `All providers failed for ${finding.findingId}. Deterministic rule explanation remains active.`,
  });

  if (!result.ok) {
    throw new Error(
      'All AI providers failed or timed out. Deterministic rule-based explanation remains available.'
    );
  }

  return {
    text: result.content,
    provider: result.provider,
    model: result.model,
    generatedAt: new Date().toISOString(),
    advisoryLabel: 'AI-generated, requires investigator validation',
  };
}

/**
 * Generates an executive advisory summary for an investigation report.
 * Sends ONLY aggregated finding titles, rule names, matched indicators, and short excerpts.
 */
export async function generateInvestigationAiSummary({
  investigation,
  findings,
  iocMatches,
}) {
  const settings = getSettings();
  if (!settings.aiEnabled) {
    throw new Error('AI assistant is disabled in Settings. Enable it to generate AI explanations.');
  }

  const systemPrompt =
    'You are an advisory digital forensics assistant preparing an executive triage summary. ' +
    'Write a clear, structured summary (2 short paragraphs + 3 recommended next steps) based strictly on the provided findings. ' +
    'Do not alter scores or speculate beyond the supplied evidence.';

  const compactData = {
    investigationId: investigation.investigationId,
    caseId: investigation.caseId,
    title: investigation.title,
    findingCount: findings.length,
    iocMatchCount: iocMatches.length,
    topFindings: findings.slice(0, 6).map((f) => ({
      findingId: f.findingId,
      title: f.title,
      score: f.score,
      priority: f.priority,
      rules: (f.triggeredRules || []).map((r) => r.name),
      indicators: (f.matchedIndicators || []).map((m) => `${m.value} (${m.validationStatus})`),
      excerpt: f.supportingEvidence?.[0]?.excerpt?.slice(0, 140) || '',
    })),
  };

  const userPrompt =
    `Provide an advisory forensic triage summary for this case:\n` +
    JSON.stringify(compactData, null, 2);

  const result = await runWithFallback(systemPrompt, userPrompt);

  await appendAuditLog({
    investigationId: investigation.investigationId,
    action: 'AI_REPORT_SUMMARY_REQUEST',
    actor: investigation.investigatorName || 'Investigator',
    result: result.ok ? `SUCCESS (${result.provider})` : 'FAILED',
    details: result.ok
      ? `Advisory investigation summary generated via ${result.provider} (${result.model}).`
      : 'All AI providers failed while generating investigation summary.',
  });

  if (!result.ok) {
    throw new Error(
      'All AI providers failed or timed out. Report generation still works with deterministic findings.'
    );
  }

  return {
    text: result.content,
    provider: result.provider,
    model: result.model,
    generatedAt: new Date().toISOString(),
    advisoryLabel: 'AI-generated, requires investigator validation',
  };
}

/**
 * Tests a single configured AI provider from Settings without logging or exposing any key value.
 */
export async function testAiProvider(providerId) {
  const provider = AI_PROVIDER_CONFIG.find((p) => p.id === providerId);
  if (!provider) throw new Error(`Unknown provider: ${providerId}`);

  const started = performance.now();
  try {
    const reply = await callSingleProvider(
      provider,
      'You are a health-check responder.',
      'Reply with exactly: OK'
    );
    const latencyMs = Math.round(performance.now() - started);
    await appendAuditLog({
      action: 'AI_PROVIDER_TEST',
      actor: 'Investigator',
      result: 'SUCCESS',
      details: `Provider ${provider.name} (${provider.model}) responded in ${latencyMs}ms.`,
    });
    return { ok: true, provider: provider.name, latencyMs, reply: reply.slice(0, 40) };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - started);
    await appendAuditLog({
      action: 'AI_PROVIDER_TEST',
      actor: 'Investigator',
      result: 'FAILED',
      details: `Provider ${provider.name} test failed after ${latencyMs}ms.`,
    });
    return { ok: false, provider: provider.name, latencyMs, error: err.message };
  }
}
