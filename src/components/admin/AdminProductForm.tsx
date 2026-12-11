import { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ImagePlus, Plus, Star, Trash2, Upload } from 'lucide-react';
import { db, withFirestoreTimeout } from '../../lib/firebase';
import { compressImageFile } from '../../lib/imageUpload';
import { STUDIO_MEDIA_GALLERY } from '../../lib/defaultData';
import {
  isOfflineTimeoutOrUnavailableError,
  saveOfflineProduct,
} from '../../lib/offlineCatalog';
import { BLUEPRINT_LIMITS, isValidSafeUrl, slugify } from '../../lib/validation';
import { useStore } from '../../context/StoreContext';
import type { Category, Product, ProductStatus, SizeChartType } from '../../types';

interface AdminProductFormProps {
  initialProduct?: Product | null;
  categories: Category[];
  onSaved: (info?: { savedMode: 'cloud' | 'offline' }) => Promise<void>;
  onCancel: () => void;
}

export function AdminProductForm({
  initialProduct,
  categories,
  onSaved,
  onCancel,
}: AdminProductFormProps) {
  const { firestoreConnected } = useStore();
  const isEditing = Boolean(initialProduct);

  const [name, setName] = useState(initialProduct?.name || '');
  const [slug, setSlug] = useState(initialProduct?.slug || '');
  const [description, setDescription] = useState(initialProduct?.description || '');
  const [category, setCategory] = useState(
    initialProduct?.category || categories[0]?.name || 'Drop Shoulder T-Shirts'
  );
  const [price, setPrice] = useState(String(initialProduct?.price ?? 850));
  const [discountPrice, setDiscountPrice] = useState(String(initialProduct?.discountPrice ?? 0));
  const [sku, setSku] = useState(initialProduct?.sku || `XH-${Date.now().toString().slice(-4)}`);
  const [fabric, setFabric] = useState(initialProduct?.fabric || '100% Organic Combed Cotton');
  const [gsm, setGsm] = useState(initialProduct?.gsm || '220 GSM');
  const [sizeChartType, setSizeChartType] = useState<SizeChartType>(
    initialProduct?.sizeChartType || 'tops'
  );
  const [status, setStatus] = useState<ProductStatus>(initialProduct?.status || 'active');
  const [isActive, setIsActive] = useState(initialProduct?.isActive ?? true);
  const [isFeatured, setIsFeatured] = useState(initialProduct?.isFeatured ?? false);
  const [isNewArrival, setIsNewArrival] = useState(initialProduct?.isNewArrival ?? true);
  const [isBestSeller, setIsBestSeller] = useState(initialProduct?.isBestSeller ?? false);
  const [isTrending, setIsTrending] = useState(initialProduct?.isTrending ?? false);
  const [isSpecialOffer, setIsSpecialOffer] = useState(initialProduct?.isSpecialOffer ?? false);
  const [isSeasonal, setIsSeasonal] = useState(initialProduct?.isSeasonal ?? false);
  const [saleBadge, setSaleBadge] = useState(initialProduct?.saleBadge || '');
  const [sortOrder, setSortOrder] = useState(String(initialProduct?.sortOrder ?? 10));

  const [sizes, setSizes] = useState<string[]>(initialProduct?.sizes || ['M', 'L', 'XL', 'XXL']);
  const [sizeStock, setSizeStock] = useState<Record<string, number>>(
    initialProduct?.sizeStock || { M: 10, L: 12, XL: 10, XXL: 6 }
  );
  const [newSizeInput, setNewSizeInput] = useState('');

  const [colors, setColors] = useState<string[]>(initialProduct?.colors || ['Obsidian Black', 'Chalk White']);
  const [newColorInput, setNewColorInput] = useState('');

  const [images, setImages] = useState<string[]>(
    initialProduct?.images.length
      ? initialProduct.images
      : ['/src/assets/images/product_drop_shoulder_tee_1796917475257.jpg']
  );
  const [newImageUrl, setNewImageUrl] = useState('');
  const [uploadingImages, setUploadingImages] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalStock = sizes.reduce((sum, s) => sum + (Number(sizeStock[s]) || 0), 0);

  const handleAddSize = () => {
    const clean = newSizeInput.trim();
    if (!clean || sizes.includes(clean) || sizes.length >= 10) return;
    setSizes((prev) => [...prev, clean]);
    setSizeStock((prev) => ({ ...prev, [clean]: 10 }));
    setNewSizeInput('');
  };

  const handleRemoveSize = (sz: string) => {
    setSizes((prev) => prev.filter((item) => item !== sz));
    setSizeStock((prev) => {
      const next = { ...prev };
      delete next[sz];
      return next;
    });
  };

  const handleAddColor = () => {
    const clean = newColorInput.trim();
    if (!clean || colors.includes(clean) || colors.length >= 12) return;
    setColors((prev) => [...prev, clean]);
    setNewColorInput('');
  };

  const handlePhoneFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingImages(true);
    setError(null);
    try {
      const remainingSlots = Math.max(0, 6 - images.length);
      if (remainingSlots === 0) {
        setError('Maximum 6 images per product. Remove one to upload another.');
        return;
      }

      const selected = Array.from(files).slice(0, remainingSlots);
      const compressedList: string[] = [];
      for (const file of selected) {
        const compressed = await compressImageFile(file, { maxWidth: 760, maxBytes: 85_000 });
        compressedList.push(compressed);
      }
      setImages((prev) => [...prev, ...compressedList].slice(0, 6));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process selected image(s).');
    } finally {
      setUploadingImages(false);
      e.target.value = '';
    }
  };

  const handleAddImageUrl = (urlToAdd?: string) => {
    const clean = (urlToAdd ?? newImageUrl).trim();
    if (!clean || images.length >= 6) return;
    if (!isValidSafeUrl(clean)) {
      setError('Image URL must start with https://, http://, or /src/assets/.');
      return;
    }
    if (!images.includes(clean)) {
      setImages((prev) => [...prev, clean]);
    }
    if (!urlToAdd) setNewImageUrl('');
    setError(null);
  };

  const handleSetCover = (idx: number) => {
    if (idx <= 0 || idx >= images.length) return;
    setImages((prev) => {
      const picked = prev[idx];
      return [picked, ...prev.filter((_, i) => i !== idx)];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim().slice(0, BLUEPRINT_LIMITS.PRODUCT_NAME_MAX);
    const cleanSlug = slugify(slug.trim() || cleanName).slice(0, BLUEPRINT_LIMITS.PRODUCT_NAME_MAX);
    const numPrice = Math.max(0, Number(price) || 0);
    const numDiscount = Math.max(0, Number(discountPrice) || 0);

    if (cleanName.length < 2) {
      setError('Product name must be at least 2 characters.');
      return;
    }
    if (numDiscount > numPrice) {
      setError('Discount price cannot be higher than regular price.');
      return;
    }
    if (!sku.trim()) {
      setError('SKU is required.');
      return;
    }
    if (images.length === 0) {
      setError('Please upload or add at least 1 product image.');
      return;
    }

    setSaving(true);
    const productId = initialProduct?.id || `prod_${slugify(cleanName).slice(0, 24)}_${Date.now().toString(36)}`;

    const firestorePayload = {
      name: cleanName,
      slug: cleanSlug,
      description: description.trim().slice(0, BLUEPRINT_LIMITS.PRODUCT_DESC_MAX),
      category,
      price: numPrice,
      discountPrice: numDiscount,
      sizes: sizes.slice(0, 10),
      sizeStock,
      colors: colors.slice(0, 12),
      images: images.slice(0, 6),
      stock: totalStock,
      sku: sku.trim().slice(0, 60),
      fabric: fabric.trim().slice(0, 120),
      gsm: gsm.trim().slice(0, 40),
      sizeChartType,
      status: (totalStock === 0 && status === 'active' ? 'out_of_stock' : status) as ProductStatus,
      isActive,
      isFeatured,
      isNewArrival,
      isBestSeller,
      isTrending,
      isSpecialOffer,
      isSeasonal,
      saleBadge: saleBadge.trim().slice(0, 40),
      sortOrder: Number(sortOrder) || 10,
      popularity: initialProduct?.popularity ?? 80,
      updatedAt: serverTimestamp(),
    };

    const localProduct: Product = {
      id: productId,
      name: firestorePayload.name,
      slug: firestorePayload.slug,
      description: firestorePayload.description,
      category: firestorePayload.category,
      price: firestorePayload.price,
      discountPrice: firestorePayload.discountPrice,
      sizes: firestorePayload.sizes,
      sizeStock: firestorePayload.sizeStock,
      colors: firestorePayload.colors,
      images: firestorePayload.images,
      stock: firestorePayload.stock,
      sku: firestorePayload.sku,
      fabric: firestorePayload.fabric,
      gsm: firestorePayload.gsm,
      sizeChartType: firestorePayload.sizeChartType,
      status: firestorePayload.status,
      isActive: firestorePayload.isActive,
      isFeatured: firestorePayload.isFeatured,
      isNewArrival: firestorePayload.isNewArrival,
      isBestSeller: firestorePayload.isBestSeller,
      isTrending: firestorePayload.isTrending,
      isSpecialOffer: firestorePayload.isSpecialOffer,
      isSeasonal: firestorePayload.isSeasonal,
      saleBadge: firestorePayload.saleBadge,
      sortOrder: firestorePayload.sortOrder,
      popularity: firestorePayload.popularity,
    };

    try {
      if (!firestoreConnected) {
        saveOfflineProduct(localProduct);
        await onSaved({ savedMode: 'offline' });
        return;
      }

      if (isEditing && initialProduct) {
        await withFirestoreTimeout(
          setDoc(
            doc(db, 'products', initialProduct.id),
            {
              ...firestorePayload,
              createdAt: initialProduct.createdAt || serverTimestamp(),
            },
            { merge: true }
          ),
          6000,
          'Update product'
        );
      } else {
        await withFirestoreTimeout(
          setDoc(doc(db, 'products', productId), {
            ...firestorePayload,
            createdAt: serverTimestamp(),
          }),
          6000,
          'Publish product'
        );
      }
      await onSaved({ savedMode: 'cloud' });
    } catch (err) {
      if (isOfflineTimeoutOrUnavailableError(err)) {
        saveOfflineProduct(localProduct);
        await onSaved({ savedMode: 'offline' });
        return;
      }
      const msg = err instanceof Error ? err.message : 'Unable to save product to Firestore.';
      setError(
        msg.includes('permission') || msg.includes('PERMISSION_DENIED')
          ? 'Firestore security rules rejected this write. In Firebase Console → Firestore Database → Rules, allow storefront & admin writes (or use Test mode while configuring).'
          : msg
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl bg-white border border-[#EADBCB] p-6 sm:p-8 space-y-6">
      <div className="flex items-center justify-between border-b border-[#F4E6EC] pb-4">
        <h2 className="font-display text-xl font-semibold text-[#23131A]">
          {isEditing ? `Edit Product: ${initialProduct?.name}` : 'Add New Product'}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs text-[#D6336C] font-semibold hover:underline"
        >
          Back to Products
        </button>
      </div>

      {/* Product Images - Direct Phone Gallery Upload */}
      <div className="rounded-2xl bg-[#FFF9FB] border border-[#EADBCB] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B08855]">
              Product Photos ({images.length}/6)
            </p>
            <p className="text-xs text-[#6D5460] mt-0.5">
              Upload directly from your phone gallery, camera, or computer. Automatically optimized for fast loading.
            </p>
          </div>

          <label className="btn-pink-lux inline-flex items-center justify-center gap-2 px-5 h-11 rounded-xl text-xs font-semibold cursor-pointer shrink-0">
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>{uploadingImages ? 'Processing Photo...' : 'Upload from Phone / Gallery'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/*"
              multiple
              disabled={uploadingImages || images.length >= 6}
              onChange={handlePhoneFileUpload}
              className="sr-only"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
          {images.map((url, idx) => (
            <div key={idx} className="relative rounded-xl border border-[#EADBCB] bg-white aspect-[4/5] overflow-hidden group">
              <img
                src={url}
                alt={`Product preview ${idx + 1}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              {idx === 0 ? (
                <span className="absolute top-1.5 left-1.5 bg-[#D6336C] text-white text-[10px] font-semibold px-2 py-0.5 rounded-md uppercase tracking-wider">
                  Cover
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSetCover(idx)}
                  title="Set as cover image"
                  className="absolute top-1.5 left-1.5 bg-white/95 text-[#23131A] border border-[#EADBCB] text-[10px] font-medium px-2 py-0.5 rounded-md inline-flex items-center gap-1 hover:bg-white"
                >
                  <Star className="w-2.5 h-2.5 text-[#D4B483]" />
                  <span>Main</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                aria-label="Remove image"
                className="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-white/95 text-rose-600 border border-[#EADBCB] inline-flex items-center justify-center hover:bg-white"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          {images.length < 6 && (
            <label className="aspect-[4/5] rounded-xl border-2 border-dashed border-[#D9BA8C] bg-white hover:border-[#D6336C] flex flex-col items-center justify-center p-3 text-center cursor-pointer transition-colors">
              <ImagePlus className="w-6 h-6 text-[#B08855] mb-1.5" />
              <span className="text-[11px] font-semibold text-[#5A424D]">Add Photo</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                multiple
                disabled={uploadingImages}
                onChange={handlePhoneFileUpload}
                className="sr-only"
              />
            </label>
          )}
        </div>

        <div className="pt-2 border-t border-[#EADBCB] space-y-2">
          <div className="flex gap-2">
            <input
              type="text"
              value={newImageUrl}
              onChange={(e) => setNewImageUrl(e.target.value)}
              placeholder="Or paste image URL (https://...)"
              className="flex-1 h-10 px-3 rounded-xl border border-[#EADBCB] bg-white text-xs focus:outline-none focus:border-[#D6336C]"
            />
            <button
              type="button"
              onClick={() => handleAddImageUrl()}
              className="btn-gold-lux h-10 px-4 rounded-xl text-xs font-semibold"
            >
              Add URL
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STUDIO_MEDIA_GALLERY.map((asset) => (
              <button
                key={asset.url}
                type="button"
                onClick={() => handleAddImageUrl(asset.url)}
                className="text-[11px] px-2.5 py-1 rounded-lg border border-[#EADBCB] bg-white hover:border-[#D6336C] hover:text-[#D6336C]"
              >
                + {asset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Product Information */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div>
          <label className="block text-xs font-semibold text-[#5A424D] mb-1.5">Product Name *</label>
          <input
            type="text"
            required
            maxLength={160}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!isEditing) setSlug(slugify(e.target.value));
            }}
            placeholder="e.g. Heavyweight Drop Shoulder Tee"
            className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm focus:outline-none focus:border-[#D6336C]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A424D] mb-1.5">URL Slug *</label>
          <input
            type="text"
            required
            maxLength={160}
            value={slug}
            onChange={(e) => setSlug(slugify(e.target.value))}
            className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm font-mono focus:outline-none focus:border-[#D6336C]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A424D] mb-1.5">Category *</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm focus:outline-none focus:border-[#D6336C]"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A424D] mb-1.5">SKU / Product Code *</label>
          <input
            type="text"
            required
            maxLength={60}
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm font-mono focus:outline-none focus:border-[#D6336C]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A424D] mb-1.5">Regular Price (৳) *</label>
          <input
            type="number"
            min={0}
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm font-mono focus:outline-none focus:border-[#D6336C]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A424D] mb-1.5">
            Discount Price (৳, 0 if none)
          </label>
          <input
            type="number"
            min={0}
            value={discountPrice}
            onChange={(e) => setDiscountPrice(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm font-mono focus:outline-none focus:border-[#D6336C]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A424D] mb-1.5">Fabric Composition</label>
          <input
            type="text"
            maxLength={120}
            value={fabric}
            onChange={(e) => setFabric(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm focus:outline-none focus:border-[#D6336C]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A424D] mb-1.5">GSM Information</label>
          <input
            type="text"
            maxLength={40}
            value={gsm}
            onChange={(e) => setGsm(e.target.value)}
            placeholder="e.g. 240 GSM"
            className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm focus:outline-none focus:border-[#D6336C]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5A424D] mb-1.5">Size Chart Type</label>
          <select
            value={sizeChartType}
            onChange={(e) => setSizeChartType(e.target.value as SizeChartType)}
            className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm focus:outline-none focus:border-[#D6336C]"
          >
            <option value="tops">Tops / T-Shirts / Shirts</option>
            <option value="panjabi">Panjabi</option>
            <option value="bottoms">Pants / Jeans</option>
            <option value="accessories">Accessories</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#5A424D] mb-1.5">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ProductStatus)}
              className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm focus:outline-none focus:border-[#D6336C]"
            >
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="out_of_stock">Out of Stock</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5A424D] mb-1.5">Sale Badge</label>
            <input
              type="text"
              maxLength={40}
              value={saleBadge}
              onChange={(e) => setSaleBadge(e.target.value)}
              placeholder="e.g. SAVE 15%"
              className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm focus:outline-none focus:border-[#D6336C]"
            />
          </div>
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-[#5A424D] mb-1.5">Description</label>
          <textarea
            rows={3}
            maxLength={4000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe fit, fabric quality, stitching, and styling..."
            className="w-full p-3.5 rounded-xl border border-[#EADBCB] text-sm focus:outline-none focus:border-[#D6336C]"
          />
        </div>
      </div>

      {/* Sizes & Per-Size Stock */}
      <div className="border-t border-[#F4E6EC] pt-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B08855]">
            Sizes &amp; Stock Quantity (Total: {totalStock})
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={newSizeInput}
              onChange={(e) => setNewSizeInput(e.target.value)}
              placeholder="Add size (e.g. 3XL)"
              className="h-9 px-3 rounded-xl border border-[#EADBCB] text-xs w-32"
            />
            <button
              type="button"
              onClick={handleAddSize}
              className="btn-pink-lux h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
          {sizes.map((sz) => (
            <div key={sz} className="rounded-xl border border-[#EADBCB] p-2.5 bg-[#FFF9FB] space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>{sz}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveSize(sz)}
                  className="text-[#9A7E8B] hover:text-rose-600"
                  aria-label={`Remove size ${sz}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="number"
                min={0}
                value={sizeStock[sz] ?? 0}
                onChange={(e) =>
                  setSizeStock((prev) => ({ ...prev, [sz]: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="w-full h-9 px-2 rounded-lg border border-[#EADBCB] bg-white text-xs font-mono"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Colors */}
      <div className="border-t border-[#F4E6EC] pt-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B08855]">
            Color Variations
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={newColorInput}
              onChange={(e) => setNewColorInput(e.target.value)}
              placeholder="Add color"
              className="h-9 px-3 rounded-xl border border-[#EADBCB] text-xs w-36"
            />
            <button
              type="button"
              onClick={handleAddColor}
              className="btn-pink-lux h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {colors.map((clr) => (
            <span
              key={clr}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[#EADBCB] bg-[#FFF9FB] text-xs"
            >
              <span>{clr}</span>
              <button
                type="button"
                onClick={() => setColors((prev) => prev.filter((c) => c !== clr))}
                className="text-[#9A7E8B] hover:text-rose-600"
                aria-label={`Remove color ${clr}`}
              >
                &times;
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* Merchandising Flags */}
      <div className="border-t border-[#F4E6EC] pt-5 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B08855]">
          Visibility &amp; Merchandising Collections
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {[
            { label: 'Active on Storefront', checked: isActive, set: setIsActive },
            { label: 'Featured Product', checked: isFeatured, set: setIsFeatured },
            { label: 'New Arrival', checked: isNewArrival, set: setIsNewArrival },
            { label: 'Best Seller', checked: isBestSeller, set: setIsBestSeller },
            { label: 'Trending Product', checked: isTrending, set: setIsTrending },
            { label: 'Special Offer', checked: isSpecialOffer, set: setIsSpecialOffer },
            { label: 'Seasonal Collection', checked: isSeasonal, set: setIsSeasonal },
          ].map((flag) => (
            <label key={flag.label} className="flex items-center gap-2 p-2.5 rounded-xl border border-[#EADBCB] cursor-pointer">
              <input
                type="checkbox"
                checked={flag.checked}
                onChange={(e) => flag.set(e.target.checked)}
                className="accent-[#D6336C]"
              />
              <span>{flag.label}</span>
            </label>
          ))}
          <div>
            <label className="block text-[11px] text-[#7E6370] mb-1">Display Order</label>
            <input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="w-full h-9 px-2.5 rounded-xl border border-[#EADBCB] text-xs font-mono"
            />
          </div>
        </div>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>}

      <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#F4E6EC]">
        <button
          type="button"
          onClick={onCancel}
          className="btn-gold-lux px-5 h-11 rounded-xl text-xs font-semibold"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving || uploadingImages}
          className="btn-pink-lux px-6 h-11 rounded-xl text-xs font-semibold disabled:opacity-50"
        >
          {saving ? 'Publishing to Website...' : isEditing ? 'Update Product' : 'Confirm & Publish Product'}
        </button>
      </div>
    </form>
  );
}
