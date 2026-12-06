import { initializeApp, FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, Auth } from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';
import firebaseAppletConfig from './firebase-applet-config.json';

interface FirebaseConfigShape {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
}

const rawConfig: FirebaseConfigShape = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || (firebaseAppletConfig as FirebaseConfigShape).apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || (firebaseAppletConfig as FirebaseConfigShape).authDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || (firebaseAppletConfig as FirebaseConfigShape).projectId,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || (firebaseAppletConfig as FirebaseConfigShape).storageBucket,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || (firebaseAppletConfig as FirebaseConfigShape).messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || (firebaseAppletConfig as FirebaseConfigShape).appId,
  firestoreDatabaseId:
    import.meta.env.VITE_FIREBASE_DATABASE_ID || (firebaseAppletConfig as FirebaseConfigShape).firestoreDatabaseId,
};

export const isFirebaseConfigured = Boolean(
  rawConfig.apiKey &&
    rawConfig.authDomain &&
    rawConfig.projectId &&
    rawConfig.appId &&
    rawConfig.projectId !== 'remixed-project-id'
);

export const firebaseConfigSummary = {
  projectId: rawConfig.projectId || 'Non configuré',
  databaseId: rawConfig.firestoreDatabaseId || '(default)',
  authDomain: rawConfig.authDomain || 'Non configuré',
};

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let configError: string | null = null;

if (isFirebaseConfigured) {
  try {
    app = initializeApp(rawConfig as Record<string, string>);
    authInstance = getAuth(app);
    dbInstance = rawConfig.firestoreDatabaseId
      ? getFirestore(app, rawConfig.firestoreDatabaseId)
      : getFirestore(app);
  } catch (err) {
    configError = err instanceof Error ? err.message : 'Erreur lors de l’initialisation Firebase.';
  }
} else {
  configError =
    'La configuration Firebase est absente ou incomplète (firebase-applet-config.json ou variables VITE_FIREBASE_*).';
}

export const firebaseConfigError = configError;
export const auth = authInstance as Auth;
export const db = dbInstance as Firestore;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});
