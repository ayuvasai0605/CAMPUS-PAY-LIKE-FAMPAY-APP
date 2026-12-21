import { Router } from 'express'
import { users } from '../store'

const router = Router()

// GET /api/v1/admin/students
router.get('/students', (_req, res) => {
  const students = users.filter((u) => u.role === 'STUDENT').map((u) => ({
    id: u.id,
    name: u.name,
    phone: u.phone,
    role: u.role,
  }))
  return res.json({ students })
})

// POST /api/v1/admin/students
router.post('/students', (_req, res) => {
  const { userId, shopName, category } = _req.body as {
    userId?: string
    shopName?: string
    category?: string
  }
  if (!userId || !shopName) {
    return res.status(400).json({ error: 'bad_request', message: 'userId and shopName are required' })
  }
  const student = {
    id: userId,
    name: shopName,
    phone: '',
    role: 'STUDENT',
  }
  users.push(student as any)
  return res.status(201).json({ success: true, student })
})

// GET /api/v1/admin/merchants
router.get('/merchants', (_req, res) => {
  const merchants = users.filter((u) => u.role === 'MERCHANT').map((u) => ({
    id: u.id,
    shopName: u.name,
    category: '',
    role: u.role,
  }))
  return res.json({ merchants })
})

// POST /api/v1/admin/merchants
router.post('/merchants', (_req, res) => {
  const { userId, shopName, category } = _req.body as {
    userId?: string
    shopName?: string
    category?: string
  }
  if (!userId || !shopName || !category) {
    return res.status(400).json({ error: 'bad_request', message: 'userId, shopName and category are required' })
  }
  const merchant = {
    id: userId,
    name: shopName,
    phone: '',
    role: 'MERCHANT' as const,
  }
  users.push(merchant as any)
  return res.status(201).json({ success: true, merchant })
})

export { router as adminRouter }
