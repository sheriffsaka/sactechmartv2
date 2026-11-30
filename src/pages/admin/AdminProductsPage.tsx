import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUp,
  ImagePlus,
  PackagePlus,
  Pencil,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Modal } from '@/src/components/common/Modal';
import { Select } from '@/src/components/common/Select';
import { Skeleton } from '@/src/components/common/Skeleton';
import { Textarea } from '@/src/components/common/Textarea';
import { ProductImageFrame } from '@/src/components/customer/ProductImageFrame';
import { useToast } from '@/src/hooks/useToast';
import { ROUTES } from '@/src/lib/config';
import { adminService, isValidImagePathOrUrl, slugifyText } from '@/src/services/admin.service';
import type { AdminProductRecord, CategoryWithCount } from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { formatNaira } from '@/src/utils/currency';
import { validateRequired } from '@/src/utils/validation';

interface ProductFormState {
  id: string | null;
  name: string;
  slug: string;
  sku: string;
  categoryId: string;
  description: string;
  price: string;
  discountPrice: string;
  stockQuantity: string;
  lowStockThreshold: string;
  isFeatured: boolean;
  isActive: boolean;
  imageUrls: string[];
}

const EMPTY_PRODUCT_FORM: ProductFormState = {
  id: null,
  name: '',
  slug: '',
  sku: '',
  categoryId: '',
  description: '',
  price: '',
  discountPrice: '',
  stockQuantity: '10',
  lowStockThreshold: '5',
  isFeatured: false,
  isActive: true,
  imageUrls: [],
};

export const AdminProductsPage: React.FC = () => {
  const { showToast } = useToast();

  const [products, setProducts] = useState<AdminProductRecord[]>([]);
  const [categories, setCategories] = useState<CategoryWithCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'featured'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ProductFormState>(EMPTY_PRODUCT_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [manualImageUrl, setManualImageUrl] = useState('');
  const [uploadingImages, setUploadingImages] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string | null>>({});

  const [deleteTarget, setDeleteTarget] = useState<AdminProductRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [productsRes, catsRes] = await Promise.all([
      adminService.getAllProducts(),
      adminService.getAllCategories(),
    ]);

    if (productsRes.error) {
      setError(productsRes.error);
    } else {
      setProducts(productsRes.data ?? []);
    }
    if (!catsRes.error) {
      setCategories(catsRes.data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category_id !== categoryFilter) return false;
      if (statusFilter === 'active' && !p.is_active) return false;
      if (statusFilter === 'inactive' && p.is_active) return false;
      if (statusFilter === 'featured' && !p.is_featured) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.category?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [products, search, categoryFilter, statusFilter]);

  const openCreateModal = () => {
    setForm({
      ...EMPTY_PRODUCT_FORM,
      categoryId: categories[0]?.id ?? '',
    });
    setSlugTouched(false);
    setManualImageUrl('');
    setFormErrors({});
    setModalOpen(true);
  };

  const openEditModal = (product: AdminProductRecord) => {
    setForm({
      id: product.id,
      name: product.name,
      slug: product.slug,
      sku: product.sku,
      categoryId: product.category_id ?? '',
      description: product.description ?? '',
      price: String(product.price),
      discountPrice: product.discount_price !== null ? String(product.discount_price) : '',
      stockQuantity: String(product.stock_quantity),
      lowStockThreshold: String(product.low_stock_threshold),
      isFeatured: product.is_featured,
      isActive: product.is_active,
      imageUrls: product.images.map((img) => img.image_url),
    });
    setSlugTouched(true);
    setManualImageUrl('');
    setFormErrors({});
    setModalOpen(true);
  };

  const handleImageFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;

    setUploadingImages(true);
    const uploadedUrls: string[] = [];
    for (const file of files) {
      const res = await adminService.uploadImage('product-images', file, 'products');
      if (res.error || !res.data) {
        showToast({
          title: `Failed to upload ${file.name}`,
          message: res.error ?? 'Upload error',
          variant: 'error',
        });
      } else {
        uploadedUrls.push(res.data);
      }
    }
    setUploadingImages(false);

    if (uploadedUrls.length > 0) {
      setForm((prev) => ({
        ...prev,
        imageUrls: [...prev.imageUrls, ...uploadedUrls],
      }));
      showToast({
        title: `${uploadedUrls.length} image${uploadedUrls.length === 1 ? '' : 's'} uploaded`,
        variant: 'success',
      });
    }
  };

  const handleAddManualImage = () => {
    const trimmed = manualImageUrl.trim();
    if (!trimmed) return;
    if (!isValidImagePathOrUrl(trimmed)) {
      setFormErrors((prev) => ({
        ...prev,
        manualImage: 'Enter a valid https:// URL or relative /images/... path.',
      }));
      return;
    }
    setFormErrors((prev) => ({ ...prev, manualImage: null }));
    setForm((prev) => ({
      ...prev,
      imageUrls: prev.imageUrls.includes(trimmed) ? prev.imageUrls : [...prev.imageUrls, trimmed],
    }));
    setManualImageUrl('');
  };

  const moveImageFirst = (index: number) => {
    if (index === 0) return;
    setForm((prev) => {
      const next = [...prev.imageUrls];
      const [picked] = next.splice(index, 1);
      next.unshift(picked);
      return { ...prev, imageUrls: next };
    });
  };

  const removeImageAt = (index: number) => {
    setForm((prev) => ({
      ...prev,
      imageUrls: prev.imageUrls.filter((_, idx) => idx !== index),
    }));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string | null> = {};

    errs.name = validateRequired(form.name, 'Product name');
    const cleanSlug = slugifyText(form.slug || form.name);
    errs.slug = !cleanSlug ? 'Enter a valid product slug.' : null;
    errs.sku = validateRequired(form.sku, 'Product SKU');

    const numericPrice = Number(form.price);
    if (!form.price.trim() || !Number.isFinite(numericPrice) || numericPrice < 0) {
      errs.price = 'Enter a valid regular price in NGN.';
    }

    const hasDiscount = form.discountPrice.trim() !== '';
    const numericDiscount = hasDiscount ? Number(form.discountPrice) : null;
    if (hasDiscount) {
      if (!Number.isFinite(numericDiscount) || (numericDiscount ?? 0) < 0) {
        errs.discountPrice = 'Discount price must be a valid positive number.';
      } else if ((numericDiscount ?? 0) > numericPrice) {
        errs.discountPrice = 'Discount price cannot exceed regular price.';
      }
    }

    const numericStock = Number(form.stockQuantity);
    if (!form.id && (!Number.isFinite(numericStock) || numericStock < 0)) {
      errs.stockQuantity = 'Initial stock must be 0 or greater.';
    }

    const numericThreshold = Number(form.lowStockThreshold);
    if (!Number.isFinite(numericThreshold) || numericThreshold < 0) {
      errs.lowStockThreshold = 'Low-stock threshold must be 0 or greater.';
    }

    if (Object.values(errs).some(Boolean)) {
      setFormErrors(errs);
      return;
    }

    setFormErrors({});
    setSaving(true);
    const res = await adminService.saveProduct({
      id: form.id,
      category_id: form.categoryId || null,
      name: form.name.trim(),
      slug: cleanSlug,
      sku: form.sku.trim().toUpperCase(),
      description: form.description.trim() || null,
      price: numericPrice,
      discount_price: numericDiscount,
      stock_quantity: form.id ? 0 : Math.floor(numericStock),
      low_stock_threshold: Math.floor(numericThreshold),
      is_featured: form.isFeatured,
      is_active: form.isActive,
      image_urls: form.imageUrls,
    });
    setSaving(false);

    if (res.error) {
      showToast({
        title: 'Unable to save product',
        message: res.error,
        variant: 'error',
      });
      return;
    }

    showToast({
      title: form.id ? 'Product updated' : 'Product created',
      variant: 'success',
    });
    setModalOpen(false);
    await loadData();
  };

  const handleQuickToggle = async (
    product: AdminProductRecord,
    field: 'is_active' | 'is_featured'
  ) => {
    const nextValue = !product[field];
    const res = await adminService.toggleProductFlags(product.id, { [field]: nextValue });
    if (res.error) {
      showToast({
        title: 'Update failed',
        message: res.error,
        variant: 'error',
      });
      return;
    }
    setProducts((prev) =>
      prev.map((item) => (item.id === product.id ? { ...item, [field]: nextValue } : item))
    );
    showToast({
      title:
        field === 'is_active'
          ? nextValue
            ? 'Product activated'
            : 'Product deactivated'
          : nextValue
            ? 'Marked as featured'
            : 'Removed from featured',
      variant: 'success',
    });
  };

  const handleArchiveInsteadOfDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await adminService.toggleProductFlags(deleteTarget.id, { is_active: false });
    setDeleting(false);
    if (res.error) {
      showToast({ title: 'Unable to archive product', message: res.error, variant: 'error' });
      return;
    }
    showToast({ title: 'Product archived (hidden from storefront)', variant: 'info' });
    setDeleteTarget(null);
    await loadData();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await adminService.deleteProduct(deleteTarget.id);
    setDeleting(false);
    if (res.error) {
      showToast({ title: 'Unable to delete product', message: res.error, variant: 'error' });
      return;
    }
    showToast({ title: 'Product deleted', variant: 'success' });
    setDeleteTarget(null);
    await loadData();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Product Management
          </h1>
          <p className="text-sm text-slate-600">
            Create, edit, price, upload images, and control storefront visibility for all catalogue SKUs.
          </p>
        </div>
        <Button
          variant="primary"
          leftIcon={<PackagePlus className="w-4 h-4" />}
          onClick={openCreateModal}
          className="shrink-0"
        >
          Add Product
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="w-full sm:max-w-xs">
            <Input
              placeholder="Search by name, SKU, or category..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
          <div className="w-full sm:w-56">
            <Select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              options={[
                { label: 'All Categories', value: 'all' },
                ...categories.map((c) => ({ label: c.name, value: c.id })),
              ]}
            />
          </div>
        </div>

        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 self-start">
          {(['all', 'active', 'inactive', 'featured'] as const).map((tab) => (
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

      {/* Table */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          title="Unable to load products"
          description={error}
          action={
            <Button variant="primary" onClick={() => void loadData()}>
              Retry
            </Button>
          }
        />
      ) : filteredProducts.length === 0 ? (
        <EmptyState
          title="No products found"
          description="Add a new product or adjust your search and category filters."
          action={
            <Button variant="primary" onClick={openCreateModal}>
              Add Product
            </Button>
          }
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Price (NGN)</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((product) => {
                  const hasDiscount =
                    product.discount_price !== null && product.discount_price < product.price;
                  const isOut = product.stock_quantity <= 0;
                  const isLow =
                    !isOut && product.stock_quantity <= product.low_stock_threshold;

                  return (
                    <tr key={product.id} className="hover:bg-slate-50/60">
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-3">
                          <ProductImageFrame
                            src={product.primary_image_url}
                            alt={product.name}
                            aspectClassName="w-11 h-11 rounded-lg shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 truncate max-w-[240px]">
                              {product.name}
                            </p>
                            <p className="font-mono-tabular text-xs text-slate-500">
                              {product.sku}
                              {product.images.length > 1
                                ? ` · ${product.images.length} images`
                                : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {product.category?.name ?? 'Uncategorized'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <span className="font-mono-tabular font-semibold text-slate-900">
                          {formatNaira(hasDiscount ? product.discount_price! : product.price)}
                        </span>
                        {hasDiscount && (
                          <span className="block font-mono-tabular text-xs text-slate-400 line-through">
                            {formatNaira(product.price)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular whitespace-nowrap">
                        <span
                          className={cn(
                            'font-semibold',
                            isOut ? 'text-red-700' : isLow ? 'text-amber-700' : 'text-slate-900'
                          )}
                        >
                          {product.stock_quantity}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={() => void handleQuickToggle(product, 'is_active')}
                            className={cn(
                              'font-semibold hover:underline cursor-pointer',
                              product.is_active ? 'text-emerald-700' : 'text-slate-500'
                            )}
                          >
                            {product.is_active ? 'Active' : 'Inactive'}
                          </button>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleQuickToggle(product, 'is_featured')}
                            className={cn(
                              'inline-flex items-center gap-1 font-medium hover:underline cursor-pointer',
                              product.is_featured ? 'text-teal-700' : 'text-slate-400'
                            )}
                            title="Toggle featured status"
                          >
                            <Star
                              className={cn(
                                'w-3.5 h-3.5',
                                product.is_featured && 'fill-teal-600 text-teal-600'
                              )}
                            />
                            <span>{product.is_featured ? 'Featured' : 'Standard'}</span>
                          </button>
                        </div>
                      </td>
                      <td className="px-6 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditModal(product)}
                            leftIcon={<Pencil className="w-3.5 h-3.5" />}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeleteTarget(product)}
                            className="text-red-700 hover:bg-red-50 hover:text-red-800"
                            leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                          >
                            Remove
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Product Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Product' : 'Add New Product'}
        description="Set catalogue pricing, inventory threshold, and upload images to product-images storage."
        size="lg"
      >
        <form
          onSubmit={handleSaveProduct}
          noValidate
          className="space-y-5 max-h-[75vh] overflow-y-auto pr-1"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Product Name"
              placeholder="e.g. MacBook Air M3 13-inch"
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
              label="SKU"
              placeholder="STM-LAP-001"
              value={form.sku}
              onChange={(e) => setForm((prev) => ({ ...prev, sku: e.target.value.toUpperCase() }))}
              error={formErrors.sku}
              required
            />

            <Input
              label="URL Slug"
              placeholder="macbook-air-m3-13"
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                setForm((prev) => ({ ...prev, slug: e.target.value }));
              }}
              error={formErrors.slug}
              required
            />

            <Select
              label="Category"
              value={form.categoryId}
              onChange={(e) => setForm((prev) => ({ ...prev, categoryId: e.target.value }))}
              options={[
                { label: 'Uncategorized', value: '' },
                ...categories.map((c) => ({ label: c.name, value: c.id })),
              ]}
            />

            <Input
              label="Regular Price (₦)"
              type="number"
              min="0"
              step="100"
              placeholder="0"
              value={form.price}
              onChange={(e) => setForm((prev) => ({ ...prev, price: e.target.value }))}
              error={formErrors.price}
              required
            />

            <Input
              label="Discount Price (₦)"
              type="number"
              min="0"
              step="100"
              placeholder="Optional sale price"
              value={form.discountPrice}
              onChange={(e) => setForm((prev) => ({ ...prev, discountPrice: e.target.value }))}
              error={formErrors.discountPrice}
            />

            {form.id ? (
              <div className="space-y-1.5">
                <span className="block text-sm font-medium text-slate-800">Current Stock</span>
                <div className="flex min-h-[42px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm">
                  <span className="font-mono-tabular font-semibold text-slate-900">
                    {form.stockQuantity} units
                  </span>
                  <Link
                    to={ROUTES.ADMIN_INVENTORY}
                    onClick={() => setModalOpen(false)}
                    className="text-xs font-medium text-teal-700 hover:underline"
                  >
                    Adjust in Inventory →
                  </Link>
                </div>
              </div>
            ) : (
              <Input
                label="Initial Stock Quantity"
                type="number"
                min="0"
                step="1"
                value={form.stockQuantity}
                onChange={(e) => setForm((prev) => ({ ...prev, stockQuantity: e.target.value }))}
                error={formErrors.stockQuantity}
                required
              />
            )}

            <Input
              label="Low-Stock Alert Threshold"
              type="number"
              min="0"
              step="1"
              value={form.lowStockThreshold}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, lowStockThreshold: e.target.value }))
              }
              error={formErrors.lowStockThreshold}
              required
            />
          </div>

          <Textarea
            label="Product Description"
            rows={4}
            placeholder="Key technical specifications, warranty notes, and highlights..."
            value={form.description}
            onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
          />

          {/* Product Images Manager */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-slate-900">Product Images</p>
                <p className="text-xs text-slate-500">
                  First image is used as the primary catalogue thumbnail (JPG, PNG, WebP up to 5 MB).
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingImages ? 'Uploading...' : 'Upload Images'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleImageFilesUpload}
                  disabled={uploadingImages}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="flex items-start gap-2">
              <div className="flex-1">
                <Input
                  placeholder="Or paste image URL / /images/catalog/..."
                  value={manualImageUrl}
                  onChange={(e) => setManualImageUrl(e.target.value)}
                  error={formErrors.manualImage}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={handleAddManualImage}
                leftIcon={<ImagePlus className="w-4 h-4" />}
                className="shrink-0"
              >
                Add
              </Button>
            </div>

            {form.imageUrls.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                {form.imageUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="rounded-lg border border-slate-200 bg-white p-2 space-y-2"
                  >
                    <ProductImageFrame
                      src={url}
                      alt={`${form.name || 'Product'} ${idx + 1}`}
                      aspectClassName="aspect-4/3 w-full rounded-md"
                    />
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      {idx === 0 ? (
                        <span className="font-semibold text-teal-700">Primary</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => moveImageFirst(idx)}
                          className="inline-flex items-center gap-0.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                          Make Primary
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeImageAt(idx)}
                        className="text-red-600 hover:text-red-800 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
              />
              <span>Active (visible in storefront)</span>
            </label>

            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isFeatured}
                onChange={(e) => setForm((prev) => ({ ...prev, isFeatured: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
              />
              <span>Featured on Homepage</span>
            </label>
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              {form.id ? 'Save Product Changes' : 'Create Product'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Remove / Archive Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Remove or Archive Product"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="secondary"
              isLoading={deleting}
              onClick={() => void handleArchiveInsteadOfDelete()}
            >
              Archive (Hide)
            </Button>
            <Button
              variant="danger"
              isLoading={deleting}
              onClick={() => void handleConfirmDelete()}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 leading-relaxed">
          Choose whether to archive <span className="font-semibold text-slate-900">{deleteTarget?.name}</span>{' '}
          (hides it from customers while keeping catalogue settings) or permanently delete it. Past order items remain safely preserved either way.
        </p>
      </Modal>
    </div>
  );
};
