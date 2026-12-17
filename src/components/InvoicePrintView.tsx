import React from 'react';
import { ShieldCheck } from 'lucide-react';
import type { CompanySettings, Invoice } from '../types';
import { formatMoney } from '../utils';

interface InvoicePrintViewProps {
  invoice: Invoice;
  settings: CompanySettings;
}

export const InvoicePrintView: React.FC<InvoicePrintViewProps> = ({ invoice, settings }) => {
  const sym = settings.currency_symbol || '₹';
  const items = invoice.items || [];
  const showWarranty = invoice.show_warranty !== 0;
  const showWorkCompleted = invoice.show_work_completed !== 0;
  const workStatus = invoice.work_completed_status || 'Completed';

  return (
    <div className="print-only-container bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 max-w-4xl mx-auto p-6 sm:p-8 text-xs leading-relaxed">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start gap-4 border-b-2 border-slate-900 pb-5">
        <div className="flex items-start gap-4">
          {Boolean(invoice.show_logo) && settings.logo_path ? (
            <img
              src={settings.logo_path}
              alt={settings.company_name}
              className="w-16 h-16 object-contain rounded-lg border border-slate-200 bg-white p-1"
            />
          ) : Boolean(invoice.show_logo) ? (
            <div className="w-14 h-14 rounded-xl bg-slate-900 text-cyan-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-8 h-8" />
            </div>
          ) : null}
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 uppercase">
              {settings.company_name || 'Shadow Solutions'}
            </h1>
            {settings.tagline && (
              <p className="text-slate-600 font-medium text-xs">{settings.tagline}</p>
            )}
            <div className="mt-1.5 text-slate-600 space-y-0.5">
              {settings.address && <p>{settings.address}</p>}
              <p>
                {settings.phone && <span>Phone: {settings.phone}</span>}
                {settings.alt_phone && <span> | Alt: {settings.alt_phone}</span>}
                {settings.email && <span> | Email: {settings.email}</span>}
              </p>
              {settings.tax_id && <p className="font-semibold text-slate-800">GST / Tax ID: {settings.tax_id}</p>}
            </div>
          </div>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <div className="inline-block bg-slate-900 text-white px-3 py-1 rounded text-sm font-bold tracking-wider uppercase">
            TAX / SERVICE INVOICE
          </div>
          <div className="mt-2 space-y-0.5 text-slate-700">
            <p className="text-sm font-bold text-slate-950">{invoice.invoice_number}</p>
            <p>Date: <span className="font-semibold">{invoice.invoice_date}</span></p>
            {invoice.due_date && <p>Due Date: <span className="font-semibold">{invoice.due_date}</span></p>}
            {invoice.work_number && <p>Work Order: <span className="font-semibold">{invoice.work_number}</span></p>}
            <p className="pt-1">
              Status:{' '}
              <span
                className={`inline-block px-2 py-0.5 rounded font-bold uppercase text-[10px] border ${
                  invoice.payment_status === 'Paid'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                    : invoice.payment_status === 'Partial'
                    ? 'bg-amber-50 text-amber-700 border-amber-300'
                    : 'bg-rose-50 text-rose-700 border-rose-300'
                }`}
              >
                {invoice.payment_status}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Customer & Site Details */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-4 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Billed To (Customer)</p>
          <p className="text-sm font-bold text-slate-950">{invoice.customer_name}</p>
          {invoice.customer_designation && (
            <p className="font-semibold text-slate-700">{invoice.customer_designation}</p>
          )}
          {invoice.customer_company &&
            invoice.customer_company.trim().toLowerCase() !== (settings.company_name || 'Shadow Solutions').trim().toLowerCase() && (
              <p className="font-medium text-slate-700">{invoice.customer_company}</p>
            )}
          {invoice.customer_address && <p className="text-slate-600">{invoice.customer_address}</p>}
          <p className="text-slate-700 mt-0.5">
            Ph: {invoice.customer_phone}
            {invoice.customer_email ? ` | ${invoice.customer_email}` : ''}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
            Installation Site{showWorkCompleted ? ' & Completion' : ''}
          </p>
          <p className="font-semibold text-slate-900">
            {invoice.site_location || invoice.customer_address || 'Same as billing address'}
          </p>
          {showWorkCompleted && (
            <p className="text-slate-700 mt-1">
              Work Status:{' '}
              <span
                className={`inline-block px-2 py-0.5 rounded font-bold uppercase text-[10px] border ${
                  workStatus === 'Completed'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                    : workStatus === 'In Progress' || workStatus === 'Testing & Handover' || workStatus === 'Partially Completed'
                    ? 'bg-amber-50 text-amber-700 border-amber-300'
                    : 'bg-slate-100 text-slate-700 border-slate-300'
                }`}
              >
                {workStatus}
              </span>
            </p>
          )}
          {showWorkCompleted && invoice.completion_date && (
            <p className="text-slate-700 mt-1">
              Completion Date: <span className="font-semibold">{invoice.completion_date}</span>
            </p>
          )}
          {invoice.technician_name && (
            <p className="text-slate-700">
              Technician / Lead: <span className="font-semibold">{invoice.technician_name}</span>
            </p>
          )}
        </div>
      </div>

      {/* Line Items Table */}
      <div className="overflow-x-auto border border-slate-300 rounded-lg">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-slate-900 text-white text-[11px]">
              <th className="py-2 px-2.5 w-8">#</th>
              <th className="py-2 px-2.5">Item, Model &amp; Category</th>
              <th className="py-2 px-2.5 text-center w-20">Qty</th>
              <th className="py-2 px-2.5 text-right w-22">Rate</th>
              {showWarranty && <th className="py-2 px-2.5 w-44">Warranty &amp; Guarantee</th>}
              <th className="py-2 px-2.5 text-right w-24">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.map((it, idx) => (
              <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                <td className="py-2 px-2.5 text-slate-500 align-top">{idx + 1}</td>
                <td className="py-2 px-2.5 align-top">
                  <div className="font-bold text-slate-900">{it.item_name}</div>
                  <div className="text-[11px] text-slate-600">
                    <span className="font-medium text-slate-700">{it.category}</span>
                    {it.model ? ` • Model: ${it.model}` : ''}
                    {it.serial_no ? ` • S/N: ${it.serial_no}` : ''}
                    {it.cable_start != null && it.cable_end != null
                      ? ` • Meter: ${it.cable_start} → ${it.cable_end}`
                      : ''}
                  </div>
                </td>
                <td className="py-2 px-2.5 text-center align-top font-semibold">
                  {it.quantity} {it.unit}
                </td>
                <td className="py-2 px-2.5 text-right align-top">{formatMoney(it.unit_price, sym)}</td>
                {showWarranty && (
                  <td className="py-2 px-2.5 align-top text-[11px] text-slate-700">
                    {it.warranty && <div><span className="font-semibold">W:</span> {it.warranty}</div>}
                    {it.guarantee && <div><span className="font-semibold">G:</span> {it.guarantee}</div>}
                    {it.warranty_expiry && <div className="text-slate-500">Valid till: {it.warranty_expiry}</div>}
                    {!it.warranty && !it.guarantee && <span className="text-slate-400">—</span>}
                  </td>
                )}
                <td className="py-2 px-2.5 text-right align-top font-bold text-slate-950">
                  {formatMoney(it.line_total, sym)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Work Completed & Warranty Summary + Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 mt-4">
        <div className="sm:col-span-7 space-y-3">
          {showWorkCompleted && (invoice.work_completed || invoice.systems_installed_summary || workStatus) && (
            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
              <div className="flex items-center justify-between gap-2 mb-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Work Completed &amp; Systems Installed
                </p>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-200 text-slate-800">
                  {workStatus}
                </span>
              </div>
              {invoice.work_completed && <p className="text-slate-800 whitespace-pre-line">{invoice.work_completed}</p>}
              {invoice.systems_installed_summary && (
                <p className="text-slate-600 mt-1 text-[11px]">
                  <span className="font-semibold text-slate-800">Installed Systems:</span> {invoice.systems_installed_summary}
                </p>
              )}
            </div>
          )}

          {showWarranty && (invoice.overall_warranty || invoice.overall_guarantee || settings.default_warranty_note) && (
            <div className="border border-slate-200 rounded-lg p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Warranty &amp; Guarantee Coverage
              </p>
              {invoice.overall_warranty && (
                <p className="text-slate-800"><span className="font-semibold">Warranty:</span> {invoice.overall_warranty}</p>
              )}
              {invoice.overall_guarantee && (
                <p className="text-slate-800"><span className="font-semibold">Guarantee:</span> {invoice.overall_guarantee}</p>
              )}
              {!invoice.overall_warranty && !invoice.overall_guarantee && settings.default_warranty_note && (
                <p className="text-slate-700">{settings.default_warranty_note}</p>
              )}
            </div>
          )}
        </div>

        <div className="sm:col-span-5">
          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <div className="p-3 space-y-1.5 bg-white">
              <div className="flex justify-between text-slate-700">
                <span>Subtotal</span>
                <span className="font-semibold">{formatMoney(invoice.subtotal, sym)}</span>
              </div>
              {invoice.discount_amount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>- {formatMoney(invoice.discount_amount, sym)}</span>
                </div>
              )}
              {invoice.tax_percent > 0 && (
                <div className="flex justify-between text-slate-700">
                  <span>Tax / GST ({invoice.tax_percent}%)</span>
                  <span>{formatMoney(invoice.tax_amount, sym)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-extrabold text-slate-950 border-t border-slate-200 pt-2">
                <span>Grand Total</span>
                <span>{formatMoney(invoice.grand_total, sym)}</span>
              </div>
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Paid Amount ({invoice.payment_method})</span>
                <span>{formatMoney(invoice.paid_amount, sym)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-rose-700 border-t border-slate-200 pt-1.5">
                <span>Balance Due</span>
                <span>{formatMoney(invoice.balance_due, sym)}</span>
              </div>
            </div>
            {(invoice.payment_reference || invoice.payment_notes) && (
              <div className="bg-slate-50 px-3 py-2 border-t border-slate-200 text-[11px] text-slate-600">
                {invoice.payment_reference && <div>Ref: <span className="font-semibold">{invoice.payment_reference}</span></div>}
                {invoice.payment_notes && <div>{invoice.payment_notes}</div>}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer: Bank/UPI + Optional QR + Terms + Signature */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 mt-5 pt-4 border-t border-slate-300 items-end">
        <div className="sm:col-span-6 space-y-2">
          {settings.bank_details && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Payment / Bank Details</p>
              <p className="text-slate-700 whitespace-pre-line">{settings.bank_details}</p>
            </div>
          )}
          {(invoice.terms_notes || settings.default_terms) && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Terms &amp; Conditions</p>
              <p className="text-[11px] text-slate-600 whitespace-pre-line">
                {invoice.terms_notes || settings.default_terms}
              </p>
            </div>
          )}
        </div>

        <div className="sm:col-span-3 flex flex-col items-center justify-center">
          {Boolean(invoice.show_qr) && settings.qr_code_path ? (
            <div className="text-center border border-slate-200 rounded-lg p-2 bg-white">
              <img
                src={settings.qr_code_path}
                alt="Payment QR Code"
                className="w-24 h-24 object-contain mx-auto"
              />
              <p className="text-[10px] font-bold text-slate-700 mt-1">
                {settings.qr_label || 'Scan to Pay'}
              </p>
            </div>
          ) : null}
        </div>

        <div className="sm:col-span-3 text-right">
          <div className="h-12" />
          <div className="border-t border-slate-400 pt-1">
            <p className="font-bold text-slate-900">For {settings.company_name || 'Shadow Solutions'}</p>
            <p className="text-[10px] text-slate-500">Authorized Signatory</p>
          </div>
        </div>
      </div>
    </div>
  );
};
