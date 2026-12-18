import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const IS_VERCEL = Boolean(process.env.VERCEL);

export const POSTGRES_CONNECTION_STRING =
  process.env.DATABASE_URL_POOLED ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL ||
  '';

export const IS_POSTGRES = Boolean(POSTGRES_CONNECTION_STRING);

const DATA_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'shadow_solutions_data')
  : path.join(ROOT_DIR, 'data');

export const UPLOADS_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'shadow_solutions_uploads')
  : path.join(ROOT_DIR, 'uploads');

if (!IS_POSTGRES || !process.env.BLOB_READ_WRITE_TOKEN) {
  for (const dir of [
    DATA_DIR,
    UPLOADS_DIR,
    path.join(UPLOADS_DIR, 'branding'),
    path.join(UPLOADS_DIR, 'gallery'),
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function toPgPlaceholders(sql) {
  let idx = 0;
  let inSingle = false;
  let out = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingle && sql[i + 1] === "'") {
        out += "''";
        i++;
        continue;
      }
      inSingle = !inSingle;
      out += ch;
    } else if (ch === '?' && !inSingle) {
      idx++;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

let sqliteDb = null;
let pgPool = null;

async function getBackend() {
  if (IS_POSTGRES) {
    if (!pgPool) {
      pg.types.setTypeParser(20, (val) => parseInt(val, 10));
      pg.types.setTypeParser(1700, (val) => parseFloat(val));
      const isLocal =
        POSTGRES_CONNECTION_STRING.includes('localhost') ||
        POSTGRES_CONNECTION_STRING.includes('127.0.0.1');
      pgPool = new pg.Pool({
        connectionString: POSTGRES_CONNECTION_STRING,
        ssl: isLocal ? false : { rejectUnauthorized: false },
      });
      attachDatabasePool(pgPool);
    }
    return { kind: 'postgres', pool: pgPool };
  }

  if (!sqliteDb) {
    const { DatabaseSync } = await import('node:sqlite');
    const dbPath = path.join(DATA_DIR, 'shadow_solutions.db');
    sqliteDb = new DatabaseSync(dbPath);
    sqliteDb.exec('PRAGMA foreign_keys = ON;');
    sqliteDb.exec('PRAGMA journal_mode = WAL;');
  }
  return { kind: 'sqlite', sqlite: sqliteDb };
}

function makeQueryHelpers(pgClientOrPool, sqliteConn) {
  if (pgClientOrPool) {
    return {
      async queryAll(sql, params = []) {
        const res = await pgClientOrPool.query(toPgPlaceholders(sql), params);
        return res.rows;
      },
      async queryGet(sql, params = []) {
        const res = await pgClientOrPool.query(toPgPlaceholders(sql), params);
        return res.rows[0];
      },
      async execute(sql, params = []) {
        let pgSql = toPgPlaceholders(sql).trim();
        const isInsert = /^\s*INSERT\s+INTO\s+/i.test(pgSql);
        if (isInsert && !/\bRETURNING\b/i.test(pgSql)) {
          pgSql += ' RETURNING id';
        }
        const res = await pgClientOrPool.query(pgSql, params);
        return {
          lastInsertRowid: res.rows?.[0]?.id ?? null,
          changes: res.rowCount ?? 0,
        };
      },
      async execRaw(sql) {
        await pgClientOrPool.query(sql);
      },
    };
  }

  return {
    async queryAll(sql, params = []) {
      return sqliteConn.prepare(sql).all(...params);
    },
    async queryGet(sql, params = []) {
      return sqliteConn.prepare(sql).get(...params);
    },
    async execute(sql, params = []) {
      const info = sqliteConn.prepare(sql).run(...params);
      return {
        lastInsertRowid: Number(info.lastInsertRowid),
        changes: info.changes,
      };
    },
    async execRaw(sql) {
      sqliteConn.exec(sql);
    },
  };
}

export const db = {
  async queryAll(sql, params = []) {
    const b = await getBackend();
    return makeQueryHelpers(b.pool, b.sqlite).queryAll(sql, params);
  },
  async queryGet(sql, params = []) {
    const b = await getBackend();
    return makeQueryHelpers(b.pool, b.sqlite).queryGet(sql, params);
  },
  async execute(sql, params = []) {
    const b = await getBackend();
    return makeQueryHelpers(b.pool, b.sqlite).execute(sql, params);
  },
  async execRaw(sql) {
    const b = await getBackend();
    return makeQueryHelpers(b.pool, b.sqlite).execRaw(sql);
  },
  async transaction(fn) {
    const b = await getBackend();
    if (b.kind === 'postgres') {
      const client = await b.pool.connect();
      try {
        await client.query('BEGIN');
        const tx = makeQueryHelpers(client, null);
        const result = await fn(tx);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } else {
      b.sqlite.exec('BEGIN');
      try {
        const tx = makeQueryHelpers(null, b.sqlite);
        const result = await fn(tx);
        b.sqlite.exec('COMMIT');
        return result;
      } catch (err) {
        b.sqlite.exec('ROLLBACK');
        throw err;
      }
    }
  },
};

function buildSchemaSql(isPg) {
  const PK = isPg ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  const NUM = isPg ? 'DOUBLE PRECISION' : 'REAL';
  const NOW = 'CURRENT_TIMESTAMP';

  return `
    CREATE TABLE IF NOT EXISTS company_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      company_name TEXT NOT NULL DEFAULT 'Shadow Solutions',
      tagline TEXT DEFAULT 'CCTV & Electronic Security Systems',
      phone TEXT DEFAULT '',
      alt_phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      tax_id TEXT DEFAULT '',
      invoice_prefix TEXT NOT NULL DEFAULT 'SS-INV-',
      quotation_prefix TEXT NOT NULL DEFAULT 'SS-QTN-',
      work_prefix TEXT NOT NULL DEFAULT 'SS-WRK-',
      currency_symbol TEXT NOT NULL DEFAULT '₹',
      logo_path TEXT DEFAULT '',
      qr_code_path TEXT DEFAULT '',
      qr_label TEXT DEFAULT 'Scan to Pay via UPI',
      show_qr_by_default INTEGER NOT NULL DEFAULT 1,
      bank_details TEXT DEFAULT '',
      default_terms TEXT DEFAULT '1. Goods once sold & installed will be covered under manufacturer warranty terms.\n2. Physical damage, water ingress (non-IP rated), lightning or high-voltage surges are not covered under warranty.\n3. Please clear pending balance within the agreed due date.',
      default_warranty_note TEXT DEFAULT 'Standard 2 Years Warranty on Cameras & DVR/NVR, 1 Year Replacement Guarantee on Hard Disk & PoE Switches (as per item row).'
    );

    CREATE TABLE IF NOT EXISTS catalog_items (
      id ${PK},
      name TEXT NOT NULL,
      model TEXT DEFAULT '',
      category TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT 'pcs',
      unit_price ${NUM} NOT NULL DEFAULT 0,
      cost_price ${NUM} NOT NULL DEFAULT 0,
      default_warranty TEXT DEFAULT '2 Years Manufacturer Warranty',
      default_guarantee TEXT DEFAULT '1 Year Replacement Guarantee',
      description TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS customers (
      id ${PK},
      name TEXT NOT NULL,
      designation TEXT DEFAULT '',
      company_or_site TEXT DEFAULT '',
      phone TEXT NOT NULL,
      alt_phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      site_location TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TIMESTAMP DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS works (
      id ${PK},
      work_number TEXT UNIQUE NOT NULL,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
      title TEXT NOT NULL,
      site_location TEXT NOT NULL,
      order_details TEXT DEFAULT '',
      systems_planned TEXT DEFAULT '',
      order_date TEXT NOT NULL,
      scheduled_date TEXT DEFAULT '',
      completion_date TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'New Order',
      technician_name TEXT DEFAULT '',
      technician_phone TEXT DEFAULT '',
      labour_charge ${NUM} NOT NULL DEFAULT 0,
      estimated_amount ${NUM} NOT NULL DEFAULT 0,
      work_completed_notes TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TIMESTAMP DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id ${PK},
      invoice_number TEXT UNIQUE NOT NULL,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
      work_id INTEGER REFERENCES works(id) ON DELETE SET NULL,
      invoice_date TEXT NOT NULL,
      due_date TEXT DEFAULT '',
      site_location TEXT DEFAULT '',
      work_completed TEXT DEFAULT '',
      completion_date TEXT DEFAULT '',
      technician_name TEXT DEFAULT '',
      systems_installed_summary TEXT DEFAULT '',
      overall_warranty TEXT DEFAULT '',
      overall_guarantee TEXT DEFAULT '',
      subtotal ${NUM} NOT NULL DEFAULT 0,
      discount_amount ${NUM} NOT NULL DEFAULT 0,
      tax_percent ${NUM} NOT NULL DEFAULT 0,
      tax_amount ${NUM} NOT NULL DEFAULT 0,
      grand_total ${NUM} NOT NULL DEFAULT 0,
      paid_amount ${NUM} NOT NULL DEFAULT 0,
      balance_due ${NUM} NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'Pending',
      payment_method TEXT DEFAULT 'Cash',
      payment_reference TEXT DEFAULT '',
      payment_notes TEXT DEFAULT '',
      show_logo INTEGER NOT NULL DEFAULT 1,
      show_qr INTEGER NOT NULL DEFAULT 1,
      show_warranty INTEGER NOT NULL DEFAULT 1,
      show_work_completed INTEGER NOT NULL DEFAULT 1,
      work_completed_status TEXT NOT NULL DEFAULT 'Completed',
      terms_notes TEXT DEFAULT '',
      created_at TIMESTAMP DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS invoice_items (
      id ${PK},
      invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      catalog_item_id INTEGER REFERENCES catalog_items(id) ON DELETE SET NULL,
      item_name TEXT NOT NULL,
      model TEXT DEFAULT '',
      category TEXT NOT NULL,
      quantity ${NUM} NOT NULL DEFAULT 1,
      unit TEXT NOT NULL DEFAULT 'pcs',
      unit_price ${NUM} NOT NULL DEFAULT 0,
      line_total ${NUM} NOT NULL DEFAULT 0,
      warranty TEXT DEFAULT '',
      guarantee TEXT DEFAULT '',
      serial_no TEXT DEFAULT '',
      warranty_expiry TEXT DEFAULT '',
      cable_start ${NUM} DEFAULT NULL,
      cable_end ${NUM} DEFAULT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_payments (
      id ${PK},
      invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      amount ${NUM} NOT NULL,
      payment_date TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'Cash',
      reference_no TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TIMESTAMP DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id ${PK},
      work_id INTEGER REFERENCES works(id) ON DELETE SET NULL,
      invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      amount ${NUM} NOT NULL,
      expense_date TEXT NOT NULL,
      paid_to TEXT DEFAULT '',
      payment_method TEXT DEFAULT 'Cash',
      notes TEXT DEFAULT '',
      created_at TIMESTAMP DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS labour_payments (
      id ${PK},
      work_id INTEGER REFERENCES works(id) ON DELETE SET NULL,
      invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
      technician_name TEXT NOT NULL,
      technician_phone TEXT DEFAULT '',
      description TEXT DEFAULT '',
      total_amount ${NUM} NOT NULL DEFAULT 0,
      paid_amount ${NUM} NOT NULL DEFAULT 0,
      pending_amount ${NUM} NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Pending',
      due_date TEXT DEFAULT '',
      last_paid_date TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TIMESTAMP DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS labour_payment_transactions (
      id ${PK},
      labour_payment_id INTEGER NOT NULL REFERENCES labour_payments(id) ON DELETE CASCADE,
      amount ${NUM} NOT NULL,
      payment_date TEXT NOT NULL,
      payment_method TEXT DEFAULT 'Cash',
      notes TEXT DEFAULT '',
      expense_id INTEGER REFERENCES expenses(id) ON DELETE SET NULL,
      created_at TIMESTAMP DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS gallery_media (
      id ${PK},
      customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
      work_id INTEGER REFERENCES works(id) ON DELETE SET NULL,
      invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      stage TEXT DEFAULT 'Completed Setup',
      media_type TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_size INTEGER DEFAULT 0,
      notes TEXT DEFAULT '',
      uploaded_at TIMESTAMP DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS quotations (
      id ${PK},
      quotation_number TEXT UNIQUE NOT NULL,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
      quotation_date TEXT NOT NULL,
      valid_until TEXT DEFAULT '',
      site_location TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Draft',
      scope_notes TEXT DEFAULT '',
      systems_summary TEXT DEFAULT '',
      overall_warranty TEXT DEFAULT '',
      overall_guarantee TEXT DEFAULT '',
      subtotal ${NUM} NOT NULL DEFAULT 0,
      discount_amount ${NUM} NOT NULL DEFAULT 0,
      tax_percent ${NUM} NOT NULL DEFAULT 0,
      tax_amount ${NUM} NOT NULL DEFAULT 0,
      grand_total ${NUM} NOT NULL DEFAULT 0,
      show_logo INTEGER NOT NULL DEFAULT 1,
      show_qr INTEGER NOT NULL DEFAULT 0,
      show_warranty INTEGER NOT NULL DEFAULT 1,
      terms_notes TEXT DEFAULT '',
      converted_work_id INTEGER REFERENCES works(id) ON DELETE SET NULL,
      converted_invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
      created_at TIMESTAMP DEFAULT ${NOW}
    );

    CREATE TABLE IF NOT EXISTS quotation_items (
      id ${PK},
      quotation_id INTEGER NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
      catalog_item_id INTEGER REFERENCES catalog_items(id) ON DELETE SET NULL,
      item_name TEXT NOT NULL,
      model TEXT DEFAULT '',
      category TEXT NOT NULL,
      quantity ${NUM} NOT NULL DEFAULT 1,
      unit TEXT NOT NULL DEFAULT 'pcs',
      unit_price ${NUM} NOT NULL DEFAULT 0,
      line_total ${NUM} NOT NULL DEFAULT 0,
      warranty TEXT DEFAULT '',
      guarantee TEXT DEFAULT '',
      cable_start ${NUM} DEFAULT NULL,
      cable_end ${NUM} DEFAULT NULL
    );
  `;
}

async function runMigrations() {
  if (IS_POSTGRES) {
    await db.execRaw(`
      ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS quotation_prefix TEXT NOT NULL DEFAULT 'SS-QTN-';
      ALTER TABLE invoices ADD COLUMN IF NOT EXISTS show_warranty INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE invoices ADD COLUMN IF NOT EXISTS show_work_completed INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE invoices ADD COLUMN IF NOT EXISTS work_completed_status TEXT NOT NULL DEFAULT 'Completed';
      ALTER TABLE customers ADD COLUMN IF NOT EXISTS designation TEXT DEFAULT '';
      ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS cable_start DOUBLE PRECISION DEFAULT NULL;
      ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS cable_end DOUBLE PRECISION DEFAULT NULL;
      ALTER TABLE quotation_items ADD COLUMN IF NOT EXISTS cable_start DOUBLE PRECISION DEFAULT NULL;
      ALTER TABLE quotation_items ADD COLUMN IF NOT EXISTS cable_end DOUBLE PRECISION DEFAULT NULL;
    `);
    return;
  }

  const settingsCols = (await db.queryAll('PRAGMA table_info(company_settings)')).map((c) => c.name);
  if (!settingsCols.includes('quotation_prefix')) {
    await db.execRaw("ALTER TABLE company_settings ADD COLUMN quotation_prefix TEXT NOT NULL DEFAULT 'SS-QTN-';");
  }
  const invCols = (await db.queryAll('PRAGMA table_info(invoices)')).map((c) => c.name);
  if (!invCols.includes('show_warranty')) {
    await db.execRaw('ALTER TABLE invoices ADD COLUMN show_warranty INTEGER NOT NULL DEFAULT 1;');
  }
  if (!invCols.includes('show_work_completed')) {
    await db.execRaw('ALTER TABLE invoices ADD COLUMN show_work_completed INTEGER NOT NULL DEFAULT 1;');
  }
  if (!invCols.includes('work_completed_status')) {
    await db.execRaw("ALTER TABLE invoices ADD COLUMN work_completed_status TEXT NOT NULL DEFAULT 'Completed';");
  }
  const custCols = (await db.queryAll('PRAGMA table_info(customers)')).map((c) => c.name);
  if (!custCols.includes('designation')) {
    await db.execRaw("ALTER TABLE customers ADD COLUMN designation TEXT DEFAULT '';");
  }
  await db.execRaw("UPDATE customers SET company_or_site = '' WHERE LOWER(TRIM(company_or_site)) = 'shadow solutions';");

  const invItemCols = (await db.queryAll('PRAGMA table_info(invoice_items)')).map((c) => c.name);
  if (!invItemCols.includes('cable_start')) {
    await db.execRaw('ALTER TABLE invoice_items ADD COLUMN cable_start REAL DEFAULT NULL;');
  }
  if (!invItemCols.includes('cable_end')) {
    await db.execRaw('ALTER TABLE invoice_items ADD COLUMN cable_end REAL DEFAULT NULL;');
  }

  const qItemCols = (await db.queryAll('PRAGMA table_info(quotation_items)')).map((c) => c.name);
  if (!qItemCols.includes('cable_start')) {
    await db.execRaw('ALTER TABLE quotation_items ADD COLUMN cable_start REAL DEFAULT NULL;');
  }
  if (!qItemCols.includes('cable_end')) {
    await db.execRaw('ALTER TABLE quotation_items ADD COLUMN cable_end REAL DEFAULT NULL;');
  }
}

async function seedInitialData() {
  const settingsRow = await db.queryGet('SELECT id FROM company_settings WHERE id = 1');
  if (!settingsRow) {
    await db.execute(
      `INSERT INTO company_settings (id, company_name, tagline) VALUES (1, 'Shadow Solutions', 'CCTV & Electronic Security Systems')`
    );
  }

  const catalogRow = await db.queryGet('SELECT COUNT(*) as cnt FROM catalog_items');
  if (Number(catalogRow?.cnt || 0) === 0) {
    const seedItems = [
      ['2MP Full HD Dome Camera', 'DS-2CE76D0T-EXIPF', 'CCTV Camera', 'pcs', 1450, 980, '2 Years Manufacturer Warranty', '1 Year Replacement Guarantee', 'Indoor 1080p IR dome camera with 20m night vision'],
      ['2MP Full HD Bullet Camera', 'DS-2CE16D0T-EXIPF', 'CCTV Camera', 'pcs', 1550, 1050, '2 Years Manufacturer Warranty', '1 Year Replacement Guarantee', 'Outdoor IP67 weatherproof 1080p bullet camera'],
      ['5MP ColorVu Audio Bullet Camera', 'DS-2CE10KF0T-FS', 'CCTV Camera', 'pcs', 2850, 2100, '2 Years Manufacturer Warranty', '1 Year Replacement Guarantee', '24/7 full-color night vision with built-in mic'],
      ['4MP IP PoE Bullet Camera', 'IPC-HFW2431S-S', 'CCTV Camera', 'pcs', 3600, 2650, '2 Years Manufacturer Warranty', '1 Year Replacement Guarantee', '4MP WDR PoE outdoor IP camera with smart IR'],
      ['4MP IP PoE Dome Camera', 'IPC-HDW2431T-AS', 'CCTV Camera', 'pcs', 3400, 2500, '2 Years Manufacturer Warranty', '1 Year Replacement Guarantee', '4MP PoE indoor dome with built-in mic'],
      ['4MP Dual-Lens Smart PTZ Wi-Fi/PoE', 'CS-H8c-4MP', 'CCTV Camera', 'pcs', 5400, 4100, '2 Years Manufacturer Warranty', '6 Months Replacement Guarantee', '360° pan-tilt outdoor camera with auto tracking'],
      ['3+1 CCTV Coaxial Cable (Copper)', 'CP-RG59-3+1-90M', 'CCTV Cable', 'mtr', 28, 18, '1 Year Brand Warranty', 'No Physical Damage Guarantee', 'Pure copper 3+1 video + power CCTV cable'],
      ['3+1 CCTV Cable Roll (90m)', 'D-Link 3+1 90M', 'CCTV Cable', 'coil', 2250, 1650, '1 Year Brand Warranty', '1 Year Replacement Guarantee', 'Full 90 meter coil pure copper 3+1'],
      ['Cat6 UTP Network Cable', 'D-Link NCB-C6UGRYR', 'Network Cable', 'mtr', 32, 21, '1 Year Brand Warranty', 'No Physical Damage Guarantee', '23AWG Gigabit Cat6 Ethernet cable'],
      ['Cat6 Network Cable Box (305m)', 'D-Link Cat6 305M', 'Network Cable', 'box', 7800, 6100, '1 Year Brand Warranty', '1 Year Replacement Guarantee', 'Full 305m Gigabit UTP Cat6 cable box'],
      ['4-Channel 1080p Lite DVR', 'iDS-7104HQHI-M1', 'DVR', 'pcs', 4200, 3200, '2 Years Manufacturer Warranty', '1 Year Service Guarantee', '4CH Turbo HD DVR with H.265+ compression & mobile view'],
      ['8-Channel 5MP Hybrid DVR', 'iDS-7208HUHI-M1', 'DVR', 'pcs', 7400, 5800, '2 Years Manufacturer Warranty', '1 Year Service Guarantee', '8CH 5MP DVR with AcuSense human/vehicle detection'],
      ['16-Channel 1080p/5MP DVR', 'DS-7216HQHI-K1', 'DVR', 'pcs', 11500, 9200, '2 Years Manufacturer Warranty', '1 Year Service Guarantee', '16CH HD DVR with dual SATA bay support'],
      ['4-Channel 4K PoE NVR', 'DS-7604NI-K1/4P', 'NVR', 'pcs', 7800, 6100, '2 Years Manufacturer Warranty', '1 Year Service Guarantee', '4CH plug & play PoE NVR up to 8MP recording'],
      ['8-Channel 4K NVR', 'NVR2108HS-8P-I', 'NVR', 'pcs', 10500, 8200, '2 Years Manufacturer Warranty', '1 Year Service Guarantee', '8CH PoE NVR supporting 4K HDMI output'],
      ['16-Channel Smart NVR', 'DS-7616NI-Q2', 'NVR', 'pcs', 14200, 11400, '2 Years Manufacturer Warranty', '1 Year Service Guarantee', '16CH IP NVR with dual HDD support'],
      ['1TB Surveillance Hard Disk', 'WD10PURZ / SkyHawk', 'Hard Disk', 'pcs', 4400, 3600, '3 Years Manufacturer Warranty', '1 Year Replacement Guarantee', '24x7 surveillance rated 3.5" SATA HDD'],
      ['2TB Surveillance Hard Disk', 'WD20PURZ / ST2000VX', 'Hard Disk', 'pcs', 6200, 5100, '3 Years Manufacturer Warranty', '1 Year Replacement Guarantee', '2TB 24x7 surveillance HDD for multi-camera continuous recording'],
      ['4TB Surveillance Hard Disk', 'WD40PURZ / ST4000VX', 'Hard Disk', 'pcs', 9800, 8300, '3 Years Manufacturer Warranty', '1 Year Replacement Guarantee', '4TB high-capacity surveillance HDD'],
      ['4-Port Gigabit PoE Switch + 2 Uplink', 'DS-3E0106P-E/M', 'PoE Switch', 'pcs', 2600, 1950, '2 Years Manufacturer Warranty', '1 Year Replacement Guarantee', '4 PoE+ ports (60W budget) with 250m extend mode'],
      ['8-Port PoE Switch + 2 Gigabit Uplink', 'DS-3E0310P-E/M', 'PoE Switch', 'pcs', 4500, 3400, '2 Years Manufacturer Warranty', '1 Year Replacement Guarantee', '8 PoE+ ports (110W budget) with surge protection'],
      ['16-Port Gigabit PoE Switch', 'PFS3218-16GT-135', 'PoE Switch', 'pcs', 9600, 7600, '2 Years Manufacturer Warranty', '1 Year Replacement Guarantee', '16 PoE ports + 2 Gigabit SFP/RJ45 combo uplink'],
      ['PVC Weatherproof Camera Box (4x4)', 'SS-BOX-4X4', 'Camera Box', 'pcs', 120, 65, '6 Months Replacement', '6 Months Replacement Guarantee', 'Heavy duty ABS outdoor junction box for camera connectors'],
      ['2U / 4U Wall Mount DVR/NVR Rack', 'SS-RACK-4U', 'Camera Box', 'pcs', 2200, 1550, '1 Year Brand Warranty', '1 Year Replacement Guarantee', 'Lockable steel security rack with cooling fan & PDU'],
      ['8-Channel 10A SMPS Power Supply', 'CP-DPS-12V10A', 'Accessories', 'pcs', 950, 620, '1 Year Brand Warranty', '6 Months Replacement Guarantee', 'Regulated 12V DC CCTV metal power supply box'],
      ['BNC + DC Connector Set (Pair)', 'SS-CONN-PAIR', 'Accessories', 'set', 80, 35, '3 Months Replacement', '3 Months Replacement Guarantee', 'Heavy brass BNC + DC power jack pair'],
      ['PVC Conduit Pipe (25mm, 3m)', 'SS-PIPE-25MM', 'Accessories', 'pcs', 140, 85, 'No Warranty', 'No Guarantee', 'UV stabilized rigid PVC conduit with clamps'],
      ['Camera Installation & Mounting Charge', 'LAB-CAM-INST', 'Labour', 'point', 650, 300, '6 Months Workmanship Warranty', '6 Months Service Guarantee', 'Drilling, mounting, connector crimping & angle tuning per camera'],
      ['Cable Laying & Conduiting Labour', 'LAB-CABLE-LAY', 'Labour', 'mtr', 20, 10, '6 Months Workmanship Warranty', '6 Months Service Guarantee', 'Concealed/surface PVC conduit & cable pulling per meter'],
      ['DVR / NVR Setup & Mobile View Config', 'LAB-SYS-CONF', 'Labour', 'job', 1200, 500, '6 Months Support Warranty', '6 Months Service Guarantee', 'HDD fitting, channel configuration, P2P cloud & smartphone app setup'],
      ['Old System Troubleshooting & Servicing', 'LAB-MAINT', 'Labour', 'job', 850, 350, '3 Months Service Warranty', '3 Months Service Guarantee', 'Inspection, connector replacement & DVR health check']
    ];

    for (const row of seedItems) {
      await db.execute(
        `INSERT INTO catalog_items (name, model, category, unit, unit_price, cost_price, default_warranty, default_guarantee, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        row
      );
    }
  }
}

let initPromise = null;

export function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      await db.execRaw(buildSchemaSql(IS_POSTGRES));
      await runMigrations();
      await seedInitialData();
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}
