import Fastify from 'fastify'
import { setupJwt } from './middleware/auth'
import errorHandler from './middleware/error-handler'
import authRoutes from './routes/auth'
import walletRoutes from './routes/wallet'
import merchantRoutes from './routes/merchant'
import adminRoutes from './routes/admin'
import config from './config/env'
import { setupIdempotency } from './middleware/idempotency'

const app = Fastify({
  logger: {
    level: config.LOG_LEVEL,
  },
})

// Register JWT
await setupJwt(app)

// Register idempotency middleware
await setupIdempotency(app)

// Register error handler
errorHandler(app)

// Health check
app.get('/health', async () => {
  return { status: 'ok', timestamp: new Date().toISOString() }
})

// Register routes
app.register(authRoutes, { prefix: `${config.API_PREFIX}/auth` })
app.register(walletRoutes, { prefix: `${config.API_PREFIX}/wallets` })
app.register(merchantRoutes, { prefix: `${config.API_PREFIX}/merchants` })
app.register(adminRoutes, { prefix: `${config.API_PREFIX}/admin` })

// Start server
const start = async () => {
  try {
    await app.listen({ port: config.PORT, host: '0.0.0.0' })
    console.log(`🚀 Server running at http://localhost:${config.PORT}`)
    console.log(`📚 API docs at http://localhost:${config.PORT}${config.API_PREFIX}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

start()

export default app