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
  AssessmentType,
  BackupRecord,
  DemoRequest,
  FeedbackCategory,
  FeedbackStatus,
  Flashcard,
  FlashcardDeck,
  GradeEntry,
  LeaderboardEntry,
  PaymentMethod,
  PaymentRecord,
  Profile,
  ProfileCustomization,
  ScheduleBlock,
  StudyNote,
  StudySession,
  StudySessionMode,
  StudyTask,
  StudyTemplate,
  Subject,
  SubscriptionCycle,
  TaskPriority,
  TaskStatus,
  TaskType,
  TemplateModerationStatus,
  ThemePreference,
  UserFeedback,
  UserPlan,
  UserRole,
} from '../types';
import { DEFAULT_CUSTOMIZATION, isPremiumActive, mergeCustomization } from './planFeatures';

export const BOOTSTRAP_ADMIN_EMAIL = 'reda.elhajji.43@gmail.com';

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
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const part1 = Array.from(bytes.slice(0, 4), (b) => alphabet[b % alphabet.length]).join('');
  const part2 = Array.from(bytes.slice(4, 8), (b) => alphabet[b % alphabet.length]).join('');
  return `EVO-DEMO-${part1}-${part2}`;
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
    const text = `Bonjour ${req.fullName},\n\nVotre demande de démo Premium EVO STUDY a été approuvée.\n\nCode d'activation : ${activationCode}\nE-mail associé : ${req.email}\nCode valable jusqu'au : ${expiryStr}\n\nPour activer votre accès Premium Démo (${req.demoDurationDays || 14} jours) :\n1. Ouvrez EVO STUDY et connectez-vous ou créez un compte avec l'adresse ${req.email}.\n2. Ouvrez l'onglet « Activer un code démo » et saisissez le code ci-dessus.\n\nCordialement,\nL'équipe EVO STUDY`;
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

function buildAdminDemoAlertMailto(input: {
  requestId: string;
  fullName: string;
  email: string;
  schoolOrLevel: string;
  objective?: string;
  adminReviewUrl: string;
}) {
  const subject = `EVO STUDY — Demande démo Premium (${input.fullName})`;
  const body = [
    'Nouvelle demande de démo Premium EVO STUDY :',
    '',
    `Référence : ${input.requestId}`,
    `Nom complet : ${input.fullName}`,
    `E-mail : ${input.email}`,
    `Établissement / Niveau : ${input.schoolOrLevel}`,
    `Objectif : ${input.objective?.trim() || 'Non précisé'}`,
    '',
    `Accepter ou refuser la demande : ${input.adminReviewUrl}`,
  ].join('\n');
  return `mailto:${encodeURIComponent(BOOTSTRAP_ADMIN_EMAIL)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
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

  async signup(fullName: string, email: string, password: string, schoolLevel?: string) {
    const res = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(res.user, { displayName: fullName.trim() });
    if (schoolLevel?.trim()) {
      try {
        localStorage.setItem(`evo_pending_level_${res.user.uid}`, schoolLevel.trim().slice(0, 120));
      } catch {
        // ignore
      }
    }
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

  // ---------------- PROFILE & BOOTSTRAP ADMIN ----------------
  async ensureProfile(user: FirebaseUser): Promise<Profile | null> {
    if (!user.emailVerified) return null;
    const profileRef = doc(db, 'profiles', user.uid);
    const lbRef = doc(db, 'leaderboard', user.uid);
    const emailLower = (user.email || '').toLowerCase();
    const isBootstrap = emailLower === BOOTSTRAP_ADMIN_EMAIL;

    try {
      const snap = await getDoc(profileRef);
      if (!snap.exists()) {
        let pendingLevel = '';
        try {
          pendingLevel = localStorage.getItem(`evo_pending_level_${user.uid}`) || '';
          localStorage.removeItem(`evo_pending_level_${user.uid}`);
        } catch {
          pendingLevel = '';
        }

        const fullName = (user.displayName || 'Étudiant').slice(0, 120);
        const role: UserRole = isBootstrap ? 'ADMIN' : 'STUDENT';
        const batch = writeBatch(db);
        batch.set(profileRef, {
          userId: user.uid,
          fullName,
          email: emailLower,
          schoolLevel: pendingLevel.slice(0, 120),
          role,
          plan: 'FREE',
          subscriptionCycle: null,
          demoCodeUsed: null,
          demoRequestId: null,
          demoExpiresAt: null,
          customization: DEFAULT_CUSTOMIZATION,
          aiQuotaUsed: 0,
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

        // Migrate any legacy tasks from users/{uid}/tasks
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
                type: 'HOMEWORK',
                priority: d.priority === 'high' ? 'HIGH' : d.priority === 'low' ? 'LOW' : 'MEDIUM',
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
          // ignore if no legacy data
        }

        const freshSnap = await getDoc(profileRef);
        return this.mapProfile(freshSnap.id, freshSnap.data()!);
      }

      const mapped = this.mapProfile(snap.id, snap.data());

      // Auto-promote bootstrap admin if existing record had STUDENT
      if (isBootstrap && mapped.role !== 'ADMIN') {
        await updateDoc(profileRef, {
          role: 'ADMIN',
          updatedAt: serverTimestamp(),
        });
        mapped.role = 'ADMIN';
      }

      // Auto-expire PREMIUM_DEMO after 14 days
      if (mapped.plan === 'PREMIUM_DEMO' && mapped.demoExpiresAt && mapped.demoExpiresAt <= Date.now()) {
        await updateDoc(profileRef, {
          plan: 'FREE',
          demoExpiresAt: null,
          updatedAt: serverTimestamp(),
        });
        await this.logActivity(
          user.uid,
          'ADMIN',
          'DEMO_PLAN_EXPIRED',
          'profile',
          user.uid,
          'Expiration automatique de la démo Premium (14 jours).'
        );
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
      schoolLevel: data.schoolLevel || '',
      role: data.role,
      plan: data.plan,
      subscriptionCycle:
        data.subscriptionCycle === 'MONTHLY' || data.subscriptionCycle === 'ANNUAL'
          ? data.subscriptionCycle
          : null,
      demoCodeUsed: data.demoCodeUsed ?? null,
      demoRequestId: data.demoRequestId ?? null,
      demoExpiresAt: data.demoExpiresAt ?? null,
      customization: data.customization ? mergeCustomization(data.customization) : DEFAULT_CUSTOMIZATION,
      aiQuotaUsed: Number(data.aiQuotaUsed || 0),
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

  async updateCustomization(userId: string, customization: ProfileCustomization) {
    try {
      await updateDoc(doc(db, 'profiles', userId), {
        customization,
        updatedAt: serverTimestamp(),
      });
      await this.logActivity(
        userId,
        'ADMIN',
        'CUSTOMIZATION_UPDATED',
        'profiles',
        userId,
        `Personnalisation enregistrée (${customization.accentPalette}, ${customization.activeLayoutName})`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `profiles/${userId}`);
    }
  },

  async incrementAiQuota(userId: string, currentCount: number) {
    try {
      await updateDoc(doc(db, 'profiles', userId), {
        aiQuotaUsed: Math.max(0, Math.min(100000, currentCount + 1)),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // non-blocking
    }
  },

  async updateProfileInfo(userId: string, fullName: string, schoolLevel: string) {
    const cleanName = fullName.trim().slice(0, 120);
    const cleanLevel = schoolLevel.trim().slice(0, 120);
    try {
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, { displayName: cleanName });
      }
      const batch = writeBatch(db);
      batch.update(doc(db, 'profiles', userId), {
        fullName: cleanName,
        schoolLevel: cleanLevel,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'leaderboard', userId), {
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await this.logActivity(userId, 'AUTH', 'PROFILE_UPDATED', 'profile', userId, `Profil mis à jour : ${cleanName}`);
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
      const existingDisplayName = lbSnap.exists() ? String(lbSnap.data().displayName || '') : '';
      const lbDisplayName =
        existingDisplayName === 'Étudiant anonyme' ? 'Étudiant anonyme' : profile.fullName;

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
          displayName: lbDisplayName,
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

  // ---------------- DEMO REQUESTS & ADMIN ALERT ----------------
  async submitDemoRequest(input: {
    fullName: string;
    email: string;
    schoolOrLevel: string;
    objective?: string;
  }) {
    const ref = doc(collection(db, 'demoRequests'));
    const normalizedEmail = input.email.trim().toLowerCase().slice(0, 200);
    const cleanName = input.fullName.trim().slice(0, 120);
    const cleanSchool = input.schoolOrLevel.trim().slice(0, 120);
    const cleanObjective = input.objective?.trim() ? input.objective.trim().slice(0, 500) : null;
    const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const adminReviewUrl = `${appOrigin}/?admin=demo-requests`;

    // Trigger notification email to reda.elhajji.43@gmail.com
    let adminNotifiedViaServer = false;
    try {
      const res = await fetch('/api/email/notify-admin-demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId: ref.id,
          fullName: cleanName,
          email: normalizedEmail,
          schoolOrLevel: cleanSchool,
          objective: cleanObjective || '',
          appOrigin,
        }),
      });
      const data = await res.json();
      adminNotifiedViaServer = Boolean(data.sent);
    } catch {
      adminNotifiedViaServer = false;
    }

    const payload = {
      fullName: cleanName,
      email: normalizedEmail,
      schoolOrLevel: cleanSchool,
      objective: cleanObjective,
      status: 'PENDING',
      activationCode: null,
      codeExpiresAt: null,
      demoDurationDays: 14,
      rejectionReason: null,
      adminNotifiedAt: adminNotifiedViaServer ? Date.now() : null,
      emailSentAt: null,
      usedAt: null,
      usedByUid: null,
      reviewedBy: null,
      reviewedAt: null,
      createdAt: serverTimestamp(),
    };

    try {
      await setDoc(ref, payload);
      return {
        id: ref.id,
        adminNotifiedViaServer,
        adminReviewUrl,
        adminMailtoHref: buildAdminDemoAlertMailto({
          requestId: ref.id,
          fullName: cleanName,
          email: normalizedEmail,
          schoolOrLevel: cleanSchool,
          objective: cleanObjective || undefined,
          adminReviewUrl,
        }),
      };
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
              demoDurationDays: Number(data.demoDurationDays || 14),
              rejectionReason: data.rejectionReason ?? null,
              adminNotifiedAt: data.adminNotifiedAt ?? null,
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
        demoDurationDays: req.demoDurationDays || 14,
        rejectionReason: null,
        reviewedBy: adminUid,
        reviewedAt: nowMs,
        emailSentAt: emailDispatchedViaServer ? nowMs : null,
      });
      await this.logActivity(
        adminUid,
        'ADMIN',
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
        'ADMIN',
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
    const q = query(collection(db, 'demoRequests'), where('email', '==', emailLower), limit(25));
    let snap;
    try {
      snap = await getDocs(q);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'demoRequests');
    }
    const reqDoc = snap.docs.find((d) => String(d.data().activationCode || '').toUpperCase() === code);
    if (!reqDoc) {
      throw new Error(
        `Aucun code valide trouvé pour l'adresse ${emailLower}. Vérifiez l'orthographe du code ou l'adresse e-mail utilisée.`
      );
    }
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

    const durationDays = Number(data.demoDurationDays || 14);
    const demoExpiresAt = Date.now() + durationDays * 24 * 60 * 60 * 1000;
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
        'ADMIN',
        'DEMO_CODE_ACTIVATED',
        'profile',
        profile.userId,
        `Accès PREMIUM_DEMO activé (${durationDays} j) via ${code}`
      );
      return demoExpiresAt;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `profiles/${profile.userId}`);
    }
  },

  // ---------------- SUBJECTS ----------------
  subscribeSubjects(userId: string, callback: (items: Subject[]) => void) {
    const q = query(collection(db, 'subjects'), where('userId', '==', userId), limit(100));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            name: data.name,
            coefficient: Number(data.coefficient ?? 1),
            color: data.color,
            targetAverage: Number(data.targetAverage ?? 15),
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

  async createSubject(
    userId: string,
    input: {
      name: string;
      coefficient?: number;
      color: string;
      targetAverage?: number;
      weeklyGoalHours: number;
    }
  ) {
    const ref = doc(collection(db, 'subjects'));
    const coefficient = Math.max(0.5, Math.min(20, Number(input.coefficient) || 1));
    const targetAverage = Math.max(0, Math.min(20, Number(input.targetAverage ?? 15)));
    try {
      await setDoc(ref, {
        userId,
        name: input.name.trim().slice(0, 100),
        coefficient,
        color: input.color,
        targetAverage,
        weeklyGoalHours: Math.max(0.5, Math.min(100, Number(input.weeklyGoalHours) || 4)),
        createdAt: serverTimestamp(),
      });
      await this.logActivity(
        userId,
        'DEVOIRS',
        'SUBJECT_CREATED',
        'subjects',
        ref.id,
        `Matière créée : ${input.name.trim()} (coeff. ${coefficient})`
      );
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `subjects/${ref.id}`);
    }
  },

  async updateSubject(
    userId: string,
    subjectId: string,
    updates: {
      name: string;
      coefficient: number;
      color: string;
      targetAverage: number;
      weeklyGoalHours: number;
    }
  ) {
    const coefficient = Math.max(0.5, Math.min(20, Number(updates.coefficient) || 1));
    const targetAverage = Math.max(0, Math.min(20, Number(updates.targetAverage ?? 15)));
    try {
      await updateDoc(doc(db, 'subjects', subjectId), {
        name: updates.name.trim().slice(0, 100),
        coefficient,
        color: updates.color,
        targetAverage,
        weeklyGoalHours: Math.max(0.5, Math.min(100, Number(updates.weeklyGoalHours) || 4)),
      });
      await this.logActivity(
        userId,
        'DEVOIRS',
        'SUBJECT_UPDATED',
        'subjects',
        subjectId,
        `Matière modifiée : ${updates.name.trim()}`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `subjects/${subjectId}`);
    }
  },

  async deleteSubject(userId: string, subjectId: string, name: string) {
    try {
      await deleteDoc(doc(db, 'subjects', subjectId));
      await this.logActivity(userId, 'DEVOIRS', 'SUBJECT_DELETED', 'subjects', subjectId, `Matière supprimée : ${name}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `subjects/${subjectId}`);
    }
  },

  async duplicateSubject(userId: string, sub: Subject) {
    return this.createSubject(userId, {
      name: `${sub.name} (copie)`.slice(0, 100),
      coefficient: sub.coefficient,
      color: sub.color,
      targetAverage: sub.targetAverage,
      weeklyGoalHours: sub.weeklyGoalHours,
    });
  },

  // ---------------- GRADES (NOTES DE CLASSE) ----------------
  subscribeGrades(userId: string, callback: (items: GradeEntry[]) => void) {
    const q = query(collection(db, 'grades'), where('userId', '==', userId), limit(500));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data();
          const aType = data.assessmentType;
          return {
            id: d.id,
            userId: data.userId,
            subjectId: data.subjectId,
            title: data.title,
            assessmentType:
              aType === 'DM' || aType === 'TP' || aType === 'INTERRO' || aType === 'EXAM' ? aType : 'DS',
            score: Number(data.score),
            maxScore: Number(data.maxScore || 20),
            coefficient: Number(data.coefficient || 1),
            period: data.period || 'Semestre 1',
            date: data.date || '',
            notes: data.notes ?? null,
            createdAt: toMillis(data.createdAt),
          };
        });
        items.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
        callback(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'grades')
    );
  },

  async createGrade(
    profile: Profile,
    input: {
      subjectId: string;
      title: string;
      assessmentType?: AssessmentType;
      score: number;
      maxScore: number;
      coefficient: number;
      period: string;
      date: string;
      notes?: string | null;
    }
  ) {
    const ref = doc(collection(db, 'grades'));
    const maxScore = Math.max(1, Math.min(1000, Number(input.maxScore) || 20));
    const score = Math.max(0, Math.min(maxScore, Number(input.score) || 0));
    const coefficient = Math.max(0.1, Math.min(50, Number(input.coefficient) || 1));
    try {
      await setDoc(ref, {
        userId: profile.userId,
        subjectId: input.subjectId,
        title: input.title.trim().slice(0, 140),
        assessmentType: input.assessmentType || 'DS',
        score,
        maxScore,
        coefficient,
        period: input.period.trim().slice(0, 60) || 'Semestre 1',
        date: input.date.trim().slice(0, 30) || todayKey(),
        notes: input.notes?.trim() ? input.notes.trim().slice(0, 800) : null,
        createdAt: serverTimestamp(),
      });
      await this.awardXpAndStreak(profile, 5, false);
      await this.logActivity(
        profile.userId,
        'NOTES',
        'GRADE_CREATED',
        'grades',
        ref.id,
        `Note ajoutée : ${input.title.trim()} (${score}/${maxScore})`
      );
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `grades/${ref.id}`);
    }
  },

  async updateGrade(
    userId: string,
    gradeId: string,
    updates: {
      subjectId: string;
      title: string;
      assessmentType?: AssessmentType;
      score: number;
      maxScore: number;
      coefficient: number;
      period: string;
      date: string;
      notes?: string | null;
    }
  ) {
    const maxScore = Math.max(1, Math.min(1000, Number(updates.maxScore) || 20));
    const score = Math.max(0, Math.min(maxScore, Number(updates.score) || 0));
    const coefficient = Math.max(0.1, Math.min(50, Number(updates.coefficient) || 1));
    try {
      await updateDoc(doc(db, 'grades', gradeId), {
        subjectId: updates.subjectId,
        title: updates.title.trim().slice(0, 140),
        assessmentType: updates.assessmentType || 'DS',
        score,
        maxScore,
        coefficient,
        period: updates.period.trim().slice(0, 60) || 'Semestre 1',
        date: updates.date.trim().slice(0, 30) || todayKey(),
        notes: updates.notes?.trim() ? updates.notes.trim().slice(0, 800) : null,
      });
      await this.logActivity(
        userId,
        'NOTES',
        'GRADE_UPDATED',
        'grades',
        gradeId,
        `Note modifiée : ${updates.title.trim()} (${score}/${maxScore})`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `grades/${gradeId}`);
    }
  },

  async deleteGrade(userId: string, grade: GradeEntry) {
    try {
      await deleteDoc(doc(db, 'grades', grade.id));
      await this.logActivity(userId, 'NOTES', 'GRADE_DELETED', 'grades', grade.id, `Note supprimée : ${grade.title}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `grades/${grade.id}`);
    }
  },

  // ---------------- TASKS ----------------
  subscribeTasks(userId: string, callback: (items: StudyTask[]) => void) {
    const q = query(collection(db, 'tasks'), where('userId', '==', userId), limit(250));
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
            type: (data.type as TaskType) || 'HOMEWORK',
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
      type?: TaskType;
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
        type: input.type || 'HOMEWORK',
        priority: input.priority,
        status: input.status,
        dueDate: input.dueDate || null,
        estimatedMinutes: Math.max(0, Math.min(1440, Number(input.estimatedMinutes) || 30)),
        completedAt: input.status === 'DONE' ? Date.now() : null,
        createdAt: serverTimestamp(),
      });
      await this.logActivity(userId, 'DEVOIRS', 'TASK_CREATED', 'tasks', ref.id, `Devoir/Tâche ajouté : ${input.title.trim()}`);
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `tasks/${ref.id}`);
    }
  },

  async updateTask(
    profile: Profile,
    task: StudyTask,
    updates: Partial<
      Pick<StudyTask, 'subjectId' | 'title' | 'description' | 'type' | 'priority' | 'status' | 'dueDate' | 'estimatedMinutes'>
    >
  ) {
    const nextStatus = updates.status ?? task.status;
    const becameDone = nextStatus === 'DONE' && task.status !== 'DONE';
    const nextCompletedAt = nextStatus === 'DONE' ? task.completedAt || Date.now() : null;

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
        type: updates.type ?? task.type ?? 'HOMEWORK',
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
          'DEVOIRS',
          'TASK_COMPLETED',
          'tasks',
          task.id,
          `Terminé (+25 XP) : ${updates.title || task.title}`
        );
      } else {
        await this.logActivity(
          profile.userId,
          'DEVOIRS',
          'TASK_UPDATED',
          'tasks',
          task.id,
          `Mis à jour : ${updates.title || task.title}`
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `tasks/${task.id}`);
    }
  },

  async deleteTask(userId: string, task: StudyTask) {
    try {
      await deleteDoc(doc(db, 'tasks', task.id));
      await this.logActivity(userId, 'DEVOIRS', 'TASK_DELETED', 'tasks', task.id, `Supprimé : ${task.title}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `tasks/${task.id}`);
    }
  },

  async duplicateTask(userId: string, task: StudyTask) {
    return this.createTask(userId, {
      subjectId: task.subjectId,
      title: `${task.title} (copie)`.slice(0, 200),
      description: task.description,
      type: task.type || 'HOMEWORK',
      priority: task.priority,
      status: 'TODO',
      dueDate: task.dueDate,
      estimatedMinutes: task.estimatedMinutes,
    });
  },

  async clearCompletedTasks(userId: string, completedTasks: StudyTask[]): Promise<number> {
    const targets = completedTasks.filter((t) => t.status === 'DONE').slice(0, 450);
    if (targets.length === 0) return 0;
    try {
      const batch = writeBatch(db);
      targets.forEach((t) => {
        batch.delete(doc(db, 'tasks', t.id));
      });
      await batch.commit();
      await this.logActivity(
        userId,
        'DEVOIRS',
        'TASKS_CLEARED_DONE',
        'tasks',
        null,
        `${targets.length} tâche(s) terminée(s) nettoyée(s)`
      );
      return targets.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'tasks');
    }
  },

  // ---------------- STUDY NOTES (FICHES DE COURS) ----------------
  subscribeStudyNotes(userId: string, callback: (items: StudyNote[]) => void) {
    const q = query(collection(db, 'studyNotes'), where('userId', '==', userId), limit(250));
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
            content: data.content,
            tags: Array.isArray(data.tags) ? data.tags : [],
            updatedAt: toMillis(data.updatedAt),
            createdAt: toMillis(data.createdAt),
          };
        });
        items.sort((a, b) => b.updatedAt - a.updatedAt);
        callback(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'studyNotes')
    );
  },

  async createStudyNote(
    userId: string,
    input: { subjectId?: string | null; title: string; content: string; tags: string[] }
  ) {
    const ref = doc(collection(db, 'studyNotes'));
    const cleanTags = input.tags
      .map((t) => t.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 10);
    try {
      await setDoc(ref, {
        userId,
        subjectId: input.subjectId || null,
        title: input.title.trim().slice(0, 160),
        content: input.content.trim().slice(0, 25000),
        tags: cleanTags,
        updatedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
      await this.logActivity(userId, 'FICHES', 'NOTE_CREATED', 'studyNotes', ref.id, `Fiche créée : ${input.title.trim()}`);
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studyNotes/${ref.id}`);
    }
  },

  async updateStudyNote(
    userId: string,
    noteId: string,
    updates: { subjectId?: string | null; title: string; content: string; tags: string[] }
  ) {
    const cleanTags = updates.tags
      .map((t) => t.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 10);
    try {
      await updateDoc(doc(db, 'studyNotes', noteId), {
        subjectId: updates.subjectId || null,
        title: updates.title.trim().slice(0, 160),
        content: updates.content.trim().slice(0, 25000),
        tags: cleanTags,
        updatedAt: serverTimestamp(),
      });
      await this.logActivity(userId, 'FICHES', 'NOTE_UPDATED', 'studyNotes', noteId, `Fiche modifiée : ${updates.title.trim()}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studyNotes/${noteId}`);
    }
  },

  async deleteStudyNote(userId: string, note: StudyNote) {
    try {
      await deleteDoc(doc(db, 'studyNotes', note.id));
      await this.logActivity(userId, 'FICHES', 'NOTE_DELETED', 'studyNotes', note.id, `Fiche supprimée : ${note.title}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studyNotes/${note.id}`);
    }
  },

  // ---------------- FLASHCARD DECKS & CARDS ----------------
  subscribeDecks(userId: string, callback: (items: FlashcardDeck[]) => void) {
    const q = query(collection(db, 'flashcardDecks'), where('userId', '==', userId), limit(100));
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
      await this.logActivity(userId, 'FICHES', 'DECK_CREATED', 'flashcardDecks', ref.id, `Paquet créé : ${input.title.trim()}`);
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `flashcardDecks/${ref.id}`);
    }
  },

  async deleteDeck(userId: string, deck: FlashcardDeck) {
    try {
      await deleteDoc(doc(db, 'flashcardDecks', deck.id));
      await this.logActivity(userId, 'FICHES', 'DECK_DELETED', 'flashcardDecks', deck.id, `Paquet supprimé : ${deck.title}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `flashcardDecks/${deck.id}`);
    }
  },

  subscribeFlashcards(userId: string, callback: (items: Flashcard[]) => void) {
    const q = query(collection(db, 'flashcards'), where('userId', '==', userId), limit(500));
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
      await this.logActivity(userId, 'FICHES', 'FLASHCARD_CREATED', 'flashcards', ref.id, 'Carte ajoutée');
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
      await this.logActivity(userId, 'FICHES', 'FLASHCARD_UPDATED', 'flashcards', cardId, 'Carte modifiée');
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
      await this.logActivity(userId, 'FICHES', 'FLASHCARD_DELETED', 'flashcards', cardId, 'Carte supprimée');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `flashcards/${cardId}`);
    }
  },

  async resetDeckProgress(userId: string, deck: FlashcardDeck, deckCards: Flashcard[]): Promise<number> {
    if (deckCards.length === 0) return 0;
    const now = Date.now();
    try {
      for (let i = 0; i < deckCards.length; i += 450) {
        const chunk = deckCards.slice(i, i + 450);
        const batch = writeBatch(db);
        chunk.forEach((card) => {
          batch.update(doc(db, 'flashcards', card.id), {
            easeFactor: 2.5,
            intervalDays: 0,
            repetitions: 0,
            nextReviewAt: now,
          });
        });
        await batch.commit();
      }
      await this.logActivity(
        userId,
        'FICHES',
        'DECK_PROGRESS_RESET',
        'flashcardDecks',
        deck.id,
        `Progression SM-2 réinitialisée pour ${deck.title} (${deckCards.length} carte(s))`
      );
      return deckCards.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `flashcardDecks/${deck.id}`);
    }
  },

  // ---------------- STUDY SESSIONS ----------------
  subscribeStudySessions(userId: string, callback: (items: StudySession[]) => void) {
    const q = query(collection(db, 'studySessions'), where('userId', '==', userId), limit(400));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            subjectId: data.subjectId ?? null,
            chapterLabel: data.chapterLabel ?? null,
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
      chapterLabel?: string | null;
      durationMinutes: number;
      mode: StudySessionMode;
      startedAt: number;
      endedAt: number;
    }
  ) {
    const duration = Math.max(1, Math.min(600, Math.round(input.durationMinutes)));
    const xpEarned = Math.max(10, duration * 2);
    const cleanChapter = input.chapterLabel?.trim() ? input.chapterLabel.trim().slice(0, 140) : null;
    const ref = doc(collection(db, 'studySessions'));
    try {
      await setDoc(ref, {
        userId: profile.userId,
        subjectId: input.subjectId || null,
        chapterLabel: cleanChapter,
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
        'FOCUS',
        'STUDY_SESSION_COMPLETED',
        'studySessions',
        ref.id,
        `Session ${input.mode} terminée (${duration} min, +${xpEarned} XP)${cleanChapter ? ` — ${cleanChapter}` : ''}`
      );
      return xpEarned;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studySessions/${ref.id}`);
    }
  },

  async deleteStudySession(userId: string, sessionId: string) {
    try {
      await deleteDoc(doc(db, 'studySessions', sessionId));
      await this.logActivity(userId, 'FOCUS', 'STUDY_SESSION_DELETED', 'studySessions', sessionId, 'Session Focus supprimée');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studySessions/${sessionId}`);
    }
  },

  // ---------------- TEMPLATES & CLONING ----------------
  subscribeTemplates(profile: Profile, callback: (items: StudyTemplate[]) => void) {
    const isMod = profile.role === 'MODERATOR' || profile.role === 'ADMIN';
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
      subjectPreset: { name: string; color: string; weeklyGoalHours: number; coefficient?: number; targetAverage?: number };
      tasksPreset: Array<{ title: string; type?: TaskType; priority: TaskPriority; estimatedMinutes: number; description?: string }>;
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
        'DEVOIRS',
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
        'ADMIN',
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
      coefficient: Math.max(0.5, Math.min(20, Number(tpl.subjectPreset.coefficient || 1))),
      color: tpl.subjectPreset.color || '#C96442',
      targetAverage: Math.max(0, Math.min(20, Number(tpl.subjectPreset.targetAverage ?? 15))),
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
        type: t.type || 'REVISION',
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
        'DEVOIRS',
        'TEMPLATE_CLONED',
        'templates',
        tpl.id,
        `Modèle cloné (${tpl.tasksPreset.length} tâches) : ${tpl.title}`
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
      subjectPreset: { name: string; color: string; weeklyGoalHours: number; coefficient: number; targetAverage: number };
      tasksPreset: Array<{ title: string; type: TaskType; priority: TaskPriority; estimatedMinutes: number }>;
    }> = [
      {
        title: 'Préparer un DS en 5 jours',
        category: 'Méthodologie',
        description: 'Plan progressif sur 5 jours : synthèse de cours, exercices types, annales chronométrées et fiches.',
        subjectPreset: { name: 'Préparation DS', color: '#C96442', weeklyGoalHours: 6, coefficient: 2, targetAverage: 15 },
        tasksPreset: [
          { title: 'Jour 1 : Relire le cours et lister les notions clés', type: 'REVISION', priority: 'HIGH', estimatedMinutes: 45 },
          { title: 'Jour 2 : Rédiger la fiche de formules et théorèmes', type: 'REVISION', priority: 'HIGH', estimatedMinutes: 60 },
          { title: 'Jour 3 : Refaire les TD et exercices corrigés', type: 'HOMEWORK', priority: 'MEDIUM', estimatedMinutes: 90 },
          { title: 'Jour 4 : Faire un sujet type en conditions d’examen', type: 'EXAM', priority: 'HIGH', estimatedMinutes: 90 },
          { title: 'Jour 5 : Réviser les points d’erreur sur flashcards', type: 'REVISION', priority: 'MEDIUM', estimatedMinutes: 30 },
        ],
      },
      {
        title: 'Semaine de révision d’examens',
        category: 'Examens',
        description: 'Organisation complète d’une semaine intensive de partiels ou concours blancs.',
        subjectPreset: { name: 'Session Examens', color: '#0F766E', weeklyGoalHours: 12, coefficient: 3, targetAverage: 14 },
        tasksPreset: [
          { title: 'Cartographier tous les chapitres par priorité', type: 'REVISION', priority: 'HIGH', estimatedMinutes: 45 },
          { title: 'Résoudre deux sujets d’annales corrigés', type: 'EXAM', priority: 'HIGH', estimatedMinutes: 120 },
          { title: 'Session intensive de flashcards SRS', type: 'REVISION', priority: 'MEDIUM', estimatedMinutes: 45 },
          { title: 'Vérifier les attendus méthodologiques et le barème', type: 'EXAM', priority: 'LOW', estimatedMinutes: 30 },
        ],
      },
      {
        title: 'Fiche de chapitre complète',
        category: 'Synthèse',
        description: 'Routine rapide pour transformer un nouveau chapitre en fiche de cours et jeu de cartes.',
        subjectPreset: { name: 'Cours & Synthèse', color: '#0369A1', weeklyGoalHours: 4, coefficient: 1, targetAverage: 15 },
        tasksPreset: [
          { title: 'Extraire définitions, formules et exemples du chapitre', type: 'REVISION', priority: 'MEDIUM', estimatedMinutes: 45 },
          { title: 'Rédiger la fiche structurée dans Fiches de cours', type: 'PROJECT', priority: 'MEDIUM', estimatedMinutes: 45 },
          { title: 'Créer 10 flashcards questions-réponses', type: 'REVISION', priority: 'LOW', estimatedMinutes: 30 },
        ],
      },
    ];
    for (const item of starter) {
      await this.createTemplate(profile, { ...item, isPublic: true });
    }
  },

  // ---------------- LEADERBOARD ----------------
  subscribeLeaderboard(callback: (items: LeaderboardEntry[]) => void) {
    const q = query(
      collection(db, 'leaderboard'),
      where('xp', '>=', 0),
      orderBy('xp', 'desc'),
      limit(50)
    );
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

  async updateLeaderboardDisplayName(userId: string, displayName: string) {
    const clean = displayName.trim().slice(0, 120) || 'Étudiant';
    try {
      await updateDoc(doc(db, 'leaderboard', userId), {
        displayName: clean,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `leaderboard/${userId}`);
    }
  },

  // ---------------- ACTIVITY LOGS ----------------
  subscribeActivityLogs(userId: string, callback: (items: ActivityLog[]) => void) {
    const q = query(collection(db, 'activityLogs'), where('userId', '==', userId), limit(150));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            category: data.category || data.entityType || 'SYSTEME',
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
    category: string,
    action: string,
    entityType: string,
    entityId: string | null,
    details: string
  ) {
    const ref = doc(collection(db, 'activityLogs'));
    try {
      await setDoc(ref, {
        userId,
        category: category.slice(0, 50),
        action: action.slice(0, 80),
        entityType: entityType.slice(0, 50),
        entityId: entityId ? entityId.slice(0, 128) : null,
        details: details.slice(0, 300),
        createdAt: serverTimestamp(),
      });
    } catch {
      // non-blocking
    }
  },

  // ---------------- BACKUPS & EXPORT / IMPORT ----------------
  subscribeBackups(userId: string, callback: (items: BackupRecord[]) => void) {
    const q = query(collection(db, 'backups'), where('userId', '==', userId), limit(30));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            label: data.label,
            counts: {
              subjects: Number(data.counts?.subjects || 0),
              grades: Number(data.counts?.grades || 0),
              tasks: Number(data.counts?.tasks || 0),
              notes: Number(data.counts?.notes || 0),
              decks: Number(data.counts?.decks || 0),
              flashcards: Number(data.counts?.flashcards || 0),
              sessions: Number(data.counts?.sessions || 0),
            },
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
    profileOrUserId: Profile | string,
    label: string,
    data: {
      subjects: Subject[];
      grades: GradeEntry[];
      tasks: StudyTask[];
      notes: StudyNote[];
      decks: FlashcardDeck[];
      flashcards: Flashcard[];
      sessions: StudySession[];
      existingCount?: number;
    }
  ) {
    const userId = typeof profileOrUserId === 'string' ? profileOrUserId : profileOrUserId.userId;
    const ref = doc(collection(db, 'backups'));
    const snapshot = {
      version: 2,
      exportedAt: Date.now(),
      subjects: data.subjects.slice(0, 100).map(({ userId: _u, ...rest }) => rest),
      grades: data.grades.slice(0, 300).map(({ userId: _u, ...rest }) => rest),
      tasks: data.tasks.slice(0, 250).map(({ userId: _u, ...rest }) => rest),
      studyNotes: data.notes.slice(0, 150).map(({ userId: _u, ...rest }) => rest),
      flashcardDecks: data.decks.slice(0, 100).map(({ userId: _u, ...rest }) => rest),
      flashcards: data.flashcards.slice(0, 500).map(({ userId: _u, ...rest }) => rest),
      studySessions: data.sessions.slice(0, 400).map(({ userId: _u, ...rest }) => rest),
    };
    const counts = {
      subjects: snapshot.subjects.length,
      grades: snapshot.grades.length,
      tasks: snapshot.tasks.length,
      notes: snapshot.studyNotes.length,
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
      await this.logActivity(userId, 'SAUVEGARDE', 'BACKUP_CREATED', 'backups', ref.id, `Instantané créé : ${label}`);
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `backups/${ref.id}`);
    }
  },

  async deleteBackupSnapshot(userId: string, backupId: string) {
    try {
      await deleteDoc(doc(db, 'backups', backupId));
      await this.logActivity(userId, 'SAUVEGARDE', 'BACKUP_DELETED', 'backups', backupId, 'Instantané supprimé');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `backups/${backupId}`);
    }
  },

  async restoreWorkspaceSnapshot(userId: string, rawSnapshot: BackupRecord['snapshot']) {
    if (!rawSnapshot || typeof rawSnapshot !== 'object') {
      throw new Error('Format de sauvegarde invalide.');
    }
    const subjects = Array.isArray(rawSnapshot.subjects) ? rawSnapshot.subjects.slice(0, 40) : [];
    const grades = Array.isArray(rawSnapshot.grades) ? rawSnapshot.grades.slice(0, 120) : [];
    const tasks = Array.isArray(rawSnapshot.tasks) ? rawSnapshot.tasks.slice(0, 120) : [];
    const notes = Array.isArray(rawSnapshot.studyNotes) ? rawSnapshot.studyNotes.slice(0, 60) : [];
    const decks = Array.isArray(rawSnapshot.flashcardDecks) ? rawSnapshot.flashcardDecks.slice(0, 40) : [];
    const cards = Array.isArray(rawSnapshot.flashcards) ? rawSnapshot.flashcards.slice(0, 120) : [];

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
        coefficient: Math.max(0.5, Math.min(20, Number(s.coefficient) || 1)),
        color: typeof s.color === 'string' ? s.color.slice(0, 20) : '#C96442',
        targetAverage: Math.max(0, Math.min(20, Number(s.targetAverage ?? 15))),
        weeklyGoalHours: Number(s.weeklyGoalHours) || 4,
        createdAt: serverTimestamp(),
      });
    }

    for (const g of grades) {
      if (!g || typeof g.title !== 'string' || !g.subjectId) continue;
      const mappedSubjectId = subjectIdMap.get(g.subjectId);
      if (!mappedSubjectId) continue;
      const newRef = doc(collection(db, 'grades'));
      const maxScore = Math.max(1, Math.min(1000, Number(g.maxScore) || 20));
      const score = Math.max(0, Math.min(maxScore, Number(g.score) || 0));
      batch.set(newRef, {
        userId,
        subjectId: mappedSubjectId,
        title: String(g.title).slice(0, 140),
        score,
        maxScore,
        coefficient: Math.max(0.1, Math.min(50, Number(g.coefficient) || 1)),
        period: String(g.period || 'Semestre 1').slice(0, 60),
        date: String(g.date || todayKey()).slice(0, 30),
        notes: g.notes ? String(g.notes).slice(0, 800) : null,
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
        type:
          t.type === 'EXAM' || t.type === 'REVISION' || t.type === 'PROJECT' ? t.type : 'HOMEWORK',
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

    for (const n of notes) {
      if (!n || typeof n.title !== 'string' || typeof n.content !== 'string') continue;
      const newRef = doc(collection(db, 'studyNotes'));
      const mappedSubjectId = n.subjectId ? subjectIdMap.get(n.subjectId) || null : null;
      const cleanTags = Array.isArray(n.tags)
        ? n.tags.map((tag) => String(tag).trim().slice(0, 40)).filter(Boolean).slice(0, 10)
        : [];
      batch.set(newRef, {
        userId,
        subjectId: mappedSubjectId,
        title: String(n.title).slice(0, 160),
        content: String(n.content).slice(0, 25000),
        tags: cleanTags,
        updatedAt: serverTimestamp(),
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
        'SAUVEGARDE',
        'BACKUP_RESTORED',
        'backups',
        null,
        `Restauration (${subjects.length} matières, ${grades.length} notes, ${tasks.length} tâches, ${notes.length} fiches)`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'backups');
    }
  },

  async clearUserWorkspaceForReplace(userId: string) {
    const cols = ['flashcards', 'flashcardDecks', 'studyNotes', 'tasks', 'grades', 'subjects'] as const;
    try {
      for (const colName of cols) {
        const snap = await getDocs(query(collection(db, colName), where('userId', '==', userId), limit(450)));
        if (snap.empty) continue;
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'workspace');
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
        'ADMIN',
        'ADMIN_PROFILE_UPDATED',
        'profiles',
        targetUserId,
        `Mise à jour RBAC/Plan (${updates.role || '-'} / ${updates.plan || '-'})`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `profiles/${targetUserId}`);
    }
  },

  // ---------------- SCHEDULE BATCH APPLICATION ----------------
  async applyScheduleToTasks(userId: string, blocks: ScheduleBlock[]) {
    const batch = writeBatch(db);
    const selected = blocks.slice(0, 25);
    selected.forEach((b) => {
      const ref = doc(collection(db, 'tasks'));
      batch.set(ref, {
        userId,
        subjectId: b.subjectId || null,
        title: `${b.title} (${b.startTime})`.slice(0, 200),
        description: b.rationale ? b.rationale.slice(0, 1000) : null,
        type: b.taskType || 'REVISION',
        priority: b.priority || 'MEDIUM',
        status: 'TODO',
        dueDate: b.date,
        estimatedMinutes: Math.max(15, Math.min(240, b.durationMinutes)),
        completedAt: null,
        createdAt: serverTimestamp(),
      });
    });
    try {
      await batch.commit();
      await this.logActivity(
        userId,
        'PLANNING',
        'SCHEDULE_APPLIED',
        'tasks',
        null,
        `Planning appliqué : ${selected.length} bloc(s) ajouté(s) aux tâches`
      );
      return selected.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'tasks');
    }
  },

  // ---------------- MOROCCO PAYMENTS (MAD) ----------------
  mapPayment(id: string, data: Record<string, any>): PaymentRecord {
    return {
      id,
      userId: data.userId,
      userEmail: data.userEmail,
      fullName: data.fullName,
      planType: 'PREMIUM',
      billingCycle: data.billingCycle === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY',
      amountMad: Number(data.amountMad || 49),
      paymentMethod: data.paymentMethod,
      orderReference: data.orderReference,
      proofReference: data.proofReference ?? null,
      status: data.status,
      receiptNumber: data.receiptNumber ?? null,
      rejectionReason: data.rejectionReason ?? null,
      createdAt: toMillis(data.createdAt),
      validatedAt: data.validatedAt ?? null,
      validatedBy: data.validatedBy ?? null,
    };
  },

  subscribeUserPayments(userId: string, callback: (items: PaymentRecord[]) => void) {
    const q = query(collection(db, 'payments'), where('userId', '==', userId), limit(50));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => this.mapPayment(d.id, d.data()));
        items.sort((a, b) => b.createdAt - a.createdAt);
        callback(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'payments')
    );
  },

  subscribeAllPayments(callback: (items: PaymentRecord[]) => void) {
    const q = query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(150));
    return onSnapshot(
      q,
      (snap) => {
        callback(snap.docs.map((d) => this.mapPayment(d.id, d.data())));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'payments')
    );
  },

  async createPaymentOrder(
    profile: Profile,
    input: {
      billingCycle: SubscriptionCycle;
      paymentMethod: PaymentMethod;
      proofReference?: string;
    }
  ) {
    const ref = doc(collection(db, 'payments'));
    const amountMad = input.billingCycle === 'ANNUAL' ? 390 : 49;
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const bytes = new Uint8Array(2);
    crypto.getRandomValues(bytes);
    const suffix = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const orderReference = `EVO-MA-${dateStamp}-${suffix}`;
    const cleanProof = input.proofReference?.trim() ? input.proofReference.trim().slice(0, 300) : null;

    try {
      await setDoc(ref, {
        userId: profile.userId,
        userEmail: profile.email,
        fullName: profile.fullName,
        planType: 'PREMIUM',
        billingCycle: input.billingCycle,
        amountMad,
        paymentMethod: input.paymentMethod,
        orderReference,
        proofReference: cleanProof,
        status: 'PENDING_VERIFICATION',
        receiptNumber: null,
        rejectionReason: null,
        createdAt: serverTimestamp(),
        validatedAt: null,
        validatedBy: null,
      });
      await this.logActivity(
        profile.userId,
        'PAIEMENT',
        'PAYMENT_ORDER_CREATED',
        'payments',
        ref.id,
        `Commande ${orderReference} (${amountMad} MAD — ${input.paymentMethod})`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `payments/${ref.id}`);
    }

    let adminNotifiedViaServer = false;
    const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (idToken) {
        const res = await fetch('/api/email/notify-admin-payment', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            orderReference,
            billingCycle: input.billingCycle,
            amountMad,
            paymentMethod: input.paymentMethod,
            proofReference: cleanProof || 'En attente de justificatif',
            fullName: profile.fullName,
            appOrigin,
          }),
        });
        const data = await res.json();
        adminNotifiedViaServer = Boolean(data.sent);
      }
    } catch {
      adminNotifiedViaServer = false;
    }

    const mailtoHref = `mailto:${encodeURIComponent(BOOTSTRAP_ADMIN_EMAIL)}?subject=${encodeURIComponent(
      `EVO STUDY — Validation paiement ${orderReference} (${amountMad} MAD)`
    )}&body=${encodeURIComponent(
      `Bonjour,\n\nJe viens de soumettre la commande ${orderReference} (${amountMad} MAD, ${input.paymentMethod}).\nCompte : ${profile.email}\nRéférence justificatif : ${cleanProof || 'À préciser'}\n`
    )}`;

    return {
      id: ref.id,
      orderReference,
      amountMad,
      adminNotifiedViaServer,
      mailtoHref,
    };
  },

  async validatePaymentOrder(adminUid: string, payment: PaymentRecord) {
    const receiptNumber = `REC-${payment.orderReference}`;
    const nowMs = Date.now();
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'payments', payment.id), {
        status: 'PAID',
        receiptNumber,
        rejectionReason: null,
        validatedAt: nowMs,
        validatedBy: adminUid,
      });
      batch.update(doc(db, 'profiles', payment.userId), {
        plan: 'PREMIUM',
        subscriptionCycle: payment.billingCycle,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await this.logActivity(
        adminUid,
        'ADMIN',
        'PAYMENT_VALIDATED',
        'payments',
        payment.id,
        `Paiement validé (${receiptNumber}) — ${payment.userEmail} passé en PREMIUM (${payment.billingCycle})`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `payments/${payment.id}`);
    }
  },

  async rejectPaymentOrder(adminUid: string, payment: PaymentRecord, reason: string) {
    const cleanReason = reason.trim().slice(0, 300) || 'Justificatif non conforme ou non reçu.';
    try {
      await updateDoc(doc(db, 'payments', payment.id), {
        status: 'REJECTED',
        rejectionReason: cleanReason,
        validatedAt: Date.now(),
        validatedBy: adminUid,
      });
      await this.logActivity(
        adminUid,
        'ADMIN',
        'PAYMENT_REJECTED',
        'payments',
        payment.id,
        `Paiement refusé (${payment.orderReference}) : ${cleanReason}`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `payments/${payment.id}`);
    }
  },

  // ---------------- USER FEEDBACK & ADMIN INBOX ----------------
  mapFeedback(id: string, data: Record<string, any>): UserFeedback {
    return {
      id,
      userId: data.userId,
      userEmail: data.userEmail,
      userName: data.userName,
      category: data.category || 'SUGGESTION',
      subject: data.subject || '',
      message: data.message || '',
      status: data.status || 'OPEN',
      adminNote: data.adminNote ?? null,
      createdAt: toMillis(data.createdAt),
    };
  },

  subscribeUserFeedback(userId: string, callback: (items: UserFeedback[]) => void) {
    const q = query(collection(db, 'feedback'), where('userId', '==', userId), limit(30));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => this.mapFeedback(d.id, d.data()));
        items.sort((a, b) => b.createdAt - a.createdAt);
        callback(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'feedback')
    );
  },

  subscribeAllFeedback(callback: (items: UserFeedback[]) => void) {
    const q = query(collection(db, 'feedback'), orderBy('createdAt', 'desc'), limit(150));
    return onSnapshot(
      q,
      (snap) => {
        callback(snap.docs.map((d) => this.mapFeedback(d.id, d.data())));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'feedback')
    );
  },

  async createFeedback(
    profile: Profile,
    input: { category: FeedbackCategory; subject: string; message: string }
  ): Promise<string | undefined> {
    const ref = doc(collection(db, 'feedback'));
    try {
      await setDoc(ref, {
        userId: profile.userId,
        userEmail: profile.email,
        userName: profile.fullName.trim().slice(0, 120) || 'Étudiant',
        category: input.category,
        subject: input.subject.trim().slice(0, 160),
        message: input.message.trim().slice(0, 3000),
        status: 'OPEN',
        adminNote: null,
        createdAt: serverTimestamp(),
      });
      await this.logActivity(
        profile.userId,
        'SUPPORT',
        'FEEDBACK_SUBMITTED',
        'feedback',
        ref.id,
        `Retour envoyé (${input.category}) : ${input.subject.trim().slice(0, 80)}`
      );
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `feedback/${ref.id}`);
    }
  },

  async updateFeedbackStatus(
    adminUid: string,
    feedbackId: string,
    status: FeedbackStatus,
    adminNote?: string | null
  ) {
    try {
      await updateDoc(doc(db, 'feedback', feedbackId), {
        status,
        adminNote: adminNote?.trim() ? adminNote.trim().slice(0, 500) : null,
      });
      await this.logActivity(
        adminUid,
        'ADMIN',
        'FEEDBACK_UPDATED',
        'feedback',
        feedbackId,
        `Retour passé au statut ${status}`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `feedback/${feedbackId}`);
    }
  },
};
