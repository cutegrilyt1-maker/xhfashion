import { Link, useParams } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

export function InfoPage() {
  const { type } = useParams<{ type: string }>();
  const { settings } = useStore();

  const contentMap: Record<string, { title: string; body: string }> = {
    delivery: {
      title: 'Delivery Information',
      body: settings.deliveryInfo,
    },
    returns: {
      title: 'Exchange & Return Policy',
      body: settings.returnPolicy,
    },
    privacy: {
      title: 'Privacy Policy',
      body: settings.privacyPolicy,
    },
    terms: {
      title: 'Terms & Conditions',
      body: settings.termsAndConditions,
    },
  };

  const entry = contentMap[type || 'delivery'] || contentMap.delivery;

  return (
    <main className="bg-[#FFF9FB] py-14 min-h-[65vh]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-white border border-[#EADBCB] p-8 sm:p-12 space-y-6">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#B08855] font-semibold mb-2">
              {settings.storeName} Policies
            </p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#23131A]">
              {entry.title}
            </h1>
          </div>

          <div className="text-sm sm:text-base text-[#5A424D] leading-relaxed whitespace-pre-line">
            {entry.body}
          </div>

          <div className="pt-6 border-t border-[#EADBCB] flex flex-wrap items-center justify-between gap-4 text-xs text-[#6D5460]">
            <span>WhatsApp Support: {settings.contactPhone}</span>
            <Link to="/shop" className="text-[#D6336C] font-semibold underline underline-offset-4">
              Return to Catalog
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
