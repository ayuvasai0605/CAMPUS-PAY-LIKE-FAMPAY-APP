import dotenv from 'dotenv'
dotenv.config()

import express from 'express'
import cors from 'cors'
import { authRouter } from './routes/auth'
import { walletRouter } from './routes/wallet'
import { merchantRouter } from './routes/merchant'
import { adminRouter } from './routes/admin'
import { authMiddleware } from './middleware/auth'

const app = express()
const PORT = process.env.PORT || 3000

app.use(cors())
app.use(express.json())

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})

app.use('/api/v1/auth', authRouter)
app.use('/api/v1/wallet', authMiddleware, walletRouter)
app.use('/api/v1/merchant', authMiddleware, merchantRouter)
app.use('/api/v1/admin', authMiddleware, adminRouter)

app.listen(PORT, () => {
  console.log(`CampusPay backend running on http://localhost:${PORT}`)
})

export default app
