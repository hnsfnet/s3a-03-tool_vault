const db = require('./db');
const dayjs = require('dayjs');

function sendNotification({ user_id, type, title, content }) {
  db.prepare(`
    INSERT INTO notifications (user_id, type, title, content, sent_at, is_read)
    VALUES (?, ?, ?, ?, ?, 0)
  `).run(user_id, type, title, content, dayjs().toISOString());
  if (type === '短信') {
    console.log(`[Mock SMS] → 用户${user_id} | 标题: ${title} | 内容: ${content}`);
  }
  return true;
}

function runOverdueScheduler() {
  console.log('⏰ 超期催还调度器已启动');
  const tick = () => {
    const now = dayjs();
    const inUse = db.prepare(`
      SELECT r.*, u.name as user_name, u.phone, t.name as tool_name
      FROM borrow_records r
      LEFT JOIN users u ON r.borrower_id = u.id
      LEFT JOIN tools t ON r.tool_id = t.id
      WHERE r.status IN ('已批准','使用中','已超期')
    `).all();

    inUse.forEach(r => {
      const overdueDays = now.diff(dayjs(r.expected_return_at), 'day');
      if (overdueDays >= 0 && r.status !== '已超期') {
        db.prepare('UPDATE borrow_records SET status=\'已超期\' WHERE id=?').run(r.id);
        sendNotification({
          user_id: r.borrower_id, type: '站内信',
          title: `工具已超期：${r.tool_name}`,
          content: `您借用的「${r.tool_name}」已超期 ${overdueDays} 天，请尽快归还！`,
        });
        db.prepare('UPDATE borrow_records SET overdue_notified = overdue_notified + 1 WHERE id=?').run(r.id);
      } else if (overdueDays >= 3 && r.status === '已超期' && r.overdue_notified < 2) {
        sendNotification({
          user_id: r.borrower_id, type: '短信',
          title: 'ToolVault催还提醒',
          content: `【ToolVault】您借用的「${r.tool_name}」已超期${overdueDays}天，请尽快归还，累计超期3次将冻结借用权限！`,
        });
        db.prepare('UPDATE borrow_records SET overdue_notified = overdue_notified + 1 WHERE id=?').run(r.id);
      }
    });
  };
  tick();
  setInterval(tick, 60 * 1000);
}

async function notificationRoutes(fastify) {
  fastify.get('/api/notifications', async (req) => {
    const { user_id, unread_only } = req.query;
    let sql = 'SELECT n.*, u.name as user_name FROM notifications n LEFT JOIN users u ON n.user_id = u.id WHERE 1=1';
    const params = [];
    if (user_id) { sql += ' AND n.user_id = ?'; params.push(user_id); }
    if (unread_only) { sql += ' AND n.is_read = 0'; }
    sql += ' ORDER BY n.id DESC LIMIT 100';
    return db.prepare(sql).all(...params);
  });

  fastify.post('/api/notifications/:id/read', async (req) => {
    db.prepare('UPDATE notifications SET is_read=1 WHERE id=?').run(req.params.id);
    return { ok: true };
  });

  fastify.post('/api/notifications/read-all', async (req) => {
    const { user_id } = req.body;
    if (user_id) db.prepare('UPDATE notifications SET is_read=1 WHERE user_id=?').run(user_id);
    return { ok: true };
  });

  fastify.get('/api/notifications/unread-count/:user_id', async (req) => {
    const c = db.prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id=? AND is_read=0').get(req.params.user_id);
    return { count: c.c };
  });
}

module.exports = { notificationRoutes, sendNotification, runOverdueScheduler };
