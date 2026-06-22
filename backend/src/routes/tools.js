const db = require('../db');
const dayjs = require('dayjs');

async function toolsRoutes(fastify) {
  fastify.get('/api/tools', async (req) => {
    const { category, status, community, owner_id, keyword } = req.query;
    let sql = 'SELECT t.*, u.name as owner_name, u.community as owner_community FROM tools t LEFT JOIN users u ON t.owner_id = u.id WHERE 1=1';
    const params = [];
    if (category) { sql += ' AND t.category = ?'; params.push(category); }
    if (status) { sql += ' AND t.status = ?'; params.push(status); }
    if (community) { sql += ' AND t.community = ?'; params.push(community); }
    if (owner_id) { sql += ' AND t.owner_id = ?'; params.push(owner_id); }
    if (keyword) { sql += ' AND (t.name LIKE ? OR t.description LIKE ?)'; params.push(`%${keyword}%`, `%${keyword}%`); }
    sql += ' ORDER BY t.id DESC';
    return db.prepare(sql).all(...params);
  });

  fastify.get('/api/tools/:id', async (req) => {
    const tool = db.prepare(`
      SELECT t.*, u.name as owner_name, u.phone as owner_phone
      FROM tools t LEFT JOIN users u ON t.owner_id = u.id WHERE t.id = ?
    `).get(req.params.id);
    if (!tool) throw fastify.httpErrors.notFound('工具不存在');
    return tool;
  });

  fastify.post('/api/tools', async (req) => {
    const { name, category, description, community, owner_id } = req.body;
    if (!name || !category || !community || !owner_id) {
      throw fastify.httpErrors.badRequest('缺少必要字段');
    }
    const info = db.prepare(`
      INSERT INTO tools (name, category, description, status, community, owner_id, created_at)
      VALUES (?, ?, ?, '可用', ?, ?, ?)
    `).run(name, category, description || '', community, owner_id, dayjs().toISOString());
    return { id: info.lastInsertRowid };
  });

  fastify.put('/api/tools/:id', async (req) => {
    const { name, category, description, status, community } = req.body;
    const tool = db.prepare('SELECT * FROM tools WHERE id = ?').get(req.params.id);
    if (!tool) throw fastify.httpErrors.notFound('工具不存在');
    db.prepare(`
      UPDATE tools SET name=?, category=?, description=?, status=?, community=? WHERE id=?
    `).run(
      name || tool.name,
      category || tool.category,
      description !== undefined ? description : tool.description,
      status || tool.status,
      community || tool.community,
      req.params.id
    );
    return { ok: true };
  });

  fastify.delete('/api/tools/:id', async (req) => {
    const tool = db.prepare('SELECT * FROM tools WHERE id = ?').get(req.params.id);
    if (!tool) throw fastify.httpErrors.notFound('工具不存在');
    const active = db.prepare(`SELECT COUNT(*) as c FROM borrow_records WHERE tool_id=? AND status IN ('待审批','已批准','使用中','已超期')`).get(req.params.id);
    if (active.c > 0) throw fastify.httpErrors.badRequest('该工具存在未完成借用记录，无法删除');
    db.prepare('DELETE FROM tools WHERE id=?').run(req.params.id);
    return { ok: true };
  });

  fastify.get('/api/tools/meta/categories', async () => {
    const rows = db.prepare('SELECT category, COUNT(*) as total FROM tools GROUP BY category').all();
    const obj = { '电动': 0, '手动': 0, '测量': 0 };
    rows.forEach(r => obj[r.category] = r.total);
    return obj;
  });

  fastify.get('/api/tools/meta/communities', async () => {
    return db.prepare('SELECT DISTINCT community FROM tools ORDER BY community').all().map(r => r.community);
  });
}

module.exports = toolsRoutes;
