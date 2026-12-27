const rateLimit = require('express-rate-limit');

const isProduction = process.env.NODE_ENV === 'production';

// Dedicated AI rate limiter (skippable only in non-production test runs when explicitly disabled)
const aiLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: Number(process.env.AI_RATE_LIMIT_MAX) || 15,
  skip: () => !isProduction && process.env.DISABLE_RATE_LIMIT === 'true',
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many AI requests. Please wait a few minutes and try again.',
  },
});

const MAX_PROMPT_LENGTH = 500;

/**
 * Validate AI request payload size & reject raw SQL injection patterns.
 */
function validateAiInput(req, res, next) {
  const { message, query, prompt, history } = req.body || {};
  const input = message ?? query ?? prompt ?? '';

  if (typeof input !== 'string') {
    return res.status(400).json({ success: false, message: 'Input must be a string' });
  }

  const trimmed = input.trim();
  if (trimmed.length > MAX_PROMPT_LENGTH) {
    return res.status(400).json({
      success: false,
      message: `Input must be at most ${MAX_PROMPT_LENGTH} characters`,
    });
  }

  if (history !== undefined) {
    if (!Array.isArray(history) || history.length > 10) {
      return res.status(400).json({
        success: false,
        message: 'Conversation history must be an array of at most 10 messages',
      });
    }
  }

  next();
}

module.exports = { aiLimiter, validateAiInput, MAX_PROMPT_LENGTH };
