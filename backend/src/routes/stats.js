const db = require('../db');
const dayjs = require('dayjs');

async function statsRoutes(fastify) {
  fastify.get('/api/stats/overview', async () => {
    const totalTools = db.prepare('SELECT COUNT(*) as c FROM tools').get().c;
    const available = db.prepare('SELECT COUNT(*) as c FROM tools WHERE status=\'可用\'').get().c;
    const lent = db.prepare('SELECT COUNT(*) as c FROM tools WHERE status=\'借出\'').get().c;
    const repair = db.prepare('SELECT COUNT(*) as c FROM tools WHERE status=\'维修中\'').get().c;
    const totalUsers = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
    const frozenUsers = db.prepare('SELECT COUNT(*) as c FROM users WHERE frozen_until IS NOT NULL AND frozen_until > ?').get(dayjs().toISOString()).c;
    const thisMonthStart = dayjs().startOf('month').toISOString();
    const borrowThisMonth = db.prepare('SELECT COUNT(*) as c FROM borrow_records WHERE borrowed_at >= ?').get(thisMonthStart).c;
    const returnThisMonth = db.prepare('SELECT COUNT(*) as c FROM borrow_records WHERE returned_at >= ?').get(thisMonthStart).c;

    return {
      tools: { total: totalTools, available, lent, repair, rate: totalTools ? Number((available / totalTools * 100).toFixed(1)) : 0 },
      users: { total: totalUsers, frozen: frozenUsers },
      thisMonth: { borrowed: borrowThisMonth, returned: returnThisMonth }
    };
  });

  fastify.get('/api/stats/heatmap', async () => {
    const tools = db.prepare(`
      SELECT community, category, status, COUNT(*) as count FROM tools GROUP BY community, category, status
    `).all();

    const communities = [...new Set(tools.map(t => t.community))].sort();
    const categories = ['电动', '手动', '测量'];
    const statuses = ['可用', '借出', '维修中'];

    const grid = communities.map(community => {
      return categories.map(category => {
        const group = tools.filter(t => t.community === community && t.category === category);
        const total = group.reduce((s, g) => s + g.count, 0);
        const avail = (group.find(g => g.status === '可用') || {}).count || 0;
        const rate = total ? Number((avail / total * 100).toFixed(1)) : 0;
        return { community, category, total, available: avail, rate };
      });
    });

    return { communities, categories, grid, raw: tools };
  });

  fastify.get('/api/stats/monthly-flow', async (req) => {
    const months = Number(req.query.months || 6);
    const result = [];
    for (let i = months - 1; i >= 0; i--) {
      const m = dayjs().subtract(i, 'month');
      const start = m.startOf('month').toISOString();
      const end = m.endOf('month').toISOString();
      const borrowed = db.prepare('SELECT COUNT(*) as c FROM borrow_records WHERE borrowed_at >= ? AND borrowed_at <= ?').get(start, end).c;
      const returned = db.prepare('SELECT COUNT(*) as c FROM borrow_records WHERE returned_at >= ? AND returned_at <= ?').get(start, end).c;
      result.push({
        month: m.format('YYYY-MM'),
        label: m.format('M月'),
        borrowed,
        returned,
      });
    }
    return result;
  });

  fastify.get('/api/stats/overdue-warnings', async () => {
    const now = dayjs();
    const soon = dayjs().add(3, 'day').toISOString();
    const rows = db.prepare(`
      SELECT r.*, t.name as tool_name, t.category, t.community,
             u.name as borrower_name, u.phone as borrower_phone,
             uo.name as owner_name
      FROM borrow_records r
      LEFT JOIN tools t ON r.tool_id = t.id
      LEFT JOIN users u ON r.borrower_id = u.id
      LEFT JOIN users uo ON t.owner_id = uo.id
      WHERE r.status IN ('已批准','使用中','已超期')
      ORDER BY r.expected_return_at ASC
      LIMIT 30
    `).all();

    return rows.map(r => {
      const daysLeft = dayjs(r.expected_return_at).diff(now, 'day');
      let level = 'normal';
      if (daysLeft < 0) level = 'overdue';
      else if (daysLeft <= 1) level = 'urgent';
      else if (daysLeft <= 3) level = 'warning';
      return { ...r, days_left: daysLeft, warn_level: level };
    });
  });

  fastify.get('/api/stats/category-distribution', async () => {
    return db.prepare('SELECT category, status, COUNT(*) as count FROM tools GROUP BY category, status').all();
  });
}

module.exports = statsRoutes;
