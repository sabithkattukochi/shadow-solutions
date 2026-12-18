import type {
  CatalogItem,
  CompanySettings,
  Customer,
  DashboardData,
  Expense,
  GalleryMedia,
  Invoice,
  LabourPayment,
  LabourTransaction,
  MonthlySummaryRow,
  Quotation,
  WarrantyRecord,
  WorkOrder,
} from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: options?.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getDashboard: () => request<DashboardData>('/api/dashboard'),

  getSettings: () => request<CompanySettings>('/api/settings'),
  updateSettings: (payload: Partial<CompanySettings>) =>
    request<CompanySettings>('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  uploadLogo: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<CompanySettings>('/api/settings/logo', { method: 'POST', body: fd });
  },
  deleteLogo: () => request<CompanySettings>('/api/settings/logo', { method: 'DELETE' }),
  uploadQr: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<CompanySettings>('/api/settings/qr', { method: 'POST', body: fd });
  },
  deleteQr: () => request<CompanySettings>('/api/settings/qr', { method: 'DELETE' }),

  getCatalog: () => request<CatalogItem[]>('/api/catalog'),
  createCatalogItem: (payload: Partial<CatalogItem>) =>
    request<CatalogItem>('/api/catalog', { method: 'POST', body: JSON.stringify(payload) }),
  updateCatalogItem: (id: number, payload: Partial<CatalogItem>) =>
    request<CatalogItem>(`/api/catalog/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteCatalogItem: (id: number) =>
    request<{ ok: boolean }>(`/api/catalog/${id}`, { method: 'DELETE' }),

  getCustomers: () => request<Customer[]>('/api/customers'),
  getCustomerDetail: (id: number) =>
    request<{ customer: Customer; works: WorkOrder[]; invoices: Invoice[]; payments: any[]; media: GalleryMedia[] }>(
      `/api/customers/${id}`
    ),
  createCustomer: (payload: Partial<Customer>) =>
    request<Customer>('/api/customers', { method: 'POST', body: JSON.stringify(payload) }),
  updateCustomer: (id: number, payload: Partial<Customer>) =>
    request<Customer>(`/api/customers/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteCustomer: (id: number) =>
    request<{ ok: boolean }>(`/api/customers/${id}`, { method: 'DELETE' }),

  getWorks: () => request<WorkOrder[]>('/api/works'),
  createWork: (payload: Partial<WorkOrder>) =>
    request<WorkOrder>('/api/works', { method: 'POST', body: JSON.stringify(payload) }),
  updateWork: (id: number, payload: Partial<WorkOrder>) =>
    request<WorkOrder>(`/api/works/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteWork: (id: number) =>
    request<{ ok: boolean }>(`/api/works/${id}`, { method: 'DELETE' }),

  getInvoices: () => request<Invoice[]>('/api/invoices'),
  getInvoice: (id: number) => request<Invoice>(`/api/invoices/${id}`),
  createInvoice: (payload: any) =>
    request<Invoice>('/api/invoices', { method: 'POST', body: JSON.stringify(payload) }),
  updateInvoice: (id: number, payload: any) =>
    request<Invoice>(`/api/invoices/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteInvoice: (id: number) =>
    request<{ ok: boolean }>(`/api/invoices/${id}`, { method: 'DELETE' }),
  recordInvoicePayment: (id: number, payload: { amount: number; payment_date: string; payment_method: string; reference_no?: string; notes?: string }) =>
    request<Invoice>(`/api/invoices/${id}/payments`, { method: 'POST', body: JSON.stringify(payload) }),
  syncInvoiceMaterialExpense: (id: number, payload?: { amount?: number; title?: string }) =>
    request<Expense>(`/api/invoices/${id}/sync-material-expense`, { method: 'POST', body: JSON.stringify(payload || {}) }),

  getWarranties: () => request<WarrantyRecord[]>('/api/warranties'),

  getBalances: () =>
    request<{
      customerPendingInvoices: Invoice[];
      recentCustomerPayments: any[];
      labourPayments: LabourPayment[];
      labourTransactions: LabourTransaction[];
    }>('/api/balances'),
  createLabourPayment: (payload: any) =>
    request<LabourPayment>('/api/labour-payments', { method: 'POST', body: JSON.stringify(payload) }),
  payLabourBalance: (id: number, payload: { amount: number; payment_date: string; payment_method: string; notes?: string; log_to_expenses?: boolean }) =>
    request<LabourPayment>(`/api/labour-payments/${id}/pay`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteLabourPayment: (id: number) =>
    request<{ ok: boolean }>(`/api/labour-payments/${id}`, { method: 'DELETE' }),

  getExpenses: () =>
    request<{
      expenses: Expense[];
      summaryByCategory: { category: string; total: number; count: number }[];
      jobProfitability: {
        work_id: number;
        work_number: string;
        title: string;
        customer_name: string;
        invoiced_total: number;
        expense_total: number;
      }[];
      monthlySummary: MonthlySummaryRow[];
    }>('/api/expenses'),
  createExpense: (payload: Partial<Expense>) =>
    request<Expense>('/api/expenses', { method: 'POST', body: JSON.stringify(payload) }),
  updateExpense: (id: number, payload: Partial<Expense>) =>
    request<Expense>(`/api/expenses/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteExpense: (id: number) =>
    request<{ ok: boolean }>(`/api/expenses/${id}`, { method: 'DELETE' }),

  getGallery: () => request<GalleryMedia[]>('/api/gallery'),
  uploadGallery: (formData: FormData) =>
    request<GalleryMedia[]>('/api/gallery', { method: 'POST', body: formData }),
  deleteGalleryItem: (id: number) =>
    request<{ ok: boolean }>(`/api/gallery/${id}`, { method: 'DELETE' }),

  getQuotations: () => request<Quotation[]>('/api/quotations'),
  getQuotation: (id: number) => request<Quotation>(`/api/quotations/${id}`),
  createQuotation: (payload: any) =>
    request<Quotation>('/api/quotations', { method: 'POST', body: JSON.stringify(payload) }),
  updateQuotation: (id: number, payload: any) =>
    request<Quotation>(`/api/quotations/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteQuotation: (id: number) =>
    request<{ ok: boolean }>(`/api/quotations/${id}`, { method: 'DELETE' }),
  convertQuotationToWork: (id: number) =>
    request<WorkOrder>(`/api/quotations/${id}/convert-to-work`, { method: 'POST', body: '{}' }),
  convertQuotationToInvoice: (id: number) =>
    request<Invoice>(`/api/quotations/${id}/convert-to-invoice`, { method: 'POST', body: '{}' }),
};
