const db = require('../db');
const dayjs = require('dayjs');

async function userRoutes(fastify) {
  fastify.get('/api/users', async (req) => {
    const { community, role } = req.query;
    let sql = 'SELECT * FROM users WHERE 1=1';
    const params = [];
    if (community) { sql += ' AND community = ?'; params.push(community); }
    if (role) { sql += ' AND role = ?'; params.push(role); }
    sql += ' ORDER BY id';
    const rows = db.prepare(sql).all(...params);
    return rows.map(r => ({
      ...r,
      is_frozen: r.frozen_until && dayjs(r.frozen_until).isAfter(dayjs()),
    }));
  });

  fastify.get('/api/users/:id', async (req) => {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
    if (!u) throw fastify.httpErrors.notFound('用户不存在');
    return { ...u, is_frozen: u.frozen_until && dayjs(u.frozen_until).isAfter(dayjs()) };
  });

  fastify.get('/api/users/:id/borrow-summary', async (req) => {
    const uid = req.params.id;
    const total = db.prepare('SELECT COUNT(*) as c FROM borrow_records WHERE borrower_id=?').get(uid).c;
    const borrowing = db.prepare(`SELECT COUNT(*) as c FROM borrow_records WHERE borrower_id=? AND status IN ('待审批','已批准','使用中','已超期')`).get(uid).c;
    const returned = db.prepare('SELECT COUNT(*) as c FROM borrow_records WHERE borrower_id=? AND status=\'已归还\'').get(uid).c;
    const overdue = db.prepare('SELECT COUNT(*) as c FROM borrow_records WHERE borrower_id=? AND status=\'已超期\'').get(uid).c;
    return { total, borrowing, returned, overdue };
  });
}

module.exports = userRoutes;
