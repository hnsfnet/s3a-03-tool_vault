const db = require('../db');
const dayjs = require('dayjs');
const { sendNotification } = require('../notifications');

async function borrowRoutes(fastify) {
  fastify.get('/api/borrow-records', async (req) => {
    const { borrower_id, tool_id, status, owner_id } = req.query;
    let sql = `
      SELECT r.*, t.name as tool_name, t.category as tool_category, t.community as tool_community,
             ub.name as borrower_name, ub.phone as borrower_phone,
             ua.name as approver_name
      FROM borrow_records r
      LEFT JOIN tools t ON r.tool_id = t.id
      LEFT JOIN users ub ON r.borrower_id = ub.id
      LEFT JOIN users ua ON r.approver_id = ua.id
      WHERE 1=1
    `;
    const params = [];
    if (borrower_id) { sql += ' AND r.borrower_id = ?'; params.push(borrower_id); }
    if (tool_id) { sql += ' AND r.tool_id = ?'; params.push(tool_id); }
    if (status) { sql += ' AND r.status = ?'; params.push(status); }
    if (owner_id) { sql += ' AND t.owner_id = ?'; params.push(owner_id); }
    sql += ' ORDER BY r.id DESC';
    return db.prepare(sql).all(...params);
  });

  fastify.get('/api/borrow-records/:id', async (req) => {
    const r = db.prepare(`
      SELECT r.*, t.name as tool_name, t.category as tool_category,
             ub.name as borrower_name, ub.phone as borrower_phone,
             ua.name as approver_name, uo.name as owner_name
      FROM borrow_records r
      LEFT JOIN tools t ON r.tool_id = t.id
      LEFT JOIN users ub ON r.borrower_id = ub.id
      LEFT JOIN users ua ON r.approver_id = ua.id
      LEFT JOIN users uo ON t.owner_id = uo.id
      WHERE r.id = ?
    `).get(req.params.id);
    if (!r) throw fastify.httpErrors.notFound('记录不存在');
    return r;
  });

  fastify.post('/api/borrow-records', async (req) => {
    const { tool_id, borrower_id, purpose, expected_return_days = 7 } = req.body;
    if (!tool_id || !borrower_id) throw fastify.httpErrors.badRequest('缺少必要字段');

    const borrower = db.prepare('SELECT * FROM users WHERE id = ?').get(borrower_id);
    if (!borrower) throw fastify.httpErrors.badRequest('用户不存在');
    if (borrower.frozen_until && dayjs(borrower.frozen_until).isAfter(dayjs())) {
      throw fastify.httpErrors.badRequest(`您的借用权限已被冻结，解冻日期：${dayjs(borrower.frozen_until).format('YYYY-MM-DD')}`);
    }
    const tool = db.prepare('SELECT * FROM tools WHERE id = ?').get(tool_id);
    if (!tool) throw fastify.httpErrors.badRequest('工具不存在');
    if (tool.status !== '可用') throw fastify.httpErrors.badRequest('工具当前不可借用');

    const info = db.prepare(`
      INSERT INTO borrow_records (tool_id, borrower_id, status, purpose, expected_return_at, requested_at, overdue_notified)
      VALUES (?, ?, '待审批', ?, ?, ?, 0)
    `).run(
      tool_id, borrower_id, purpose || '',
      dayjs().add(expected_return_days, 'day').toISOString(),
      dayjs().toISOString()
    );

    const owner = db.prepare('SELECT * FROM users WHERE id = ?').get(tool.owner_id);
    if (owner) {
      sendNotification({
        user_id: owner.id, type: '站内信',
        title: `新的借用申请：${tool.name}`,
        content: `${borrower.name} 申请借用您的「${tool.name}」，请及时审批。`,
      });
    }

    return { id: info.lastInsertRowid };
  });

  fastify.post('/api/borrow-records/:id/approve', async (req) => {
    const { approver_id } = req.body;
    const record = db.prepare('SELECT * FROM borrow_records WHERE id = ?').get(req.params.id);
    if (!record || record.status !== '待审批') throw fastify.httpErrors.badRequest('状态异常，无法审批');
    const tool = db.prepare('SELECT * FROM tools WHERE id = ?').get(record.tool_id);
    if (tool.owner_id != approver_id) throw fastify.httpErrors.forbidden('仅工具持有人可审批');

    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE borrow_records SET status='已批准', approver_id=?, approved_at=?, borrowed_at=? WHERE id=?
      `).run(approver_id, dayjs().toISOString(), dayjs().toISOString(), record.id);
      db.prepare('UPDATE tools SET status=\'借出\' WHERE id=?').run(tool.id);
    });
    tx();

    sendNotification({
      user_id: record.borrower_id, type: '站内信',
      title: '借用申请已通过',
      content: `您申请的「${tool.name}」已通过审批，请按时归还（预计归还日：${dayjs(record.expected_return_at).format('YYYY-MM-DD')}）。`,
    });

    return { ok: true };
  });

  fastify.post('/api/borrow-records/:id/reject', async (req) => {
    const { approver_id, reason } = req.body;
    const record = db.prepare('SELECT * FROM borrow_records WHERE id = ?').get(req.params.id);
    if (!record || record.status !== '待审批') throw fastify.httpErrors.badRequest('状态异常');
    const tool = db.prepare('SELECT * FROM tools WHERE id = ?').get(record.tool_id);
    if (tool.owner_id != approver_id) throw fastify.httpErrors.forbidden('仅工具持有人可审批');

    db.prepare('UPDATE borrow_records SET status=\'已拒绝\', approver_id=?, approved_at=? WHERE id=?')
      .run(approver_id, dayjs().toISOString(), record.id);

    sendNotification({
      user_id: record.borrower_id, type: '站内信',
      title: '借用申请被拒绝',
      content: `您申请的「${tool.name}」被拒绝${reason ? '，原因：' + reason : ''}。`,
    });

    return { ok: true };
  });

  fastify.post('/api/borrow-records/:id/return', async (req) => {
    const record = db.prepare('SELECT * FROM borrow_records WHERE id = ?').get(req.params.id);
    if (!record || !['已批准','使用中','已超期'].includes(record.status)) {
      throw fastify.httpErrors.badRequest('状态异常，无法归还');
    }

    const overdue = dayjs().isAfter(record.expected_return_at);
    const tx = db.transaction(() => {
      db.prepare('UPDATE borrow_records SET status=\'已归还\', returned_at=? WHERE id=?')
        .run(dayjs().toISOString(), record.id);
      db.prepare('UPDATE tools SET status=\'可用\' WHERE id=?').run(record.tool_id);
      if (overdue && record.status === '已超期') {
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(record.borrower_id);
        const newCount = (user.overdue_count || 0) + 1;
        const frozen = newCount >= 3 ? dayjs().add(30, 'day').toISOString() : null;
        db.prepare('UPDATE users SET overdue_count=?, frozen_until=? WHERE id=?')
          .run(newCount, frozen, record.borrower_id);
        if (frozen) {
          sendNotification({
            user_id: record.borrower_id, type: '站内信',
            title: '借用权限已冻结',
            content: `您累计超期 ${newCount} 次，借用权限已冻结 30 天，解封日：${dayjs(frozen).format('YYYY-MM-DD')}。`,
          });
          sendNotification({ user_id: record.borrower_id, type: '短信',
            title: 'ToolVault权限冻结提醒',
            content: `【ToolVault】您的借用权限已冻结，累计超期${newCount}次，30天后自动解封。` });
        }
      }
    });
    tx();

    return { ok: true, overdue };
  });
}

module.exports = borrowRoutes;
