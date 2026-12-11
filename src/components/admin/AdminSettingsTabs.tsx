import { useEffect, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Check, KeyRound, Plus, Trash2, Upload } from 'lucide-react';
import { db, FIREBASE_PROJECT_ID, withFirestoreTimeout } from '../../lib/firebase';
import { compressImageFile } from '../../lib/imageUpload';
import { STUDIO_MEDIA_GALLERY } from '../../lib/defaultData';
import {
  deleteOfflineBanner,
  isOfflineTimeoutOrUnavailableError,
  saveOfflineBanner,
  saveOfflineSettings,
} from '../../lib/offlineCatalog';
import { useStore } from '../../context/StoreContext';
import { updateStaticAdminPin } from '../../lib/adminPinFallback';
import type { Banner, BannerPlacement, StorePublicSettings } from '../../types';

interface AdminSettingsTabsProps {
  section: 'banners' | 'payments' | 'delivery' | 'content' | 'store' | 'profile';
  settings: StorePublicSettings;
  banners: Banner[];
  onRefresh: () => Promise<void>;
  onSeedStarterCatalog: () => Promise<void>;
  seeding: boolean;
}

export function AdminSettingsTabs({
  section,
  settings,
  banners,
  onRefresh,
  onSeedStarterCatalog,
  seeding,
}: AdminSettingsTabsProps) {
  const { adminToken, firestoreConnected, firestoreStatusNote } = useStore();
  const [form, setForm] = useState<StorePublicSettings>(settings);

  useEffect(() => {
    setForm(settings);
  }, [settings]);
  const [saving, setSaving] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Banner state
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerCtaLabel, setBannerCtaLabel] = useState('Shop Now');
  const [bannerCtaLink, setBannerCtaLink] = useState('/shop');
  const [bannerImage, setBannerImage] = useState(STUDIO_MEDIA_GALLERY[0].url);
  const [bannerPlacement, setBannerPlacement] = useState<BannerPlacement>('promo_1');

  // Admin PIN update state
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinFeedback, setPinFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const handleUploadSingleImage = async (
    file: File,
    onResult: (dataUrl: string) => void,
    maxWidth = 1200
  ) => {
    setUploadingAsset(true);
    setErrorMsg(null);
    try {
      const compressed = await compressImageFile(file, { maxWidth, maxBytes: 180_000 });
      onResult(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process uploaded image.');
    } finally {
      setUploadingAsset(false);
    }
  };

  const savePublicSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    setErrorMsg(null);
    const cleanedSettings: StorePublicSettings = {
      ...form,
      insideDhakaCharge: Math.max(0, Number(form.insideDhakaCharge) || 0),
      outsideDhakaCharge: Math.max(0, Number(form.outsideDhakaCharge) || 0),
    };
    try {
      if (!firestoreConnected) {
        saveOfflineSettings(cleanedSettings);
        await onRefresh();
        setSavedNotice('Settings saved and applied on this browser (Cloud Firestore offline).');
        return;
      }
      await withFirestoreTimeout(
        setDoc(
          doc(db, 'settings', 'public'),
          {
            ...cleanedSettings,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ),
        6000,
        'Save settings'
      );
      await onRefresh();
      setSavedNotice('Settings saved and published to live storefront.');
    } catch (err) {
      if (isOfflineTimeoutOrUnavailableError(err)) {
        saveOfflineSettings(cleanedSettings);
        await onRefresh();
        setSavedNotice('Settings saved and applied on this browser (Cloud Firestore offline).');
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save settings to Firestore.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerTitle.trim()) return;
    setSaving(true);
    setSavedNotice(null);
    setErrorMsg(null);
    const id = `banner_${Date.now().toString(36)}`;
    const bannerObj: Banner = {
      id,
      title: bannerTitle.trim(),
      subtitle: bannerSubtitle.trim(),
      ctaLabel: bannerCtaLabel.trim() || 'Shop Now',
      ctaLink: bannerCtaLink.trim() || '/shop',
      image: bannerImage.trim(),
      placement: bannerPlacement,
      isActive: true,
      sortOrder: 0,
    };
    try {
      if (!firestoreConnected) {
        saveOfflineBanner(bannerObj);
        setBannerTitle('');
        setBannerSubtitle('');
        await onRefresh();
        setSavedNotice('Banner saved and displayed on this browser.');
        return;
      }
      await withFirestoreTimeout(
        setDoc(doc(db, 'banners', id), {
          title: bannerObj.title,
          subtitle: bannerObj.subtitle,
          ctaLabel: bannerObj.ctaLabel,
          ctaLink: bannerObj.ctaLink,
          image: bannerObj.image,
          placement: bannerObj.placement,
          isActive: bannerObj.isActive,
          sortOrder: bannerObj.sortOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        6000,
        'Publish banner'
      );
      setBannerTitle('');
      setBannerSubtitle('');
      await onRefresh();
      setSavedNotice('Promotional ad banner published to website.');
    } catch (err) {
      if (isOfflineTimeoutOrUnavailableError(err)) {
        saveOfflineBanner(bannerObj);
        setBannerTitle('');
        setBannerSubtitle('');
        await onRefresh();
        setSavedNotice('Banner saved and displayed on this browser.');
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Failed to publish banner.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBanner = async (banner: Banner) => {
    setErrorMsg(null);
    const updated: Banner = { ...banner, isActive: !banner.isActive };
    try {
      if (!firestoreConnected) {
        saveOfflineBanner(updated);
        await onRefresh();
        return;
      }
      await withFirestoreTimeout(
        setDoc(
          doc(db, 'banners', banner.id),
          {
            title: banner.title,
            subtitle: banner.subtitle,
            ctaLabel: banner.ctaLabel,
            ctaLink: banner.ctaLink,
            image: banner.image,
            placement: banner.placement,
            isActive: !banner.isActive,
            sortOrder: banner.sortOrder,
            createdAt: banner.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ),
        6000,
        'Toggle banner'
      );
      await onRefresh();
    } catch (err) {
      if (isOfflineTimeoutOrUnavailableError(err)) {
        saveOfflineBanner(updated);
        await onRefresh();
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Failed to toggle banner.');
    }
  };

  const handleDeleteBanner = async (bannerId: string) => {
    setErrorMsg(null);
    try {
      if (!firestoreConnected) {
        deleteOfflineBanner(bannerId);
        await onRefresh();
        return;
      }
      await withFirestoreTimeout(
        deleteDoc(doc(db, 'banners', bannerId)),
        6000,
        'Delete banner'
      );
      deleteOfflineBanner(bannerId);
      await onRefresh();
    } catch (err) {
      if (isOfflineTimeoutOrUnavailableError(err)) {
        deleteOfflineBanner(bannerId);
        await onRefresh();
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete banner.');
    }
  };

  const handleChangeAdminPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinFeedback(null);
    if (!/^\d{4,12}$/.test(newPin)) {
      setPinFeedback({ type: 'err', msg: 'PIN must be 4 to 12 digits.' });
      return;
    }
    if (newPin !== confirmPin) {
      setPinFeedback({ type: 'err', msg: 'PIN entries do not match.' });
      return;
    }
    let res: Response | null = null;
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
      }
      res = await fetch('/api/admin/change-pin', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ newPin }),
      });
    } catch {
      res = null;
    }

    if (res) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          setPinFeedback({ type: 'err', msg: data.error || 'Could not update PIN.' });
          return;
        }
        setNewPin('');
        setConfirmPin('');
        setPinFeedback({ type: 'ok', msg: 'Admin PIN updated for the active server session.' });
        return;
      }
    }

    const staticRes = await updateStaticAdminPin(newPin);
    if (!staticRes.ok) {
      setPinFeedback({ type: 'err', msg: staticRes.error || 'Unable to update PIN right now.' });
      return;
    }
    setNewPin('');
    setConfirmPin('');
    setPinFeedback({ type: 'ok', msg: 'Admin PIN updated for this browser.' });
  };

  if (section === 'banners') {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl bg-white border border-[#EADBCB] p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#23131A]">
            Add Promotional / Ad Banner
          </h2>
          <form onSubmit={handleCreateBanner} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Banner Title *</label>
              <input
                type="text"
                required
                value={bannerTitle}
                onChange={(e) => setBannerTitle(e.target.value)}
                placeholder="e.g. Eid & Seasonal Panjabi Drop"
                className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm focus:outline-none focus:border-[#D6336C]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Placement</label>
              <select
                value={bannerPlacement}
                onChange={(e) => setBannerPlacement(e.target.value as BannerPlacement)}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm focus:outline-none focus:border-[#D6336C]"
              >
                <option value="hero">Main Hero Banner</option>
                <option value="promo_1">Homepage Ad Banner (Left)</option>
                <option value="promo_2">Homepage Ad Banner (Right)</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Subtitle</label>
              <input
                type="text"
                value={bannerSubtitle}
                onChange={(e) => setBannerSubtitle(e.target.value)}
                placeholder="Short offer or collection description"
                className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm focus:outline-none focus:border-[#D6336C]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Button Label</label>
              <input
                type="text"
                value={bannerCtaLabel}
                onChange={(e) => setBannerCtaLabel(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm focus:outline-none focus:border-[#D6336C]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Button Link</label>
              <input
                type="text"
                value={bannerCtaLink}
                onChange={(e) => setBannerCtaLink(e.target.value)}
                placeholder="/category/panjabi"
                className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm focus:outline-none focus:border-[#D6336C]"
              />
            </div>
            <div className="md:col-span-2 space-y-3 rounded-xl bg-[#FFF9FB] border border-[#EADBCB] p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="text-xs font-semibold text-[#23131A]">
                  Banner / Ad Image
                </label>
                <label className="btn-pink-lux inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{uploadingAsset ? 'Processing...' : 'Upload Ad Image from Phone'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/*"
                    disabled={uploadingAsset}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleUploadSingleImage(file, setBannerImage, 1200);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              {bannerImage && (
                <div className="h-36 w-full max-w-sm rounded-xl border border-[#EADBCB] overflow-hidden bg-white">
                  <img
                    src={bannerImage}
                    alt="Banner preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <input
                type="text"
                value={bannerImage}
                onChange={(e) => setBannerImage(e.target.value)}
                placeholder="Or paste image URL (https://...)"
                className="w-full h-10 px-3 rounded-xl border border-[#EADBCB] bg-white text-xs"
              />
              <div className="flex flex-wrap gap-2">
                {STUDIO_MEDIA_GALLERY.map((g) => (
                  <button
                    key={g.url}
                    type="button"
                    onClick={() => setBannerImage(g.url)}
                    className="text-[11px] px-2.5 py-1 rounded-lg border border-[#EADBCB] bg-white hover:border-[#D6336C] hover:text-[#D6336C]"
                  >
                    Use {g.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={saving || uploadingAsset}
                className="btn-pink-lux px-5 h-11 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" /> Save &amp; Publish Banner
              </button>
            </div>
          </form>

          {savedNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}
          {errorMsg && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{errorMsg}</div>}
        </div>

        <div className="rounded-2xl bg-white border border-[#EADBCB] p-6 space-y-4">
          <h3 className="font-display text-lg font-semibold text-[#23131A]">Active &amp; Saved Banners</h3>
          <div className="divide-y divide-[#F4E6EC]">
            {banners.map((b) => (
              <div key={b.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <img
                    src={b.image}
                    alt={b.title}
                    referrerPolicy="no-referrer"
                    className="w-20 h-14 rounded-lg object-cover border border-[#EADBCB] bg-[#FFF4F7]"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[#23131A]">{b.title}</p>
                    <p className="text-xs text-[#7E6370]">
                      Placement: {b.placement} · Link: {b.ctaLink}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleBanner(b)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border ${
                      b.isActive ? 'btn-pink-lux' : 'bg-white text-[#6D5460] border-[#EADBCB]'
                    }`}
                  >
                    {b.isActive ? 'Active' : 'Inactive'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteBanner(b.id)}
                    aria-label="Delete banner"
                    className="p-2 text-[#9A7E8B] hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'profile') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white border border-[#EADBCB] p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFF0F5] border border-[#F5C2D4] flex items-center justify-center text-[#D6336C]">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-[#23131A]">
                Admin Security &amp; PIN
              </h2>
              <p className="text-xs text-[#6D5460]">Server-verified PIN authentication active</p>
            </div>
          </div>

          <div className="rounded-xl border border-[#EADBCB] bg-[#FFF9FB] p-4 space-y-1.5 text-xs text-[#5A424D]">
            <p>
              <strong>Session Mode:</strong> Personal Numeric PIN (Confidential)
            </p>
            <p>
              <strong>Connected Firebase Project:</strong>{' '}
              <span className="font-mono font-semibold text-[#D6336C]">{FIREBASE_PROJECT_ID}</span>
            </p>
            <p>
              <strong>Firestore Status:</strong>{' '}
              <span className={firestoreConnected ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                {firestoreConnected ? 'Connected' : 'Setup Needed in Firebase Console'}
              </span>
            </p>
            {firestoreStatusNote && (
              <p className="text-amber-700 pt-1">{firestoreStatusNote}</p>
            )}
          </div>

          <form onSubmit={handleChangeAdminPin} className="space-y-3 pt-2 border-t border-[#F4E6EC]">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B08855]">
              Update Session Admin PIN
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={12}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder="New numeric PIN"
                className="h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm font-mono focus:outline-none focus:border-[#D6336C]"
              />
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={12}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                placeholder="Confirm new PIN"
                className="h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm font-mono focus:outline-none focus:border-[#D6336C]"
              />
            </div>
            {pinFeedback && (
              <p className={`text-xs font-medium ${pinFeedback.type === 'ok' ? 'text-emerald-700' : 'text-rose-600'}`}>
                {pinFeedback.msg}
              </p>
            )}
            <button type="submit" className="btn-pink-lux px-5 h-10 rounded-xl text-xs font-semibold">
              Update Admin PIN
            </button>
          </form>
        </div>

        <div className="rounded-2xl bg-white border border-[#EADBCB] p-6 sm:p-8 space-y-4">
          <h3 className="font-display text-lg font-semibold text-[#23131A]">
            Firebase Connection Guide (`{FIREBASE_PROJECT_ID}`)
          </h3>
          <ol className="text-xs text-[#5A424D] space-y-2.5 list-decimal pl-4 leading-relaxed">
            <li>
              Open Firebase Console for project <strong className="font-mono">{FIREBASE_PROJECT_ID}</strong> and click{' '}
              <strong>Firestore Database → Create database</strong> if not yet created.
            </li>
            <li>
              Ensure your Firestore Rules allow live catalog/order reads and admin updates from your store app.
            </li>
            <li>
              Once Firestore is enabled, click <strong>Sync Starter Catalog to Firestore</strong> in Store Settings to populate live products, categories, and banners.
            </li>
          </ol>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={savePublicSettings} className="rounded-2xl bg-white border border-[#EADBCB] p-6 sm:p-8 space-y-6">
      {section === 'payments' && (
        <>
          <h2 className="font-display text-xl font-semibold border-b border-[#F4E6EC] pb-3 text-[#23131A]">
            Payment Settings (Manual &amp; COD)
          </h2>
          <div className="space-y-5">
            <label className="flex items-center gap-2.5 text-sm font-semibold">
              <input
                type="checkbox"
                checked={form.codEnabled}
                onChange={(e) => setForm({ ...form, codEnabled: e.target.checked })}
                className="accent-[#D6336C]"
              />
              <span>Enable Cash on Delivery (COD)</span>
            </label>

            <div className="rounded-xl border border-[#EADBCB] p-4 space-y-3 bg-[#FFF9FB]">
              <label className="flex items-center gap-2.5 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={form.bkashEnabled}
                  onChange={(e) => setForm({ ...form, bkashEnabled: e.target.checked })}
                  className="accent-[#D6336C]"
                />
                <span>Enable bKash Manual Payment</span>
              </label>
              <div>
                <label className="block text-xs text-[#6D5460] mb-1">bKash Payment Number</label>
                <input
                  type="text"
                  value={form.bkashNumber}
                  onChange={(e) => setForm({ ...form, bkashNumber: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-[#6D5460] mb-1">bKash Customer Instructions</label>
                <textarea
                  rows={2}
                  value={form.bkashInstructions}
                  onChange={(e) => setForm({ ...form, bkashInstructions: e.target.value })}
                  className="w-full p-3 rounded-xl border border-[#EADBCB] bg-white text-sm"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#EADBCB] p-4 space-y-3 bg-[#FFF9FB]">
              <label className="flex items-center gap-2.5 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={form.nagadEnabled}
                  onChange={(e) => setForm({ ...form, nagadEnabled: e.target.checked })}
                  className="accent-[#D6336C]"
                />
                <span>Enable Nagad Manual Payment</span>
              </label>
              <div>
                <label className="block text-xs text-[#6D5460] mb-1">Nagad Payment Number</label>
                <input
                  type="text"
                  value={form.nagadNumber}
                  onChange={(e) => setForm({ ...form, nagadNumber: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-[#6D5460] mb-1">Nagad Customer Instructions</label>
                <textarea
                  rows={2}
                  value={form.nagadInstructions}
                  onChange={(e) => setForm({ ...form, nagadInstructions: e.target.value })}
                  className="w-full p-3 rounded-xl border border-[#EADBCB] bg-white text-sm"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#EADBCB] p-4 space-y-3 bg-[#FFF9FB]">
              <label className="flex items-center gap-2.5 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={form.dbblEnabled}
                  onChange={(e) => setForm({ ...form, dbblEnabled: e.target.checked })}
                  className="accent-[#D6336C]"
                />
                <span>Enable Dutch-Bangla Bank (DBBL) — Bank Transfer</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#6D5460] mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={form.dbblBankName}
                    onChange={(e) => setForm({ ...form, dbblBankName: e.target.value })}
                    placeholder="Dutch-Bangla Bank PLC"
                    className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#6D5460] mb-1">Account Type</label>
                  <input
                    type="text"
                    value={form.dbblAccountType}
                    onChange={(e) => setForm({ ...form, dbblAccountType: e.target.value })}
                    placeholder="General Savings Account"
                    className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#6D5460] mb-1">DBBL Account Number</label>
                <input
                  type="text"
                  value={form.dbblAccountNumber}
                  onChange={(e) => setForm({ ...form, dbblAccountNumber: e.target.value })}
                  placeholder="1477348995633"
                  className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs text-[#6D5460] mb-1">
                  DBBL Customer Instructions
                </label>
                <textarea
                  rows={3}
                  value={form.dbblInstructions}
                  onChange={(e) => setForm({ ...form, dbblInstructions: e.target.value })}
                  className="w-full p-3 rounded-xl border border-[#EADBCB] bg-white text-sm"
                />
              </div>
            </div>
          </div>
        </>
      )}

      {section === 'delivery' && (
        <>
          <h2 className="font-display text-xl font-semibold border-b border-[#F4E6EC] pb-3 text-[#23131A]">
            Delivery Charges &amp; Logistics
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">
                Inside Dhaka Delivery Charge (৳)
              </label>
              <input
                type="number"
                min={0}
                value={form.insideDhakaCharge}
                onChange={(e) => setForm({ ...form, insideDhakaCharge: Number(e.target.value) })}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">
                Outside Dhaka Delivery Charge (৳)
              </label>
              <input
                type="number"
                min={0}
                value={form.outsideDhakaCharge}
                onChange={(e) => setForm({ ...form, outsideDhakaCharge: Number(e.target.value) })}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">
                Delivery Information Page Content
              </label>
              <textarea
                rows={4}
                value={form.deliveryInfo}
                onChange={(e) => setForm({ ...form, deliveryInfo: e.target.value })}
                className="w-full p-3 rounded-xl border border-[#EADBCB] text-sm"
              />
            </div>
          </div>
        </>
      )}

      {section === 'content' && (
        <>
          <h2 className="font-display text-xl font-semibold border-b border-[#F4E6EC] pb-3 text-[#23131A]">
            Website Content &amp; Policies
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Announcement Bar Text</label>
              <input
                type="text"
                value={form.announcementText}
                onChange={(e) => setForm({ ...form, announcementText: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#5A424D] mb-1">Hero Headline</label>
                <input
                  type="text"
                  value={form.heroHeadline}
                  onChange={(e) => setForm({ ...form, heroHeadline: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5A424D] mb-1">Hero CTA Text</label>
                <input
                  type="text"
                  value={form.heroCtaText}
                  onChange={(e) => setForm({ ...form, heroCtaText: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Hero Subtitle</label>
              <input
                type="text"
                value={form.heroSubtitle}
                onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
              />
            </div>
            <div className="space-y-2 rounded-xl bg-[#FFF9FB] border border-[#EADBCB] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#5A424D]">Hero Banner Image</label>
                <label className="btn-pink-lux inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingAsset ? 'Processing...' : 'Upload Hero Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/*"
                    disabled={uploadingAsset}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleUploadSingleImage(file, (url) => setForm({ ...form, heroImage: url }), 1280);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
              <input
                type="text"
                value={form.heroImage}
                onChange={(e) => setForm({ ...form, heroImage: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Featured Section Title</label>
              <input
                type="text"
                value={form.featuredCollectionTitle}
                onChange={(e) => setForm({ ...form, featuredCollectionTitle: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Exchange &amp; Return Policy</label>
              <textarea
                rows={3}
                value={form.returnPolicy}
                onChange={(e) => setForm({ ...form, returnPolicy: e.target.value })}
                className="w-full p-3 rounded-xl border border-[#EADBCB] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Privacy Policy</label>
              <textarea
                rows={3}
                value={form.privacyPolicy}
                onChange={(e) => setForm({ ...form, privacyPolicy: e.target.value })}
                className="w-full p-3 rounded-xl border border-[#EADBCB] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Terms &amp; Conditions</label>
              <textarea
                rows={3}
                value={form.termsAndConditions}
                onChange={(e) => setForm({ ...form, termsAndConditions: e.target.value })}
                className="w-full p-3 rounded-xl border border-[#EADBCB] text-sm"
              />
            </div>
          </div>
        </>
      )}

      {section === 'store' && (
        <>
          <h2 className="font-display text-xl font-semibold border-b border-[#F4E6EC] pb-3 text-[#23131A]">
            Store Branding &amp; Contact Settings
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Store Name</label>
              <input
                type="text"
                value={form.storeName}
                onChange={(e) => setForm({ ...form, storeName: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Logo Text</label>
              <input
                type="text"
                value={form.logoText}
                onChange={(e) => setForm({ ...form, logoText: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
              />
            </div>
            <div className="sm:col-span-2 space-y-2 rounded-xl bg-[#FFF9FB] border border-[#EADBCB] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#5A424D]">
                  Custom Logo Image (Optional — overrides text logo)
                </label>
                <label className="btn-pink-lux inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingAsset ? 'Processing...' : 'Upload Logo from Phone'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/*"
                    disabled={uploadingAsset}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleUploadSingleImage(file, (url) => setForm({ ...form, logoUrl: url }), 480);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
              <input
                type="text"
                value={form.logoUrl}
                onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                placeholder="https://... or upload logo"
                className="w-full h-10 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">
                WhatsApp Order Number (Intl Format)
              </label>
              <input
                type="text"
                value={form.whatsappNumber}
                onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                placeholder="8801302546021"
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Display Contact Phone</label>
              <input
                type="text"
                value={form.contactPhone}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Contact Email</label>
              <input
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Store Address</label>
              <input
                type="text"
                value={form.storeAddress}
                onChange={(e) => setForm({ ...form, storeAddress: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Facebook URL</label>
              <input
                type="text"
                value={form.facebookUrl}
                onChange={(e) => setForm({ ...form, facebookUrl: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Instagram URL</label>
              <input
                type="text"
                value={form.instagramUrl}
                onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Footer Tagline</label>
              <input
                type="text"
                value={form.footerTagline}
                onChange={(e) => setForm({ ...form, footerTagline: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
              />
            </div>
          </div>

          <div className="border-t border-[#F4E6EC] pt-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#23131A]">Firestore Database Initializer</p>
              <p className="text-xs text-[#6D5460]">
                Publish the starter 10 products, 14 categories, banners, and settings into Firestore.
              </p>
            </div>
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedStarterCatalog}
              className="btn-gold-lux px-4 h-10 rounded-xl text-xs font-semibold disabled:opacity-50"
            >
              {seeding ? 'Syncing...' : 'Sync Starter Catalog to Firestore'}
            </button>
          </div>
        </>
      )}

      {savedNotice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}
      {errorMsg && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{errorMsg}</div>}

      <div className="flex justify-end pt-3 border-t border-[#F4E6EC]">
        <button
          type="submit"
          disabled={saving || uploadingAsset}
          className="btn-pink-lux px-6 h-11 rounded-xl text-xs font-semibold disabled:opacity-50"
        >
          {saving ? 'Publishing...' : 'Save Changes'}
        </button>
      </div>
    </form>
  );
}
