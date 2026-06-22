const fastify = require('fastify')({ logger: { level: 'info' } });
const cors = require('@fastify/cors');
const toolsRoutes = require('./routes/tools');
const borrowRoutes = require('./routes/borrow');
const statsRoutes = require('./routes/stats');
const userRoutes = require('./routes/users');
const { notificationRoutes, runOverdueScheduler } = require('./notifications');

fastify.register(cors, { origin: true, credentials: true });

fastify.setErrorHandler((err, req, reply) => {
  reply.status(err.statusCode || 500).send({
    error: err.name,
    message: err.message,
    statusCode: err.statusCode || 500
  });
});

fastify.decorate('httpErrors', {
  badRequest: (msg) => { const e = new Error(msg || 'Bad Request'); e.statusCode = 400; return e; },
  notFound: (msg) => { const e = new Error(msg || 'Not Found'); e.statusCode = 404; return e; },
  forbidden: (msg) => { const e = new Error(msg || 'Forbidden'); e.statusCode = 403; return e; },
});

fastify.get('/', async () => ({ name: 'ToolVault API', version: '1.0.0', status: 'ok' }));

fastify.register(toolsRoutes);
fastify.register(borrowRoutes);
fastify.register(statsRoutes);
fastify.register(userRoutes);
fastify.register(notificationRoutes);

const start = async () => {
  try {
    const PORT = process.env.PORT || 8787;
    await fastify.listen({ port: PORT, host: '127.0.0.1' });
    console.log(`🚀 ToolVault Backend 已启动: http://127.0.0.1:${PORT}`);
    runOverdueScheduler();
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

if (require.main === module) start();

module.exports = fastify;
