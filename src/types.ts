export type NavTab =
  | 'dashboard'
  | 'quotations'
  | 'invoices'
  | 'works'
  | 'balances'
  | 'expenses'
  | 'warranties'
  | 'gallery'
  | 'customers'
  | 'catalog'
  | 'settings';

export const CATALOG_CATEGORIES = [
  'CCTV Camera',
  'CCTV Cable',
  'Network Cable',
  'DVR',
  'NVR',
  'Hard Disk',
  'PoE Switch',
  'Camera Box',
  'Accessories',
  'Labour',
  'Other',
] as const;

export const EXPENSE_CATEGORIES = [
  'Used / Installed Items',
  'Labour Charge',
  'Travel',
  'Food',
  'Other',
] as const;

export const WORK_STATUSES = [
  'New Order',
  'Site Survey',
  'In Progress',
  'Completed',
  'Cancelled',
] as const;

export const GALLERY_STAGES = [
  'Before Installation',
  'During Cabling',
  'Completed Setup',
  'Camera View',
  'Other',
] as const;

export interface CompanySettings {
  id: number;
  company_name: string;
  tagline: string;
  phone: string;
  alt_phone: string;
  email: string;
  address: string;
  tax_id: string;
  invoice_prefix: string;
  quotation_prefix?: string;
  work_prefix: string;
  currency_symbol: string;
  logo_path: string;
  qr_code_path: string;
  qr_label: string;
  show_qr_by_default: number;
  bank_details: string;
  default_terms: string;
  default_warranty_note: string;
}

export interface CatalogItem {
  id: number;
  name: string;
  model: string;
  category: string;
  unit: string;
  unit_price: number;
  cost_price: number;
  default_warranty: string;
  default_guarantee: string;
  description: string;
  is_active: number;
}

export interface Customer {
  id: number;
  name: string;
  designation?: string;
  company_or_site: string;
  phone: string;
  alt_phone: string;
  email: string;
  address: string;
  site_location: string;
  notes: string;
  created_at?: string;
  works_count?: number;
  invoices_count?: number;
  total_billed?: number;
  total_paid?: number;
  pending_balance?: number;
  media_count?: number;
}

export interface WorkOrder {
  id: number;
  work_number: string;
  customer_id: number;
  customer_name?: string;
  customer_phone?: string;
  customer_company?: string;
  title: string;
  site_location: string;
  order_details: string;
  systems_planned: string;
  order_date: string;
  scheduled_date: string;
  completion_date: string;
  status: string;
  technician_name: string;
  technician_phone: string;
  labour_charge: number;
  estimated_amount: number;
  work_completed_notes: string;
  notes: string;
  invoice_id?: number | null;
  invoice_number?: string | null;
  total_expenses?: number;
  labour_pending?: number;
  media_count?: number;
}

export interface InvoiceItem {
  id?: number;
  invoice_id?: number;
  catalog_item_id?: number | null;
  item_name: string;
  model: string;
  category: string;
  quantity: number;
  unit: string;
  unit_price: number;
  line_total: number;
  warranty: string;
  guarantee: string;
  serial_no: string;
  warranty_expiry: string;
  cable_start?: number | null;
  cable_end?: number | null;
}

export interface CustomerPayment {
  id: number;
  invoice_id: number;
  customer_id: number;
  invoice_number?: string;
  customer_name?: string;
  amount: number;
  payment_date: string;
  payment_method: string;
  reference_no: string;
  notes: string;
}

export interface Invoice {
  id: number;
  invoice_number: string;
  customer_id: number;
  work_id: number | null;
  invoice_date: string;
  due_date: string;
  site_location: string;
  work_completed: string;
  completion_date: string;
  technician_name: string;
  systems_installed_summary: string;
  overall_warranty: string;
  overall_guarantee: string;
  subtotal: number;
  discount_amount: number;
  tax_percent: number;
  tax_amount: number;
  grand_total: number;
  paid_amount: number;
  balance_due: number;
  payment_status: 'Paid' | 'Partial' | 'Pending';
  payment_method: string;
  payment_reference: string;
  payment_notes: string;
  show_logo: number;
  show_qr: number;
  show_warranty?: number;
  show_work_completed?: number;
  work_completed_status?: string;
  terms_notes: string;
  customer_name?: string;
  customer_designation?: string;
  customer_company?: string;
  customer_phone?: string;
  customer_alt_phone?: string;
  customer_email?: string;
  customer_address?: string;
  work_number?: string;
  work_title?: string;
  items_count?: number;
  items?: InvoiceItem[];
  payments?: CustomerPayment[];
  expenses?: Expense[];
  media?: GalleryMedia[];
  labourPayments?: LabourPayment[];
}

export interface LabourPayment {
  id: number;
  work_id: number | null;
  invoice_id: number | null;
  technician_name: string;
  technician_phone: string;
  description: string;
  total_amount: number;
  paid_amount: number;
  pending_amount: number;
  status: 'Paid' | 'Partial' | 'Pending';
  due_date: string;
  last_paid_date: string;
  notes: string;
  work_number?: string;
  work_title?: string;
  site_location?: string;
  invoice_number?: string;
}

export interface LabourTransaction {
  id: number;
  labour_payment_id: number;
  technician_name: string;
  description: string;
  amount: number;
  payment_date: string;
  payment_method: string;
  notes: string;
}

export interface Expense {
  id: number;
  work_id: number | null;
  invoice_id: number | null;
  category: string;
  title: string;
  amount: number;
  expense_date: string;
  paid_to: string;
  payment_method: string;
  notes: string;
  work_number?: string;
  work_title?: string;
  invoice_number?: string;
}

export interface GalleryMedia {
  id: number;
  customer_id: number | null;
  work_id: number | null;
  invoice_id: number | null;
  title: string;
  stage: string;
  media_type: 'image' | 'video';
  file_path: string;
  file_name: string;
  file_size: number;
  notes: string;
  uploaded_at: string;
  customer_name?: string;
  work_number?: string;
  work_title?: string;
  invoice_number?: string;
}

export interface WarrantyRecord extends InvoiceItem {
  invoice_number: string;
  invoice_date: string;
  completion_date: string;
  site_location: string;
  work_completed: string;
  overall_warranty: string;
  overall_guarantee: string;
  technician_name: string;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  customer_company: string;
}

export interface QuotationItem {
  id?: number;
  quotation_id?: number;
  catalog_item_id?: number | null;
  item_name: string;
  model: string;
  category: string;
  quantity: number;
  unit: string;
  unit_price: number;
  line_total: number;
  warranty: string;
  guarantee: string;
  cable_start?: number | null;
  cable_end?: number | null;
}

export interface Quotation {
  id: number;
  quotation_number: string;
  customer_id: number;
  quotation_date: string;
  valid_until: string;
  site_location: string;
  status: 'Draft' | 'Sent' | 'Approved' | 'Rejected' | 'Converted';
  scope_notes: string;
  systems_summary: string;
  overall_warranty: string;
  overall_guarantee: string;
  subtotal: number;
  discount_amount: number;
  tax_percent: number;
  tax_amount: number;
  grand_total: number;
  show_logo: number;
  show_qr: number;
  show_warranty: number;
  terms_notes: string;
  converted_work_id: number | null;
  converted_invoice_id: number | null;
  converted_work_number?: string | null;
  converted_invoice_number?: string | null;
  customer_name?: string;
  customer_designation?: string;
  customer_company?: string;
  customer_phone?: string;
  customer_email?: string;
  customer_address?: string;
  items_count?: number;
  items?: QuotationItem[];
}

export interface MonthlySummaryRow {
  month: string;
  invoice_count: number;
  invoiced_total: number;
  collected_total: number;
  expense_count: number;
  expense_total: number;
  items_cost: number;
  labour_cost: number;
  travel_cost: number;
  food_cost: number;
  other_cost: number;
  net_profit: number;
}

export interface DashboardData {
  invoiceStats: {
    total_invoices: number;
    total_revenue: number;
    total_collected: number;
    customer_pending: number;
  };
  workStats: {
    total_works: number;
    active_works: number;
    completed_works: number;
  };
  labourStats: {
    total_labour: number;
    paid_labour: number;
    labour_pending: number;
  };
  expenseStats: {
    total_expenses: number;
  };
  netProfit: number;
  customerCount: number;
  galleryCount: number;
  expensesByCategory: { category: string; total: number; count: number }[];
  recentInvoices: Invoice[];
  activeWorks: WorkOrder[];
  monthlySummary?: MonthlySummaryRow[];
  storageInfo?: {
    database: string;
    media: string;
    persistent: boolean;
  };
}
