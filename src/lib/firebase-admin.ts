import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

function resolveFirebaseProjectId(): string {
  const envProjectId =
    process.env['FIREBASE_PROJECT_ID']?.trim() ||
    process.env['VITE_FIREBASE_PROJECT_ID']?.trim();
  if (envProjectId) return envProjectId;

  return firebaseConfig.projectId;
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: resolveFirebaseProjectId(),
    });

export const adminAuth = getAuth(adminApp);
