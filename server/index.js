import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, initDatabase, UPLOADS_DIR } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

initDatabase();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

// Multer setups
const brandingStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(UPLOADS_DIR, 'branding')),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    const kind = req.path.includes('logo') ? 'logo' : 'qr';
    cb(null, `${kind}-${Date.now()}${ext}`);
  },
});

const galleryStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(UPLOADS_DIR, 'gallery')),
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const uploadBranding = multer({
  storage: brandingStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

const uploadGallery = multer({
  storage: galleryStorage,
  limits: { fileSize: 150 * 1024 * 1024 },
});

function safeUnlink(relativeUrl) {
  if (!relativeUrl || !relativeUrl.startsWith('/uploads/')) return;
  const fullPath = path.join(UPLOADS_DIR, relativeUrl.replace(/^\/uploads\//, ''));
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // ignore cleanup error
    }
  }
}

function nextSequentialCode(table, col, prefix, startNum = 1001) {
  const rows = db.prepare(`SELECT ${col} as code FROM ${table}`).all();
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

// ---------- DASHBOARD ----------
app.get('/api/dashboard', (_req, res) => {
  try {
    const invoiceStats = db.prepare(`
      SELECT
        COUNT(*) as total_invoices,
        COALESCE(SUM(grand_total), 0) as total_revenue,
        COALESCE(SUM(paid_amount), 0) as total_collected,
        COALESCE(SUM(balance_due), 0) as customer_pending
      FROM invoices
    `).get();

    const workStats = db.prepare(`
      SELECT
        COUNT(*) as total_works,
        SUM(CASE WHEN status IN ('New Order', 'Site Survey', 'In Progress') THEN 1 ELSE 0 END) as active_works,
        SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) as completed_works
      FROM works
    `).get();

    const labourStats = db.prepare(`
      SELECT
        COALESCE(SUM(total_amount), 0) as total_labour,
        COALESCE(SUM(paid_amount), 0) as paid_labour,
        COALESCE(SUM(pending_amount), 0) as labour_pending
      FROM labour_payments
    `).get();

    const expenseStats = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total_expenses FROM expenses
    `).get();

    const expensesByCategory = db.prepare(`
      SELECT category, COALESCE(SUM(amount), 0) as total, COUNT(*) as count
      FROM expenses
      GROUP BY category
      ORDER BY total DESC
    `).all();

    const recentInvoices = db.prepare(`
      SELECT i.*, c.name as customer_name, c.phone as customer_phone, c.company_or_site
      FROM invoices i
      JOIN customers c ON c.id = i.customer_id
      ORDER BY i.invoice_date DESC, i.id DESC
      LIMIT 6
    `).all();

    const activeWorks = db.prepare(`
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
    `).all();

    const customerCount = db.prepare('SELECT COUNT(*) as cnt FROM customers').get().cnt;
    const galleryCount = db.prepare('SELECT COUNT(*) as cnt FROM gallery_media').get().cnt;

    res.json({
      invoiceStats,
      workStats,
      labourStats,
      expenseStats,
      netProfit: Number((invoiceStats.total_revenue - expenseStats.total_expenses).toFixed(2)),
      customerCount,
      galleryCount,
      expensesByCategory,
      recentInvoices,
      activeWorks,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- COMPANY SETTINGS & BRANDING ----------
app.get('/api/settings', (_req, res) => {
  const row = db.prepare('SELECT * FROM company_settings WHERE id = 1').get();
  res.json(row);
});

app.put('/api/settings', (req, res) => {
  try {
    const s = req.body;
    db.prepare(`
      UPDATE company_settings SET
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
      WHERE id = 1
    `).run(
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
      s.default_warranty_note ?? ''
    );
    res.json(db.prepare('SELECT * FROM company_settings WHERE id = 1').get());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/settings/logo', uploadBranding.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No logo file uploaded' });
  const prev = db.prepare('SELECT logo_path FROM company_settings WHERE id = 1').get();
  if (prev?.logo_path) safeUnlink(prev.logo_path);
  const newPath = `/uploads/branding/${req.file.filename}`;
  db.prepare('UPDATE company_settings SET logo_path = ? WHERE id = 1').run(newPath);
  res.json(db.prepare('SELECT * FROM company_settings WHERE id = 1').get());
});

app.delete('/api/settings/logo', (_req, res) => {
  const prev = db.prepare('SELECT logo_path FROM company_settings WHERE id = 1').get();
  if (prev?.logo_path) safeUnlink(prev.logo_path);
  db.prepare("UPDATE company_settings SET logo_path = '' WHERE id = 1").run();
  res.json(db.prepare('SELECT * FROM company_settings WHERE id = 1').get());
});

app.post('/api/settings/qr', uploadBranding.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No QR code image uploaded' });
  const prev = db.prepare('SELECT qr_code_path FROM company_settings WHERE id = 1').get();
  if (prev?.qr_code_path) safeUnlink(prev.qr_code_path);
  const newPath = `/uploads/branding/${req.file.filename}`;
  db.prepare('UPDATE company_settings SET qr_code_path = ? WHERE id = 1').run(newPath);
  res.json(db.prepare('SELECT * FROM company_settings WHERE id = 1').get());
});

app.delete('/api/settings/qr', (_req, res) => {
  const prev = db.prepare('SELECT qr_code_path FROM company_settings WHERE id = 1').get();
  if (prev?.qr_code_path) safeUnlink(prev.qr_code_path);
  db.prepare("UPDATE company_settings SET qr_code_path = '' WHERE id = 1").run();
  res.json(db.prepare('SELECT * FROM company_settings WHERE id = 1').get());
});

// ---------- CATALOG ITEMS ----------
app.get('/api/catalog', (_req, res) => {
  const rows = db.prepare('SELECT * FROM catalog_items ORDER BY category ASC, name ASC').all();
  res.json(rows);
});

app.post('/api/catalog', (req, res) => {
  try {
    const b = req.body;
    const info = db.prepare(`
      INSERT INTO catalog_items (name, model, category, unit, unit_price, cost_price, default_warranty, default_guarantee, description, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      b.name,
      b.model ?? '',
      b.category || 'CCTV Camera',
      b.unit || 'pcs',
      Number(b.unit_price) || 0,
      Number(b.cost_price) || 0,
      b.default_warranty ?? '',
      b.default_guarantee ?? '',
      b.description ?? '',
      b.is_active === undefined ? 1 : (b.is_active ? 1 : 0)
    );
    res.status(201).json(db.prepare('SELECT * FROM catalog_items WHERE id = ?').get(info.lastInsertRowid));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/catalog/:id', (req, res) => {
  try {
    const b = req.body;
    db.prepare(`
      UPDATE catalog_items SET
        name = ?, model = ?, category = ?, unit = ?, unit_price = ?, cost_price = ?,
        default_warranty = ?, default_guarantee = ?, description = ?, is_active = ?
      WHERE id = ?
    `).run(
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
      req.params.id
    );
    res.json(db.prepare('SELECT * FROM catalog_items WHERE id = ?').get(req.params.id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/catalog/:id', (req, res) => {
  db.prepare('DELETE FROM catalog_items WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- CUSTOMERS ----------
app.get('/api/customers', (_req, res) => {
  const rows = db.prepare(`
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
  `).all();
  res.json(rows);
});

app.get('/api/customers/:id', (req, res) => {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });
  const works = db.prepare('SELECT * FROM works WHERE customer_id = ? ORDER BY order_date DESC, id DESC').all(req.params.id);
  const invoices = db.prepare('SELECT * FROM invoices WHERE customer_id = ? ORDER BY invoice_date DESC, id DESC').all(req.params.id);
  const payments = db.prepare(`
    SELECT cp.*, i.invoice_number
    FROM customer_payments cp
    JOIN invoices i ON i.id = cp.invoice_id
    WHERE cp.customer_id = ?
    ORDER BY cp.payment_date DESC, cp.id DESC
  `).all(req.params.id);
  const media = db.prepare('SELECT * FROM gallery_media WHERE customer_id = ? ORDER BY uploaded_at DESC, id DESC').all(req.params.id);
  res.json({ customer, works, invoices, payments, media });
});

app.post('/api/customers', (req, res) => {
  try {
    const b = req.body;
    const info = db.prepare(`
      INSERT INTO customers (name, designation, company_or_site, phone, alt_phone, email, address, site_location, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      b.name,
      b.designation ?? '',
      b.company_or_site ?? '',
      b.phone,
      b.alt_phone ?? '',
      b.email ?? '',
      b.address ?? '',
      b.site_location ?? '',
      b.notes ?? ''
    );
    res.status(201).json(db.prepare('SELECT * FROM customers WHERE id = ?').get(info.lastInsertRowid));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/customers/:id', (req, res) => {
  try {
    const b = req.body;
    db.prepare(`
      UPDATE customers SET
        name = ?, designation = ?, company_or_site = ?, phone = ?, alt_phone = ?, email = ?,
        address = ?, site_location = ?, notes = ?
      WHERE id = ?
    `).run(
      b.name,
      b.designation ?? '',
      b.company_or_site ?? '',
      b.phone,
      b.alt_phone ?? '',
      b.email ?? '',
      b.address ?? '',
      b.site_location ?? '',
      b.notes ?? '',
      req.params.id
    );
    res.json(db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/customers/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM customers WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: 'Cannot delete customer with existing works or invoices.' });
  }
});

// ---------- WORKS / NEW ORDERS ----------
app.get('/api/works', (_req, res) => {
  const rows = db.prepare(`
    SELECT
      w.*,
      c.name as customer_name,
      c.designation as customer_designation,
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
  `).all();
  res.json(rows);
});

app.post('/api/works', (req, res) => {
  try {
    const b = req.body;
    const settings = db.prepare('SELECT work_prefix FROM company_settings WHERE id = 1').get();
    const workNumber = b.work_number?.trim() || nextSequentialCode('works', 'work_number', settings?.work_prefix || 'SS-WRK-');

    const info = db.prepare(`
      INSERT INTO works (
        work_number, customer_id, title, site_location, order_details, systems_planned,
        order_date, scheduled_date, completion_date, status, technician_name, technician_phone,
        labour_charge, estimated_amount, work_completed_notes, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      workNumber,
      Number(b.customer_id),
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
      b.notes ?? ''
    );

    const workId = info.lastInsertRowid;

    // Automatically connect labour charge to Labour Pendings module if specified
    if ((Number(b.labour_charge) || 0) > 0 && b.technician_name?.trim()) {
      const totalLab = Number(b.labour_charge);
      db.prepare(`
        INSERT INTO labour_payments (
          work_id, technician_name, technician_phone, description,
          total_amount, paid_amount, pending_amount, status, due_date, notes
        ) VALUES (?, ?, ?, ?, ?, 0, ?, 'Pending', ?, ?)
      `).run(
        workId,
        b.technician_name.trim(),
        b.technician_phone ?? '',
        `${workNumber} — ${b.title}`,
        totalLab,
        totalLab,
        b.scheduled_date || b.order_date || '',
        'Auto-linked from Work Order'
      );
    }

    res.status(201).json(db.prepare('SELECT * FROM works WHERE id = ?').get(workId));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/works/:id', (req, res) => {
  try {
    const b = req.body;
    db.prepare(`
      UPDATE works SET
        customer_id = ?, title = ?, site_location = ?, order_details = ?, systems_planned = ?,
        order_date = ?, scheduled_date = ?, completion_date = ?, status = ?,
        technician_name = ?, technician_phone = ?, labour_charge = ?, estimated_amount = ?,
        work_completed_notes = ?, notes = ?
      WHERE id = ?
    `).run(
      Number(b.customer_id),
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
      req.params.id
    );

    // Sync labour record if none exists yet and technician + labour charge are provided
    const existingLab = db.prepare('SELECT id, paid_amount FROM labour_payments WHERE work_id = ?').get(req.params.id);
    if (!existingLab && (Number(b.labour_charge) || 0) > 0 && b.technician_name?.trim()) {
      const totalLab = Number(b.labour_charge);
      const wRow = db.prepare('SELECT work_number FROM works WHERE id = ?').get(req.params.id);
      db.prepare(`
        INSERT INTO labour_payments (
          work_id, technician_name, technician_phone, description,
          total_amount, paid_amount, pending_amount, status, due_date, notes
        ) VALUES (?, ?, ?, ?, ?, 0, ?, 'Pending', ?, ?)
      `).run(
        req.params.id,
        b.technician_name.trim(),
        b.technician_phone ?? '',
        `${wRow?.work_number || ''} — ${b.title}`,
        totalLab,
        totalLab,
        b.scheduled_date || b.order_date || '',
        'Auto-linked from Work Order'
      );
    }

    res.json(db.prepare('SELECT * FROM works WHERE id = ?').get(req.params.id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/works/:id', (req, res) => {
  db.prepare('DELETE FROM works WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- INVOICES ----------
function getFullInvoice(id) {
  const invoice = db.prepare(`
    SELECT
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
    WHERE i.id = ?
  `).get(id);
  if (!invoice) return null;

  const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC').all(id);
  const payments = db.prepare('SELECT * FROM customer_payments WHERE invoice_id = ? ORDER BY payment_date DESC, id DESC').all(id);
  const expenses = db.prepare('SELECT * FROM expenses WHERE invoice_id = ? ORDER BY expense_date DESC, id DESC').all(id);
  const media = db.prepare('SELECT * FROM gallery_media WHERE invoice_id = ? ORDER BY uploaded_at DESC, id DESC').all(id);
  const labourPayments = db.prepare('SELECT * FROM labour_payments WHERE invoice_id = ? ORDER BY id DESC').all(id);

  return { ...invoice, items, payments, expenses, media, labourPayments };
}

app.get('/api/invoices', (_req, res) => {
  const rows = db.prepare(`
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
  `).all();
  res.json(rows);
});

app.get('/api/invoices/:id', (req, res) => {
  const full = getFullInvoice(req.params.id);
  if (!full) return res.status(404).json({ error: 'Invoice not found' });
  res.json(full);
});

function resolveValidCatalogId(rawId) {
  if (!rawId) return null;
  const num = Number(rawId);
  if (!Number.isFinite(num) || num <= 0) return null;
  const exists = db.prepare('SELECT id FROM catalog_items WHERE id = ?').get(num);
  return exists ? num : null;
}

function resolveValidWorkId(rawId) {
  if (!rawId) return null;
  const num = Number(rawId);
  if (!Number.isFinite(num) || num <= 0) return null;
  const exists = db.prepare('SELECT id FROM works WHERE id = ?').get(num);
  return exists ? num : null;
}

function assertValidCustomerId(rawId) {
  const num = Number(rawId);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error('Please select or add a valid customer before saving.');
  }
  const exists = db.prepare('SELECT id FROM customers WHERE id = ?').get(num);
  if (!exists) {
    throw new Error('Selected customer no longer exists (data may have been cleared). Please refresh or add a customer.');
  }
  return num;
}

function nullableNum(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

app.post('/api/invoices', (req, res) => {
  try {
    const b = req.body;
    const customerId = assertValidCustomerId(b.customer_id);
    const workId = resolveValidWorkId(b.work_id);
    const settings = db.prepare('SELECT invoice_prefix FROM company_settings WHERE id = 1').get();
    const invoiceNumber = b.invoice_number?.trim() || nextSequentialCode('invoices', 'invoice_number', settings?.invoice_prefix || 'SS-INV-');

    const items = Array.isArray(b.items) ? b.items : [];
    const subtotal = items.reduce((acc, it) => acc + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0);
    const discountAmount = Math.max(0, Number(b.discount_amount) || 0);
    const taxable = Math.max(0, subtotal - discountAmount);
    const taxPercent = Math.max(0, Number(b.tax_percent) || 0);
    const taxAmount = Number(((taxable * taxPercent) / 100).toFixed(2));
    const grandTotal = Number((taxable + taxAmount).toFixed(2));
    const paidAmount = Math.max(0, Number(b.paid_amount) || 0);
    const { balance, status } = computeInvoicePaymentStatus(grandTotal, paidAmount);

    const systemsSummary = b.systems_installed_summary?.trim() ||
      items.map((it) => `${it.quantity}x ${it.item_name}${it.model ? ` (${it.model})` : ''}`).join(', ');

    let newInvoiceId;
    db.exec('BEGIN');
    try {
      const info = db.prepare(`
        INSERT INTO invoices (
          invoice_number, customer_id, work_id, invoice_date, due_date, site_location,
          work_completed, completion_date, technician_name, systems_installed_summary,
          overall_warranty, overall_guarantee,
          subtotal, discount_amount, tax_percent, tax_amount, grand_total,
          paid_amount, balance_due, payment_status, payment_method, payment_reference, payment_notes,
          show_logo, show_qr, show_warranty, show_work_completed, work_completed_status, terms_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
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
        b.terms_notes ?? ''
      );

      newInvoiceId = info.lastInsertRowid;

      const insertItem = db.prepare(`
        INSERT INTO invoice_items (
          invoice_id, catalog_item_id, item_name, model, category, quantity, unit,
          unit_price, line_total, warranty, guarantee, serial_no, warranty_expiry,
          cable_start, cable_end
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const it of items) {
        const qty = Number(it.quantity) || 0;
        const rate = Number(it.unit_price) || 0;
        insertItem.run(
          newInvoiceId,
          resolveValidCatalogId(it.catalog_item_id),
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
          nullableNum(it.cable_end)
        );
      }

      if (paidAmount > 0) {
        db.prepare(`
          INSERT INTO customer_payments (invoice_id, customer_id, amount, payment_date, payment_method, reference_no, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          newInvoiceId,
          customerId,
          paidAmount,
          b.invoice_date || new Date().toISOString().slice(0, 10),
          b.payment_method || 'Cash',
          b.payment_reference ?? '',
          b.payment_notes || 'Payment recorded at invoice creation'
        );
      }

      // Sync connected work order if requested or linked
      if (workId) {
        if (b.mark_work_completed) {
          db.prepare(`
            UPDATE works SET
              status = 'Completed',
              completion_date = COALESCE(NULLIF(?, ''), completion_date, ?),
              work_completed_notes = COALESCE(NULLIF(?, ''), work_completed_notes),
              systems_planned = COALESCE(NULLIF(?, ''), systems_planned)
            WHERE id = ?
          `).run(
            b.completion_date ?? '',
            b.invoice_date || new Date().toISOString().slice(0, 10),
            b.work_completed ?? '',
            systemsSummary,
            workId
          );
        }
        // Also link any existing labour_payments on that work to this invoice
        db.prepare('UPDATE labour_payments SET invoice_id = ? WHERE work_id = ? AND invoice_id IS NULL').run(
          newInvoiceId,
          workId
        );
      }

      db.exec('COMMIT');
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }

    res.status(201).json(getFullInvoice(newInvoiceId));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/invoices/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Invoice not found' });

    const b = req.body;
    const customerId = assertValidCustomerId(b.customer_id);
    const workId = resolveValidWorkId(b.work_id);
    const items = Array.isArray(b.items) ? b.items : [];
    const subtotal = items.reduce((acc, it) => acc + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0);
    const discountAmount = Math.max(0, Number(b.discount_amount) || 0);
    const taxable = Math.max(0, subtotal - discountAmount);
    const taxPercent = Math.max(0, Number(b.tax_percent) || 0);
    const taxAmount = Number(((taxable * taxPercent) / 100).toFixed(2));
    const grandTotal = Number((taxable + taxAmount).toFixed(2));

    // Keep actual sum of recorded payments if payments exist, or allow explicit paid_amount update if no separate payments
    const paymentSumRow = db.prepare('SELECT COALESCE(SUM(amount), 0) as paid, COUNT(*) as cnt FROM customer_payments WHERE invoice_id = ?').get(id);
    let paidAmount = Number(b.paid_amount ?? existing.paid_amount);
    if (paymentSumRow.cnt > 0 && b.paid_amount === undefined) {
      paidAmount = paymentSumRow.paid;
    }
    const { balance, status } = computeInvoicePaymentStatus(grandTotal, paidAmount);

    const systemsSummary = b.systems_installed_summary?.trim() ||
      items.map((it) => `${it.quantity}x ${it.item_name}${it.model ? ` (${it.model})` : ''}`).join(', ');

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE invoices SET
          customer_id = ?, work_id = ?, invoice_date = ?, due_date = ?, site_location = ?,
          work_completed = ?, completion_date = ?, technician_name = ?, systems_installed_summary = ?,
          overall_warranty = ?, overall_guarantee = ?,
          subtotal = ?, discount_amount = ?, tax_percent = ?, tax_amount = ?, grand_total = ?,
          paid_amount = ?, balance_due = ?, payment_status = ?, payment_method = ?,
          payment_reference = ?, payment_notes = ?, show_logo = ?, show_qr = ?,
          show_warranty = ?, show_work_completed = ?, work_completed_status = ?, terms_notes = ?
        WHERE id = ?
      `).run(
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
        id
      );

      db.prepare('DELETE FROM invoice_items WHERE invoice_id = ?').run(id);
      const insertItem = db.prepare(`
        INSERT INTO invoice_items (
          invoice_id, catalog_item_id, item_name, model, category, quantity, unit,
          unit_price, line_total, warranty, guarantee, serial_no, warranty_expiry,
          cable_start, cable_end
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const it of items) {
        const qty = Number(it.quantity) || 0;
        const rate = Number(it.unit_price) || 0;
        insertItem.run(
          id,
          resolveValidCatalogId(it.catalog_item_id),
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
          nullableNum(it.cable_end)
        );
      }

      if (workId && b.mark_work_completed) {
        db.prepare(`
          UPDATE works SET
            status = 'Completed',
            completion_date = COALESCE(NULLIF(?, ''), completion_date, ?),
            work_completed_notes = COALESCE(NULLIF(?, ''), work_completed_notes)
          WHERE id = ?
        `).run(b.completion_date ?? '', b.invoice_date, b.work_completed ?? '', workId);
      }

      db.exec('COMMIT');
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }

    res.json(getFullInvoice(id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/invoices/:id', (req, res) => {
  db.prepare('DELETE FROM invoices WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.post('/api/invoices/:id/payments', (req, res) => {
  try {
    const id = Number(req.params.id);
    const inv = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });

    const amount = Number(req.body.amount);
    if (!amount || amount <= 0) return res.status(400).json({ error: 'Payment amount must be greater than 0' });

    const newPaid = Number((inv.paid_amount + amount).toFixed(2));
    const { balance, status } = computeInvoicePaymentStatus(inv.grand_total, newPaid);

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO customer_payments (invoice_id, customer_id, amount, payment_date, payment_method, reference_no, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        inv.customer_id,
        amount,
        req.body.payment_date || new Date().toISOString().slice(0, 10),
        req.body.payment_method || 'Cash',
        req.body.reference_no ?? '',
        req.body.notes ?? ''
      );

      db.prepare(`
        UPDATE invoices SET
          paid_amount = ?,
          balance_due = ?,
          payment_status = ?,
          payment_method = ?,
          payment_reference = COALESCE(NULLIF(?, ''), payment_reference)
        WHERE id = ?
      `).run(
        newPaid,
        balance,
        status,
        req.body.payment_method || inv.payment_method,
        req.body.reference_no ?? '',
        id
      );

      db.exec('COMMIT');
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }

    res.json(getFullInvoice(id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Log material cost of an invoice into Expenses (Used / Installed Items)
app.post('/api/invoices/:id/sync-material-expense', (req, res) => {
  try {
    const inv = db.prepare('SELECT * FROM invoices WHERE id = ?').get(req.params.id);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });

    const items = db.prepare(`
      SELECT ii.*, ci.cost_price
      FROM invoice_items ii
      LEFT JOIN catalog_items ci ON ci.id = ii.catalog_item_id
      WHERE ii.invoice_id = ? AND ii.category != 'Labour'
    `).all(inv.id);

    const estimatedCost = items.reduce((sum, it) => {
      const unitCost = it.cost_price ? Number(it.cost_price) : Number(it.unit_price) * 0.72;
      return sum + unitCost * Number(it.quantity);
    }, 0);

    const amount = Number(req.body.amount) || Number(estimatedCost.toFixed(2));
    const info = db.prepare(`
      INSERT INTO expenses (work_id, invoice_id, category, title, amount, expense_date, paid_to, payment_method, notes)
      VALUES (?, ?, 'Used / Installed Items', ?, ?, ?, ?, ?, ?)
    `).run(
      inv.work_id || null,
      inv.id,
      req.body.title || `Installed Items & Hardware for ${inv.invoice_number}`,
      amount,
      req.body.expense_date || inv.invoice_date,
      req.body.paid_to || 'Inventory / Distributor',
      req.body.payment_method || 'Bank Transfer',
      req.body.notes || 'Auto-calculated material cost from invoice items'
    );

    res.status(201).json(db.prepare('SELECT * FROM expenses WHERE id = ?').get(info.lastInsertRowid));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ---------- WARRANTIES & COMPLETED INSTALLATIONS ----------
app.get('/api/warranties', (_req, res) => {
  const rows = db.prepare(`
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
  `).all();
  res.json(rows);
});

// ---------- BALANCES & PAYMENT PENDINGS (CUSTOMER + LABOUR) ----------
app.get('/api/balances', (_req, res) => {
  const customerPendingInvoices = db.prepare(`
    SELECT
      i.*,
      c.name as customer_name,
      c.designation as customer_designation,
      c.phone as customer_phone,
      c.company_or_site as customer_company,
      w.work_number
    FROM invoices i
    JOIN customers c ON c.id = i.customer_id
    LEFT JOIN works w ON w.id = i.work_id
    ORDER BY
      CASE WHEN i.balance_due > 0 THEN 0 ELSE 1 END,
      i.due_date ASC, i.invoice_date DESC
  `).all();

  const recentCustomerPayments = db.prepare(`
    SELECT cp.*, i.invoice_number, c.name as customer_name
    FROM customer_payments cp
    JOIN invoices i ON i.id = cp.invoice_id
    JOIN customers c ON c.id = cp.customer_id
    ORDER BY cp.payment_date DESC, cp.id DESC
    LIMIT 30
  `).all();

  const labourPayments = db.prepare(`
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
  `).all();

  const labourTransactions = db.prepare(`
    SELECT lpt.*, lp.technician_name, lp.description
    FROM labour_payment_transactions lpt
    JOIN labour_payments lp ON lp.id = lpt.labour_payment_id
    ORDER BY lpt.payment_date DESC, lpt.id DESC
    LIMIT 30
  `).all();

  res.json({
    customerPendingInvoices,
    recentCustomerPayments,
    labourPayments,
    labourTransactions,
  });
});

app.post('/api/labour-payments', (req, res) => {
  try {
    const b = req.body;
    const total = Math.max(0, Number(b.total_amount) || 0);
    const paid = Math.max(0, Number(b.paid_amount) || 0);
    const { pending, status } = computeLabourStatus(total, paid);

    let newId;
    db.exec('BEGIN');
    try {
      const info = db.prepare(`
        INSERT INTO labour_payments (
          work_id, invoice_id, technician_name, technician_phone, description,
          total_amount, paid_amount, pending_amount, status, due_date, last_paid_date, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        b.work_id ? Number(b.work_id) : null,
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
        b.notes ?? ''
      );
      newId = info.lastInsertRowid;

      if (paid > 0) {
        let expenseId = null;
        if (b.log_to_expenses !== false) {
          expenseId = db.prepare(`
            INSERT INTO expenses (work_id, invoice_id, category, title, amount, expense_date, paid_to, payment_method, notes)
            VALUES (?, ?, 'Labour Charge', ?, ?, ?, ?, ?, ?)
          `).run(
            b.work_id ? Number(b.work_id) : null,
            b.invoice_id ? Number(b.invoice_id) : null,
            `Labour Charge — ${b.technician_name}`,
            paid,
            b.payment_date || new Date().toISOString().slice(0, 10),
            b.technician_name,
            b.payment_method || 'Cash',
            b.description || 'Technician labour payout'
          ).lastInsertRowid;
        }
        db.prepare(`
          INSERT INTO labour_payment_transactions (labour_payment_id, amount, payment_date, payment_method, notes, expense_id)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(
          newId,
          paid,
          b.payment_date || new Date().toISOString().slice(0, 10),
          b.payment_method || 'Cash',
          'Initial labour payout',
          expenseId
        );
      }

      db.exec('COMMIT');
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }

    res.status(201).json(db.prepare('SELECT * FROM labour_payments WHERE id = ?').get(newId));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/labour-payments/:id/pay', (req, res) => {
  try {
    const id = Number(req.params.id);
    const lp = db.prepare('SELECT * FROM labour_payments WHERE id = ?').get(id);
    if (!lp) return res.status(404).json({ error: 'Labour payment record not found' });

    const amount = Number(req.body.amount);
    if (!amount || amount <= 0) return res.status(400).json({ error: 'Amount must be greater than 0' });

    const newPaid = Number((lp.paid_amount + amount).toFixed(2));
    const { pending, status } = computeLabourStatus(lp.total_amount, newPaid);
    const payDate = req.body.payment_date || new Date().toISOString().slice(0, 10);

    db.exec('BEGIN');
    try {
      let expenseId = null;
      if (req.body.log_to_expenses !== false) {
        expenseId = db.prepare(`
          INSERT INTO expenses (work_id, invoice_id, category, title, amount, expense_date, paid_to, payment_method, notes)
          VALUES (?, ?, 'Labour Charge', ?, ?, ?, ?, ?, ?)
        `).run(
          lp.work_id || null,
          lp.invoice_id || null,
          `Labour Payout — ${lp.technician_name}`,
          amount,
          payDate,
          lp.technician_name,
          req.body.payment_method || 'Cash',
          req.body.notes || lp.description || 'Labour balance settlement'
        ).lastInsertRowid;
      }

      db.prepare(`
        INSERT INTO labour_payment_transactions (labour_payment_id, amount, payment_date, payment_method, notes, expense_id)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, amount, payDate, req.body.payment_method || 'Cash', req.body.notes ?? '', expenseId);

      db.prepare(`
        UPDATE labour_payments SET
          paid_amount = ?,
          pending_amount = ?,
          status = ?,
          last_paid_date = ?
        WHERE id = ?
      `).run(newPaid, pending, status, payDate, id);

      db.exec('COMMIT');
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }

    res.json(db.prepare('SELECT * FROM labour_payments WHERE id = ?').get(id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/labour-payments/:id', (req, res) => {
  db.prepare('DELETE FROM labour_payments WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- EXPENSES ----------
app.get('/api/expenses', (_req, res) => {
  const expenses = db.prepare(`
    SELECT
      e.*,
      w.work_number,
      w.title as work_title,
      i.invoice_number
    FROM expenses e
    LEFT JOIN works w ON w.id = e.work_id
    LEFT JOIN invoices i ON i.id = e.invoice_id
    ORDER BY e.expense_date DESC, e.id DESC
  `).all();

  const summaryByCategory = db.prepare(`
    SELECT category, COALESCE(SUM(amount), 0) as total, COUNT(*) as count
    FROM expenses
    GROUP BY category
    ORDER BY total DESC
  `).all();

  const jobProfitability = db.prepare(`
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
  `).all();

  res.json({ expenses, summaryByCategory, jobProfitability });
});

app.post('/api/expenses', (req, res) => {
  try {
    const b = req.body;
    const info = db.prepare(`
      INSERT INTO expenses (work_id, invoice_id, category, title, amount, expense_date, paid_to, payment_method, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      b.work_id ? Number(b.work_id) : null,
      b.invoice_id ? Number(b.invoice_id) : null,
      b.category || 'Other',
      b.title,
      Number(b.amount) || 0,
      b.expense_date || new Date().toISOString().slice(0, 10),
      b.paid_to ?? '',
      b.payment_method || 'Cash',
      b.notes ?? ''
    );
    res.status(201).json(db.prepare('SELECT * FROM expenses WHERE id = ?').get(info.lastInsertRowid));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/expenses/:id', (req, res) => {
  try {
    const b = req.body;
    db.prepare(`
      UPDATE expenses SET
        work_id = ?, invoice_id = ?, category = ?, title = ?, amount = ?,
        expense_date = ?, paid_to = ?, payment_method = ?, notes = ?
      WHERE id = ?
    `).run(
      b.work_id ? Number(b.work_id) : null,
      b.invoice_id ? Number(b.invoice_id) : null,
      b.category || 'Other',
      b.title,
      Number(b.amount) || 0,
      b.expense_date,
      b.paid_to ?? '',
      b.payment_method || 'Cash',
      b.notes ?? '',
      req.params.id
    );
    res.json(db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/expenses/:id', (req, res) => {
  db.prepare('DELETE FROM expenses WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- GALLERY (IMAGES & VIDEOS) ----------
app.get('/api/gallery', (_req, res) => {
  const rows = db.prepare(`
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
  `).all();
  res.json(rows);
});

app.post('/api/gallery', uploadGallery.array('files', 20), (req, res) => {
  try {
    const files = req.files || [];
    if (files.length === 0) return res.status(400).json({ error: 'Please select at least one image or video file.' });

    const { customer_id, work_id, invoice_id, title, stage, notes } = req.body;
    const inserted = [];

    const insertStmt = db.prepare(`
      INSERT INTO gallery_media (customer_id, work_id, invoice_id, title, stage, media_type, file_path, file_name, file_size, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const file of files) {
      const isVideo = file.mimetype.startsWith('video/') || /\.(mp4|mov|webm|mkv|avi)$/i.test(file.originalname);
      const mediaType = isVideo ? 'video' : 'image';
      const filePath = `/uploads/gallery/${file.filename}`;
      const itemTitle = title?.trim()
        ? (files.length > 1 ? `${title.trim()} (${file.originalname})` : title.trim())
        : file.originalname;

      const info = insertStmt.run(
        customer_id ? Number(customer_id) : null,
        work_id ? Number(work_id) : null,
        invoice_id ? Number(invoice_id) : null,
        itemTitle,
        stage || 'Completed Setup',
        mediaType,
        filePath,
        file.originalname,
        file.size,
        notes ?? ''
      );
      inserted.push(db.prepare('SELECT * FROM gallery_media WHERE id = ?').get(info.lastInsertRowid));
    }

    res.status(201).json(inserted);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/gallery/:id', (req, res) => {
  const row = db.prepare('SELECT file_path FROM gallery_media WHERE id = ?').get(req.params.id);
  if (row?.file_path) safeUnlink(row.file_path);
  db.prepare('DELETE FROM gallery_media WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- QUOTATIONS / ESTIMATES ----------
function getFullQuotation(id) {
  const quotation = db.prepare(`
    SELECT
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
    WHERE q.id = ?
  `).get(id);
  if (!quotation) return null;
  const items = db.prepare('SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY id ASC').all(id);
  return { ...quotation, items };
}

app.get('/api/quotations', (_req, res) => {
  const rows = db.prepare(`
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
  `).all();
  res.json(rows);
});

app.get('/api/quotations/:id', (req, res) => {
  const full = getFullQuotation(req.params.id);
  if (!full) return res.status(404).json({ error: 'Quotation not found' });
  res.json(full);
});

app.post('/api/quotations', (req, res) => {
  try {
    const b = req.body;
    const customerId = assertValidCustomerId(b.customer_id);
    const settings = db.prepare('SELECT quotation_prefix FROM company_settings WHERE id = 1').get();
    const quotationNumber =
      b.quotation_number?.trim() ||
      nextSequentialCode('quotations', 'quotation_number', settings?.quotation_prefix || 'SS-QTN-');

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

    let newId;
    db.exec('BEGIN');
    try {
      const info = db.prepare(`
        INSERT INTO quotations (
          quotation_number, customer_id, quotation_date, valid_until, site_location,
          status, scope_notes, systems_summary, overall_warranty, overall_guarantee,
          subtotal, discount_amount, tax_percent, tax_amount, grand_total,
          show_logo, show_qr, show_warranty, terms_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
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
        b.terms_notes ?? ''
      );
      newId = info.lastInsertRowid;

      const insertItem = db.prepare(`
        INSERT INTO quotation_items (
          quotation_id, catalog_item_id, item_name, model, category, quantity, unit,
          unit_price, line_total, warranty, guarantee, cable_start, cable_end
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const it of items) {
        const qty = Number(it.quantity) || 0;
        const rate = Number(it.unit_price) || 0;
        insertItem.run(
          newId,
          resolveValidCatalogId(it.catalog_item_id),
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
          nullableNum(it.cable_end)
        );
      }
      db.exec('COMMIT');
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }

    res.status(201).json(getFullQuotation(newId));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/quotations/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM quotations WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Quotation not found' });

    const b = req.body;
    const customerId = assertValidCustomerId(b.customer_id);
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

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE quotations SET
          customer_id = ?, quotation_date = ?, valid_until = ?, site_location = ?,
          status = ?, scope_notes = ?, systems_summary = ?, overall_warranty = ?, overall_guarantee = ?,
          subtotal = ?, discount_amount = ?, tax_percent = ?, tax_amount = ?, grand_total = ?,
          show_logo = ?, show_qr = ?, show_warranty = ?, terms_notes = ?
        WHERE id = ?
      `).run(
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
        id
      );

      db.prepare('DELETE FROM quotation_items WHERE quotation_id = ?').run(id);
      const insertItem = db.prepare(`
        INSERT INTO quotation_items (
          quotation_id, catalog_item_id, item_name, model, category, quantity, unit,
          unit_price, line_total, warranty, guarantee, cable_start, cable_end
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const it of items) {
        const qty = Number(it.quantity) || 0;
        const rate = Number(it.unit_price) || 0;
        insertItem.run(
          id,
          resolveValidCatalogId(it.catalog_item_id),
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
          nullableNum(it.cable_end)
        );
      }
      db.exec('COMMIT');
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }

    res.json(getFullQuotation(id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/quotations/:id', (req, res) => {
  db.prepare('DELETE FROM quotations WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.post('/api/quotations/:id/convert-to-work', (req, res) => {
  try {
    const q = getFullQuotation(req.params.id);
    if (!q) return res.status(404).json({ error: 'Quotation not found' });

    const settings = db.prepare('SELECT work_prefix FROM company_settings WHERE id = 1').get();
    const workNumber = nextSequentialCode('works', 'work_number', settings?.work_prefix || 'SS-WRK-');
    const today = new Date().toISOString().slice(0, 10);

    const info = db.prepare(`
      INSERT INTO works (
        work_number, customer_id, title, site_location, order_details, systems_planned,
        order_date, status, estimated_amount, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'New Order', ?, ?)
    `).run(
      workNumber,
      q.customer_id,
      `Installation (${q.quotation_number})`,
      q.site_location || q.customer_default_site || q.customer_address || 'Customer Site',
      q.scope_notes || '',
      q.systems_summary || '',
      today,
      q.grand_total,
      `Created from Quotation ${q.quotation_number}`
    );

    const workId = info.lastInsertRowid;
    db.prepare("UPDATE quotations SET converted_work_id = ?, status = 'Approved' WHERE id = ?").run(workId, q.id);

    res.status(201).json(db.prepare('SELECT * FROM works WHERE id = ?').get(workId));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/quotations/:id/convert-to-invoice', (req, res) => {
  try {
    const q = getFullQuotation(req.params.id);
    if (!q) return res.status(404).json({ error: 'Quotation not found' });

    const settings = db.prepare('SELECT invoice_prefix FROM company_settings WHERE id = 1').get();
    const invoiceNumber = nextSequentialCode('invoices', 'invoice_number', settings?.invoice_prefix || 'SS-INV-');
    const today = new Date().toISOString().slice(0, 10);

    let newInvoiceId;
    db.exec('BEGIN');
    try {
      const info = db.prepare(`
        INSERT INTO invoices (
          invoice_number, customer_id, work_id, invoice_date, site_location,
          work_completed, systems_installed_summary, overall_warranty, overall_guarantee,
          subtotal, discount_amount, tax_percent, tax_amount, grand_total,
          paid_amount, balance_due, payment_status, payment_method,
          show_logo, show_qr, show_warranty, show_work_completed, work_completed_status, terms_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'Pending', 'Cash', ?, 1, ?, 1, 'Completed', ?)
      `).run(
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
        q.terms_notes || ''
      );
      newInvoiceId = info.lastInsertRowid;

      const insertItem = db.prepare(`
        INSERT INTO invoice_items (
          invoice_id, catalog_item_id, item_name, model, category, quantity, unit,
          unit_price, line_total, warranty, guarantee, serial_no, warranty_expiry,
          cable_start, cable_end
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', ?, ?)
      `);

      for (const it of q.items || []) {
        insertItem.run(
          newInvoiceId,
          resolveValidCatalogId(it.catalog_item_id),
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
          nullableNum(it.cable_end)
        );
      }

      db.prepare("UPDATE quotations SET converted_invoice_id = ?, status = 'Converted' WHERE id = ?").run(
        newInvoiceId,
        q.id
      );
      db.exec('COMMIT');
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }

    res.status(201).json(getFullInvoice(newInvoiceId));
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
    console.log(`Shadow Solutions API server listening on http://localhost:${PORT}`);
  });
}

export default app;
