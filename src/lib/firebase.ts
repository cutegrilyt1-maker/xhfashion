import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported } from 'firebase/analytics';
import { getAuth } from 'firebase/auth';
import { doc, getDocFromServer, initializeFirestore } from 'firebase/firestore';

export const FIREBASE_PROJECT_ID =
  import.meta.env.VITE_FIREBASE_PROJECT_ID || 'xh-fashion-fba51';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCtyYXcAzNpt5y_aVevuEQVJUvaVRovdtk',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'xh-fashion-fba51.firebaseapp.com',
  projectId: FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'xh-fashion-fba51.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '424829050842',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:424829050842:web:61593018c4547db3b22ae3',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-43CFJJ8W2T',
};

const app = initializeApp(firebaseConfig);

const customDatabaseId = import.meta.env.VITE_FIREBASE_DATABASE_ID;
export const db = customDatabaseId
  ? initializeFirestore(app, { experimentalAutoDetectLongPolling: true }, customDatabaseId)
  : initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
export const auth = getAuth(app);

if (typeof window !== 'undefined') {
  void isAnalyticsSupported()
    .then((supported) => {
      if (supported) {
        getAnalytics(app);
      }
    })
    .catch(() => {
      // Ignore analytics initialization errors when blocked by browser privacy settings
    });
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function checkFirestoreHealth(): Promise<{ connected: boolean; reason?: string }> {
  try {
    await getDocFromServer(doc(db, 'settings', 'public'));
    return { connected: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
      // Server responded with rules check -> Firestore database is live and reachable
      return { connected: true };
    }
    if (msg.includes('does not exist') || msg.includes('not-found') || msg.includes('NOT_FOUND')) {
      return {
        connected: false,
        reason: `The (default) Firestore database does not exist yet in "${FIREBASE_PROJECT_ID}". Click "Open Console" → Create database.`,
      };
    }
    if (msg.includes('the client is offline') || msg.includes('unavailable')) {
      return {
        connected: false,
        reason: `Cloud Firestore on project "${FIREBASE_PROJECT_ID}" is offline or its (default) database has not been created yet.`,
      };
    }
    return { connected: false, reason: msg };
  }
}

export async function withFirestoreTimeout<T>(
  promise: Promise<T>,
  timeoutMs = 6000,
  actionLabel = 'Firestore request'
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new Error(
              `FIRESTORE_TIMEOUT: ${actionLabel} timed out because Cloud Firestore (${FIREBASE_PROJECT_ID}) is offline or its (default) database is not created yet.`
            )
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
