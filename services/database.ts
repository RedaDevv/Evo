import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured } from '../firebase';
import {
  ActivityLog,
  BackupRecord,
  DemoRequest,
  Flashcard,
  FlashcardDeck,
  LeaderboardEntry,
  Profile,
  StudySession,
  StudySessionMode,
  StudyTask,
  StudyTemplate,
  Subject,
  TaskPriority,
  TaskStatus,
  TemplateModerationStatus,
  ThemePreference,
  UserPlan,
  UserRole,
} from '../types';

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
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function toMillis(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as any).toMillis === 'function') {
    return (val as any).toMillis();
  }
  return Date.now();
}

function todayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function yesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return todayKey(d);
}

export function translateAuthError(error: any): string {
  const code = error?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Cette adresse e-mail est déjà associée à un compte EVO STUDY.';
    case 'auth/invalid-email':
      return 'Le format de cette adresse e-mail est invalide.';
    case 'auth/weak-password':
      return 'Le mot de passe doit contenir au moins 6 caractères.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Adresse e-mail ou mot de passe incorrect.';
    case 'auth/too-many-requests':
      return 'Trop de tentatives consécutives. Veuillez patienter quelques minutes avant de réessayer.';
    case 'auth/popup-closed-by-user':
      return 'La fenêtre de connexion Google a été fermée avant la validation.';
    case 'auth/network-request-failed':
      return 'Erreur réseau : impossible de joindre le service d’authentification.';
    default:
      return error?.message || 'Une erreur est survenue lors de l’authentification.';
  }
}

export function computeSm2Update(
  card: Pick<Flashcard, 'easeFactor' | 'intervalDays' | 'repetitions'>,
  grade: 1 | 2 | 3 | 4
) {
  // grade: 1=À revoir, 2=Difficile, 3=Bien, 4=Facile
  const qualityMap = { 1: 1, 2: 3, 3: 4, 4: 5 } as const;
  const q = qualityMap[grade];
  let repetitions = card.repetitions;
  let intervalDays = card.intervalDays;
  let easeFactor = card.easeFactor;

  if (q < 3) {
    repetitions = 0;
    intervalDays = 0;
  } else {
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.round(intervalDays * easeFactor);
    }
    repetitions += 1;
  }

  easeFactor = Math.max(1.3, Math.min(5.0, easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))));
  if (grade === 2 && intervalDays > 1) {
    intervalDays = Math.max(1, Math.round(intervalDays * 0.8));
  } else if (grade === 4) {
    intervalDays = Math.max(2, Math.round((intervalDays || 1) * 1.3));
  }

  const nextReviewAt =
    grade === 1
      ? Date.now() + 10 * 60 * 1000
      : Date.now() + intervalDays * 24 * 60 * 60 * 1000;

  return {
    easeFactor: Number(easeFactor.toFixed(2)),
    intervalDays: Math.min(3650, intervalDays),
    repetitions,
    nextReviewAt,
  };
}

function generateDemoCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const suffix = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `EVO-DEMO-${suffix}-2026`;
}

function buildDemoEmailContent(
  req: DemoRequest,
  type: 'APPROVED' | 'REJECTED',
  activationCode?: string,
  expiresAtMs?: number,
  reason?: string
) {
  const expiryStr = expiresAtMs
    ? new Date(expiresAtMs).toLocaleDateString('fr-FR', { dateStyle: 'long' })
    : '';
  if (type === 'APPROVED') {
    const subject = 'EVO STUDY — Votre code d’accès démo Premium';
    const text = `Bonjour ${req.fullName},\n\nVotre demande de démo Premium EVO STUDY a été approuvée.\n\nCode d'activation : ${activationCode}\nE-mail associé : ${req.email}\nCode valable jusqu'au : ${expiryStr}\n\nPour activer votre accès Premium Démo (14 jours) :\n1. Ouvrez EVO STUDY et connectez-vous ou créez un compte avec l'adresse ${req.email}.\n2. Ouvrez l'onglet « Activer un code démo » et saisissez le code ci-dessus.\n\nCordialement,\nL'équipe EVO STUDY`;
    const mailtoHref = `mailto:${encodeURIComponent(req.email)}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(text)}`;
    return { subject, text, mailtoHref, expiryStr };
  }
  const subject = 'EVO STUDY — Réponse à votre demande de démo Premium';
  const text = `Bonjour ${req.fullName},\n\nNous avons examiné votre demande de démo Premium pour EVO STUDY. Elle n'a pas pu être retenue pour le moment.${
    reason ? `\nMotif : ${reason}` : ''
  }\n\nVous pouvez néanmoins utiliser le plan gratuit EVO STUDY dès maintenant en créant un compte.\n\nCordialement,\nL'équipe EVO STUDY`;
  const mailtoHref = `mailto:${encodeURIComponent(req.email)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(text)}`;
  return { subject, text, mailtoHref, expiryStr: '' };
}

export const dbService = {
  async testConnection(): Promise<{ ok: boolean; message?: string }> {
    if (!isFirebaseConfigured || !db) {
      return { ok: false, message: 'Firebase non configuré.' };
    }
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return { ok: true };
    } catch (error) {
      if (error instanceof Error && error.message.includes('the client is offline')) {
        return {
          ok: false,
          message: 'Client hors ligne : vérifiez la connexion réseau ou la configuration Firebase.',
        };
      }
      return { ok: true };
    }
  },

  // ---------------- AUTH ----------------
  async login(email: string, password: string, rememberMe: boolean) {
    await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
    const res = await signInWithEmailAndPassword(auth, email.trim(), password);
    return res.user;
  },

  async signup(fullName: string, email: string, password: string) {
    const res = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(res.user, { displayName: fullName.trim() });
    await sendEmailVerification(res.user);
    return res.user;
  },

  async loginWithGoogle() {
    const res = await signInWithPopup(auth, googleProvider);
    return res.user;
  },

  async resetPassword(email: string) {
    await sendPasswordResetEmail(auth, email.trim());
  },

  async resendVerificationEmail() {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  },

  async reloadCurrentUser() {
    if (auth.currentUser) {
      await reload(auth.currentUser);
      return auth.currentUser;
    }
    return null;
  },

  async logout() {
    await signOut(auth);
  },

  // ---------------- PROFILE & MIGRATION ----------------
  async ensureProfile(user: FirebaseUser): Promise<Profile | null> {
    if (!user.emailVerified) return null;
    const profileRef = doc(db, 'profiles', user.uid);
    const lbRef = doc(db, 'leaderboard', user.uid);
    try {
      const snap = await getDoc(profileRef);
      if (!snap.exists()) {
        const isBootstrap = (user.email || '').toLowerCase() === 'reda.elhajji.43@gmail.com';
        const fullName = (user.displayName || 'Étudiant').slice(0, 120);
        const email = (user.email || '').toLowerCase();
        const role: UserRole = isBootstrap ? 'ADMIN' : 'STUDENT';
        const batch = writeBatch(db);
        batch.set(profileRef, {
          userId: user.uid,
          fullName,
          email,
          role,
          plan: 'FREE',
          demoCodeUsed: null,
          demoRequestId: null,
          demoExpiresAt: null,
          xp: 0,
          streak: 0,
          lastStudyDate: null,
          themePreference: 'light',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(lbRef, {
          userId: user.uid,
          displayName: fullName,
          xp: 0,
          weeklyXp: 0,
          monthlyXp: 0,
          streak: 0,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        // Migrate any legacy tasks from users/{uid}/tasks cleanly
        try {
          const legacyTasksSnap = await getDocs(query(collection(db, 'users', user.uid, 'tasks'), limit(50)));
          if (!legacyTasksSnap.empty) {
            const migrateBatch = writeBatch(db);
            legacyTasksSnap.docs.forEach((legacyDoc) => {
              const d = legacyDoc.data();
              const newTaskRef = doc(collection(db, 'tasks'));
              migrateBatch.set(newTaskRef, {
                userId: user.uid,
                subjectId: null,
                title: String(d.title || 'Tâche importée').slice(0, 200),
                description: d.description ? String(d.description).slice(0, 1000) : null,
                priority:
                  d.priority === 'high' ? 'HIGH' : d.priority === 'low' ? 'LOW' : 'MEDIUM',
                status:
                  d.status === 'done'
                    ? 'DONE'
                    : d.status === 'in_progress'
                    ? 'IN_PROGRESS'
                    : 'TODO',
                dueDate: typeof d.dueDate === 'string' ? d.dueDate.slice(0, 40) : null,
                estimatedMinutes:
                  typeof d.estimatedMinutes === 'number' ? Math.max(0, Math.min(1440, d.estimatedMinutes)) : 30,
                completedAt: typeof d.completedAt === 'number' ? d.completedAt : null,
                createdAt: serverTimestamp(),
              });
            });
            await migrateBatch.commit();
          }
        } catch {
          // Ignore if no legacy data exists
        }

        const freshSnap = await getDoc(profileRef);
        return this.mapProfile(freshSnap.id, freshSnap.data()!);
      }

      const mapped = this.mapProfile(snap.id, snap.data());
      // Auto-expire PREMIUM_DEMO if past demoExpiresAt
      if (mapped.plan === 'PREMIUM_DEMO' && mapped.demoExpiresAt && mapped.demoExpiresAt <= Date.now()) {
        await updateDoc(profileRef, {
          plan: 'FREE',
          demoExpiresAt: null,
          updatedAt: serverTimestamp(),
        });
        await this.logActivity(user.uid, 'DEMO_PLAN_EXPIRED', 'profile', user.uid, 'Expiration automatique de la démo Premium (14 jours).');
        mapped.plan = 'FREE';
        mapped.demoExpiresAt = null;
      }
      return mapped;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `profiles/${user.uid}`);
    }
  },

  mapProfile(id: string, data: Record<string, any>): Profile {
    return {
      id,
      userId: data.userId,
      fullName: data.fullName,
      email: data.email,
      role: data.role,
      plan: data.plan,
      demoCodeUsed: data.demoCodeUsed ?? null,
      demoRequestId: data.demoRequestId ?? null,
      demoExpiresAt: data.demoExpiresAt ?? null,
      xp: Number(data.xp || 0),
      streak: Number(data.streak || 0),
      lastStudyDate: data.lastStudyDate ?? null,
      themePreference: data.themePreference === 'dark' ? 'dark' : 'light',
      createdAt: toMillis(data.createdAt),
      updatedAt: toMillis(data.updatedAt),
    };
  },

  subscribeProfile(userId: string, callback: (profile: Profile) => void) {
    const ref = doc(db, 'profiles', userId);
    return onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          callback(this.mapProfile(snap.id, snap.data()));
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `profiles/${userId}`)
    );
  },

  async updateThemePreference(userId: string, themePreference: ThemePreference) {
    try {
      await updateDoc(doc(db, 'profiles', userId), {
        themePreference,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `profiles/${userId}`);
    }
  },

  async updateProfileName(userId: string, fullName: string) {
    const clean = fullName.trim().slice(0, 120);
    try {
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, { displayName: clean });
      }
      const batch = writeBatch(db);
      batch.update(doc(db, 'profiles', userId), {
        fullName: clean,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'leaderboard', userId), {
        displayName: clean,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await this.logActivity(userId, 'PROFILE_UPDATED', 'profile', userId, `Nom de profil mis à jour : ${clean}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `profiles/${userId}`);
    }
  },

  async awardXpAndStreak(profile: Profile, deltaXp: number, countForStreak: boolean) {
    const newXp = profile.xp + deltaXp;
    const today = todayKey();
    let newStreak = profile.streak;
    let lastStudyDate = profile.lastStudyDate;

    if (countForStreak) {
      if (lastStudyDate === today) {
        newStreak = Math.max(1, profile.streak);
      } else if (lastStudyDate === yesterdayKey()) {
        newStreak = profile.streak + 1;
      } else {
        newStreak = 1;
      }
      lastStudyDate = today;
    }

    try {
      const lbSnap = await getDoc(doc(db, 'leaderboard', profile.userId));
      const prevWeekly = lbSnap.exists() ? Number(lbSnap.data().weeklyXp || 0) : 0;
      const prevMonthly = lbSnap.exists() ? Number(lbSnap.data().monthlyXp || 0) : 0;

      const batch = writeBatch(db);
      batch.update(doc(db, 'profiles', profile.userId), {
        xp: newXp,
        streak: newStreak,
        lastStudyDate: lastStudyDate ?? null,
        updatedAt: serverTimestamp(),
      });
      batch.set(
        doc(db, 'leaderboard', profile.userId),
        {
          userId: profile.userId,
          displayName: profile.fullName,
          xp: newXp,
          weeklyXp: prevWeekly + deltaXp,
          monthlyXp: prevMonthly + deltaXp,
          streak: newStreak,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `profiles/${profile.userId}`);
    }
  },

  // ---------------- DEMO REQUESTS & ACTIVATION ----------------
  async submitDemoRequest(input: {
    fullName: string;
    email: string;
    schoolOrLevel: string;
    objective?: string;
  }) {
    const ref = doc(collection(db, 'demoRequests'));
    const normalizedEmail = input.email.trim().toLowerCase().slice(0, 200);
    const payload = {
      fullName: input.fullName.trim().slice(0, 120),
      email: normalizedEmail,
      schoolOrLevel: input.schoolOrLevel.trim().slice(0, 120),
      objective: input.objective?.trim() ? input.objective.trim().slice(0, 500) : null,
      status: 'PENDING',
      activationCode: null,
      codeExpiresAt: null,
      rejectionReason: null,
      emailSentAt: null,
      usedAt: null,
      usedByUid: null,
      reviewedBy: null,
      reviewedAt: null,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(ref, payload);
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `demoRequests/${ref.id}`);
    }
  },

  subscribeDemoRequests(callback: (items: DemoRequest[]) => void) {
    const q = query(collection(db, 'demoRequests'), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(
      q,
      (snap) => {
        callback(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              fullName: data.fullName,
              email: data.email,
              schoolOrLevel: data.schoolOrLevel,
              objective: data.objective ?? null,
              status: data.status,
              activationCode: data.activationCode ?? null,
              codeExpiresAt: data.codeExpiresAt ?? null,
              rejectionReason: data.rejectionReason ?? null,
              emailSentAt: data.emailSentAt ?? null,
              usedAt: data.usedAt ?? null,
              usedByUid: data.usedByUid ?? null,
              reviewedBy: data.reviewedBy ?? null,
              reviewedAt: data.reviewedAt ?? null,
              createdAt: toMillis(data.createdAt),
            } as DemoRequest;
          })
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'demoRequests')
    );
  },

  async approveDemoRequest(req: DemoRequest, adminUid: string) {
    const activationCode = generateDemoCode();
    const codeExpiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const nowMs = Date.now();
    const emailTemplate = buildDemoEmailContent(req, 'APPROVED', activationCode, codeExpiresAt);

    let emailDispatchedViaServer = false;
    let emailDispatchNote = '';
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (idToken) {
        const res = await fetch('/api/email/send-demo', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            to: req.email,
            fullName: req.fullName,
            type: 'APPROVED',
            activationCode,
            expiresAtIso: emailTemplate.expiryStr,
          }),
        });
        const data = await res.json();
        emailDispatchedViaServer = Boolean(data.sent);
        if (!data.sent) {
          emailDispatchNote =
            data.error ||
            "Service d'envoi serveur non configuré — utilisez le bouton mailto ou la copie directe ci-dessous.";
        }
      }
    } catch {
      emailDispatchNote = 'Envoi automatique indisponible — utilisez le lien mailto ou la copie directe.';
    }

    try {
      await updateDoc(doc(db, 'demoRequests', req.id), {
        status: 'APPROVED',
        activationCode,
        codeExpiresAt,
        rejectionReason: null,
        reviewedBy: adminUid,
        reviewedAt: nowMs,
        emailSentAt: emailDispatchedViaServer ? nowMs : null,
      });
      await this.logActivity(
        adminUid,
        'DEMO_REQUEST_APPROVED',
        'demoRequests',
        req.id,
        `Demande approuvée pour ${req.email} (code ${activationCode})`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `demoRequests/${req.id}`);
    }

    return {
      activationCode,
      codeExpiresAt,
      emailDispatchedViaServer,
      emailDispatchNote,
      ...emailTemplate,
    };
  },

  async markDemoEmailSent(requestId: string) {
    try {
      await updateDoc(doc(db, 'demoRequests', requestId), {
        emailSentAt: Date.now(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `demoRequests/${requestId}`);
    }
  },

  async rejectDemoRequest(req: DemoRequest, adminUid: string, reason: string) {
    const cleanReason = reason.trim().slice(0, 300) || null;
    const nowMs = Date.now();
    const emailTemplate = buildDemoEmailContent(req, 'REJECTED', undefined, undefined, cleanReason || undefined);

    let emailDispatchedViaServer = false;
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (idToken) {
        const res = await fetch('/api/email/send-demo', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            to: req.email,
            fullName: req.fullName,
            type: 'REJECTED',
            rejectionReason: cleanReason,
          }),
        });
        const data = await res.json();
        emailDispatchedViaServer = Boolean(data.sent);
      }
    } catch {
      // Fallback handled in UI via mailto
    }

    try {
      await updateDoc(doc(db, 'demoRequests', req.id), {
        status: 'REJECTED',
        rejectionReason: cleanReason,
        reviewedBy: adminUid,
        reviewedAt: nowMs,
        emailSentAt: emailDispatchedViaServer ? nowMs : null,
      });
      await this.logActivity(
        adminUid,
        'DEMO_REQUEST_REJECTED',
        'demoRequests',
        req.id,
        `Demande refusée pour ${req.email}`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `demoRequests/${req.id}`);
    }

    return { emailDispatchedViaServer, ...emailTemplate };
  },

  async activateDemoCode(profile: Profile, rawCode: string): Promise<number> {
    const code = rawCode.trim().toUpperCase();
    if (!code) {
      throw new Error('Veuillez saisir un code d’activation.');
    }
    const emailLower = profile.email.trim().toLowerCase();
    const q = query(
      collection(db, 'demoRequests'),
      where('email', '==', emailLower),
      limit(25)
    );
    let snap;
    try {
      snap = await getDocs(q);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'demoRequests');
    }
    const matchingDoc = snap.docs.find((d) => String(d.data().activationCode || '').toUpperCase() === code);
    if (!matchingDoc) {
      throw new Error(
        `Aucun code valide trouvé pour l'adresse ${emailLower}. Vérifiez l'orthographe du code ou l'adresse e-mail utilisée.`
      );
    }
    const reqDoc = matchingDoc;
    const data = reqDoc.data();
    if (data.status !== 'APPROVED') {
      throw new Error("Ce code n'est pas au statut approuvé.");
    }
    if (data.usedAt || data.usedByUid) {
      throw new Error('Ce code d’activation a déjà été utilisé.');
    }
    if (!data.codeExpiresAt || data.codeExpiresAt <= Date.now()) {
      throw new Error('Ce code d’activation a expiré (validité de 7 jours dépassée).');
    }

    const demoExpiresAt = Date.now() + 14 * 24 * 60 * 60 * 1000;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'demoRequests', reqDoc.id), {
        usedAt: Date.now(),
        usedByUid: profile.userId,
      });
      batch.update(doc(db, 'profiles', profile.userId), {
        plan: 'PREMIUM_DEMO',
        demoCodeUsed: code,
        demoRequestId: reqDoc.id,
        demoExpiresAt,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await this.logActivity(
        profile.userId,
        'DEMO_CODE_ACTIVATED',
        'profile',
        profile.userId,
        `Accès PREMIUM_DEMO activé jusqu'au ${new Date(demoExpiresAt).toLocaleDateString('fr-FR')} via ${code}`
      );
      return demoExpiresAt;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `profiles/${profile.userId}`);
    }
  },

  // ---------------- SUBJECTS ----------------
  subscribeSubjects(userId: string, callback: (items: Subject[]) => void) {
    const q = query(
      collection(db, 'subjects'),
      where('userId', '==', userId),
      limit(100)
    );
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            name: data.name,
            color: data.color,
            weeklyGoalHours: Number(data.weeklyGoalHours || 4),
            createdAt: toMillis(data.createdAt),
          };
        });
        items.sort((a, b) => b.createdAt - a.createdAt);
        callback(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'subjects')
    );
  },

  async createSubject(userId: string, input: { name: string; color: string; weeklyGoalHours: number }) {
    const ref = doc(collection(db, 'subjects'));
    try {
      await setDoc(ref, {
        userId,
        name: input.name.trim().slice(0, 100),
        color: input.color,
        weeklyGoalHours: Math.max(0.5, Math.min(100, Number(input.weeklyGoalHours) || 4)),
        createdAt: serverTimestamp(),
      });
      await this.logActivity(userId, 'SUBJECT_CREATED', 'subjects', ref.id, `Matière créée : ${input.name.trim()}`);
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `subjects/${ref.id}`);
    }
  },

  async updateSubject(
    userId: string,
    subjectId: string,
    updates: { name: string; color: string; weeklyGoalHours: number }
  ) {
    try {
      await updateDoc(doc(db, 'subjects', subjectId), {
        name: updates.name.trim().slice(0, 100),
        color: updates.color,
        weeklyGoalHours: Math.max(0.5, Math.min(100, Number(updates.weeklyGoalHours) || 4)),
      });
      await this.logActivity(userId, 'SUBJECT_UPDATED', 'subjects', subjectId, `Matière modifiée : ${updates.name.trim()}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `subjects/${subjectId}`);
    }
  },

  async deleteSubject(userId: string, subjectId: string, name: string) {
    try {
      await deleteDoc(doc(db, 'subjects', subjectId));
      await this.logActivity(userId, 'SUBJECT_DELETED', 'subjects', subjectId, `Matière supprimée : ${name}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `subjects/${subjectId}`);
    }
  },

  // ---------------- TASKS ----------------
  subscribeTasks(userId: string, callback: (items: StudyTask[]) => void) {
    const q = query(
      collection(db, 'tasks'),
      where('userId', '==', userId),
      limit(250)
    );
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            subjectId: data.subjectId ?? null,
            title: data.title,
            description: data.description ?? null,
            priority: data.priority,
            status: data.status,
            dueDate: data.dueDate ?? null,
            estimatedMinutes: Number(data.estimatedMinutes || 30),
            completedAt: data.completedAt ?? null,
            createdAt: toMillis(data.createdAt),
          };
        });
        items.sort((a, b) => b.createdAt - a.createdAt);
        callback(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'tasks')
    );
  },

  async createTask(
    userId: string,
    input: {
      subjectId?: string | null;
      title: string;
      description?: string | null;
      priority: TaskPriority;
      status: TaskStatus;
      dueDate?: string | null;
      estimatedMinutes: number;
    }
  ) {
    const ref = doc(collection(db, 'tasks'));
    try {
      await setDoc(ref, {
        userId,
        subjectId: input.subjectId || null,
        title: input.title.trim().slice(0, 200),
        description: input.description?.trim() ? input.description.trim().slice(0, 1000) : null,
        priority: input.priority,
        status: input.status,
        dueDate: input.dueDate || null,
        estimatedMinutes: Math.max(0, Math.min(1440, Number(input.estimatedMinutes) || 30)),
        completedAt: input.status === 'DONE' ? Date.now() : null,
        createdAt: serverTimestamp(),
      });
      await this.logActivity(userId, 'TASK_CREATED', 'tasks', ref.id, `Tâche ajoutée : ${input.title.trim()}`);
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `tasks/${ref.id}`);
    }
  },

  async updateTask(
    profile: Profile,
    task: StudyTask,
    updates: Partial<Pick<StudyTask, 'subjectId' | 'title' | 'description' | 'priority' | 'status' | 'dueDate' | 'estimatedMinutes'>>
  ) {
    const nextStatus = updates.status ?? task.status;
    const becameDone = nextStatus === 'DONE' && task.status !== 'DONE';
    const nextCompletedAt =
      nextStatus === 'DONE' ? task.completedAt || Date.now() : null;

    try {
      await updateDoc(doc(db, 'tasks', task.id), {
        subjectId: updates.subjectId !== undefined ? updates.subjectId || null : task.subjectId,
        title: updates.title !== undefined ? updates.title.trim().slice(0, 200) : task.title,
        description:
          updates.description !== undefined
            ? updates.description?.trim()
              ? updates.description.trim().slice(0, 1000)
              : null
            : task.description,
        priority: updates.priority ?? task.priority,
        status: nextStatus,
        dueDate: updates.dueDate !== undefined ? updates.dueDate || null : task.dueDate,
        estimatedMinutes:
          updates.estimatedMinutes !== undefined
            ? Math.max(0, Math.min(1440, Number(updates.estimatedMinutes) || 0))
            : task.estimatedMinutes,
        completedAt: nextCompletedAt,
      });

      if (becameDone) {
        await this.awardXpAndStreak(profile, 25, true);
        await this.logActivity(
          profile.userId,
          'TASK_COMPLETED',
          'tasks',
          task.id,
          `Tâche terminée (+25 XP) : ${updates.title || task.title}`
        );
      } else {
        await this.logActivity(
          profile.userId,
          'TASK_UPDATED',
          'tasks',
          task.id,
          `Tâche mise à jour : ${updates.title || task.title}`
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `tasks/${task.id}`);
    }
  },

  async deleteTask(userId: string, task: StudyTask) {
    try {
      await deleteDoc(doc(db, 'tasks', task.id));
      await this.logActivity(userId, 'TASK_DELETED', 'tasks', task.id, `Tâche supprimée : ${task.title}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `tasks/${task.id}`);
    }
  },

  // ---------------- FLASHCARD DECKS & CARDS ----------------
  subscribeDecks(userId: string, callback: (items: FlashcardDeck[]) => void) {
    const q = query(
      collection(db, 'flashcardDecks'),
      where('userId', '==', userId),
      limit(100)
    );
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            subjectId: data.subjectId ?? null,
            title: data.title,
            description: data.description ?? null,
            createdAt: toMillis(data.createdAt),
          };
        });
        items.sort((a, b) => b.createdAt - a.createdAt);
        callback(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'flashcardDecks')
    );
  },

  async createDeck(userId: string, input: { subjectId?: string | null; title: string; description?: string | null }) {
    const ref = doc(collection(db, 'flashcardDecks'));
    try {
      await setDoc(ref, {
        userId,
        subjectId: input.subjectId || null,
        title: input.title.trim().slice(0, 120),
        description: input.description?.trim() ? input.description.trim().slice(0, 500) : null,
        createdAt: serverTimestamp(),
      });
      await this.logActivity(userId, 'DECK_CREATED', 'flashcardDecks', ref.id, `Paquet créé : ${input.title.trim()}`);
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `flashcardDecks/${ref.id}`);
    }
  },

  async deleteDeck(userId: string, deck: FlashcardDeck) {
    try {
      await deleteDoc(doc(db, 'flashcardDecks', deck.id));
      await this.logActivity(userId, 'DECK_DELETED', 'flashcardDecks', deck.id, `Paquet supprimé : ${deck.title}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `flashcardDecks/${deck.id}`);
    }
  },

  subscribeFlashcards(userId: string, callback: (items: Flashcard[]) => void) {
    const q = query(
      collection(db, 'flashcards'),
      where('userId', '==', userId),
      limit(500)
    );
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            deckId: data.deckId,
            front: data.front,
            back: data.back,
            tag: data.tag ?? null,
            easeFactor: Number(data.easeFactor || 2.5),
            intervalDays: Number(data.intervalDays || 0),
            repetitions: Number(data.repetitions || 0),
            nextReviewAt: Number(data.nextReviewAt || Date.now()),
            createdAt: toMillis(data.createdAt),
          };
        });
        items.sort((a, b) => b.createdAt - a.createdAt);
        callback(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'flashcards')
    );
  },

  async createFlashcard(
    userId: string,
    input: { deckId: string; front: string; back: string; tag?: string | null }
  ) {
    const ref = doc(collection(db, 'flashcards'));
    try {
      await setDoc(ref, {
        userId,
        deckId: input.deckId,
        front: input.front.trim().slice(0, 2000),
        back: input.back.trim().slice(0, 4000),
        tag: input.tag?.trim() ? input.tag.trim().slice(0, 50) : null,
        easeFactor: 2.5,
        intervalDays: 0,
        repetitions: 0,
        nextReviewAt: Date.now(),
        createdAt: serverTimestamp(),
      });
      await this.logActivity(userId, 'FLASHCARD_CREATED', 'flashcards', ref.id, 'Carte ajoutée');
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `flashcards/${ref.id}`);
    }
  },

  async updateFlashcard(
    userId: string,
    cardId: string,
    input: { front: string; back: string; tag?: string | null }
  ) {
    try {
      await updateDoc(doc(db, 'flashcards', cardId), {
        front: input.front.trim().slice(0, 2000),
        back: input.back.trim().slice(0, 4000),
        tag: input.tag?.trim() ? input.tag.trim().slice(0, 50) : null,
      });
      await this.logActivity(userId, 'FLASHCARD_UPDATED', 'flashcards', cardId, 'Carte modifiée');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `flashcards/${cardId}`);
    }
  },

  async reviewFlashcard(profile: Profile, card: Flashcard, grade: 1 | 2 | 3 | 4) {
    const sm2 = computeSm2Update(card, grade);
    try {
      await updateDoc(doc(db, 'flashcards', card.id), sm2);
      await this.awardXpAndStreak(profile, 10, true);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `flashcards/${card.id}`);
    }
  },

  async deleteFlashcard(userId: string, cardId: string) {
    try {
      await deleteDoc(doc(db, 'flashcards', cardId));
      await this.logActivity(userId, 'FLASHCARD_DELETED', 'flashcards', cardId, 'Carte supprimée');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `flashcards/${cardId}`);
    }
  },

  // ---------------- STUDY SESSIONS ----------------
  subscribeStudySessions(userId: string, callback: (items: StudySession[]) => void) {
    const q = query(
      collection(db, 'studySessions'),
      where('userId', '==', userId),
      limit(400)
    );
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            subjectId: data.subjectId ?? null,
            durationMinutes: Number(data.durationMinutes || 0),
            mode: data.mode,
            startedAt: Number(data.startedAt),
            endedAt: Number(data.endedAt),
            xpEarned: Number(data.xpEarned || 0),
            createdAt: toMillis(data.createdAt),
          };
        });
        items.sort((a, b) => b.startedAt - a.startedAt);
        callback(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'studySessions')
    );
  },

  async recordStudySession(
    profile: Profile,
    input: {
      subjectId?: string | null;
      durationMinutes: number;
      mode: StudySessionMode;
      startedAt: number;
      endedAt: number;
    }
  ) {
    const duration = Math.max(1, Math.min(600, Math.round(input.durationMinutes)));
    const xpEarned = Math.max(10, duration * 2);
    const ref = doc(collection(db, 'studySessions'));
    try {
      await setDoc(ref, {
        userId: profile.userId,
        subjectId: input.subjectId || null,
        durationMinutes: duration,
        mode: input.mode,
        startedAt: input.startedAt,
        endedAt: Math.max(input.startedAt, input.endedAt),
        xpEarned,
        createdAt: serverTimestamp(),
      });
      await this.awardXpAndStreak(profile, xpEarned, true);
      await this.logActivity(
        profile.userId,
        'STUDY_SESSION_COMPLETED',
        'studySessions',
        ref.id,
        `Session ${input.mode} terminée (${duration} min, +${xpEarned} XP)`
      );
      return xpEarned;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studySessions/${ref.id}`);
    }
  },

  // ---------------- TEMPLATES & CLONING ----------------
  subscribeTemplates(profile: Profile, callback: (items: StudyTemplate[]) => void) {
    const isMod = profile.role === 'MODERATOR' || profile.role === 'ADMIN';
    // Public approved templates OR authored by user OR all if moderator/admin
    const q = isMod
      ? query(collection(db, 'templates'), orderBy('createdAt', 'desc'), limit(100))
      : query(
          collection(db, 'templates'),
          where('isPublic', '==', true),
          where('moderationStatus', '==', 'APPROVED'),
          limit(60)
        );
    return onSnapshot(
      q,
      (snap) => {
        callback(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              authorId: data.authorId,
              authorName: data.authorName,
              title: data.title,
              category: data.category,
              description: data.description,
              isPublic: Boolean(data.isPublic),
              moderationStatus: data.moderationStatus,
              subjectPreset: data.subjectPreset,
              tasksPreset: data.tasksPreset || [],
              createdAt: toMillis(data.createdAt),
            };
          })
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'templates')
    );
  },

  async createTemplate(
    profile: Profile,
    input: {
      title: string;
      category: string;
      description: string;
      isPublic: boolean;
      subjectPreset: { name: string; color: string; weeklyGoalHours: number };
      tasksPreset: Array<{ title: string; priority: TaskPriority; estimatedMinutes: number; description?: string }>;
    }
  ) {
    const ref = doc(collection(db, 'templates'));
    const isMod = profile.role === 'MODERATOR' || profile.role === 'ADMIN';
    const moderationStatus: TemplateModerationStatus = isMod || !input.isPublic ? 'APPROVED' : 'PENDING';
    try {
      await setDoc(ref, {
        authorId: profile.userId,
        authorName: profile.fullName,
        title: input.title.trim().slice(0, 120),
        category: input.category.trim().slice(0, 60),
        description: input.description.trim().slice(0, 500),
        isPublic: input.isPublic,
        moderationStatus,
        subjectPreset: input.subjectPreset,
        tasksPreset: input.tasksPreset.slice(0, 20),
        createdAt: serverTimestamp(),
      });
      await this.logActivity(
        profile.userId,
        'TEMPLATE_CREATED',
        'templates',
        ref.id,
        `Template créé : ${input.title.trim()}`
      );
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `templates/${ref.id}`);
    }
  },

  async moderateTemplate(
    moderatorUid: string,
    templateId: string,
    moderationStatus: TemplateModerationStatus,
    isPublic: boolean
  ) {
    try {
      await updateDoc(doc(db, 'templates', templateId), {
        moderationStatus,
        isPublic,
      });
      await this.logActivity(
        moderatorUid,
        'TEMPLATE_MODERATED',
        'templates',
        templateId,
        `Statut template défini à ${moderationStatus}`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `templates/${templateId}`);
    }
  },

  async cloneTemplate(userId: string, tpl: StudyTemplate) {
    const subjectRef = doc(collection(db, 'subjects'));
    const batch = writeBatch(db);
    batch.set(subjectRef, {
      userId,
      name: tpl.subjectPreset.name.slice(0, 100),
      color: tpl.subjectPreset.color || '#4F46E5',
      weeklyGoalHours: Number(tpl.subjectPreset.weeklyGoalHours || 5),
      createdAt: serverTimestamp(),
    });
    tpl.tasksPreset.slice(0, 20).forEach((t) => {
      const taskRef = doc(collection(db, 'tasks'));
      batch.set(taskRef, {
        userId,
        subjectId: subjectRef.id,
        title: t.title.slice(0, 200),
        description: t.description ? t.description.slice(0, 1000) : null,
        priority: t.priority || 'MEDIUM',
        status: 'TODO',
        dueDate: null,
        estimatedMinutes: Number(t.estimatedMinutes || 45),
        completedAt: null,
        createdAt: serverTimestamp(),
      });
    });
    try {
      await batch.commit();
      await this.logActivity(
        userId,
        'TEMPLATE_CLONED',
        'templates',
        tpl.id,
        `Template cloné (${tpl.tasksPreset.length} tâches) : ${tpl.title}`
      );
      return subjectRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'subjects');
    }
  },

  async seedDefaultTemplates(profile: Profile) {
    if (profile.role !== 'ADMIN' && profile.role !== 'MODERATOR') return;
    const starter: Array<{
      title: string;
      category: string;
      description: string;
      subjectPreset: { name: string; color: string; weeklyGoalHours: number };
      tasksPreset: Array<{ title: string; priority: TaskPriority; estimatedMinutes: number }>;
    }> = [
      {
        title: 'Préparation Partiel / Examen Final',
        category: 'Méthodologie',
        description: 'Plan structuré sur 5 étapes : inventaire du cours, fiches, annales et révision espacée.',
        subjectPreset: { name: 'Révisions Examen', color: '#4F46E5', weeklyGoalHours: 8 },
        tasksPreset: [
          { title: 'Cartographier tous les chapitres au programme', priority: 'HIGH', estimatedMinutes: 45 },
          { title: 'Rédiger les fiches de synthèse des notions clés', priority: 'HIGH', estimatedMinutes: 90 },
          { title: 'Résoudre deux sujets d’annales en conditions réelles', priority: 'MEDIUM', estimatedMinutes: 120 },
          { title: 'Corriger les erreurs et créer un paquet de flashcards', priority: 'MEDIUM', estimatedMinutes: 45 },
        ],
      },
      {
        title: 'Mémoire & Projet de Recherche',
        category: 'Rédaction académique',
        description: 'Cadre complet de la revue bibliographique jusqu’à la relecture finale.',
        subjectPreset: { name: 'Projet de Recherche', color: '#0F766E', weeklyGoalHours: 6 },
        tasksPreset: [
          { title: 'Définir la problématique et 3 hypothèses', priority: 'HIGH', estimatedMinutes: 60 },
          { title: 'Compiler et ficher 10 références académiques', priority: 'HIGH', estimatedMinutes: 120 },
          { title: 'Rédiger le plan détaillé section par section', priority: 'MEDIUM', estimatedMinutes: 60 },
          { title: 'Relire la mise en forme et les citations', priority: 'LOW', estimatedMinutes: 45 },
        ],
      },
      {
        title: 'Module Algorithmique & Structures de Données',
        category: 'Informatique',
        description: 'Série d’exercices progressifs et implémentations de référence.',
        subjectPreset: { name: 'Algorithmique', color: '#0369A1', weeklyGoalHours: 6 },
        tasksPreset: [
          { title: 'Revoir les complexités temporelles et spatiales', priority: 'HIGH', estimatedMinutes: 45 },
          { title: 'Implémenter arbres binaires et parcours BFS/DFS', priority: 'HIGH', estimatedMinutes: 90 },
          { title: 'Résoudre 5 problèmes de programmation dynamique', priority: 'MEDIUM', estimatedMinutes: 120 },
        ],
      },
    ];
    for (const item of starter) {
      await this.createTemplate(profile, { ...item, isPublic: true });
    }
  },

  // ---------------- LEADERBOARD ----------------
  subscribeLeaderboard(callback: (items: LeaderboardEntry[]) => void) {
    const q = query(collection(db, 'leaderboard'), orderBy('xp', 'desc'), limit(50));
    return onSnapshot(
      q,
      (snap) => {
        callback(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: data.userId,
              displayName: data.displayName,
              xp: Number(data.xp || 0),
              weeklyXp: Number(data.weeklyXp || 0),
              monthlyXp: Number(data.monthlyXp || 0),
              streak: Number(data.streak || 0),
              updatedAt: toMillis(data.updatedAt),
            };
          })
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'leaderboard')
    );
  },

  // ---------------- ACTIVITY LOGS ----------------
  subscribeActivityLogs(userId: string, callback: (items: ActivityLog[]) => void) {
    const q = query(
      collection(db, 'activityLogs'),
      where('userId', '==', userId),
      limit(150)
    );
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            action: data.action,
            entityType: data.entityType,
            entityId: data.entityId ?? null,
            details: data.details,
            createdAt: toMillis(data.createdAt),
          };
        });
        items.sort((a, b) => b.createdAt - a.createdAt);
        callback(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'activityLogs')
    );
  },

  async logActivity(
    userId: string,
    action: string,
    entityType: string,
    entityId: string | null,
    details: string
  ) {
    const ref = doc(collection(db, 'activityLogs'));
    try {
      await setDoc(ref, {
        userId,
        action: action.slice(0, 80),
        entityType: entityType.slice(0, 50),
        entityId: entityId ? entityId.slice(0, 128) : null,
        details: details.slice(0, 300),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking audit log failure shouldn't crash primary operation
    }
  },

  // ---------------- BACKUPS & EXPORT / IMPORT ----------------
  subscribeBackups(userId: string, callback: (items: BackupRecord[]) => void) {
    const q = query(
      collection(db, 'backups'),
      where('userId', '==', userId),
      limit(30)
    );
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            label: data.label,
            counts: data.counts,
            snapshot: data.snapshot,
            createdAt: toMillis(data.createdAt),
          };
        });
        items.sort((a, b) => b.createdAt - a.createdAt);
        callback(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'backups')
    );
  },

  async createBackupSnapshot(
    userId: string,
    label: string,
    data: {
      subjects: Subject[];
      tasks: StudyTask[];
      decks: FlashcardDeck[];
      flashcards: Flashcard[];
      sessions: StudySession[];
    }
  ) {
    const ref = doc(collection(db, 'backups'));
    const snapshot = {
      version: 1,
      exportedAt: Date.now(),
      subjects: data.subjects.slice(0, 100).map(({ userId: _u, ...rest }) => rest),
      tasks: data.tasks.slice(0, 250).map(({ userId: _u, ...rest }) => rest),
      flashcardDecks: data.decks.slice(0, 100).map(({ userId: _u, ...rest }) => rest),
      flashcards: data.flashcards.slice(0, 500).map(({ userId: _u, ...rest }) => rest),
      studySessions: data.sessions.slice(0, 400).map(({ userId: _u, ...rest }) => rest),
    };
    const counts = {
      subjects: snapshot.subjects.length,
      tasks: snapshot.tasks.length,
      decks: snapshot.flashcardDecks.length,
      flashcards: snapshot.flashcards.length,
      sessions: snapshot.studySessions.length,
    };
    try {
      await setDoc(ref, {
        userId,
        label: label.trim().slice(0, 120) || `Sauvegarde ${new Date().toLocaleDateString('fr-FR')}`,
        counts,
        snapshot,
        createdAt: serverTimestamp(),
      });
      await this.logActivity(userId, 'BACKUP_CREATED', 'backups', ref.id, `Instantané créé : ${label}`);
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `backups/${ref.id}`);
    }
  },

  async restoreWorkspaceSnapshot(
    userId: string,
    rawSnapshot: BackupRecord['snapshot']
  ) {
    if (!rawSnapshot || typeof rawSnapshot !== 'object') {
      throw new Error('Format de sauvegarde invalide.');
    }
    const subjects = Array.isArray(rawSnapshot.subjects) ? rawSnapshot.subjects.slice(0, 50) : [];
    const tasks = Array.isArray(rawSnapshot.tasks) ? rawSnapshot.tasks.slice(0, 150) : [];
    const decks = Array.isArray(rawSnapshot.flashcardDecks) ? rawSnapshot.flashcardDecks.slice(0, 50) : [];
    const cards = Array.isArray(rawSnapshot.flashcards) ? rawSnapshot.flashcards.slice(0, 200) : [];

    const subjectIdMap = new Map<string, string>();
    const deckIdMap = new Map<string, string>();
    const batch = writeBatch(db);

    for (const s of subjects) {
      if (!s || typeof s.name !== 'string') continue;
      const newRef = doc(collection(db, 'subjects'));
      if (s.id) subjectIdMap.set(s.id, newRef.id);
      batch.set(newRef, {
        userId,
        name: String(s.name).slice(0, 100),
        color: typeof s.color === 'string' ? s.color.slice(0, 20) : '#4F46E5',
        weeklyGoalHours: Number(s.weeklyGoalHours) || 4,
        createdAt: serverTimestamp(),
      });
    }

    for (const t of tasks) {
      if (!t || typeof t.title !== 'string') continue;
      const newRef = doc(collection(db, 'tasks'));
      const mappedSubjectId = t.subjectId ? subjectIdMap.get(t.subjectId) || null : null;
      batch.set(newRef, {
        userId,
        subjectId: mappedSubjectId,
        title: String(t.title).slice(0, 200),
        description: t.description ? String(t.description).slice(0, 1000) : null,
        priority: t.priority === 'HIGH' || t.priority === 'LOW' ? t.priority : 'MEDIUM',
        status:
          t.status === 'IN_PROGRESS' || t.status === 'REVIEW' || t.status === 'DONE'
            ? t.status
            : 'TODO',
        dueDate: typeof t.dueDate === 'string' ? t.dueDate.slice(0, 40) : null,
        estimatedMinutes: Math.max(0, Math.min(1440, Number(t.estimatedMinutes) || 30)),
        completedAt: typeof t.completedAt === 'number' ? t.completedAt : null,
        createdAt: serverTimestamp(),
      });
    }

    for (const d of decks) {
      if (!d || typeof d.title !== 'string') continue;
      const newRef = doc(collection(db, 'flashcardDecks'));
      if (d.id) deckIdMap.set(d.id, newRef.id);
      const mappedSubjectId = d.subjectId ? subjectIdMap.get(d.subjectId) || null : null;
      batch.set(newRef, {
        userId,
        subjectId: mappedSubjectId,
        title: String(d.title).slice(0, 120),
        description: d.description ? String(d.description).slice(0, 500) : null,
        createdAt: serverTimestamp(),
      });
    }

    for (const c of cards) {
      if (!c || typeof c.front !== 'string' || typeof c.back !== 'string' || !c.deckId) continue;
      const mappedDeckId = deckIdMap.get(c.deckId);
      if (!mappedDeckId) continue;
      const newRef = doc(collection(db, 'flashcards'));
      batch.set(newRef, {
        userId,
        deckId: mappedDeckId,
        front: String(c.front).slice(0, 2000),
        back: String(c.back).slice(0, 4000),
        tag: c.tag ? String(c.tag).slice(0, 50) : null,
        easeFactor: Math.max(1.3, Math.min(5.0, Number(c.easeFactor) || 2.5)),
        intervalDays: Math.max(0, Math.min(3650, Number(c.intervalDays) || 0)),
        repetitions: Math.max(0, Math.min(10000, Number(c.repetitions) || 0)),
        nextReviewAt: Number(c.nextReviewAt) || Date.now(),
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      await this.logActivity(
        userId,
        'BACKUP_RESTORED',
        'backups',
        null,
        `Restauration importée (${subjects.length} matières, ${tasks.length} tâches, ${decks.length} paquets)`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'backups');
    }
  },

  // ---------------- ADMIN RBAC ----------------
  async listAllProfiles(): Promise<Profile[]> {
    try {
      const snap = await getDocs(query(collection(db, 'profiles'), orderBy('createdAt', 'desc'), limit(200)));
      return snap.docs.map((d) => this.mapProfile(d.id, d.data()));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'profiles');
    }
  },

  async updateUserRoleAndPlan(
    adminUid: string,
    targetUserId: string,
    updates: { role?: UserRole; plan?: UserPlan }
  ) {
    try {
      await updateDoc(doc(db, 'profiles', targetUserId), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      await this.logActivity(
        adminUid,
        'ADMIN_PROFILE_UPDATED',
        'profiles',
        targetUserId,
        `Mise à jour RBAC/Plan (${updates.role || '-'} / ${updates.plan || '-'})`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `profiles/${targetUserId}`);
    }
  },
};
