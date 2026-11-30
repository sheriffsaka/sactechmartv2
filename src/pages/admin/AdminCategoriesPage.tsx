import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FolderPlus, Pencil, Search, Trash2, Upload } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Modal } from '@/src/components/common/Modal';
import { Skeleton } from '@/src/components/common/Skeleton';
import { Textarea } from '@/src/components/common/Textarea';
import { ProductImageFrame } from '@/src/components/customer/ProductImageFrame';
import { useToast } from '@/src/hooks/useToast';
import { adminService, isValidImagePathOrUrl, slugifyText } from '@/src/services/admin.service';
import type { CategoryWithCount } from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { validateRequired } from '@/src/utils/validation';

interface CategoryFormState {
  id: string | null;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
}

const EMPTY_CATEGORY_FORM: CategoryFormState = {
  id: null,
  name: '',
  slug: '',
  description: '',
  imageUrl: '',
  isActive: true,
};

export const AdminCategoriesPage: React.FC = () => {
  const { showToast } = useToast();

  const [categories, setCategories] = useState<CategoryWithCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_CATEGORY_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [formErrors, setFormErrors] = useState<{ name?: string | null; slug?: string | null; imageUrl?: string | null }>({});

  const [deleteTarget, setDeleteTarget] = useState<CategoryWithCount | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await adminService.getAllCategories();
    if (res.error) {
      setError(res.error);
    } else {
      setCategories(res.data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories.filter((cat) => {
      if (statusFilter === 'active' && !cat.is_active) return false;
      if (statusFilter === 'inactive' && cat.is_active) return false;
      if (!q) return true;
      return (
        cat.name.toLowerCase().includes(q) ||
        cat.slug.toLowerCase().includes(q) ||
        (cat.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [categories, search, statusFilter]);

  const openCreateModal = () => {
    setForm(EMPTY_CATEGORY_FORM);
    setSlugTouched(false);
    setFormErrors({});
    setModalOpen(true);
  };

  const openEditModal = (cat: CategoryWithCount) => {
    setForm({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      description: cat.description ?? '',
      imageUrl: cat.image_url ?? '',
      isActive: cat.is_active,
    });
    setSlugTouched(true);
    setFormErrors({});
    setModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingImage(true);
    const res = await adminService.uploadImage('category-images', file, 'categories');
    setUploadingImage(false);

    if (res.error || !res.data) {
      showToast({
        title: 'Image upload failed',
        message: res.error ?? 'Unable to upload category image.',
        variant: 'error',
      });
      return;
    }

    setForm((prev) => ({ ...prev, imageUrl: res.data! }));
    showToast({ title: 'Category image uploaded', variant: 'success' });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameErr = validateRequired(form.name, 'Category name');
    const cleanSlug = slugifyText(form.slug || form.name);
    const slugErr = !cleanSlug ? 'Enter a valid URL slug.' : null;
    const imageErr =
      form.imageUrl.trim() && !isValidImagePathOrUrl(form.imageUrl)
        ? 'Enter a valid https:// URL or relative /images/... path.'
        : null;

    if (nameErr || slugErr || imageErr) {
      setFormErrors({ name: nameErr, slug: slugErr, imageUrl: imageErr });
      return;
    }

    setFormErrors({});
    setSaving(true);
    const res = await adminService.saveCategory({
      id: form.id,
      name: form.name.trim(),
      slug: cleanSlug,
      description: form.description.trim() || null,
      image_url: form.imageUrl.trim() || null,
      is_active: form.isActive,
    });
    setSaving(false);

    if (res.error) {
      showToast({
        title: 'Unable to save category',
        message: res.error,
        variant: 'error',
      });
      return;
    }

    showToast({
      title: form.id ? 'Category updated' : 'Category created',
      variant: 'success',
    });
    setModalOpen(false);
    await loadCategories();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await adminService.deleteCategory(deleteTarget.id);
    setDeleting(false);

    if (res.error) {
      showToast({
        title: 'Cannot delete category',
        message: res.error,
        variant: 'error',
      });
      return;
    }

    showToast({ title: 'Category deleted', variant: 'success' });
    setDeleteTarget(null);
    await loadCategories();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Category Management
          </h1>
          <p className="text-sm text-slate-600">
            Organize storefront product taxonomy, URL slugs, and category banner images.
          </p>
        </div>
        <Button
          variant="primary"
          leftIcon={<FolderPlus className="w-4 h-4" />}
          onClick={openCreateModal}
          className="shrink-0"
        >
          New Category
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="w-full sm:max-w-sm">
          <Input
            placeholder="Search categories by name or slug..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 self-start">
          {(['all', 'active', 'inactive'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={cn(
                'px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap',
                statusFilter === tab
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, idx) => (
            <Skeleton key={idx} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          title="Unable to load categories"
          description={error}
          action={
            <Button variant="primary" onClick={() => void loadCategories()}>
              Retry
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No categories match your filter"
          description="Create a new category or adjust your search criteria."
          action={
            <Button variant="primary" onClick={openCreateModal}>
              Create Category
            </Button>
          }
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Category</th>
                  <th className="px-4 py-3">Slug</th>
                  <th className="px-4 py-3 text-right">Products</th>
                  <th className="px-4 py-3">Visibility</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((cat) => (
                  <tr key={cat.id} className="hover:bg-slate-50/60">
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-3">
                        <ProductImageFrame
                          src={cat.image_url}
                          alt={cat.name}
                          aspectClassName="w-11 h-11 rounded-lg shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900">{cat.name}</p>
                          {cat.description && (
                            <p className="text-xs text-slate-500 truncate max-w-xs">
                              {cat.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-xs text-slate-600">
                      /{cat.slug}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-medium text-slate-800">
                      {cat.product_count}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span
                        className={cn(
                          'font-semibold',
                          cat.is_active ? 'text-emerald-700' : 'text-slate-500'
                        )}
                      >
                        {cat.is_active ? 'Active' : 'Hidden'}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditModal(cat)}
                          leftIcon={<Pencil className="w-3.5 h-3.5" />}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteTarget(cat)}
                          className="text-red-700 hover:bg-red-50 hover:text-red-800"
                          leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Category Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Category' : 'Create Category'}
        description="Configure category details and storefront image."
        size="md"
      >
        <form onSubmit={handleSave} noValidate className="space-y-4">
          <Input
            label="Category Name"
            placeholder="e.g. Laptops & Ultrabooks"
            value={form.name}
            onChange={(e) => {
              const nextName = e.target.value;
              setForm((prev) => ({
                ...prev,
                name: nextName,
                slug: slugTouched ? prev.slug : slugifyText(nextName),
              }));
            }}
            error={formErrors.name}
            required
          />

          <Input
            label="URL Slug"
            placeholder="laptops-ultrabooks"
            value={form.slug}
            onChange={(e) => {
              setSlugTouched(true);
              setForm((prev) => ({ ...prev, slug: e.target.value }));
            }}
            error={formErrors.slug}
            helperText="Used in storefront category links (/shop?category=slug)."
            required
          />

          <Textarea
            label="Description"
            rows={3}
            placeholder="Brief description of products in this category..."
            value={form.description}
            onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-800">Category Image</span>
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingImage ? 'Uploading...' : 'Upload Image'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageUpload}
                  disabled={uploadingImage}
                  className="sr-only"
                />
              </label>
            </div>
            <Input
              placeholder="https://... or /images/catalog/..."
              value={form.imageUrl}
              onChange={(e) => setForm((prev) => ({ ...prev, imageUrl: e.target.value }))}
              error={formErrors.imageUrl}
            />
            {form.imageUrl && isValidImagePathOrUrl(form.imageUrl) && (
              <div className="pt-1">
                <ProductImageFrame
                  src={form.imageUrl}
                  alt={form.name || 'Category preview'}
                  aspectClassName="h-24 w-36 rounded-lg"
                />
              </div>
            )}
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
            />
            <span>Active (visible on customer storefront)</span>
          </label>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              {form.id ? 'Save Changes' : 'Create Category'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Category"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" isLoading={deleting} onClick={() => void handleDelete()}>
              Delete Category
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 leading-relaxed">
          Are you sure you want to delete{' '}
          <span className="font-semibold text-slate-900">{deleteTarget?.name}</span>?
          {(deleteTarget?.product_count ?? 0) > 0
            ? ` Note: ${deleteTarget?.product_count} product(s) are currently assigned to this category, so you may want to edit and hide it instead.`
            : ' This action cannot be undone.'}
        </p>
      </Modal>
    </div>
  );
};
