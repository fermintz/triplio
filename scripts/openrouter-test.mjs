import dotenv from 'dotenv';
import fs from 'node:fs';
import { OpenRouter } from '@openrouter/sdk';

dotenv.config({ quiet: true });
if (!process.env.OPENROUTER_API_KEY && fs.existsSync('.env.local')) {
  dotenv.config({ path: '.env.local', quiet: true });
}

const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) {
  console.error('OPENROUTER_API_KEY is not set in environment, .env, or .env.local.');
  process.exit(1);
}

const headers = { Authorization: `Bearer ${apiKey}` };

async function checkBalance() {
  console.log('=== BALANCE CHECK ===');
  try {
    const creditsRes = await fetch('https://openrouter.ai/api/v1/credits', { headers });
    if (creditsRes.ok) {
      const payload = await creditsRes.json();
      const totalCredits = Number(payload?.data?.total_credits ?? 0);
      const totalUsage = Number(payload?.data?.total_usage ?? 0);
      const balance = totalCredits - totalUsage;
      console.log(
        JSON.stringify({
          source: 'credits',
          status: creditsRes.status,
          total_credits: totalCredits,
          total_usage: totalUsage,
          balance,
        })
      );
      if (balance <= 0) {
        console.log('Note: Account balance is 0 (or less). Attempting the test call once anyway.');
      }
      return;
    }

    console.log(`GET /api/v1/credits returned HTTP ${creditsRes.status}; falling back to /api/v1/key.`);
  } catch (err) {
    console.log(`GET /api/v1/credits failed (${err.message}); falling back to /api/v1/key.`);
  }

  try {
    const keyRes = await fetch('https://openrouter.ai/api/v1/key', { headers });
    if (keyRes.ok) {
      const payload = await keyRes.json();
      const data = payload?.data ?? {};
      console.log(
        JSON.stringify({
          source: 'key',
          status: keyRes.status,
          label: data.label ?? null,
          limit: data.limit ?? null,
          limit_remaining: data.limit_remaining ?? null,
          usage: data.usage ?? null,
          expires_at: data.expires_at ?? null,
        })
      );
      if (data.limit_remaining === 0) {
        console.log('Note: Key remaining spend limit is 0.');
      }
    } else {
      console.log(`GET /api/v1/key returned HTTP ${keyRes.status}.`);
    }
  } catch (err) {
    console.log(`GET /api/v1/key failed (${err.message}).`);
  }
}

function parseErrorBody(err) {
  if (err?.body) {
    if (typeof err.body === 'string') {
      try {
        return JSON.parse(err.body);
      } catch {
        return { error: { message: err.body } };
      }
    }
    if (typeof err.body === 'object') {
      return err.body;
    }
  }
  if (err?.rawResponse) {
    return null;
  }
  return null;
}

async function runChatTest() {
  console.log('=== CHAT TEST ===');
  const openRouter = new OpenRouter({ apiKey });

  try {
    const result = await openRouter.chat.send({
      chatRequest: {
        model: 'openrouter/auto',
        messages: [
          {
            role: 'user',
            content: 'Reply in one short line confirming that OpenRouter is connected and working.',
          },
        ],
        maxTokens: 300,
      },
    });

    const servedModel = result?.model ?? null;
    const reply = result?.choices?.[0]?.message?.content ?? null;
    const usage = result?.usage ?? null;
    const cost =
      usage && Object.prototype.hasOwnProperty.call(usage, 'cost') ? usage.cost : 'missing';

    console.log(
      JSON.stringify({
        ok: true,
        model: servedModel,
        reply,
        usage_cost: cost,
        prompt_tokens: usage?.promptTokens ?? usage?.prompt_tokens ?? null,
        completion_tokens: usage?.completionTokens ?? usage?.completion_tokens ?? null,
        total_tokens: usage?.totalTokens ?? usage?.total_tokens ?? null,
      })
    );
  } catch (err) {
    const status = err?.statusCode ?? err?.status ?? err?.rawResponse?.status ?? null;
    let body = parseErrorBody(err);
    if (!body && err?.rawResponse) {
      try {
        const text = await err.rawResponse.text();
        body = JSON.parse(text);
      } catch {
        body = null;
      }
    }

    const errObj = body?.error ?? {};
    const message = errObj?.message ?? err?.message ?? 'Unknown error';
    const metadata = errObj?.metadata ?? {};

    if (status === 401) {
      const mentionsLifetime = /maximum key lifetime|lifetime/i.test(message);
      console.log(
        JSON.stringify({
          ok: false,
          status: 401,
          reason: mentionsLifetime ? 'max_key_lifetime' : 'expired_or_revoked',
          message,
        })
      );
      return;
    }

    if (status === 402) {
      const limitSource = metadata?.limit_source ?? null;
      const remedyHint = metadata?.remedy_hint ?? null;
      const info =
        limitSource === 'openrouter_credits'
          ? 'Add credits at https://openrouter.ai/settings/credits'
          : remedyHint || message;
      console.log(
        JSON.stringify({
          ok: false,
          status: 402,
          limit_source: limitSource,
          remedy_hint: remedyHint,
          message,
          action: info,
        })
      );
      return;
    }

    console.log(
      JSON.stringify({
        ok: false,
        status,
        message,
        metadata,
      })
    );
  }
}

async function fetchRecommendedModel() {
  console.log('=== LIVE MODELS ===');
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models');
    if (!res.ok) {
      console.log(`GET /api/v1/models returned HTTP ${res.status}.`);
      return;
    }
    const payload = await res.json();
    const models = Array.isArray(payload?.data) ? payload.data : [];

    const preferredIds = [
      'anthropic/claude-sonnet-4.5',
      'anthropic/claude-sonnet-4',
      'openai/gpt-4.1',
      'openai/gpt-4o',
      'google/gemini-2.5-flash',
      'google/gemini-2.5-pro',
    ];

    const matches = [];
    for (const id of preferredIds) {
      const found = models.find((m) => m.id === id);
      if (found) {
        const promptPerM = Number(found.pricing?.prompt ?? 0) * 1_000_000;
        const completionPerM = Number(found.pricing?.completion ?? 0) * 1_000_000;
        matches.push({
          id: found.id,
          name: found.name,
          context_length: found.context_length ?? null,
          prompt_usd_per_1m: Number(promptPerM.toFixed(6)),
          completion_usd_per_1m: Number(completionPerM.toFixed(6)),
        });
      }
    }

    console.log(
      JSON.stringify({
        total_models: models.length,
        candidates: matches,
      })
    );
  } catch (err) {
    console.log(`GET /api/v1/models failed (${err.message}).`);
  }
}

await checkBalance();
await runChatTest();
await fetchRecommendedModel();
