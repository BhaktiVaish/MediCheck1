import { useEffect, useState, useCallback, type FormEvent } from 'react';
import { Plus, Search, Pencil, Trash2, ArrowLeft, Eye, X, FlaskConical, QrCode } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { apiFetch, formatDate } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Medicine, Batch } from '../lib/types';

interface MedicinesPageProps {
  selectedId: number | null;
  initialQuery?: string;
  openCreateInitially?: boolean;
  onNavigate: (path: string) => void;
}

const DEFAULT_SAMPLE_IMG = '/src/assets/images/medicheck_batch_sample_1798648665535.jpg';

export function MedicinesPage({
  selectedId,
  initialQuery = '',
  openCreateInitially = false,
  onNavigate,
}: MedicinesPageProps) {
  const { user } = useAuth();
  const canWrite = user?.role === 'Admin' || user?.role === 'Laboratory Staff';
  const isAdmin = user?.role === 'Admin';

  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Filters
  const [q, setQ] = useState(initialQuery);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [expiryFilter, setExpiryFilter] = useState('');

  // Detail state
  const [detail, setDetail] = useState<{ medicine: Medicine; batches: Batch[] } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(openCreateInitially && canWrite);
  const [editingMed, setEditingMed] = useState<Medicine | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Medicine | null>(null);
  const [showBatchModal, setShowBatchModal] = useState(false);

  // Form fields (Medicine + initial Batch)
  const [name, setName] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [category, setCategory] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [mfgDate, setMfgDate] = useState('');
  const [expDate, setExpDate] = useState('');
  const [quantityUnits, setQuantityUnits] = useState('10000');
  const [description, setDescription] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (categoryFilter) params.set('category', categoryFilter);
      if (expiryFilter) params.set('expiry', expiryFilter);
      const res = await apiFetch<{ medicines: Medicine[]; categories: string[] }>(
        `/api/medicines?${params.toString()}`
      );
      setMedicines(res.medicines);
      setCategories(res.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load medicines.');
    } finally {
      setLoading(false);
    }
  }, [q, categoryFilter, expiryFilter]);

  const loadDetail = useCallback(async (id: number) => {
    setDetailLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ medicine: Medicine; batches: Batch[] }>(`/api/medicines/${id}`);
      setDetail(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load medicine details.');
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) {
      void loadDetail(selectedId);
    } else {
      void loadList();
    }
  }, [selectedId, loadList, loadDetail]);

  const resetForm = () => {
    setName('');
    setManufacturer('');
    setCategory('');
    setBatchNumber('');
    setMfgDate('');
    setExpDate('');
    setQuantityUnits('10000');
    setDescription('');
    setImageFile(null);
    setFormError('');
  };

  const openEdit = (m: Medicine) => {
    setEditingMed(m);
    setName(m.name);
    setManufacturer(m.manufacturer);
    setCategory(m.category);
    setDescription(m.description || '');
    setImageFile(null);
    setFormError('');
  };

  const handleCreateMedicine = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('name', name);
      fd.append('manufacturer', manufacturer);
      fd.append('category', category);
      fd.append('batchNumber', batchNumber);
      fd.append('manufacturingDate', mfgDate);
      fd.append('expiryDate', expDate);
      fd.append('quantityUnits', quantityUnits);
      fd.append('description', description);
      if (imageFile) fd.append('image', imageFile);

      await apiFetch('/api/medicines', { method: 'POST', body: fd });
      setShowCreateModal(false);
      resetForm();
      setFeedback('Medicine and initial batch registered successfully.');
      void loadList();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to register medicine.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateMedicine = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingMed) return;
    setFormError('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('name', name);
      fd.append('manufacturer', manufacturer);
      fd.append('category', category);
      fd.append('description', description);
      if (imageFile) fd.append('image', imageFile);

      await apiFetch(`/api/medicines/${editingMed.id}`, { method: 'PUT', body: fd });
      setEditingMed(null);
      resetForm();
      setFeedback('Medicine record updated.');
      if (selectedId) void loadDetail(selectedId);
      else void loadList();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update medicine.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteMedicine = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/medicines/${deleteTarget.id}`, { method: 'DELETE' });
      const wasDetail = selectedId === deleteTarget.id;
      setDeleteTarget(null);
      setFeedback('Medicine and associated batches deleted.');
      if (wasDetail) onNavigate('/medicines');
      else void loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete medicine.');
      setDeleteTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddBatch = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setFormError('');
    setSubmitting(true);
    try {
      await apiFetch(`/api/medicines/${detail.medicine.id}/batches`, {
        method: 'POST',
        body: JSON.stringify({
          batchNumber,
          manufacturingDate: mfgDate,
          expiryDate: expDate,
          quantityUnits: Number(quantityUnits) || 1000,
        }),
      });
      setShowBatchModal(false);
      resetForm();
      setFeedback('New batch registered successfully.');
      void loadDetail(detail.medicine.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add batch.');
    } finally {
      setSubmitting(false);
    }
  };

  // ==================== MEDICINE DETAIL VIEW ====================
  if (selectedId) {
    return (
      <AppShell
        currentPath={`/medicines/${selectedId}`}
        pageTitle={detail ? detail.medicine.name : 'Medicine Details'}
        pageSubtitle={detail ? `${detail.medicine.manufacturer} · ${detail.medicine.category}` : 'Loading record...'}
        onNavigate={onNavigate}
        headerAction={
          <button
            type="button"
            onClick={() => onNavigate('/medicines')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#142B3B] bg-white border border-[#C2D0D4] hover:border-[#142B3B] rounded-lg whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            All Medicines
          </button>
        }
      >
        {feedback && (
          <div className="mb-4 bg-[#E8F4EF] border border-[#B6DFCD] text-[#16845B] px-4 py-2.5 rounded-lg text-sm flex justify-between">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback('')}><X className="w-4 h-4" /></button>
          </div>
        )}
        {error && (
          <div className="mb-4 bg-[#FAECEC] border border-[#ECC1C1] text-[#C94F4F] px-4 py-2.5 rounded-lg text-sm">
            {error}
          </div>
        )}

        {detailLoading || !detail ? (
          <div className="bg-white border border-[#DCE5E7] rounded-xl p-10 text-center text-sm text-[#526675]">
            Loading medicine details...
          </div>
        ) : (
          <div className="space-y-6">
            <div className="bg-white border border-[#DCE5E7] rounded-xl p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-4 rounded-lg overflow-hidden border border-[#DCE5E7] bg-[#EFF4F4] aspect-[4/3]">
                <img
                  src={detail.medicine.image_path || DEFAULT_SAMPLE_IMG}
                  alt={detail.medicine.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                />
              </div>
              <div className="md:col-span-8 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-semibold text-[#087F82] mb-1">{detail.medicine.category}</div>
                  <h2 className="text-2xl font-bold text-[#142B3B]">{detail.medicine.name}</h2>
                  <p className="text-sm text-[#526675] mt-1">{detail.medicine.manufacturer}</p>
                  <p className="text-sm text-[#142B3B] mt-4 leading-relaxed">
                    {detail.medicine.description || 'No description provided for this medicine record.'}
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-[#DCE5E7] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[#526675]">
                    Registered {formatDate(detail.medicine.created_at)} · {detail.batches.length} batch(es)
                  </div>
                  <div className="flex items-center gap-2">
                    {canWrite && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(detail.medicine)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#142B3B] border border-[#C2D0D4] rounded-lg hover:bg-[#F5F8F8]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit Details
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            resetForm();
                            setShowBatchModal(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#087F82] hover:bg-[#06696C] rounded-lg"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add Batch
                        </button>
                      </>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(detail.medicine)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#C94F4F] border border-[#ECC1C1] rounded-lg hover:bg-[#FAECEC]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#DCE5E7] rounded-xl p-6">
              <h3 className="text-base font-bold text-[#142B3B] mb-4">Batch History</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-[#DCE5E7] text-xs font-semibold text-[#526675]">
                      <th className="py-2.5 pr-4">Batch Number</th>
                      <th className="py-2.5 pr-4">Manufacturing</th>
                      <th className="py-2.5 pr-4">Expiry</th>
                      <th className="py-2.5 pr-4 text-right">Tests</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3F4]">
                    {detail.batches.map((b) => (
                      <tr key={b.id} className="hover:bg-[#F5F8F8]/60">
                        <td className="py-3 pr-4">
                          <div className="font-mono font-semibold text-[#142B3B]">{b.batch_number}</div>
                          <div className="text-[11px] font-mono text-[#6B7F8D]">{b.verification_id}</div>
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-[#526675]">{formatDate(b.manufacturing_date)}</td>
                        <td className="py-3 pr-4 font-mono text-xs">
                          <span className={
                            (b.days_to_expiry ?? 999) < 0
                              ? 'text-[#C94F4F] font-semibold'
                              : (b.days_to_expiry ?? 999) <= 30
                                ? 'text-[#B45309] font-semibold'
                                : 'text-[#526675]'
                          }>
                            {formatDate(b.expiry_date)}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums text-xs">
                          {b.test_count ?? 0} ({b.pass_count ?? 0} pass / {b.fail_count ?? 0} fail)
                        </td>
                        <td className={`py-3 pr-4 text-xs font-semibold ${
                          b.status === 'Recalled' || b.status === 'Expired'
                            ? 'text-[#C94F4F]'
                            : b.status === 'Quarantined'
                              ? 'text-[#B45309]'
                              : 'text-[#16845B]'
                        }`}>
                          {b.status}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap space-x-2">
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => onNavigate(`/testing?batchId=${b.id}`)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F82] hover:underline"
                            >
                              <FlaskConical className="w-3.5 h-3.5" />
                              Test
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onNavigate(`/verify/${encodeURIComponent(b.verification_id)}`)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#142B3B] hover:underline"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            QR
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Reuse Edit / Add Batch / Delete Modals */}
        {editingMed && (
          <ModalShell title="Edit Medicine" onClose={() => setEditingMed(null)}>
            <form onSubmit={(e) => void handleUpdateMedicine(e)} className="space-y-4">
              <MedicineFormFields
                isEdit
                name={name} setName={setName}
                manufacturer={manufacturer} setManufacturer={setManufacturer}
                category={category} setCategory={setCategory}
                batchNumber={batchNumber} setBatchNumber={setBatchNumber}
                mfgDate={mfgDate} setMfgDate={setMfgDate}
                expDate={expDate} setExpDate={setExpDate}
                quantityUnits={quantityUnits} setQuantityUnits={setQuantityUnits}
                description={description} setDescription={setDescription}
                setImageFile={setImageFile}
              />
              {formError && <div className="text-xs text-[#C94F4F] bg-[#FAECEC] border border-[#ECC1C1] p-2.5 rounded-lg">{formError}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingMed(null)} className="px-4 py-2 text-sm border border-[#C2D0D4] rounded-lg">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] disabled:opacity-60 rounded-lg">
                  {submitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </ModalShell>
        )}

        {showBatchModal && (
          <ModalShell title={`Add Batch · ${detail?.medicine.name}`} onClose={() => setShowBatchModal(false)}>
            <form onSubmit={(e) => void handleAddBatch(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Batch Number</label>
                  <input required value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} placeholder="MC-NEW-2609" className="w-full px-3 py-2 text-sm font-mono border border-[#C2D0D4] rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Quantity (Units)</label>
                  <input type="number" min="1" value={quantityUnits} onChange={(e) => setQuantityUnits(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-[#C2D0D4] rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Manufacturing Date</label>
                  <input type="date" required value={mfgDate} onChange={(e) => setMfgDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Expiry Date</label>
                  <input type="date" required value={expDate} onChange={(e) => setExpDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg" />
                </div>
              </div>
              {formError && <div className="text-xs text-[#C94F4F] bg-[#FAECEC] border border-[#ECC1C1] p-2.5 rounded-lg">{formError}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowBatchModal(false)} className="px-4 py-2 text-sm border border-[#C2D0D4] rounded-lg">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] disabled:opacity-60 rounded-lg">
                  {submitting ? 'Registering...' : 'Register Batch'}
                </button>
              </div>
            </form>
          </ModalShell>
        )}

        {deleteTarget && (
          <ModalShell title="Confirm Deletion" onClose={() => setDeleteTarget(null)}>
            <p className="text-sm text-[#526675] mb-5">
              Permanently delete <strong className="text-[#142B3B]">{deleteTarget.name}</strong> along with all linked batches, screening results, and reports? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 text-sm border border-[#C2D0D4] rounded-lg">Cancel</button>
              <button type="button" disabled={submitting} onClick={() => void handleDeleteMedicine()} className="px-4 py-2 text-sm font-semibold text-white bg-[#C94F4F] hover:bg-[#B04141] rounded-lg">
                {submitting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </ModalShell>
        )}
      </AppShell>
    );
  }

  // ==================== REGISTRY LIST VIEW ====================
  return (
    <AppShell
      currentPath="/medicines"
      pageTitle="Medicines & Batches"
      pageSubtitle="Register pharmaceutical products, validate batch numbers, and monitor shelf-life status"
      onNavigate={onNavigate}
      headerAction={
        canWrite ? (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowCreateModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] rounded-lg whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Register Medicine
          </button>
        ) : undefined
      }
    >
      {feedback && (
        <div className="mb-4 bg-[#E8F4EF] border border-[#B6DFCD] text-[#16845B] px-4 py-2.5 rounded-lg text-sm flex justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')}><X className="w-4 h-4" /></button>
        </div>
      )}
      {error && (
        <div className="mb-4 bg-[#FAECEC] border border-[#ECC1C1] text-[#C94F4F] px-4 py-2.5 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white border border-[#DCE5E7] rounded-xl p-4 mb-6 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#526675] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by medicine name, manufacturer, or batch number..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-[#C2D0D4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087F82]"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#087F82]"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Filter by expiry"
          value={expiryFilter}
          onChange={(e) => setExpiryFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#087F82]"
        >
          <option value="">All Expiry Windows</option>
          <option value="expired">Expired</option>
          <option value="30d">Expiring within 30 days</option>
          <option value="60d">Expiring within 60 days</option>
          <option value="active">Active (&gt; 60 days)</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#DCE5E7] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F5F8F8] border-b border-[#DCE5E7] text-xs font-semibold text-[#526675]">
              <tr>
                <th className="py-3 px-5">Medicine</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Latest Batch</th>
                <th className="py-3 px-4">Earliest Expiry</th>
                <th className="py-3 px-4 text-right">Batches</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F4]">
              {medicines.map((m) => (
                <tr key={m.id} className="hover:bg-[#F5F8F8]/60 transition-colors">
                  <td className="py-3.5 px-5">
                    <div className="flex items-center gap-3">
                      <img
                        src={m.image_path || DEFAULT_SAMPLE_IMG}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-lg object-cover border border-[#DCE5E7] bg-[#EFF4F4] shrink-0"
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/medicines/${m.id}`)}
                          className="font-semibold text-[#142B3B] hover:text-[#087F82] text-left truncate block"
                        >
                          {m.name}
                        </button>
                        <div className="text-xs text-[#526675] truncate">{m.manufacturer}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-[#526675]">{m.category}</td>
                  <td className="py-3.5 px-4 font-mono text-xs text-[#142B3B]">{m.latest_batch || '—'}</td>
                  <td className="py-3.5 px-4 font-mono text-xs">
                    {m.earliest_expiry ? (
                      <span className={
                        (m.days_to_earliest_expiry ?? 999) < 0
                          ? 'text-[#C94F4F] font-semibold'
                          : (m.days_to_earliest_expiry ?? 999) <= 30
                            ? 'text-[#B45309] font-semibold'
                            : 'text-[#526675]'
                      }>
                        {formatDate(m.earliest_expiry)}
                      </span>
                    ) : '—'}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#142B3B]">
                    {m.batch_count ?? 0}
                  </td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`View ${m.name}`}
                        onClick={() => onNavigate(`/medicines/${m.id}`)}
                        className="p-1.5 text-[#526675] hover:text-[#087F82] rounded hover:bg-[#F5F8F8]"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {canWrite && (
                        <button
                          type="button"
                          aria-label={`Edit ${m.name}`}
                          onClick={() => openEdit(m)}
                          className="p-1.5 text-[#526675] hover:text-[#142B3B] rounded hover:bg-[#F5F8F8]"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          aria-label={`Delete ${m.name}`}
                          onClick={() => setDeleteTarget(m)}
                          className="p-1.5 text-[#526675] hover:text-[#C94F4F] rounded hover:bg-[#FAECEC]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && medicines.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-[#526675]">
                    No medicines match your search criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <ModalShell title="Register Medicine & Initial Batch" onClose={() => setShowCreateModal(false)}>
          <form onSubmit={(e) => void handleCreateMedicine(e)} className="space-y-4">
            <MedicineFormFields
              isEdit={false}
              name={name} setName={setName}
              manufacturer={manufacturer} setManufacturer={setManufacturer}
              category={category} setCategory={setCategory}
              batchNumber={batchNumber} setBatchNumber={setBatchNumber}
              mfgDate={mfgDate} setMfgDate={setMfgDate}
              expDate={expDate} setExpDate={setExpDate}
              quantityUnits={quantityUnits} setQuantityUnits={setQuantityUnits}
              description={description} setDescription={setDescription}
              setImageFile={setImageFile}
            />
            {formError && <div className="text-xs text-[#C94F4F] bg-[#FAECEC] border border-[#ECC1C1] p-2.5 rounded-lg">{formError}</div>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreateModal(false)} className="px-4 py-2 text-sm border border-[#C2D0D4] rounded-lg">Cancel</button>
              <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] disabled:opacity-60 rounded-lg">
                {submitting ? 'Saving...' : 'Save Medicine'}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Edit Modal */}
      {editingMed && (
        <ModalShell title="Edit Medicine" onClose={() => setEditingMed(null)}>
          <form onSubmit={(e) => void handleUpdateMedicine(e)} className="space-y-4">
            <MedicineFormFields
              isEdit
              name={name} setName={setName}
              manufacturer={manufacturer} setManufacturer={setManufacturer}
              category={category} setCategory={setCategory}
              batchNumber={batchNumber} setBatchNumber={setBatchNumber}
              mfgDate={mfgDate} setMfgDate={setMfgDate}
              expDate={expDate} setExpDate={setExpDate}
              quantityUnits={quantityUnits} setQuantityUnits={setQuantityUnits}
              description={description} setDescription={setDescription}
              setImageFile={setImageFile}
            />
            {formError && <div className="text-xs text-[#C94F4F] bg-[#FAECEC] border border-[#ECC1C1] p-2.5 rounded-lg">{formError}</div>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingMed(null)} className="px-4 py-2 text-sm border border-[#C2D0D4] rounded-lg">Cancel</button>
              <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] disabled:opacity-60 rounded-lg">
                {submitting ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Delete Modal */}
      {deleteTarget && (
        <ModalShell title="Confirm Deletion" onClose={() => setDeleteTarget(null)}>
          <p className="text-sm text-[#526675] mb-5">
            Permanently delete <strong className="text-[#142B3B]">{deleteTarget.name}</strong> along with all linked batches, screening results, and reports?
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 text-sm border border-[#C2D0D4] rounded-lg">Cancel</button>
            <button type="button" disabled={submitting} onClick={() => void handleDeleteMedicine()} className="px-4 py-2 text-sm font-semibold text-white bg-[#C94F4F] hover:bg-[#B04141] rounded-lg">
              {submitting ? 'Deleting...' : 'Delete Permanently'}
            </button>
          </div>
        </ModalShell>
      )}
    </AppShell>
  );
}

function ModalShell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#142B3B]/50 backdrop-blur-[2px]">
      <div className="bg-white border border-[#DCE5E7] rounded-xl shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#DCE5E7]">
          <h2 className="text-lg font-bold text-[#142B3B]">{title}</h2>
          <button type="button" aria-label="Close modal" onClick={onClose} className="p-1 text-[#526675] hover:text-[#142B3B]">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function MedicineFormFields(props: {
  isEdit: boolean;
  name: string; setName: (v: string) => void;
  manufacturer: string; setManufacturer: (v: string) => void;
  category: string; setCategory: (v: string) => void;
  batchNumber: string; setBatchNumber: (v: string) => void;
  mfgDate: string; setMfgDate: (v: string) => void;
  expDate: string; setExpDate: (v: string) => void;
  quantityUnits: string; setQuantityUnits: (v: string) => void;
  description: string; setDescription: (v: string) => void;
  setImageFile: (f: File | null) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold mb-1">Medicine Name</label>
          <input required value={props.name} onChange={(e) => props.setName(e.target.value)} placeholder="Cetirizine 10mg Tablets" className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg" />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Manufacturer</label>
          <input required value={props.manufacturer} onChange={(e) => props.setManufacturer(e.target.value)} placeholder="Vertex Pharma Labs" className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold mb-1">Category</label>
          <input required value={props.category} onChange={(e) => props.setCategory(e.target.value)} placeholder="Analgesic, Antibiotic..." className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg" />
        </div>
        {!props.isEdit && (
          <div>
            <label className="block text-xs font-semibold mb-1">Batch Number</label>
            <input required value={props.batchNumber} onChange={(e) => props.setBatchNumber(e.target.value)} placeholder="MC-CET-2610" className="w-full px-3 py-2 text-sm font-mono border border-[#C2D0D4] rounded-lg" />
          </div>
        )}
      </div>

      {!props.isEdit && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Manufacturing Date</label>
            <input type="date" required value={props.mfgDate} onChange={(e) => props.setMfgDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Expiry Date</label>
            <input type="date" required value={props.expDate} onChange={(e) => props.setExpDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Quantity (Units)</label>
            <input type="number" min="1" value={props.quantityUnits} onChange={(e) => props.setQuantityUnits(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-[#C2D0D4] rounded-lg" />
          </div>
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold mb-1">Description</label>
        <textarea rows={2} value={props.description} onChange={(e) => props.setDescription(e.target.value)} placeholder="Dosage form, packaging type, or storage summary..." className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg resize-y" />
      </div>

      <div>
        <label className="block text-xs font-semibold mb-1">Optional Medicine Image (PNG/JPEG/WebP, max 2 MB)</label>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => props.setImageFile(e.target.files?.[0] ?? null)}
          className="w-full text-xs text-[#526675] file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-[#C2D0D4] file:bg-[#F5F8F8] file:text-[#142B3B] file:font-semibold"
        />
      </div>
    </div>
  );
}
