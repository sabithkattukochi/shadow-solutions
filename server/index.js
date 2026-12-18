import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { put as blobPut, del as blobDel } from '@vercel/blob';
import { db, ensureInitialized, IS_POSTGRES, UPLOADS_DIR } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const HAS_BLOB_STORAGE = Boolean(process.env.BLOB_READ_WRITE_TOKEN);

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

// Ensure DB schema is initialized before handling any API request
app.use('/api', async (_req, res, next) => {
  try {
    await ensureInitialized();
    next();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Multer setup: memory storage when Vercel Blob is active, disk storage locally
const brandingDiskStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(UPLOADS_DIR, 'branding')),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    const kind = req.path.includes('logo') ? 'logo' : 'qr';
    cb(null, `${kind}-${Date.now()}${ext}`);
  },
});

const galleryDiskStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(UPLOADS_DIR, 'gallery')),
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const uploadBranding = multer({
  storage: HAS_BLOB_STORAGE ? multer.memoryStorage() : brandingDiskStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

const uploadGallery = multer({
  storage: HAS_BLOB_STORAGE ? multer.memoryStorage() : galleryDiskStorage,
  limits: { fileSize: 150 * 1024 * 1024 },
});

async function persistUploadedFile(file, folder, prefix = '') {
  if (HAS_BLOB_STORAGE) {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `${folder}/${prefix}${Date.now()}-${safeName}`;
    const blob = await blobPut(key, file.buffer, {
      access: 'public',
      contentType: file.mimetype || undefined,
    });
    return blob.url;
  }
  return `/uploads/${folder}/${file.filename}`;
}

async function safeDeleteStoredFile(fileUrl) {
  if (!fileUrl) return;
  if (fileUrl.startsWith('http://') || fileUrl.startsWith('https://')) {
    if (HAS_BLOB_STORAGE) {
      try {
        await blobDel(fileUrl);
      } catch {
        // ignore blob delete error
      }
    }
    return;
  }
  if (!fileUrl.startsWith('/uploads/')) return;
  const fullPath = path.join(UPLOADS_DIR, fileUrl.replace(/^\/uploads\//, ''));
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // ignore cleanup error
    }
  }
}

async function nextSequentialCode(table, col, prefix, startNum = 1001) {
  const rows = await db.queryAll(`SELECT ${col} as code FROM ${table}`);
  let maxNum = startNum - 1;
  for (const r of rows) {
    const match = String(r.code || '').match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${maxNum + 1}`;
}

function computeInvoicePaymentStatus(grandTotal, paidAmount) {
  const total = Math.max(0, Number(grandTotal) || 0);
  const paid = Math.max(0, Number(paidAmount) || 0);
  const balance = Math.max(0, Number((total - paid).toFixed(2)));
  let status = 'Pending';
  if (total > 0 && balance <= 0.01) {
    status = 'Paid';
  } else if (paid > 0) {
    status = 'Partial';
  }
  return { balance, status };
}

function computeLabourStatus(totalAmount, paidAmount) {
  const total = Math.max(0, Number(totalAmount) || 0);
  const paid = Math.max(0, Number(paidAmount) || 0);
  const pending = Math.max(0, Number((total - paid).toFixed(2)));
  let status = 'Pending';
  if (total > 0 && pending <= 0.01) {
    status = 'Paid';
  } else if (paid > 0) {
    status = 'Partial';
  }
  return { pending, status };
}

function nullableNum(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

async function resolveValidCatalogId(rawId, conn = db) {
  if (!rawId) return null;
  const num = Number(rawId);
  if (!Number.isFinite(num) || num <= 0) return null;
  const exists = await conn.queryGet('SELECT id FROM catalog_items WHERE id = ?', [num]);
  return exists ? num : null;
}

async function resolveValidWorkId(rawId, conn = db) {
  if (!rawId) return null;
  const num = Number(rawId);
  if (!Number.isFinite(num) || num <= 0) return null;
  const exists = await conn.queryGet('SELECT id FROM works WHERE id = ?', [num]);
  return exists ? num : null;
}

async function assertValidCustomerId(rawId, conn = db) {
  const num = Number(rawId);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error('Please select or add a valid customer before saving.');
  }
  const exists = await conn.queryGet('SELECT id FROM customers WHERE id = ?', [num]);
  if (!exists) {
    throw new Error('Selected customer no longer exists (data may have been cleared). Please refresh or add a customer.');
  }
  return num;
}

function buildMonthlySummary(invoices, expenses) {
  const map = new Map();
  const ensureMonth = (ym) => {
    if (!map.has(ym)) {
      map.set(ym, {
        month: ym,
        invoice_count: 0,
        invoiced_total: 0,
        collected_total: 0,
        expense_count: 0,
        expense_total: 0,
        items_cost: 0,
        labour_cost: 0,
        travel_cost: 0,
        food_cost: 0,
        other_cost: 0,
        net_profit: 0,
      });
    }
    return map.get(ym);
  };

  for (const inv of invoices) {
    const ym = String(inv.invoice_date || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(ym)) continue;
    const m = ensureMonth(ym);
    m.invoice_count += 1;
    m.invoiced_total = Number((m.invoiced_total + (Number(inv.grand_total) || 0)).toFixed(2));
    m.collected_total = Number((m.collected_total + (Number(inv.paid_amount) || 0)).toFixed(2));
  }

  for (const ex of expenses) {
    const ym = String(ex.expense_date || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(ym)) continue;
    const m = ensureMonth(ym);
    const amt = Number(ex.amount) || 0;
    m.expense_count += 1;
    m.expense_total = Number((m.expense_total + amt).toFixed(2));
    if (ex.category === 'Used / Installed Items') m.items_cost = Number((m.items_cost + amt).toFixed(2));
    else if (ex.category === 'Labour Charge') m.labour_cost = Number((m.labour_cost + amt).toFixed(2));
    else if (ex.category === 'Travel') m.travel_cost = Number((m.travel_cost + amt).toFixed(2));
    else if (ex.category === 'Food') m.food_cost = Number((m.food_cost + amt).toFixed(2));
    else m.other_cost = Number((m.other_cost + amt).toFixed(2));
  }

  return Array.from(map.values())
    .map((m) => ({
      ...m,
      net_profit: Number((m.invoiced_total - m.expense_total).toFixed(2)),
    }))
    .sort((a, b) => b.month.localeCompare(a.month));
}

// ---------- SYSTEM STATUS ----------
app.get('/api/system-status', (_req, res) => {
  res.json({
    database: IS_POSTGRES ? 'cloud-postgres' : 'local-sqlite',
    storage: HAS_BLOB_STORAGE ? 'vercel-blob' : 'local-disk',
    persistent: IS_POSTGRES || !process.env.VERCEL,
  });
});

// ---------- DASHBOARD ----------
app.get('/api/dashboard', async (_req, res) => {
  try {
    const invoiceStats = await db.queryGet(`
      SELECT
        COUNT(*) as total_invoices,
        COALESCE(SUM(grand_total), 0) as total_revenue,
        COALESCE(SUM(paid_amount), 0) as total_collected,
        COALESCE(SUM(balance_due), 0) as customer_pending
      FROM invoices
    `);

    const workStats = await db.queryGet(`
      SELECT
        COUNT(*) as total_works,
        SUM(CASE WHEN status IN ('New Order', 'Site Survey', 'In Progress') THEN 1 ELSE 0 END) as active_works,
        SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) as completed_works
      FROM works
    `);

    const labourStats = await db.queryGet(`
      SELECT
        COALESCE(SUM(total_amount), 0) as total_labour,
        COALESCE(SUM(paid_amount), 0) as paid_labour,
        COALESCE(SUM(pending_amount), 0) as labour_pending
      FROM labour_payments
    `);

    const expenseStats = await db.queryGet(`
      SELECT COALESCE(SUM(amount), 0) as total_expenses FROM expenses
    `);

    const expensesByCategory = await db.queryAll(`
      SELECT category, COALESCE(SUM(amount), 0) as total, COUNT(*) as count
      FROM expenses
      GROUP BY category
      ORDER BY total DESC
    `);

    const recentInvoices = await db.queryAll(`
      SELECT i.*, c.name as customer_name, c.phone as customer_phone, c.company_or_site
      FROM invoices i
      JOIN customers c ON c.id = i.customer_id
      ORDER BY i.invoice_date DESC, i.id DESC
      LIMIT 6
    `);

    const activeWorks = await db.queryAll(`
      SELECT w.*, c.name as customer_name, c.phone as customer_phone
      FROM works w
      JOIN customers c ON c.id = w.customer_id
      WHERE w.status != 'Cancelled'
      ORDER BY
        CASE w.status
          WHEN 'In Progress' THEN 1
          WHEN 'New Order' THEN 2
          WHEN 'Site Survey' THEN 3
          ELSE 4
        END,
        w.order_date DESC, w.id DESC
      LIMIT 6
    `);

    const customerCount = (await db.queryGet('SELECT COUNT(*) as cnt FROM customers')).cnt;
    const galleryCount = (await db.queryGet('SELECT COUNT(*) as cnt FROM gallery_media')).cnt;

    const allInvoicesForMonthly = await db.queryAll('SELECT invoice_date, grand_total, paid_amount FROM invoices');
    const allExpensesForMonthly = await db.queryAll('SELECT expense_date, category, amount FROM expenses');
    const monthlySummary = buildMonthlySummary(allInvoicesForMonthly, allExpensesForMonthly);

    res.json({
      invoiceStats,
      workStats,
      labourStats,
      expenseStats,
      netProfit: Number(((Number(invoiceStats.total_revenue) || 0) - (Number(expenseStats.total_expenses) || 0)).toFixed(2)),
      customerCount,
      galleryCount,
      expensesByCategory,
      recentInvoices,
      activeWorks,
      monthlySummary,
      storageInfo: {
        database: IS_POSTGRES ? 'cloud-postgres' : 'local-sqlite',
        media: HAS_BLOB_STORAGE ? 'vercel-blob' : 'local-disk',
        persistent: IS_POSTGRES || !process.env.VERCEL,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- COMPANY SETTINGS & BRANDING ----------
app.get('/api/settings', async (_req, res) => {
  try {
    const row = await db.queryGet('SELECT * FROM company_settings WHERE id = 1');
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/settings', async (req, res) => {
  try {
    const s = req.body;
    await db.execute(
      `UPDATE company_settings SET
        company_name = ?,
        tagline = ?,
        phone = ?,
        alt_phone = ?,
        email = ?,
        address = ?,
        tax_id = ?,
        invoice_prefix = ?,
        quotation_prefix = ?,
        work_prefix = ?,
        currency_symbol = ?,
        qr_label = ?,
        show_qr_by_default = ?,
        bank_details = ?,
        default_terms = ?,
        default_warranty_note = ?
      WHERE id = 1`,
      [
        s.company_name || 'Shadow Solutions',
        s.tagline ?? '',
        s.phone ?? '',
        s.alt_phone ?? '',
        s.email ?? '',
        s.address ?? '',
        s.tax_id ?? '',
        s.invoice_prefix || 'SS-INV-',
        s.quotation_prefix || 'SS-QTN-',
        s.work_prefix || 'SS-WRK-',
        s.currency_symbol || '₹',
        s.qr_label ?? 'Scan to Pay via UPI',
        s.show_qr_by_default ? 1 : 0,
        s.bank_details ?? '',
        s.default_terms ?? '',
        s.default_warranty_note ?? '',
      ]
    );
    res.json(await db.queryGet('SELECT * FROM company_settings WHERE id = 1'));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/settings/logo', uploadBranding.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No logo file uploaded' });
    const prev = await db.queryGet('SELECT logo_path FROM company_settings WHERE id = 1');
    if (prev?.logo_path) await safeDeleteStoredFile(prev.logo_path);
    const newPath = await persistUploadedFile(req.file, 'branding', 'logo-');
    await db.execute('UPDATE company_settings SET logo_path = ? WHERE id = 1', [newPath]);
    res.json(await db.queryGet('SELECT * FROM company_settings WHERE id = 1'));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/settings/logo', async (_req, res) => {
  try {
    const prev = await db.queryGet('SELECT logo_path FROM company_settings WHERE id = 1');
    if (prev?.logo_path) await safeDeleteStoredFile(prev.logo_path);
    await db.execute("UPDATE company_settings SET logo_path = '' WHERE id = 1");
    res.json(await db.queryGet('SELECT * FROM company_settings WHERE id = 1'));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/settings/qr', uploadBranding.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No QR code image uploaded' });
    const prev = await db.queryGet('SELECT qr_code_path FROM company_settings WHERE id = 1');
    if (prev?.qr_code_path) await safeDeleteStoredFile(prev.qr_code_path);
    const newPath = await persistUploadedFile(req.file, 'branding', 'qr-');
    await db.execute('UPDATE company_settings SET qr_code_path = ? WHERE id = 1', [newPath]);
    res.json(await db.queryGet('SELECT * FROM company_settings WHERE id = 1'));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/settings/qr', async (_req, res) => {
  try {
    const prev = await db.queryGet('SELECT qr_code_path FROM company_settings WHERE id = 1');
    if (prev?.qr_code_path) await safeDeleteStoredFile(prev.qr_code_path);
    await db.execute("UPDATE company_settings SET qr_code_path = '' WHERE id = 1");
    res.json(await db.queryGet('SELECT * FROM company_settings WHERE id = 1'));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- CATALOG ITEMS ----------
app.get('/api/catalog', async (_req, res) => {
  try {
    const rows = await db.queryAll('SELECT * FROM catalog_items ORDER BY category ASC, name ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/catalog', async (req, res) => {
  try {
    const b = req.body;
    const info = await db.execute(
      `INSERT INTO catalog_items (name, model, category, unit, unit_price, cost_price, default_warranty, default_guarantee, description, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.name,
        b.model ?? '',
        b.category || 'CCTV Camera',
        b.unit || 'pcs',
        Number(b.unit_price) || 0,
        Number(b.cost_price) || 0,
        b.default_warranty ?? '',
        b.default_guarantee ?? '',
        b.description ?? '',
        b.is_active === undefined ? 1 : (b.is_active ? 1 : 0),
      ]
    );
    res.status(201).json(await db.queryGet('SELECT * FROM catalog_items WHERE id = ?', [info.lastInsertRowid]));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/catalog/:id', async (req, res) => {
  try {
    const b = req.body;
    await db.execute(
      `UPDATE catalog_items SET
        name = ?, model = ?, category = ?, unit = ?, unit_price = ?, cost_price = ?,
        default_warranty = ?, default_guarantee = ?, description = ?, is_active = ?
       WHERE id = ?`,
      [
        b.name,
        b.model ?? '',
        b.category || 'CCTV Camera',
        b.unit || 'pcs',
        Number(b.unit_price) || 0,
        Number(b.cost_price) || 0,
        b.default_warranty ?? '',
        b.default_guarantee ?? '',
        b.description ?? '',
        b.is_active === undefined ? 1 : (b.is_active ? 1 : 0),
        req.params.id,
      ]
    );
    res.json(await db.queryGet('SELECT * FROM catalog_items WHERE id = ?', [req.params.id]));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/catalog/:id', async (req, res) => {
  try {
    await db.execute('DELETE FROM catalog_items WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ---------- CUSTOMERS ----------
app.get('/api/customers', async (_req, res) => {
  try {
    const rows = await db.queryAll(`
      SELECT
        c.*,
        (SELECT COUNT(*) FROM works w WHERE w.customer_id = c.id) as works_count,
        (SELECT COUNT(*) FROM invoices i WHERE i.customer_id = c.id) as invoices_count,
        (SELECT COALESCE(SUM(i.grand_total), 0) FROM invoices i WHERE i.customer_id = c.id) as total_billed,
        (SELECT COALESCE(SUM(i.paid_amount), 0) FROM invoices i WHERE i.customer_id = c.id) as total_paid,
        (SELECT COALESCE(SUM(i.balance_due), 0) FROM invoices i WHERE i.customer_id = c.id) as pending_balance,
        (SELECT COUNT(*) FROM gallery_media g WHERE g.customer_id = c.id) as media_count
      FROM customers c
      ORDER BY c.id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/customers/:id', async (req, res) => {
  try {
    const customer = await db.queryGet('SELECT * FROM customers WHERE id = ?', [req.params.id]);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    const works = await db.queryAll('SELECT * FROM works WHERE customer_id = ? ORDER BY order_date DESC, id DESC', [req.params.id]);
    const invoices = await db.queryAll('SELECT * FROM invoices WHERE customer_id = ? ORDER BY invoice_date DESC, id DESC', [req.params.id]);
    const payments = await db.queryAll(
      `SELECT cp.*, i.invoice_number
       FROM customer_payments cp
       JOIN invoices i ON i.id = cp.invoice_id
       WHERE cp.customer_id = ?
       ORDER BY cp.payment_date DESC, cp.id DESC`,
      [req.params.id]
    );
    const media = await db.queryAll('SELECT * FROM gallery_media WHERE customer_id = ? ORDER BY uploaded_at DESC, id DESC', [req.params.id]);
    res.json({ customer, works, invoices, payments, media });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/customers', async (req, res) => {
  try {
    const b = req.body;
    const info = await db.execute(
      `INSERT INTO customers (name, designation, company_or_site, phone, alt_phone, email, address, site_location, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.name,
        b.designation ?? '',
        b.company_or_site ?? '',
        b.phone,
        b.alt_phone ?? '',
        b.email ?? '',
        b.address ?? '',
        b.site_location ?? '',
        b.notes ?? '',
      ]
    );
    res.status(201).json(await db.queryGet('SELECT * FROM customers WHERE id = ?', [info.lastInsertRowid]));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/customers/:id', async (req, res) => {
  try {
    const b = req.body;
    await db.execute(
      `UPDATE customers SET
        name = ?, designation = ?, company_or_site = ?, phone = ?, alt_phone = ?, email = ?,
        address = ?, site_location = ?, notes = ?
       WHERE id = ?`,
      [
        b.name,
        b.designation ?? '',
        b.company_or_site ?? '',
        b.phone,
        b.alt_phone ?? '',
        b.email ?? '',
        b.address ?? '',
        b.site_location ?? '',
        b.notes ?? '',
        req.params.id,
      ]
    );
    res.json(await db.queryGet('SELECT * FROM customers WHERE id = ?', [req.params.id]));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/customers/:id', async (req, res) => {
  try {
    await db.execute('DELETE FROM customers WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch {
    res.status(400).json({ error: 'Cannot delete customer with existing works or invoices.' });
  }
});

// ---------- WORKS / NEW ORDERS ----------
app.get('/api/works', async (_req, res) => {
  try {
    const rows = await db.queryAll(`
      SELECT
        w.*,
        c.name as customer_name,
        c.phone as customer_phone,
        c.company_or_site as customer_company,
        (SELECT i.id FROM invoices i WHERE i.work_id = w.id ORDER BY i.id DESC LIMIT 1) as invoice_id,
        (SELECT i.invoice_number FROM invoices i WHERE i.work_id = w.id ORDER BY i.id DESC LIMIT 1) as invoice_number,
        (SELECT COALESCE(SUM(e.amount), 0) FROM expenses e WHERE e.work_id = w.id) as total_expenses,
        (SELECT COALESCE(SUM(lp.pending_amount), 0) FROM labour_payments lp WHERE lp.work_id = w.id) as labour_pending,
        (SELECT COUNT(*) FROM gallery_media g WHERE g.work_id = w.id) as media_count
      FROM works w
      JOIN customers c ON c.id = w.customer_id
      ORDER BY w.order_date DESC, w.id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/works', async (req, res) => {
  try {
    const b = req.body;
    const customerId = await assertValidCustomerId(b.customer_id);
    const settings = await db.queryGet('SELECT work_prefix FROM company_settings WHERE id = 1');
    const workNumber = b.work_number?.trim() || (await nextSequentialCode('works', 'work_number', settings?.work_prefix || 'SS-WRK-'));

    const info = await db.execute(
      `INSERT INTO works (
        work_number, customer_id, title, site_location, order_details, systems_planned,
        order_date, scheduled_date, completion_date, status, technician_name, technician_phone,
        labour_charge, estimated_amount, work_completed_notes, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        workNumber,
        customerId,
        b.title,
        b.site_location,
        b.order_details ?? '',
        b.systems_planned ?? '',
        b.order_date || new Date().toISOString().slice(0, 10),
        b.scheduled_date ?? '',
        b.completion_date ?? '',
        b.status || 'New Order',
        b.technician_name ?? '',
        b.technician_phone ?? '',
        Number(b.labour_charge) || 0,
        Number(b.estimated_amount) || 0,
        b.work_completed_notes ?? '',
        b.notes ?? '',
      ]
    );

    const workId = info.lastInsertRowid;

    if ((Number(b.labour_charge) || 0) > 0 && b.technician_name?.trim()) {
      const totalLab = Number(b.labour_charge);
      await db.execute(
        `INSERT INTO labour_payments (
          work_id, technician_name, technician_phone, description,
          total_amount, paid_amount, pending_amount, status, due_date, notes
        ) VALUES (?, ?, ?, ?, ?, 0, ?, 'Pending', ?, ?)`,
        [
          workId,
          b.technician_name.trim(),
          b.technician_phone ?? '',
          `${workNumber} — ${b.title}`,
          totalLab,
          totalLab,
          b.scheduled_date || b.order_date || '',
          'Auto-linked from Work Order',
        ]
      );
    }

    res.status(201).json(await db.queryGet('SELECT * FROM works WHERE id = ?', [workId]));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/works/:id', async (req, res) => {
  try {
    const b = req.body;
    const customerId = await assertValidCustomerId(b.customer_id);
    await db.execute(
      `UPDATE works SET
        customer_id = ?, title = ?, site_location = ?, order_details = ?, systems_planned = ?,
        order_date = ?, scheduled_date = ?, completion_date = ?, status = ?,
        technician_name = ?, technician_phone = ?, labour_charge = ?, estimated_amount = ?,
        work_completed_notes = ?, notes = ?
      WHERE id = ?`,
      [
        customerId,
        b.title,
        b.site_location,
        b.order_details ?? '',
        b.systems_planned ?? '',
        b.order_date,
        b.scheduled_date ?? '',
        b.completion_date ?? '',
        b.status || 'New Order',
        b.technician_name ?? '',
        b.technician_phone ?? '',
        Number(b.labour_charge) || 0,
        Number(b.estimated_amount) || 0,
        b.work_completed_notes ?? '',
        b.notes ?? '',
        req.params.id,
      ]
    );

    const existingLab = await db.queryGet('SELECT id, paid_amount FROM labour_payments WHERE work_id = ?', [req.params.id]);
    if (!existingLab && (Number(b.labour_charge) || 0) > 0 && b.technician_name?.trim()) {
      const totalLab = Number(b.labour_charge);
      const wRow = await db.queryGet('SELECT work_number FROM works WHERE id = ?', [req.params.id]);
      await db.execute(
        `INSERT INTO labour_payments (
          work_id, technician_name, technician_phone, description,
          total_amount, paid_amount, pending_amount, status, due_date, notes
        ) VALUES (?, ?, ?, ?, ?, 0, ?, 'Pending', ?, ?)`,
        [
          req.params.id,
          b.technician_name.trim(),
          b.technician_phone ?? '',
          `${wRow?.work_number || ''} — ${b.title}`,
          totalLab,
          totalLab,
          b.scheduled_date || b.order_date || '',
          'Auto-linked from Work Order',
        ]
      );
    }

    res.json(await db.queryGet('SELECT * FROM works WHERE id = ?', [req.params.id]));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/works/:id', async (req, res) => {
  try {
    await db.execute('DELETE FROM works WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ---------- INVOICES ----------
async function getFullInvoice(id, conn = db) {
  const invoice = await conn.queryGet(
    `SELECT
      i.*,
      c.name as customer_name,
      c.designation as customer_designation,
      c.company_or_site as customer_company,
      c.phone as customer_phone,
      c.alt_phone as customer_alt_phone,
      c.email as customer_email,
      c.address as customer_address,
      c.site_location as customer_default_site,
      w.work_number,
      w.title as work_title,
      w.order_date as work_order_date
    FROM invoices i
    JOIN customers c ON c.id = i.customer_id
    LEFT JOIN works w ON w.id = i.work_id
    WHERE i.id = ?`,
    [id]
  );
  if (!invoice) return null;

  const items = await conn.queryAll('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC', [id]);
  const payments = await conn.queryAll('SELECT * FROM customer_payments WHERE invoice_id = ? ORDER BY payment_date DESC, id DESC', [id]);
  const expenses = await conn.queryAll('SELECT * FROM expenses WHERE invoice_id = ? ORDER BY expense_date DESC, id DESC', [id]);
  const media = await conn.queryAll('SELECT * FROM gallery_media WHERE invoice_id = ? ORDER BY uploaded_at DESC, id DESC', [id]);
  const labourPayments = await conn.queryAll('SELECT * FROM labour_payments WHERE invoice_id = ? ORDER BY id DESC', [id]);

  return { ...invoice, items, payments, expenses, media, labourPayments };
}

app.get('/api/invoices', async (_req, res) => {
  try {
    const rows = await db.queryAll(`
      SELECT
        i.*,
        c.name as customer_name,
        c.designation as customer_designation,
        c.phone as customer_phone,
        c.company_or_site as customer_company,
        w.work_number,
        (SELECT COUNT(*) FROM invoice_items ii WHERE ii.invoice_id = i.id) as items_count
      FROM invoices i
      JOIN customers c ON c.id = i.customer_id
      LEFT JOIN works w ON w.id = i.work_id
      ORDER BY i.invoice_date DESC, i.id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/invoices/:id', async (req, res) => {
  try {
    const full = await getFullInvoice(req.params.id);
    if (!full) return res.status(404).json({ error: 'Invoice not found' });
    res.json(full);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/invoices', async (req, res) => {
  try {
    const b = req.body;
    const customerId = await assertValidCustomerId(b.customer_id);
    const workId = await resolveValidWorkId(b.work_id);
    const settings = await db.queryGet('SELECT invoice_prefix FROM company_settings WHERE id = 1');
    const invoiceNumber =
      b.invoice_number?.trim() ||
      (await nextSequentialCode('invoices', 'invoice_number', settings?.invoice_prefix || 'SS-INV-'));

    const items = Array.isArray(b.items) ? b.items : [];
    const subtotal = items.reduce((acc, it) => acc + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0);
    const discountAmount = Math.max(0, Number(b.discount_amount) || 0);
    const taxable = Math.max(0, subtotal - discountAmount);
    const taxPercent = Math.max(0, Number(b.tax_percent) || 0);
    const taxAmount = Number(((taxable * taxPercent) / 100).toFixed(2));
    const grandTotal = Number((taxable + taxAmount).toFixed(2));
    const paidAmount = Math.max(0, Number(b.paid_amount) || 0);
    const { balance, status } = computeInvoicePaymentStatus(grandTotal, paidAmount);

    const systemsSummary =
      b.systems_installed_summary?.trim() ||
      items.map((it) => `${it.quantity}x ${it.item_name}${it.model ? ` (${it.model})` : ''}`).join(', ');

    const newInvoiceId = await db.transaction(async (tx) => {
      const info = await tx.execute(
        `INSERT INTO invoices (
          invoice_number, customer_id, work_id, invoice_date, due_date, site_location,
          work_completed, completion_date, technician_name, systems_installed_summary,
          overall_warranty, overall_guarantee,
          subtotal, discount_amount, tax_percent, tax_amount, grand_total,
          paid_amount, balance_due, payment_status, payment_method, payment_reference, payment_notes,
          show_logo, show_qr, show_warranty, show_work_completed, work_completed_status, terms_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invoiceNumber,
          customerId,
          workId,
          b.invoice_date || new Date().toISOString().slice(0, 10),
          b.due_date ?? '',
          b.site_location ?? '',
          b.work_completed ?? '',
          b.completion_date ?? '',
          b.technician_name ?? '',
          systemsSummary,
          b.overall_warranty ?? '',
          b.overall_guarantee ?? '',
          Number(subtotal.toFixed(2)),
          discountAmount,
          taxPercent,
          taxAmount,
          grandTotal,
          paidAmount,
          balance,
          status,
          b.payment_method || 'Cash',
          b.payment_reference ?? '',
          b.payment_notes ?? '',
          b.show_logo === undefined ? 1 : (b.show_logo ? 1 : 0),
          b.show_qr === undefined ? 1 : (b.show_qr ? 1 : 0),
          b.show_warranty === undefined ? 1 : (b.show_warranty ? 1 : 0),
          b.show_work_completed === undefined ? 1 : (b.show_work_completed ? 1 : 0),
          b.work_completed_status || 'Completed',
          b.terms_notes ?? '',
        ]
      );

      const invId = info.lastInsertRowid;

      for (const it of items) {
        const qty = Number(it.quantity) || 0;
        const rate = Number(it.unit_price) || 0;
        const catId = await resolveValidCatalogId(it.catalog_item_id, tx);
        await tx.execute(
          `INSERT INTO invoice_items (
            invoice_id, catalog_item_id, item_name, model, category, quantity, unit,
            unit_price, line_total, warranty, guarantee, serial_no, warranty_expiry,
            cable_start, cable_end
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            invId,
            catId,
            it.item_name,
            it.model ?? '',
            it.category || 'CCTV Camera',
            qty,
            it.unit || 'pcs',
            rate,
            Number((qty * rate).toFixed(2)),
            it.warranty ?? '',
            it.guarantee ?? '',
            it.serial_no ?? '',
            it.warranty_expiry ?? '',
            nullableNum(it.cable_start),
            nullableNum(it.cable_end),
          ]
        );
      }

      if (paidAmount > 0) {
        await tx.execute(
          `INSERT INTO customer_payments (invoice_id, customer_id, amount, payment_date, payment_method, reference_no, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            invId,
            customerId,
            paidAmount,
            b.invoice_date || new Date().toISOString().slice(0, 10),
            b.payment_method || 'Cash',
            b.payment_reference ?? '',
            b.payment_notes || 'Payment recorded at invoice creation',
          ]
        );
      }

      if (workId) {
        if (b.mark_work_completed) {
          await tx.execute(
            `UPDATE works SET
              status = 'Completed',
              completion_date = COALESCE(NULLIF(CAST(? AS TEXT), ''), completion_date, ?),
              work_completed_notes = COALESCE(NULLIF(CAST(? AS TEXT), ''), work_completed_notes),
              systems_planned = COALESCE(NULLIF(CAST(? AS TEXT), ''), systems_planned)
            WHERE id = ?`,
            [
              b.completion_date ?? '',
              b.invoice_date || new Date().toISOString().slice(0, 10),
              b.work_completed ?? '',
              systemsSummary,
              workId,
            ]
          );
        }
        await tx.execute('UPDATE labour_payments SET invoice_id = ? WHERE work_id = ? AND invoice_id IS NULL', [invId, workId]);
      }

      return invId;
    });

    res.status(201).json(await getFullInvoice(newInvoiceId));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/invoices/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.queryGet('SELECT * FROM invoices WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Invoice not found' });

    const b = req.body;
    const customerId = await assertValidCustomerId(b.customer_id);
    const workId = await resolveValidWorkId(b.work_id);
    const items = Array.isArray(b.items) ? b.items : [];
    const subtotal = items.reduce((acc, it) => acc + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0);
    const discountAmount = Math.max(0, Number(b.discount_amount) || 0);
    const taxable = Math.max(0, subtotal - discountAmount);
    const taxPercent = Math.max(0, Number(b.tax_percent) || 0);
    const taxAmount = Number(((taxable * taxPercent) / 100).toFixed(2));
    const grandTotal = Number((taxable + taxAmount).toFixed(2));

    const paymentSumRow = await db.queryGet(
      'SELECT COALESCE(SUM(amount), 0) as paid, COUNT(*) as cnt FROM customer_payments WHERE invoice_id = ?',
      [id]
    );
    let paidAmount = Number(b.paid_amount ?? existing.paid_amount);
    if (Number(paymentSumRow?.cnt || 0) > 0 && b.paid_amount === undefined) {
      paidAmount = Number(paymentSumRow.paid);
    }
    const { balance, status } = computeInvoicePaymentStatus(grandTotal, paidAmount);

    const systemsSummary =
      b.systems_installed_summary?.trim() ||
      items.map((it) => `${it.quantity}x ${it.item_name}${it.model ? ` (${it.model})` : ''}`).join(', ');

    await db.transaction(async (tx) => {
      await tx.execute(
        `UPDATE invoices SET
          customer_id = ?, work_id = ?, invoice_date = ?, due_date = ?, site_location = ?,
          work_completed = ?, completion_date = ?, technician_name = ?, systems_installed_summary = ?,
          overall_warranty = ?, overall_guarantee = ?,
          subtotal = ?, discount_amount = ?, tax_percent = ?, tax_amount = ?, grand_total = ?,
          paid_amount = ?, balance_due = ?, payment_status = ?, payment_method = ?,
          payment_reference = ?, payment_notes = ?, show_logo = ?, show_qr = ?,
          show_warranty = ?, show_work_completed = ?, work_completed_status = ?, terms_notes = ?
        WHERE id = ?`,
        [
          customerId,
          workId,
          b.invoice_date,
          b.due_date ?? '',
          b.site_location ?? '',
          b.work_completed ?? '',
          b.completion_date ?? '',
          b.technician_name ?? '',
          systemsSummary,
          b.overall_warranty ?? '',
          b.overall_guarantee ?? '',
          Number(subtotal.toFixed(2)),
          discountAmount,
          taxPercent,
          taxAmount,
          grandTotal,
          paidAmount,
          balance,
          status,
          b.payment_method || 'Cash',
          b.payment_reference ?? '',
          b.payment_notes ?? '',
          b.show_logo ? 1 : 0,
          b.show_qr ? 1 : 0,
          b.show_warranty === undefined ? 1 : (b.show_warranty ? 1 : 0),
          b.show_work_completed === undefined ? 1 : (b.show_work_completed ? 1 : 0),
          b.work_completed_status || 'Completed',
          b.terms_notes ?? '',
          id,
        ]
      );

      await tx.execute('DELETE FROM invoice_items WHERE invoice_id = ?', [id]);
      for (const it of items) {
        const qty = Number(it.quantity) || 0;
        const rate = Number(it.unit_price) || 0;
        const catId = await resolveValidCatalogId(it.catalog_item_id, tx);
        await tx.execute(
          `INSERT INTO invoice_items (
            invoice_id, catalog_item_id, item_name, model, category, quantity, unit,
            unit_price, line_total, warranty, guarantee, serial_no, warranty_expiry,
            cable_start, cable_end
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            catId,
            it.item_name,
            it.model ?? '',
            it.category || 'CCTV Camera',
            qty,
            it.unit || 'pcs',
            rate,
            Number((qty * rate).toFixed(2)),
            it.warranty ?? '',
            it.guarantee ?? '',
            it.serial_no ?? '',
            it.warranty_expiry ?? '',
            nullableNum(it.cable_start),
            nullableNum(it.cable_end),
          ]
        );
      }

      if (workId && b.mark_work_completed) {
        await tx.execute(
          `UPDATE works SET
            status = 'Completed',
            completion_date = COALESCE(NULLIF(CAST(? AS TEXT), ''), completion_date, ?),
            work_completed_notes = COALESCE(NULLIF(CAST(? AS TEXT), ''), work_completed_notes)
          WHERE id = ?`,
          [b.completion_date ?? '', b.invoice_date, b.work_completed ?? '', workId]
        );
      }
    });

    res.json(await getFullInvoice(id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/invoices/:id', async (req, res) => {
  try {
    await db.execute('DELETE FROM invoices WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/invoices/:id/payments', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const inv = await db.queryGet('SELECT * FROM invoices WHERE id = ?', [id]);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });

    const amount = Number(req.body.amount);
    if (!amount || amount <= 0) return res.status(400).json({ error: 'Payment amount must be greater than 0' });

    const newPaid = Number(((Number(inv.paid_amount) || 0) + amount).toFixed(2));
    const { balance, status } = computeInvoicePaymentStatus(inv.grand_total, newPaid);

    await db.transaction(async (tx) => {
      await tx.execute(
        `INSERT INTO customer_payments (invoice_id, customer_id, amount, payment_date, payment_method, reference_no, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          inv.customer_id,
          amount,
          req.body.payment_date || new Date().toISOString().slice(0, 10),
          req.body.payment_method || 'Cash',
          req.body.reference_no ?? '',
          req.body.notes ?? '',
        ]
      );

      await tx.execute(
        `UPDATE invoices SET
          paid_amount = ?,
          balance_due = ?,
          payment_status = ?,
          payment_method = ?,
          payment_reference = COALESCE(NULLIF(CAST(? AS TEXT), ''), payment_reference)
        WHERE id = ?`,
        [
          newPaid,
          balance,
          status,
          req.body.payment_method || inv.payment_method,
          req.body.reference_no ?? '',
          id,
        ]
      );
    });

    res.json(await getFullInvoice(id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/invoices/:id/sync-material-expense', async (req, res) => {
  try {
    const inv = await db.queryGet('SELECT * FROM invoices WHERE id = ?', [req.params.id]);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });

    const items = await db.queryAll(
      `SELECT ii.*, ci.cost_price
       FROM invoice_items ii
       LEFT JOIN catalog_items ci ON ci.id = ii.catalog_item_id
       WHERE ii.invoice_id = ? AND ii.category != 'Labour'`,
      [inv.id]
    );

    const estimatedCost = items.reduce((sum, it) => {
      const unitCost = it.cost_price ? Number(it.cost_price) : Number(it.unit_price) * 0.72;
      return sum + unitCost * Number(it.quantity);
    }, 0);

    const amount = Number(req.body.amount) || Number(estimatedCost.toFixed(2));
    const info = await db.execute(
      `INSERT INTO expenses (work_id, invoice_id, category, title, amount, expense_date, paid_to, payment_method, notes)
       VALUES (?, ?, 'Used / Installed Items', ?, ?, ?, ?, ?, ?)`,
      [
        inv.work_id || null,
        inv.id,
        req.body.title || `Installed Items & Hardware for ${inv.invoice_number}`,
        amount,
        req.body.expense_date || inv.invoice_date,
        req.body.paid_to || 'Inventory / Distributor',
        req.body.payment_method || 'Bank Transfer',
        req.body.notes || 'Auto-calculated material cost from invoice items',
      ]
    );

    res.status(201).json(await db.queryGet('SELECT * FROM expenses WHERE id = ?', [info.lastInsertRowid]));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ---------- WARRANTIES & COMPLETED INSTALLATIONS ----------
app.get('/api/warranties', async (_req, res) => {
  try {
    const rows = await db.queryAll(`
      SELECT
        ii.*,
        i.invoice_number,
        i.invoice_date,
        i.completion_date,
        i.site_location,
        i.work_completed,
        i.overall_warranty,
        i.overall_guarantee,
        i.technician_name,
        c.id as customer_id,
        c.name as customer_name,
        c.phone as customer_phone,
        c.company_or_site as customer_company
      FROM invoice_items ii
      JOIN invoices i ON i.id = ii.invoice_id
      JOIN customers c ON c.id = i.customer_id
      ORDER BY i.invoice_date DESC, ii.id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- BALANCES & PAYMENT PENDINGS ----------
app.get('/api/balances', async (_req, res) => {
  try {
    const customerPendingInvoices = await db.queryAll(`
      SELECT
        i.*,
        c.name as customer_name,
        c.phone as customer_phone,
        c.company_or_site as customer_company,
        w.work_number
      FROM invoices i
      JOIN customers c ON c.id = i.customer_id
      LEFT JOIN works w ON w.id = i.work_id
      ORDER BY
        CASE WHEN i.balance_due > 0 THEN 0 ELSE 1 END,
        i.due_date ASC, i.invoice_date DESC
    `);

    const recentCustomerPayments = await db.queryAll(`
      SELECT cp.*, i.invoice_number, c.name as customer_name
      FROM customer_payments cp
      JOIN invoices i ON i.id = cp.invoice_id
      JOIN customers c ON c.id = cp.customer_id
      ORDER BY cp.payment_date DESC, cp.id DESC
      LIMIT 30
    `);

    const labourPayments = await db.queryAll(`
      SELECT
        lp.*,
        w.work_number,
        w.title as work_title,
        w.site_location,
        i.invoice_number
      FROM labour_payments lp
      LEFT JOIN works w ON w.id = lp.work_id
      LEFT JOIN invoices i ON i.id = lp.invoice_id
      ORDER BY
        CASE WHEN lp.pending_amount > 0 THEN 0 ELSE 1 END,
        lp.id DESC
    `);

    const labourTransactions = await db.queryAll(`
      SELECT lpt.*, lp.technician_name, lp.description
      FROM labour_payment_transactions lpt
      JOIN labour_payments lp ON lp.id = lpt.labour_payment_id
      ORDER BY lpt.payment_date DESC, lpt.id DESC
      LIMIT 30
    `);

    res.json({
      customerPendingInvoices,
      recentCustomerPayments,
      labourPayments,
      labourTransactions,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/labour-payments', async (req, res) => {
  try {
    const b = req.body;
    const total = Math.max(0, Number(b.total_amount) || 0);
    const paid = Math.max(0, Number(b.paid_amount) || 0);
    const { pending, status } = computeLabourStatus(total, paid);
    const workId = await resolveValidWorkId(b.work_id);

    const newId = await db.transaction(async (tx) => {
      const info = await tx.execute(
        `INSERT INTO labour_payments (
          work_id, invoice_id, technician_name, technician_phone, description,
          total_amount, paid_amount, pending_amount, status, due_date, last_paid_date, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          workId,
          b.invoice_id ? Number(b.invoice_id) : null,
          b.technician_name,
          b.technician_phone ?? '',
          b.description ?? '',
          total,
          paid,
          pending,
          status,
          b.due_date ?? '',
          paid > 0 ? (b.payment_date || new Date().toISOString().slice(0, 10)) : '',
          b.notes ?? '',
        ]
      );
      const lpId = info.lastInsertRowid;

      if (paid > 0) {
        let expenseId = null;
        if (b.log_to_expenses !== false) {
          const expInfo = await tx.execute(
            `INSERT INTO expenses (work_id, invoice_id, category, title, amount, expense_date, paid_to, payment_method, notes)
             VALUES (?, ?, 'Labour Charge', ?, ?, ?, ?, ?, ?)`,
            [
              workId,
              b.invoice_id ? Number(b.invoice_id) : null,
              `Labour Charge — ${b.technician_name}`,
              paid,
              b.payment_date || new Date().toISOString().slice(0, 10),
              b.technician_name,
              b.payment_method || 'Cash',
              b.description || 'Technician labour payout',
            ]
          );
          expenseId = expInfo.lastInsertRowid;
        }
        await tx.execute(
          `INSERT INTO labour_payment_transactions (labour_payment_id, amount, payment_date, payment_method, notes, expense_id)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            lpId,
            paid,
            b.payment_date || new Date().toISOString().slice(0, 10),
            b.payment_method || 'Cash',
            'Initial labour payout',
            expenseId,
          ]
        );
      }

      return lpId;
    });

    res.status(201).json(await db.queryGet('SELECT * FROM labour_payments WHERE id = ?', [newId]));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/labour-payments/:id/pay', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const lp = await db.queryGet('SELECT * FROM labour_payments WHERE id = ?', [id]);
    if (!lp) return res.status(404).json({ error: 'Labour payment record not found' });

    const amount = Number(req.body.amount);
    if (!amount || amount <= 0) return res.status(400).json({ error: 'Amount must be greater than 0' });

    const newPaid = Number(((Number(lp.paid_amount) || 0) + amount).toFixed(2));
    const { pending, status } = computeLabourStatus(lp.total_amount, newPaid);
    const payDate = req.body.payment_date || new Date().toISOString().slice(0, 10);

    await db.transaction(async (tx) => {
      let expenseId = null;
      if (req.body.log_to_expenses !== false) {
        const expInfo = await tx.execute(
          `INSERT INTO expenses (work_id, invoice_id, category, title, amount, expense_date, paid_to, payment_method, notes)
           VALUES (?, ?, 'Labour Charge', ?, ?, ?, ?, ?, ?)`,
          [
            lp.work_id || null,
            lp.invoice_id || null,
            `Labour Payout — ${lp.technician_name}`,
            amount,
            payDate,
            lp.technician_name,
            req.body.payment_method || 'Cash',
            req.body.notes || lp.description || 'Labour balance settlement',
          ]
        );
        expenseId = expInfo.lastInsertRowid;
      }

      await tx.execute(
        `INSERT INTO labour_payment_transactions (labour_payment_id, amount, payment_date, payment_method, notes, expense_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, amount, payDate, req.body.payment_method || 'Cash', req.body.notes ?? '', expenseId]
      );

      await tx.execute(
        `UPDATE labour_payments SET
          paid_amount = ?,
          pending_amount = ?,
          status = ?,
          last_paid_date = ?
        WHERE id = ?`,
        [newPaid, pending, status, payDate, id]
      );
    });

    res.json(await db.queryGet('SELECT * FROM labour_payments WHERE id = ?', [id]));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/labour-payments/:id', async (req, res) => {
  try {
    await db.execute('DELETE FROM labour_payments WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ---------- EXPENSES & MONTHLY PROFIT TRACKER ----------
app.get('/api/expenses', async (_req, res) => {
  try {
    const expenses = await db.queryAll(`
      SELECT
        e.*,
        w.work_number,
        w.title as work_title,
        i.invoice_number
      FROM expenses e
      LEFT JOIN works w ON w.id = e.work_id
      LEFT JOIN invoices i ON i.id = e.invoice_id
      ORDER BY e.expense_date DESC, e.id DESC
    `);

    const summaryByCategory = await db.queryAll(`
      SELECT category, COALESCE(SUM(amount), 0) as total, COUNT(*) as count
      FROM expenses
      GROUP BY category
      ORDER BY total DESC
    `);

    const jobProfitability = await db.queryAll(`
      SELECT
        w.id as work_id,
        w.work_number,
        w.title,
        c.name as customer_name,
        COALESCE((SELECT SUM(i.grand_total) FROM invoices i WHERE i.work_id = w.id), 0) as invoiced_total,
        COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.work_id = w.id), 0) as expense_total
      FROM works w
      JOIN customers c ON c.id = w.customer_id
      ORDER BY w.id DESC
    `);

    const invoicesForMonthly = await db.queryAll('SELECT invoice_date, grand_total, paid_amount FROM invoices');
    const monthlySummary = buildMonthlySummary(invoicesForMonthly, expenses);

    res.json({ expenses, summaryByCategory, jobProfitability, monthlySummary });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/expenses', async (req, res) => {
  try {
    const b = req.body;
    const workId = await resolveValidWorkId(b.work_id);
    const info = await db.execute(
      `INSERT INTO expenses (work_id, invoice_id, category, title, amount, expense_date, paid_to, payment_method, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        workId,
        b.invoice_id ? Number(b.invoice_id) : null,
        b.category || 'Other',
        b.title,
        Number(b.amount) || 0,
        b.expense_date || new Date().toISOString().slice(0, 10),
        b.paid_to ?? '',
        b.payment_method || 'Cash',
        b.notes ?? '',
      ]
    );
    res.status(201).json(await db.queryGet('SELECT * FROM expenses WHERE id = ?', [info.lastInsertRowid]));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/expenses/:id', async (req, res) => {
  try {
    const b = req.body;
    const workId = await resolveValidWorkId(b.work_id);
    await db.execute(
      `UPDATE expenses SET
        work_id = ?, invoice_id = ?, category = ?, title = ?, amount = ?,
        expense_date = ?, paid_to = ?, payment_method = ?, notes = ?
       WHERE id = ?`,
      [
        workId,
        b.invoice_id ? Number(b.invoice_id) : null,
        b.category || 'Other',
        b.title,
        Number(b.amount) || 0,
        b.expense_date,
        b.paid_to ?? '',
        b.payment_method || 'Cash',
        b.notes ?? '',
        req.params.id,
      ]
    );
    res.json(await db.queryGet('SELECT * FROM expenses WHERE id = ?', [req.params.id]));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/expenses/:id', async (req, res) => {
  try {
    await db.execute('DELETE FROM expenses WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ---------- GALLERY (IMAGES & VIDEOS) ----------
app.get('/api/gallery', async (_req, res) => {
  try {
    const rows = await db.queryAll(`
      SELECT
        g.*,
        c.name as customer_name,
        w.work_number,
        w.title as work_title,
        i.invoice_number
      FROM gallery_media g
      LEFT JOIN customers c ON c.id = g.customer_id
      LEFT JOIN works w ON w.id = g.work_id
      LEFT JOIN invoices i ON i.id = g.invoice_id
      ORDER BY g.uploaded_at DESC, g.id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/gallery', uploadGallery.array('files', 20), async (req, res) => {
  try {
    const files = req.files || [];
    if (files.length === 0) return res.status(400).json({ error: 'Please select at least one image or video file.' });

    const { customer_id, work_id, invoice_id, title, stage, notes } = req.body;
    const inserted = [];

    for (const file of files) {
      const isVideo = file.mimetype.startsWith('video/') || /\.(mp4|mov|webm|mkv|avi)$/i.test(file.originalname);
      const mediaType = isVideo ? 'video' : 'image';
      const filePath = await persistUploadedFile(file, 'gallery');
      const itemTitle = title?.trim()
        ? (files.length > 1 ? `${title.trim()} (${file.originalname})` : title.trim())
        : file.originalname;

      const info = await db.execute(
        `INSERT INTO gallery_media (customer_id, work_id, invoice_id, title, stage, media_type, file_path, file_name, file_size, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          customer_id ? Number(customer_id) : null,
          work_id ? Number(work_id) : null,
          invoice_id ? Number(invoice_id) : null,
          itemTitle,
          stage || 'Completed Setup',
          mediaType,
          filePath,
          file.originalname,
          file.size,
          notes ?? '',
        ]
      );
      inserted.push(await db.queryGet('SELECT * FROM gallery_media WHERE id = ?', [info.lastInsertRowid]));
    }

    res.status(201).json(inserted);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/gallery/:id', async (req, res) => {
  try {
    const row = await db.queryGet('SELECT file_path FROM gallery_media WHERE id = ?', [req.params.id]);
    if (row?.file_path) await safeDeleteStoredFile(row.file_path);
    await db.execute('DELETE FROM gallery_media WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ---------- QUOTATIONS / ESTIMATES ----------
async function getFullQuotation(id, conn = db) {
  const quotation = await conn.queryGet(
    `SELECT
      q.*,
      c.name as customer_name,
      c.designation as customer_designation,
      c.company_or_site as customer_company,
      c.phone as customer_phone,
      c.alt_phone as customer_alt_phone,
      c.email as customer_email,
      c.address as customer_address,
      c.site_location as customer_default_site,
      w.work_number as converted_work_number,
      i.invoice_number as converted_invoice_number
    FROM quotations q
    JOIN customers c ON c.id = q.customer_id
    LEFT JOIN works w ON w.id = q.converted_work_id
    LEFT JOIN invoices i ON i.id = q.converted_invoice_id
    WHERE q.id = ?`,
    [id]
  );
  if (!quotation) return null;
  const items = await conn.queryAll('SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY id ASC', [id]);
  return { ...quotation, items };
}

app.get('/api/quotations', async (_req, res) => {
  try {
    const rows = await db.queryAll(`
      SELECT
        q.*,
        c.name as customer_name,
        c.designation as customer_designation,
        c.phone as customer_phone,
        c.company_or_site as customer_company,
        w.work_number as converted_work_number,
        i.invoice_number as converted_invoice_number,
        (SELECT COUNT(*) FROM quotation_items qi WHERE qi.quotation_id = q.id) as items_count
      FROM quotations q
      JOIN customers c ON c.id = q.customer_id
      LEFT JOIN works w ON w.id = q.converted_work_id
      LEFT JOIN invoices i ON i.id = q.converted_invoice_id
      ORDER BY q.quotation_date DESC, q.id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/quotations/:id', async (req, res) => {
  try {
    const full = await getFullQuotation(req.params.id);
    if (!full) return res.status(404).json({ error: 'Quotation not found' });
    res.json(full);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/quotations', async (req, res) => {
  try {
    const b = req.body;
    const customerId = await assertValidCustomerId(b.customer_id);
    const settings = await db.queryGet('SELECT quotation_prefix FROM company_settings WHERE id = 1');
    const quotationNumber =
      b.quotation_number?.trim() ||
      (await nextSequentialCode('quotations', 'quotation_number', settings?.quotation_prefix || 'SS-QTN-'));

    const items = Array.isArray(b.items) ? b.items : [];
    const subtotal = items.reduce((acc, it) => acc + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0);
    const discountAmount = Math.max(0, Number(b.discount_amount) || 0);
    const taxable = Math.max(0, subtotal - discountAmount);
    const taxPercent = Math.max(0, Number(b.tax_percent) || 0);
    const taxAmount = Number(((taxable * taxPercent) / 100).toFixed(2));
    const grandTotal = Number((taxable + taxAmount).toFixed(2));

    const systemsSummary =
      b.systems_summary?.trim() ||
      items.map((it) => `${it.quantity}x ${it.item_name}${it.model ? ` (${it.model})` : ''}`).join(', ');

    const newId = await db.transaction(async (tx) => {
      const info = await tx.execute(
        `INSERT INTO quotations (
          quotation_number, customer_id, quotation_date, valid_until, site_location,
          status, scope_notes, systems_summary, overall_warranty, overall_guarantee,
          subtotal, discount_amount, tax_percent, tax_amount, grand_total,
          show_logo, show_qr, show_warranty, terms_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          quotationNumber,
          customerId,
          b.quotation_date || new Date().toISOString().slice(0, 10),
          b.valid_until ?? '',
          b.site_location ?? '',
          b.status || 'Draft',
          b.scope_notes ?? '',
          systemsSummary,
          b.overall_warranty ?? '',
          b.overall_guarantee ?? '',
          Number(subtotal.toFixed(2)),
          discountAmount,
          taxPercent,
          taxAmount,
          grandTotal,
          b.show_logo === undefined ? 1 : (b.show_logo ? 1 : 0),
          b.show_qr ? 1 : 0,
          b.show_warranty === undefined ? 1 : (b.show_warranty ? 1 : 0),
          b.terms_notes ?? '',
        ]
      );
      const qId = info.lastInsertRowid;

      for (const it of items) {
        const qty = Number(it.quantity) || 0;
        const rate = Number(it.unit_price) || 0;
        const catId = await resolveValidCatalogId(it.catalog_item_id, tx);
        await tx.execute(
          `INSERT INTO quotation_items (
            quotation_id, catalog_item_id, item_name, model, category, quantity, unit,
            unit_price, line_total, warranty, guarantee, cable_start, cable_end
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            qId,
            catId,
            it.item_name,
            it.model ?? '',
            it.category || 'CCTV Camera',
            qty,
            it.unit || 'pcs',
            rate,
            Number((qty * rate).toFixed(2)),
            it.warranty ?? '',
            it.guarantee ?? '',
            nullableNum(it.cable_start),
            nullableNum(it.cable_end),
          ]
        );
      }
      return qId;
    });

    res.status(201).json(await getFullQuotation(newId));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/quotations/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.queryGet('SELECT * FROM quotations WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Quotation not found' });

    const b = req.body;
    const customerId = await assertValidCustomerId(b.customer_id);
    const items = Array.isArray(b.items) ? b.items : [];
    const subtotal = items.reduce((acc, it) => acc + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0);
    const discountAmount = Math.max(0, Number(b.discount_amount) || 0);
    const taxable = Math.max(0, subtotal - discountAmount);
    const taxPercent = Math.max(0, Number(b.tax_percent) || 0);
    const taxAmount = Number(((taxable * taxPercent) / 100).toFixed(2));
    const grandTotal = Number((taxable + taxAmount).toFixed(2));

    const systemsSummary =
      b.systems_summary?.trim() ||
      items.map((it) => `${it.quantity}x ${it.item_name}${it.model ? ` (${it.model})` : ''}`).join(', ');

    await db.transaction(async (tx) => {
      await tx.execute(
        `UPDATE quotations SET
          customer_id = ?, quotation_date = ?, valid_until = ?, site_location = ?,
          status = ?, scope_notes = ?, systems_summary = ?, overall_warranty = ?, overall_guarantee = ?,
          subtotal = ?, discount_amount = ?, tax_percent = ?, tax_amount = ?, grand_total = ?,
          show_logo = ?, show_qr = ?, show_warranty = ?, terms_notes = ?
        WHERE id = ?`,
        [
          customerId,
          b.quotation_date,
          b.valid_until ?? '',
          b.site_location ?? '',
          b.status || existing.status,
          b.scope_notes ?? '',
          systemsSummary,
          b.overall_warranty ?? '',
          b.overall_guarantee ?? '',
          Number(subtotal.toFixed(2)),
          discountAmount,
          taxPercent,
          taxAmount,
          grandTotal,
          b.show_logo ? 1 : 0,
          b.show_qr ? 1 : 0,
          b.show_warranty === undefined ? 1 : (b.show_warranty ? 1 : 0),
          b.terms_notes ?? '',
          id,
        ]
      );

      await tx.execute('DELETE FROM quotation_items WHERE quotation_id = ?', [id]);
      for (const it of items) {
        const qty = Number(it.quantity) || 0;
        const rate = Number(it.unit_price) || 0;
        const catId = await resolveValidCatalogId(it.catalog_item_id, tx);
        await tx.execute(
          `INSERT INTO quotation_items (
            quotation_id, catalog_item_id, item_name, model, category, quantity, unit,
            unit_price, line_total, warranty, guarantee, cable_start, cable_end
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            catId,
            it.item_name,
            it.model ?? '',
            it.category || 'CCTV Camera',
            qty,
            it.unit || 'pcs',
            rate,
            Number((qty * rate).toFixed(2)),
            it.warranty ?? '',
            it.guarantee ?? '',
            nullableNum(it.cable_start),
            nullableNum(it.cable_end),
          ]
        );
      }
    });

    res.json(await getFullQuotation(id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/quotations/:id', async (req, res) => {
  try {
    await db.execute('DELETE FROM quotations WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/quotations/:id/convert-to-work', async (req, res) => {
  try {
    const q = await getFullQuotation(req.params.id);
    if (!q) return res.status(404).json({ error: 'Quotation not found' });

    const settings = await db.queryGet('SELECT work_prefix FROM company_settings WHERE id = 1');
    const workNumber = await nextSequentialCode('works', 'work_number', settings?.work_prefix || 'SS-WRK-');
    const today = new Date().toISOString().slice(0, 10);

    const info = await db.execute(
      `INSERT INTO works (
        work_number, customer_id, title, site_location, order_details, systems_planned,
        order_date, status, estimated_amount, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'New Order', ?, ?)`,
      [
        workNumber,
        q.customer_id,
        `Installation (${q.quotation_number})`,
        q.site_location || q.customer_default_site || q.customer_address || 'Customer Site',
        q.scope_notes || '',
        q.systems_summary || '',
        today,
        q.grand_total,
        `Created from Quotation ${q.quotation_number}`,
      ]
    );

    const workId = info.lastInsertRowid;
    await db.execute("UPDATE quotations SET converted_work_id = ?, status = 'Approved' WHERE id = ?", [workId, q.id]);

    res.status(201).json(await db.queryGet('SELECT * FROM works WHERE id = ?', [workId]));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/quotations/:id/convert-to-invoice', async (req, res) => {
  try {
    const q = await getFullQuotation(req.params.id);
    if (!q) return res.status(404).json({ error: 'Quotation not found' });

    const settings = await db.queryGet('SELECT invoice_prefix FROM company_settings WHERE id = 1');
    const invoiceNumber = await nextSequentialCode('invoices', 'invoice_number', settings?.invoice_prefix || 'SS-INV-');
    const today = new Date().toISOString().slice(0, 10);

    const newInvoiceId = await db.transaction(async (tx) => {
      const info = await tx.execute(
        `INSERT INTO invoices (
          invoice_number, customer_id, work_id, invoice_date, site_location,
          work_completed, systems_installed_summary, overall_warranty, overall_guarantee,
          subtotal, discount_amount, tax_percent, tax_amount, grand_total,
          paid_amount, balance_due, payment_status, payment_method,
          show_logo, show_qr, show_warranty, show_work_completed, work_completed_status, terms_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'Pending', 'Cash', ?, 1, ?, 1, 'Completed', ?)`,
        [
          invoiceNumber,
          q.customer_id,
          q.converted_work_id || null,
          today,
          q.site_location || '',
          q.scope_notes || '',
          q.systems_summary || '',
          q.overall_warranty || '',
          q.overall_guarantee || '',
          q.subtotal,
          q.discount_amount,
          q.tax_percent,
          q.tax_amount,
          q.grand_total,
          q.grand_total,
          q.show_logo ? 1 : 0,
          q.show_warranty ? 1 : 0,
          q.terms_notes || '',
        ]
      );
      const invId = info.lastInsertRowid;

      for (const it of q.items || []) {
        const catId = await resolveValidCatalogId(it.catalog_item_id, tx);
        await tx.execute(
          `INSERT INTO invoice_items (
            invoice_id, catalog_item_id, item_name, model, category, quantity, unit,
            unit_price, line_total, warranty, guarantee, serial_no, warranty_expiry,
            cable_start, cable_end
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', ?, ?)`,
          [
            invId,
            catId,
            it.item_name,
            it.model || '',
            it.category,
            it.quantity,
            it.unit,
            it.unit_price,
            it.line_total,
            it.warranty || '',
            it.guarantee || '',
            nullableNum(it.cable_start),
            nullableNum(it.cable_end),
          ]
        );
      }

      await tx.execute("UPDATE quotations SET converted_invoice_id = ?, status = 'Converted' WHERE id = ?", [invId, q.id]);
      return invId;
    });

    res.status(201).json(await getFullInvoice(newInvoiceId));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Serve built frontend in local production if dist/ exists
if (!process.env.VERCEL) {
  const distDir = path.join(ROOT_DIR, 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, () => {
    console.log(`Shadow Solutions API server listening on http://localhost:${PORT} (${IS_POSTGRES ? 'Cloud Postgres' : 'Local SQLite'})`);
  });
}

export default app;
