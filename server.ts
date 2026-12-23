import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  BankingDomainError,
  createBankAccount,
  createBeneficiary,
  deleteBeneficiary,
  executeTransfer,
  exportTransactionsCsv,
  getDashboardData,
  issueCorporateCard,
  repayLoanFacility,
  updateBankAccount,
  updateCorporateCard,
} from './src/db/banking.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security headers suitable for AI Studio iframe hosting
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const createAccountSchema = z.object({
  accountName: z.string().trim().min(2).max(80),
  accountType: z.enum(['Checking', 'Treasury Savings', 'Escrow', 'Payroll']),
  currency: z.enum(['USD', 'EUR', 'GBP']).default('USD'),
  dailyLimitCents: z.number().int().min(100000).max(50000000000),
  initialDepositCents: z.number().int().min(0).max(50000000000),
});

const updateAccountSchema = z.object({
  status: z.enum(['Active', 'Frozen']).optional(),
  dailyLimitCents: z.number().int().min(100000).max(50000000000).optional(),
});

const transferSchema = z.object({
  mode: z.enum(['internal', 'wire', 'deposit']),
  fromAccountId: z.number().int().positive(),
  toAccountId: z.number().int().positive().optional(),
  counterpartyName: z.string().trim().min(2).max(100).optional(),
  counterpartyAccount: z.string().trim().min(4).max(40).optional(),
  amountCents: z.number().int().min(100).max(50000000000),
  category: z.string().trim().min(2).max(40).default('Operations'),
  description: z.string().trim().min(2).max(180),
});

const beneficiarySchema = z.object({
  name: z.string().trim().min(2).max(100),
  bankName: z.string().trim().min(2).max(100),
  accountNumber: z.string().trim().min(4).max(40),
  routingCode: z.string().trim().min(4).max(20),
  country: z.string().trim().min(2).max(60).default('United States'),
  currency: z.enum(['USD', 'EUR', 'GBP']).default('USD'),
});

const cardIssueSchema = z.object({
  accountId: z.number().int().positive(),
  cardHolder: z.string().trim().min(2).max(80),
  department: z.string().trim().min(2).max(60),
  network: z.enum(['Visa Commercial', 'Mastercard Corporate']).default('Visa Commercial'),
  monthlyLimitCents: z.number().int().min(50000).max(500000000),
});

const cardUpdateSchema = z.object({
  status: z.enum(['Active', 'Frozen']).optional(),
  monthlyLimitCents: z.number().int().min(50000).max(500000000).optional(),
});

const loanRepaySchema = z.object({
  fromAccountId: z.number().int().positive(),
  amountCents: z.number().int().min(100).max(50000000000),
});

function handleRouteError(res: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof z.ZodError) {
    res.status(400).json({
      error: error.issues[0]?.message || 'Invalid request data.',
    });
    return;
  }
  if (error instanceof BankingDomainError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error(fallbackMessage, error);
  res.status(500).json({ error: fallbackMessage });
}

function parsePositiveId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

// Health endpoint (does not probe database on startup)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? 'officer@meridian.bank';
    const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    const data = await getDashboardData(uid, email, name);
    res.json(data);
  } catch (error) {
    handleRouteError(res, error, 'Failed to load commercial banking workspace.');
  }
});

app.post('/api/accounts', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const input = createAccountSchema.parse(req.body);
    const created = await createBankAccount(req.user!.uid, req.user!.email ?? '', input);
    res.status(201).json({ account: created });
  } catch (error) {
    handleRouteError(res, error, 'Failed to open commercial account.');
  }
});

app.patch('/api/accounts/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const accountId = parsePositiveId(req.params.id);
    if (!accountId) {
      res.status(400).json({ error: 'Invalid account identifier.' });
      return;
    }
    const input = updateAccountSchema.parse(req.body);
    const updated = await updateBankAccount(req.user!.uid, req.user!.email ?? '', accountId, input);
    res.json({ account: updated });
  } catch (error) {
    handleRouteError(res, error, 'Failed to update account settings.');
  }
});

app.post('/api/transfers', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const input = transferSchema.parse(req.body);
    const tx = await executeTransfer(req.user!.uid, req.user!.email ?? '', input);
    res.status(201).json({ transaction: tx });
  } catch (error) {
    handleRouteError(res, error, 'Transfer could not be executed.');
  }
});

app.post('/api/beneficiaries', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const input = beneficiarySchema.parse(req.body);
    const beneficiary = await createBeneficiary(req.user!.uid, req.user!.email ?? '', input);
    res.status(201).json({ beneficiary });
  } catch (error) {
    handleRouteError(res, error, 'Failed to register beneficiary.');
  }
});

app.delete('/api/beneficiaries/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid beneficiary identifier.' });
      return;
    }
    const result = await deleteBeneficiary(req.user!.uid, req.user!.email ?? '', id);
    res.json(result);
  } catch (error) {
    handleRouteError(res, error, 'Failed to remove beneficiary.');
  }
});

app.post('/api/cards', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const input = cardIssueSchema.parse(req.body);
    const card = await issueCorporateCard(req.user!.uid, req.user!.email ?? '', input);
    res.status(201).json({ card });
  } catch (error) {
    handleRouteError(res, error, 'Failed to issue corporate card.');
  }
});

app.patch('/api/cards/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid card identifier.' });
      return;
    }
    const input = cardUpdateSchema.parse(req.body);
    const card = await updateCorporateCard(req.user!.uid, req.user!.email ?? '', id, input);
    res.json({ card });
  } catch (error) {
    handleRouteError(res, error, 'Failed to update corporate card.');
  }
});

app.post('/api/loans/:id/repay', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid facility identifier.' });
      return;
    }
    const input = loanRepaySchema.parse(req.body);
    const loan = await repayLoanFacility(req.user!.uid, req.user!.email ?? '', id, input);
    res.json({ loan });
  } catch (error) {
    handleRouteError(res, error, 'Loan repayment failed.');
  }
});

app.get('/api/transactions/export', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rawAccountId = typeof req.query.accountId === 'string' ? req.query.accountId : '';
    const accountId = rawAccountId ? parsePositiveId(rawAccountId) ?? undefined : undefined;
    const csv = await exportTransactionsCsv(req.user!.uid, req.user!.email ?? '', accountId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="meridian-statement.csv"');
    res.send(csv);
  } catch (error) {
    handleRouteError(res, error, 'Failed to export CSV statement.');
  }
});

// Unknown API routes return JSON 404
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT || 3000);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Meridian Commercial Banking server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
