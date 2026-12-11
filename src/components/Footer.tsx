import { useState } from 'react';
import { Link } from 'react-router-dom';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { BLUEPRINT_PATTERNS } from '../lib/validation';
import { useStore } from '../context/StoreContext';

export function Footer() {
  const { settings } = useStore();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!BLUEPRINT_PATTERNS.EMAIL.test(cleaned)) {
      setFeedback({ type: 'err', msg: 'Please enter a valid email address.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await addDoc(collection(db, 'newsletter'), {
        email: cleaned,
        createdAt: serverTimestamp(),
      });
      setEmail('');
      setFeedback({ type: 'ok', msg: 'Subscribed to XH FASHION updates.' });
    } catch {
      setFeedback({ type: 'err', msg: 'Unable to subscribe right now. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="bg-[#23101A] text-[#F2E5EB] border-t border-[#D4B483]/35">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-[#D4B483]/20">
          {/* Brand Column */}
          <div className="space-y-4">
            <Link
              to="/"
              className="inline-block font-display text-2xl font-bold tracking-[0.12em] text-[#F7E7CE]"
            >
              {settings.logoText || 'XH FASHION'}
            </Link>
            <p className="text-sm text-[#D9C4CE] leading-relaxed max-w-xs">
              {settings.footerTagline}
            </p>
            <div className="text-xs text-[#CBB2BF] space-y-1 pt-1">
              <p>WhatsApp &amp; Support: {settings.contactPhone}</p>
              <p>{settings.contactEmail}</p>
              <p>{settings.storeAddress}</p>
            </div>
          </div>

          {/* Shop Links */}
          <div>
            <h3 className="text-xs uppercase tracking-[0.16em] text-[#E6C89B] font-semibold mb-4">
              Collections
            </h3>
            <ul className="space-y-2.5 text-sm text-[#E5D3DC]">
              <li>
                <Link to="/category/drop-shoulder-t-shirts" className="hover:text-[#F472B6] transition-colors">
                  Drop Shoulder T-Shirts
                </Link>
              </li>
              <li>
                <Link to="/category/panjabi" className="hover:text-[#F472B6] transition-colors">
                  Signature Panjabi
                </Link>
              </li>
              <li>
                <Link to="/category/casual-shirts" className="hover:text-[#F472B6] transition-colors">
                  Casual &amp; Formal Shirts
                </Link>
              </li>
              <li>
                <Link to="/category/jeans" className="hover:text-[#F472B6] transition-colors">
                  Denim &amp; Chinos
                </Link>
              </li>
              <li>
                <Link to="/category/womens-fashion" className="hover:text-[#F472B6] transition-colors">
                  Women&apos;s Fashion
                </Link>
              </li>
              <li>
                <Link to="/category/special-offers" className="hover:text-[#F472B6] transition-colors">
                  Special Offers
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Care */}
          <div>
            <h3 className="text-xs uppercase tracking-[0.16em] text-[#E6C89B] font-semibold mb-4">
              Customer Care
            </h3>
            <ul className="space-y-2.5 text-sm text-[#E5D3DC]">
              <li>
                <Link to="/policy/delivery" className="hover:text-[#F472B6] transition-colors">
                  Delivery Information
                </Link>
              </li>
              <li>
                <Link to="/policy/returns" className="hover:text-[#F472B6] transition-colors">
                  Exchange &amp; Return Policy
                </Link>
              </li>
              <li>
                <Link to="/policy/privacy" className="hover:text-[#F472B6] transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/policy/terms" className="hover:text-[#F472B6] transition-colors">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link to="/checkout" className="hover:text-[#F472B6] transition-colors">
                  Checkout
                </Link>
              </li>
            </ul>
          </div>

          {/* Newsletter */}
          <div>
            <h3 className="text-xs uppercase tracking-[0.16em] text-[#E6C89B] font-semibold mb-4">
              Private Newsletter
            </h3>
            <p className="text-sm text-[#D9C4CE] mb-4 leading-relaxed">
              Receive seasonal lookbooks, limited drops, and private release alerts.
            </p>
            <form onSubmit={handleSubscribe} className="space-y-2.5">
              <label htmlFor="footer-newsletter-email" className="sr-only">
                Email address
              </label>
              <input
                id="footer-newsletter-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                className="w-full h-11 px-3.5 rounded-xl bg-[#331826] border border-[#D4B483]/35 text-sm text-white placeholder:text-[#B598A6] focus:outline-none focus:border-[#F472B6]"
              />
              <button
                type="submit"
                disabled={submitting}
                className="btn-pink-lux w-full h-11 rounded-xl text-xs font-semibold uppercase tracking-[0.14em] disabled:opacity-50"
              >
                {submitting ? 'Subscribing...' : 'Subscribe'}
              </button>
              {feedback && (
                <p
                  className={`text-xs ${
                    feedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {feedback.msg}
                </p>
              )}
            </form>

            <div className="flex items-center gap-4 mt-5 text-xs text-[#CBB2BF]">
              {settings.facebookUrl && (
                <a
                  href={settings.facebookUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#F472B6] transition-colors"
                >
                  Facebook
                </a>
              )}
              {settings.instagramUrl && (
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#F472B6] transition-colors"
                >
                  Instagram
                </a>
              )}
              {settings.tiktokUrl && (
                <a
                  href={settings.tiktokUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#F472B6] transition-colors"
                >
                  TikTok
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#B598A6]">
          <p>&copy; {new Date().getFullYear()} {settings.storeName}. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <span>Cash on Delivery · bKash · Nagad</span>
            <Link to="/admin" className="text-[#E6C89B] hover:text-white transition-colors">
              Admin Portal
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
