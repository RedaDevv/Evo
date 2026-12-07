import React from 'react';
import { Database, AlertTriangle } from 'lucide-react';
import { firebaseConfigError, firebaseConfigSummary } from '../../firebase';

export const ConfigErrorScreen: React.FC = () => {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex items-center justify-center p-6">
      <div className="max-w-xl w-full bg-[var(--surface)] border border-[var(--border)] rounded-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 flex items-center justify-center text-red-600 dark:text-red-400 shrink-0">
            <AlertTriangle size={20} />
          </div>
          <div>
            <h1 className="font-display text-lg font-bold text-[var(--text)]">
              Configuration Firebase requise
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              {firebaseConfigError ||
                'La base de données Cloud Firestore et Firebase Authentication ne sont pas configurées.'}
            </p>
          </div>
        </div>

        <div className="p-4 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] space-y-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
            <Database size={14} /> État de la configuration détectée
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[var(--text-muted)] pt-1">
            <span>Project ID : {firebaseConfigSummary.projectId}</span>
            <span>Database ID : {firebaseConfigSummary.databaseId}</span>
          </div>
        </div>

        <div className="space-y-2 text-xs text-[var(--text-muted)] leading-relaxed">
          <p className="font-semibold text-[var(--text)]">
            Actions requises pour activer EVO STUDY :
          </p>
          <p>
            1. Vérifiez la présence de <span className="font-mono">firebase-applet-config.json</span> ou définissez{' '}
            <span className="font-mono">VITE_FIREBASE_API_KEY</span>,{' '}
            <span className="font-mono">VITE_FIREBASE_AUTH_DOMAIN</span>,{' '}
            <span className="font-mono">VITE_FIREBASE_PROJECT_ID</span> et{' '}
            <span className="font-mono">VITE_FIREBASE_APP_ID</span> dans votre environnement.
          </p>
          <p>
            2. Déployez les règles de sécurité <span className="font-mono">firestore.rules</span> sur votre projet
            Firebase.
          </p>
        </div>
      </div>
    </div>
  );
};
