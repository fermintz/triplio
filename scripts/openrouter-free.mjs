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

const openRouter = new OpenRouter({ apiKey });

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
  return null;
}

async function getFreeModels() {
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models');
    if (!res.ok) return [];
    const payload = await res.json();
    const models = Array.isArray(payload?.data) ? payload.data : [];
    return models
      .filter((m) => {
        if (!m?.id || m.id === 'openrouter/free') return false;
        const prompt = Number(m.pricing?.prompt);
        const completion = Number(m.pricing?.completion);
        return m.id.endsWith(':free') || (prompt === 0 && completion === 0);
      })
      .map((m) => ({
        id: m.id,
        name: m.name,
        context_length: m.context_length ?? null,
      }));
  } catch {
    return [];
  }
}

async function sendOnce(model) {
  const result = await openRouter.chat.send({
    chatRequest: {
      model,
      messages: [
        {
          role: 'user',
          content: 'Reply in one short line confirming the free OpenRouter model is working.',
        },
      ],
      maxTokens: 300,
    },
  });

  const usage = result?.usage ?? null;
  const cost =
    usage && Object.prototype.hasOwnProperty.call(usage, 'cost') ? usage.cost : 'missing';

  return {
    ok: true,
    requested_model: model,
    served_model: result?.model ?? null,
    reply: result?.choices?.[0]?.message?.content ?? null,
    usage_cost: cost,
    prompt_tokens: usage?.promptTokens ?? usage?.prompt_tokens ?? null,
    completion_tokens: usage?.completionTokens ?? usage?.completion_tokens ?? null,
    total_tokens: usage?.totalTokens ?? usage?.total_tokens ?? null,
  };
}

const freeModels = await getFreeModels();

try {
  const outcome = await sendOnce('openrouter/free');
  console.log(
    JSON.stringify({
      ...outcome,
      rate_limited: false,
      other_free_models: freeModels.slice(0, 5),
    })
  );
} catch (err) {
  const status = err?.statusCode ?? err?.status ?? err?.rawResponse?.status ?? null;
  let body = parseErrorBody(err);
  if (!body && err?.rawResponse) {
    try {
      body = JSON.parse(await err.rawResponse.text());
    } catch {
      body = null;
    }
  }

  const errObj = body?.error ?? {};
  const metadata = errObj?.metadata ?? {};
  const message = errObj?.message ?? err?.message ?? 'Unknown error';

  if (status === 429) {
    const info = {
      status: 429,
      limit_source: metadata?.limit_source ?? null,
      remedy_hint: metadata?.remedy_hint ?? null,
      message,
    };

    const fallback = freeModels[0];
    if (!fallback) {
      console.log(
        JSON.stringify({
          ok: false,
          rate_limited: true,
          first_error: info,
          fallback_error: 'No alternative free model found in live list.',
        })
      );
      process.exit(1);
    }

    try {
      const outcome = await sendOnce(fallback.id);
      console.log(
        JSON.stringify({
          ...outcome,
          rate_limited: true,
          first_error: info,
          other_free_models: freeModels.slice(1, 6),
        })
      );
    } catch (err2) {
      console.log(
        JSON.stringify({
          ok: false,
          rate_limited: true,
          first_error: info,
          fallback_model: fallback.id,
          fallback_error: err2?.message ?? 'Unknown error',
          other_free_models: freeModels.slice(1, 6),
        })
      );
      process.exit(1);
    }
  } else {
    console.log(
      JSON.stringify({
        ok: false,
        status,
        message,
        metadata,
        other_free_models: freeModels.slice(0, 5),
      })
    );
    process.exit(1);
  }
}
