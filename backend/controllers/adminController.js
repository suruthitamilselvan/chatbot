const User = require('../models/User');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');

async function getAnalytics(req, res, next) {
  try {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      activeUsers7d,
      totalConversations,
      totalMessages,
      latencyAgg,
      ratingAgg,
      categoryAgg,
      recentFeedback,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ lastActiveAt: { $gte: sevenDaysAgo } }),
      Conversation.countDocuments(),
      Message.countDocuments(),
      Message.aggregate([
        { $match: { role: 'assistant', responseTimeMs: { $ne: null } } },
        {
          $group: {
            _id: null,
            avgMs: { $avg: '$responseTimeMs' },
            count: { $sum: 1 },
          },
        },
      ]),
      Message.aggregate([
        { $match: { role: 'assistant', rating: { $in: ['up', 'down'] } } },
        { $group: { _id: '$rating', count: { $sum: 1 } } },
      ]),
      Conversation.aggregate([
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Message.find({
        role: 'assistant',
        $or: [{ rating: { $in: ['up', 'down'] } }, { feedbackNote: { $ne: '' } }],
      })
        .sort({ updatedAt: -1 })
        .limit(10)
        .populate('userId', 'name email')
        .select('content rating feedbackNote responseTimeMs model updatedAt userId')
        .lean(),
    ]);

    const ratings = { up: 0, down: 0 };
    for (const row of ratingAgg) {
      ratings[row._id] = row.count;
    }

    const avgResponseTimeMs = latencyAgg[0]?.avgMs ? Math.round(latencyAgg[0].avgMs) : 0;

    return res.json({
      summary: {
        totalUsers,
        activeUsers7d,
        totalConversations,
        totalMessages,
        avgResponseTimeMs,
        ratings,
      },
      categories: categoryAgg.map((c) => ({
        category: c._id || 'general',
        count: c.count,
      })),
      recentFeedback: recentFeedback.map((item) => ({
        id: item._id.toString(),
        userName: item.userId?.name || 'User',
        rating: item.rating,
        feedbackNote: item.feedbackNote,
        excerpt: item.content.slice(0, 120),
        responseTimeMs: item.responseTimeMs,
        model: item.model,
        updatedAt: item.updatedAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAnalytics,
};
