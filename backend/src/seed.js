const db = require('./db');
const dayjs = require('dayjs');

const now = () => dayjs().toISOString();

function seed() {
  db.transaction(() => {
    db.prepare('DELETE FROM notifications').run();
    db.prepare('DELETE FROM borrow_records').run();
    db.prepare('DELETE FROM tools').run();
    db.prepare('DELETE FROM users').run();

    const communities = ['阳光社区', '桂花苑', '翠湖家园', '星河湾'];

    const userNames = [
      { name: '张伟', role: 'admin' },
      { name: '李娜', role: 'resident' },
      { name: '王芳', role: 'resident' },
      { name: '刘强', role: 'resident' },
      { name: '陈静', role: 'resident' },
      { name: '杨洋', role: 'resident' },
      { name: '赵敏', role: 'resident' },
      { name: '孙磊', role: 'resident' },
    ];

    const insertUser = db.prepare(`
      INSERT INTO users (name, phone, community, role, overdue_count, frozen_until, created_at)
      VALUES (@name, @phone, @community, @role, @overdue_count, @frozen_until, @created_at)
    `);

    const users = [];
    userNames.forEach((u, i) => {
      const user = {
        name: u.name,
        phone: `1380000${String(1000 + i).padStart(4, '0')}`,
        community: communities[i % communities.length],
        role: u.role,
        overdue_count: i === 5 ? 3 : i === 7 ? 1 : 0,
        frozen_until: i === 5 ? dayjs().add(30, 'day').toISOString() : null,
        created_at: now(),
      };
      const info = insertUser.run(user);
      users.push({ id: info.lastInsertRowid, ...user });
    });

    const toolTemplates = [
      { name: '电钻套装', category: '电动', desc: '博世18V无刷电钻，含多种钻头' },
      { name: '角磨机', category: '电动', desc: '牧田角磨机，切割打磨两用' },
      { name: '电动螺丝刀', category: '电动', desc: '小米充电式电动螺丝刀' },
      { name: '曲线锯', category: '电动', desc: '家用多功能曲线锯' },
      { name: '扳手组套', category: '手动', desc: '24件套筒扳手组合' },
      { name: '螺丝刀套装', category: '手动', desc: '32合1精密螺丝刀' },
      { name: '锤子', category: '手动', desc: '八角铁锤+橡胶锤' },
      { name: '钳子套装', category: '手动', desc: '尖嘴钳、斜口钳、钢丝钳三件套' },
      { name: '卷尺', category: '手动', desc: '5米加厚防摔钢卷尺' },
      { name: '激光测距仪', category: '测量', desc: '50米高精度激光测距仪' },
      { name: '水平仪', category: '测量', desc: '绿光12线贴墙贴地水平仪' },
      { name: '万用表', category: '测量', desc: '数字高精度全自动万用表' },
    ];

    const insertTool = db.prepare(`
      INSERT INTO tools (name, category, description, status, community, owner_id, created_at)
      VALUES (@name, @category, @description, @status, @community, @owner_id, @created_at)
    `);

    const statuses = ['可用', '可用', '可用', '借出', '维修中'];
    toolTemplates.forEach((t, i) => {
      const owner = users[i % users.length];
      insertTool.run({
        name: t.name,
        category: t.category,
        description: t.desc,
        status: statuses[i % statuses.length],
        community: owner.community,
        owner_id: owner.id,
        created_at: now(),
      });
    });

    const insertRecord = db.prepare(`
      INSERT INTO borrow_records (tool_id, borrower_id, approver_id, status, purpose, expected_return_at, requested_at, approved_at, borrowed_at, returned_at, overdue_notified)
      VALUES (@tool_id, @borrower_id, @approver_id, @status, @purpose, @expected_return_at, @requested_at, @approved_at, @borrowed_at, @returned_at, @overdue_notified)
    `);

    const allTools = db.prepare('SELECT * FROM tools').all();
    const lentTools = allTools.filter(t => t.status === '借出').map(t => t.id);
    lentTools.forEach((tid, idx) => {
      const tool = allTools.find(t => t.id === tid);
      const borrower = users[(idx + 2) % users.length];
      insertRecord.run({
        tool_id: tid,
        borrower_id: borrower.id,
        approver_id: tool.owner_id,
        status: '使用中',
        purpose: ['家庭装修', '家具维修', 'DIY手作'][idx % 3],
        expected_return_at: dayjs().add(idx === 0 ? -1 : idx === 1 ? 1 : 3, 'day').toISOString(),
        requested_at: dayjs().subtract(5 + idx, 'day').toISOString(),
        approved_at: dayjs().subtract(5 + idx, 'day').add(2, 'hour').toISOString(),
        borrowed_at: dayjs().subtract(4 + idx, 'day').toISOString(),
        returned_at: null,
        overdue_notified: idx === 0 ? 1 : 0,
      });
    });

    const historyPurposes = ['安装书架', '修理自行车', '挂画框', '组装衣柜', '检修水龙头'];
    for (let i = 0; i < 8; i++) {
      const tool = allTools[i % allTools.length];
      const borrower = users[(i + 3) % users.length];
      insertRecord.run({
        tool_id: tool.id,
        borrower_id: borrower.id,
        approver_id: tool.owner_id,
        status: i % 5 === 0 ? '已超期' : '已归还',
        purpose: historyPurposes[i % historyPurposes.length],
        expected_return_at: dayjs().subtract(20 + i * 2, 'day').toISOString(),
        requested_at: dayjs().subtract(30 + i, 'day').toISOString(),
        approved_at: dayjs().subtract(30 + i, 'day').add(3, 'hour').toISOString(),
        borrowed_at: dayjs().subtract(28 + i, 'day').toISOString(),
        returned_at: i % 5 === 0 ? null : dayjs().subtract(22 + i * 2, 'day').toISOString(),
        overdue_notified: i % 5 === 0 ? 2 : 0,
      });
    }

    const insertNotif = db.prepare(`
      INSERT INTO notifications (user_id, type, title, content, sent_at, is_read)
      VALUES (@user_id, @type, @title, @content, @sent_at, @is_read)
    `);
    users.slice(0, 3).forEach((u, i) => {
      insertNotif.run({
        user_id: u.id,
        type: '站内信',
        title: '欢迎使用 ToolVault',
        content: `${u.name}您好，欢迎加入社区共享工具柜平台，请爱惜每一件工具！`,
        sent_at: now(),
        is_read: i === 0 ? 1 : 0,
      });
    });
  })();

  console.log('✅ 种子数据注入完成');
  console.log(`   - 用户: ${db.prepare('SELECT COUNT(*) as c FROM users').get().c} 条`);
  console.log(`   - 工具: ${db.prepare('SELECT COUNT(*) as c FROM tools').get().c} 条`);
  console.log(`   - 借还记录: ${db.prepare('SELECT COUNT(*) as c FROM borrow_records').get().c} 条`);
}

if (require.main === module) seed();

module.exports = seed;
