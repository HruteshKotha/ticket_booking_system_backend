const { getConfiguredProviders } = require('../services/ai/aiProvider');
const { getMovieRecommendations } = require('../services/ai/recommendationAgent');
const { getAdminAnalyticsInsights } = require('../services/ai/adminAnalyticsAgent');
const { handleSupportQuery } = require('../services/ai/supportAgent');
const { handleBookingAssistant } = require('../services/ai/bookingAssistantAgent');

class AIController {
  // GET /api/ai/status & GET /api/ai/admin/status
  static getStatus(req, res) {
    const configuredProviders = getConfiguredProviders();
    return res.json({
      success: true,
      data: {
        available: configuredProviders.length > 0,
        configuredProviders,
        fallbackAvailable: true,
      },
    });
  }

  // POST /api/ai/recommendations
  static async recommendations(req, res, next) {
    try {
      const userId = req.user.user_id; // Never trust user_id from req.body
      const { limit, genre, language, message } = req.body || {};
      const result = await getMovieRecommendations(userId, { limit, genre, language, message });
      return res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  // POST /api/ai/support
  static async support(req, res, next) {
    try {
      const userId = req.user.user_id;
      const message = String(req.body?.message || req.body?.query || req.body?.prompt || '').trim();
      if (!message) {
        return res.status(400).json({ success: false, message: 'Message is required' });
      }
      const result = await handleSupportQuery(userId, message);
      return res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  // POST /api/ai/assistant
  static async assistant(req, res, next) {
    try {
      const userId = req.user.user_id;
      const message = String(req.body?.message || req.body?.query || req.body?.prompt || '').trim();
      if (!message) {
        return res.status(400).json({ success: false, message: 'Message is required' });
      }
      const result = await handleBookingAssistant(userId, message);
      return res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  // POST /api/ai/admin/insights
  static async adminInsights(req, res, next) {
    try {
      const { days, question, message } = req.body || {};
      const result = await getAdminAnalyticsInsights({
        days,
        question: question || message,
      });
      return res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = AIController;
