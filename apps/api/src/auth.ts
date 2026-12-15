import {
  createHash,
  randomBytes,
  scrypt as deriveKey,
  timingSafeEqual,
} from 'node:crypto'
import { promisify } from 'node:util'
import { PrismaClient, Role } from '@prisma/client'
import type { Request, RequestHandler, Response } from 'express'
import { Router } from 'express'
import { ResourceError } from './resourceError'

const scrypt = promisify(deriveKey)
const accessLifetime = 15 * 60 * 1000
const refreshLifetime = 7 * 24 * 60 * 60 * 1000
const cookie = {
  path: '/api/auth',
  httpOnly: true,
  secure: process.env.COOKIE_SECURE === 'true',
  sameSite: 'strict' as const,
}
const refreshCookie = 'config_refresh'

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const digest = (await scrypt(password, salt, 64)) as Buffer
  return salt + ':' + digest.toString('hex')
}

async function matches(password: string, stored?: string) {
  const [salt, digest] = (
    stored ?? '00000000000000000000000000000000:' + '00'.repeat(64)
  ).split(':')
  const expected = Buffer.from(digest, 'hex')
  const actual = (await scrypt(password, salt, 64)) as Buffer
  return timingSafeEqual(expected, actual) && !!stored
}

function emailAddress(input: unknown) {
  if (
    typeof input !== 'string' ||
    input.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim())
  ) {
    throw new ResourceError(400, 'Enter a valid email address.')
  }
  return input.trim().toLowerCase()
}

function readPassword(input: unknown, minimum = 1) {
  if (
    typeof input !== 'string' ||
    input.length < minimum ||
    input.length > 256
  ) {
    throw new ResourceError(400, 'Invalid password length.')
  }
  return input
}

export async function ensureUser(
  client: PrismaClient,
  email: string,
  password: string
) {
  const normalized = emailAddress(email)
  const passwordHash = await hashPassword(readPassword(password, 12))
  return client.user.upsert({
    where: { email: normalized },
    update: {},
    create: { email: normalized, passwordHash },
  })
}

function issueTokens() {
  const access = randomBytes(32).toString('base64url')
  const refresh = randomBytes(32).toString('base64url')
  return {
    access,
    refresh,
    data: {
      accessHash: hashToken(access),
      refreshHash: hashToken(refresh),
      accessUntil: new Date(Date.now() + accessLifetime),
      refreshUntil: new Date(Date.now() + refreshLifetime),
    },
  }
}

function getRefresh(req: Request) {
  return req.headers.cookie?.match(
    /(?:^|;\s*)config_refresh=([A-Za-z0-9_-]{43})(?:;|$)/
  )?.[1]
}

function bearer(req: Request) {
  return req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1]
}

function sendSession(
  res: Response,
  tokens: ReturnType<typeof issueTokens>,
  user: { id: string; email: string },
  role: Role | null
) {
  res.cookie(refreshCookie, tokens.refresh, {
    ...cookie,
    maxAge: refreshLifetime,
  })
  res.set('Cache-Control', 'no-store')
  res.json({
    accessToken: tokens.access,
    expiresAt: tokens.data.accessUntil.toISOString(),
    user: { id: user.id, email: user.email, role },
  })
}

export function createAuth(client: PrismaClient, projectId: string) {
  async function roleOf(userId: string, project = projectId) {
    const membership = await client.membership.findUnique({
      where: { projectId_userId: { projectId: project, userId } },
      select: { role: true },
    })
    return membership?.role ?? null
  }

  async function identity(req: Request) {
    const token = bearer(req)
    if (!token) throw new ResourceError(401, 'Sign in to continue.')
    const session = await client.session.findUnique({
      where: { accessHash: hashToken(token) },
      include: { user: true },
    })
    if (!session || session.accessUntil <= new Date())
      throw new ResourceError(401, 'Session expired.')
    return { id: session.user.id, email: session.user.email }
  }

  function authorize(...allowed: Role[]): RequestHandler {
    return async (req, res, next) => {
      try {
        const user = await identity(req)
        const role = await roleOf(user.id, req.params.projectId)
        if (!role || !allowed.includes(role))
          throw new ResourceError(403, 'This action is not allowed.')
        res.locals.user = user
        next()
      } catch (error) {
        next(error)
      }
    }
  }

  const routes = Router()
  routes.post('/auth/login', async (req, res, next) => {
    try {
      const email = emailAddress(req.body?.email)
      const password = readPassword(req.body?.password)
      const user = await client.user.findUnique({ where: { email } })
      if (!(await matches(password, user?.passwordHash)) || !user) {
        throw new ResourceError(401, 'Email or password is incorrect.')
      }
      const tokens = issueTokens()
      await client.session.create({ data: { ...tokens.data, userId: user.id } })
      sendSession(res, tokens, user, await roleOf(user.id))
    } catch (error) {
      next(error)
    }
  })
  routes.post('/auth/refresh', async (req, res, next) => {
    try {
      const refresh = getRefresh(req)
      if (!refresh) throw new ResourceError(401, 'Session expired.')
      const refreshHash = hashToken(refresh)
      const session = await client.session.findUnique({
        where: { refreshHash },
        include: { user: true },
      })
      if (!session) throw new ResourceError(401, 'Session expired.')
      const tokens = issueTokens()
      const updated = await client.session.updateMany({
        where: {
          id: session.id,
          refreshHash,
          refreshUntil: { gt: new Date() },
        },
        data: tokens.data,
      })
      if (updated.count !== 1) throw new ResourceError(401, 'Session expired.')
      sendSession(res, tokens, session.user, await roleOf(session.userId))
    } catch (error) {
      next(error)
    }
  })
  routes.post('/auth/logout', async (req, res, next) => {
    try {
      const refresh = getRefresh(req)
      const access = bearer(req)
      if (refresh || access) {
        await client.session.deleteMany({
          where: {
            OR: [
              ...(refresh ? [{ refreshHash: hashToken(refresh) }] : []),
              ...(access ? [{ accessHash: hashToken(access) }] : []),
            ],
          },
        })
      }
      res.clearCookie(refreshCookie, cookie)
      res.status(204).end()
    } catch (error) {
      next(error)
    }
  })
  routes.get('/auth/me', async (req, res, next) => {
    try {
      const user = await identity(req)
      res.json({ ...user, role: await roleOf(user.id) })
    } catch (error) {
      next(error)
    }
  })
  routes.get(
    '/projects/:projectId/members',
    authorize('Admin'),
    async (req, res, next) => {
      try {
        const projectId = req.params.projectId
        const memberships = await client.membership.findMany({
          where: { projectId },
          select: { role: true, user: { select: { id: true, email: true } } },
          orderBy: { user: { email: 'asc' } },
        })
        res.json(memberships.map(({ user, role }) => ({ ...user, role })))
      } catch (error) {
        next(error)
      }
    }
  )
  routes.put(
    '/projects/:projectId/members',
    authorize('Admin'),
    async (req, res, next) => {
      try {
        const projectId = req.params.projectId
        const email = emailAddress(req.body?.email)
        const role: unknown = req.body?.role
        if (role !== 'Admin' && role !== 'Editor' && role !== 'Viewer')
          throw new ResourceError(400, 'Choose a valid role.')
        const passwordHash = req.body?.password
          ? await hashPassword(readPassword(req.body.password, 12))
          : undefined
        const member = await client.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${projectId} FOR UPDATE`
          const viewer = await tx.membership.findUnique({
            where: {
              projectId_userId: { projectId, userId: res.locals.user.id },
            },
          })
          if (viewer?.role !== 'Admin')
            throw new ResourceError(403, 'This action is not allowed.')
          const existing = await tx.user.findUnique({ where: { email } })
          if (!existing && !passwordHash)
            throw new ResourceError(400, 'New accounts require a password.')
          const user =
            existing ??
            (await tx.user.create({
              data: { email, passwordHash: passwordHash! },
            }))
          const where = { projectId_userId: { projectId, userId: user.id } }
          const previous = await tx.membership.findUnique({ where })
          if (
            role !== 'Admin' &&
            previous?.role === 'Admin' &&
            (await tx.membership.count({
              where: { projectId, role: 'Admin' },
            })) === 1
          ) {
            throw new ResourceError(409, 'Keep at least one project admin.')
          }
          await tx.membership.upsert({
            where,
            create: { projectId, userId: user.id, role },
            update: { role },
          })
          return { id: user.id, email, role }
        })
        res.json(member)
      } catch (error) {
        next(error)
      }
    }
  )

  return { routes, authorize, identity, roleOf }
}
