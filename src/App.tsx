import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Menu,
  Plus,
  X,
} from 'lucide-react';
import { AdminModalTab, AdminSettingsModal } from './components/AdminSettingsModal';
import { AuthScreen } from './components/AuthScreen';
import { CalendarMonthView } from './components/CalendarMonthView';
import { CalendarYearView } from './components/CalendarYearView';
import { Sidebar } from './components/Sidebar';
import { VacationDetailModal } from './components/VacationDetailModal';
import { VacationModal } from './components/VacationModal';
import { VacationTable } from './components/VacationTable';
import {
  auth,
  createUserWithSecondaryApp,
  db,
  handleFirestoreError,
  normalizeUsername,
  OperationType,
  toAuthEmail,
} from './firebase';
import {
  BLUEPRINT_LIMITS,
  EntitlementPeriod,
  GlobalSettings,
  TeamMember,
  UserRole,
  VacationPeriod,
  VacationRequest,
  VacationType,
} from './types/vacation';
import {
  enumerateDatesInRange,
  formatDisplayDate,
  getCollaboratorUsedDays,
  getDefaultSettings,
  getEffectiveCollaboratorBalance,
  getMemberEntitlementPeriods,
  getTodayDateStr,
  MONTH_NAMES_PT,
} from './utils/vacationUtils';

const BOOTSTRAP_ADMIN_EMAIL = 'bellmarques0@gmail.com';

export default function App() {
  const now = new Date();
  const [viewMode, setViewMode] = useState<'month' | 'year'>('month');
  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(now.getMonth());

  // Auth & Profile State
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [providerNotEnabled, setProviderNotEnabled] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [currentUserMember, setCurrentUserMember] = useState<TeamMember | null>(null);
  const isBootstrappingAdminRef = useRef(false);

  // Shared Firestore State
  const [settings, setSettings] = useState<GlobalSettings>(getDefaultSettings);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [entitlementPeriods, setEntitlementPeriods] = useState<EntitlementPeriod[]>([]);
  const [vacations, setVacations] = useState<VacationRequest[]>([]);

  // UI Modals & Drawers
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [vacationModalOpen, setVacationModalOpen] = useState(false);
  const [editingVacation, setEditingVacation] = useState<VacationRequest | null>(null);
  const [detailVacation, setDetailVacation] = useState<VacationRequest | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsModalTab, setSettingsModalTab] = useState<AdminModalTab>('team');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // 1. Auth & Profile Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (isBootstrappingAdminRef.current) {
        return;
      }

      if (!user) {
        setFirebaseUser(null);
        setCurrentUserMember(null);
        setIsAdmin(false);
        setVacations([]);
        setTeamMembers([]);
        setEntitlementPeriods([]);
        setAuthReady(true);
        return;
      }

      setFirebaseUser(user);
      setAuthError(null);
      setProviderNotEnabled(false);

      try {
        const isBootstrap =
          user.emailVerified === true && user.email === BOOTSTRAP_ADMIN_EMAIL;
        let adminRegistryExists = false;
        try {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          adminRegistryExists = adminSnap.exists();
        } catch {
          adminRegistryExists = false;
        }
        const resolvedAdmin = isBootstrap || adminRegistryExists;
        setIsAdmin(resolvedAdmin);

        const memberRef = doc(db, 'teamMembers', user.uid);
        const memberSnap = await getDoc(memberRef);

        if (memberSnap.exists()) {
          const memberData = memberSnap.data() as TeamMember;
          if (!memberData.isActive && !resolvedAdmin) {
            setAuthError('Este acesso foi desativado pelo administrador.');
            await signOut(auth);
            setAuthReady(true);
            return;
          }
          if (resolvedAdmin && memberData.role !== 'admin') {
            await updateDoc(memberRef, {
              role: 'admin',
              updatedAt: serverTimestamp(),
            });
            memberData.role = 'admin';
          }
          setCurrentUserMember(memberData);
        } else {
          setAuthError('Acesso não autorizado. Solicite um usuário ao administrador.');
          await signOut(auth);
          setAuthReady(true);
          return;
        }

        const settingsRef = doc(db, 'settings', 'global');
        const settingsSnap = await getDoc(settingsRef);
        if (settingsSnap.exists()) {
          const data = settingsSnap.data() as GlobalSettings;
          setSettings(data);
        } else if (resolvedAdmin) {
          const defaults = getDefaultSettings();
          await setDoc(settingsRef, {
            ...defaults,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
          setSettings(defaults);
        }
      } catch (err) {
        console.error('Error initializing user session:', err);
        setAuthError('Erro ao carregar perfil. Verifique sua conexão.');
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  // 2. Real-time Firestore Listeners
  useEffect(() => {
    if (!authReady || !firebaseUser || !currentUserMember) {
      return;
    }

    const settingsUnsub = onSnapshot(
      doc(db, 'settings', 'global'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as GlobalSettings;
          setSettings(data);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'settings/global')
    );

    const membersQuery = query(
      collection(db, 'teamMembers'),
      where('isActive', '==', true)
    );
    const membersUnsub = onSnapshot(
      membersQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as TeamMember)
          .sort((a, b) => a.displayName.localeCompare(b.displayName));
        setTeamMembers(list);
        const self = list.find((m) => m.uid === firebaseUser.uid);
        if (self) {
          setCurrentUserMember(self);
          const isBootstrap =
            firebaseUser.emailVerified === true &&
            firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL;
          setIsAdmin(isBootstrap || self.role === 'admin');
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'teamMembers')
    );

    const periodsQuery = query(
      collection(db, 'entitlementPeriods'),
      where('isActive', '==', true)
    );
    const periodsUnsub = onSnapshot(
      periodsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            ...(d.data() as Omit<EntitlementPeriod, 'id'>),
            id: d.id,
          }))
          .sort((a, b) => a.minDate.localeCompare(b.minDate));
        setEntitlementPeriods(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'entitlementPeriods')
    );

    const isBootstrap =
      firebaseUser.emailVerified === true &&
      firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL;
    const mergedMap = new Map<string, VacationRequest>();

    const syncMerged = () => {
      setVacations(Array.from(mergedMap.values()));
    };

    if (isBootstrap) {
      const allVacUnsub = onSnapshot(
        collection(db, 'vacations'),
        (snap) => {
          mergedMap.clear();
          snap.docs.forEach((d) => {
            mergedMap.set(d.id, { ...(d.data() as Omit<VacationRequest, 'id'>), id: d.id });
          });
          syncMerged();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'vacations')
      );
      return () => {
        settingsUnsub();
        membersUnsub();
        periodsUnsub();
        allVacUnsub();
      };
    }

    const sharedQuery = query(
      collection(db, 'vacations'),
      where('status', 'in', ['pending', 'approved'])
    );
    const ownQuery = query(
      collection(db, 'vacations'),
      where('collaboratorUid', '==', firebaseUser.uid)
    );
    const reviewedQuery = query(
      collection(db, 'vacations'),
      where('reviewedBy', '==', firebaseUser.uid)
    );

    let sharedIds = new Set<string>();
    let ownIds = new Set<string>();
    let reviewedIds = new Set<string>();

    const reconcileDeletes = (removedFrom: Set<string>, nextSet: Set<string>) => {
      removedFrom.forEach((oldId) => {
        if (!nextSet.has(oldId) && !sharedIds.has(oldId) && !ownIds.has(oldId) && !reviewedIds.has(oldId)) {
          mergedMap.delete(oldId);
        }
      });
    };

    const sharedUnsub = onSnapshot(
      sharedQuery,
      (snap) => {
        const next = new Set<string>();
        snap.docs.forEach((d) => {
          next.add(d.id);
          mergedMap.set(d.id, { ...(d.data() as Omit<VacationRequest, 'id'>), id: d.id });
        });
        const old = sharedIds;
        sharedIds = next;
        reconcileDeletes(old, next);
        syncMerged();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'vacations')
    );

    const ownUnsub = onSnapshot(
      ownQuery,
      (snap) => {
        const next = new Set<string>();
        snap.docs.forEach((d) => {
          next.add(d.id);
          mergedMap.set(d.id, { ...(d.data() as Omit<VacationRequest, 'id'>), id: d.id });
        });
        const old = ownIds;
        ownIds = next;
        reconcileDeletes(old, next);
        syncMerged();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'vacations')
    );

    const reviewedUnsub = onSnapshot(
      reviewedQuery,
      (snap) => {
        const next = new Set<string>();
        snap.docs.forEach((d) => {
          next.add(d.id);
          mergedMap.set(d.id, { ...(d.data() as Omit<VacationRequest, 'id'>), id: d.id });
        });
        const old = reviewedIds;
        reviewedIds = next;
        reconcileDeletes(old, next);
        syncMerged();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'vacations')
    );

    return () => {
      settingsUnsub();
      membersUnsub();
      periodsUnsub();
      sharedUnsub();
      ownUnsub();
      reviewedUnsub();
    };
  }, [authReady, firebaseUser, Boolean(currentUserMember)]);

  // Auth handlers
  const handleSignInWithCredentials = async (username: string, password: string) => {
    setAuthError(null);
    setProviderNotEnabled(false);
    const cleanedUsername = normalizeUsername(username);
    const loginEmail = toAuthEmail(username);
    if (!loginEmail) {
      setAuthError('Informe um usuário válido.');
      return;
    }
    try {
      await signInWithEmailAndPassword(auth, loginEmail, password);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/configuration-not-found'
      ) {
        setProviderNotEnabled(true);
        setAuthError(
          'O login por usuário e senha ainda não foi habilitado no Firebase Console.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found' ||
        code === 'auth/invalid-email'
      ) {
        if (cleanedUsername === 'admin') {
          setAuthError(
            'Usuário ou senha incorretos. Se este for o primeiro acesso, clique em "Primeiro acesso? Configurar usuário admin inicial" abaixo.'
          );
        } else {
          setAuthError('Usuário ou senha incorretos.');
        }
      } else if (code === 'auth/too-many-requests') {
        setAuthError('Muitas tentativas seguidas. Aguarde alguns minutos.');
      } else {
        setAuthError('Não foi possível entrar. Verifique usuário e senha.');
      }
    }
  };

  const handleFirstRunAdminSetup = async (payload: {
    displayName: string;
    team: string;
    password: string;
  }) => {
    setAuthError(null);
    setProviderNotEnabled(false);
    const loginEmail = 'admin@ferias.local';

    isBootstrappingAdminRef.current = true;
    let createdUser: User | null = null;
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        loginEmail,
        payload.password
      );
      createdUser = cred.user;
      const uid = createdUser.uid;

      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid), {
        uid,
        email: loginEmail,
        displayName: payload.displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'admins', uid), {
        uid,
        email: loginEmail,
        addedBy: uid,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'admins', 'bootstrap_claimed'), {
        uid: 'bootstrap_claimed',
        email: loginEmail,
        addedBy: uid,
        createdAt: serverTimestamp(),
      });

      const adminMember: TeamMember = {
        uid,
        username: 'admin',
        displayName: payload.displayName,
        team: payload.team,
        vacationBalance: BLUEPRINT_LIMITS.DEFAULT_BALANCE,
        role: 'admin',
        isActive: true,
      };
      batch.set(doc(db, 'teamMembers', uid), {
        ...adminMember,
        updatedAt: serverTimestamp(),
      });

      const settingsSnap = await getDoc(doc(db, 'settings', 'global'));
      if (!settingsSnap.exists()) {
        const defaults = getDefaultSettings();
        batch.set(doc(db, 'settings', 'global'), {
          ...defaults,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
        setSettings(defaults);
      }

      await batch.commit();
      setFirebaseUser(createdUser);
      setIsAdmin(true);
      setCurrentUserMember(adminMember);
      setAuthReady(true);
    } catch (err: unknown) {
      if (createdUser) {
        await createdUser.delete().catch(() => signOut(auth));
      }
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/configuration-not-found'
      ) {
        setProviderNotEnabled(true);
        throw new Error(
          'O provedor E-mail/senha ainda não está ativado no Firebase Console.'
        );
      }
      if (code === 'auth/email-already-in-use') {
        throw new Error(
          'O usuário admin já foi configurado anteriormente. Volte e faça login com sua senha.'
        );
      }
      if (code === 'auth/weak-password') {
        throw new Error('A senha deve ter no mínimo 6 caracteres.');
      }
      if (code === 'permission-denied') {
        throw new Error(
          'O administrador inicial já foi configurado. Faça login normalmente.'
        );
      }
      throw new Error('Não foi possível configurar o administrador inicial.');
    } finally {
      isBootstrappingAdminRef.current = false;
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleUpdateOwnProfile = async (displayName: string, team: string) => {
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'teamMembers', firebaseUser.uid), {
        displayName: displayName.slice(0, BLUEPRINT_LIMITS.NAME_MAX),
        team: team.slice(0, BLUEPRINT_LIMITS.TEAM_MAX),
        updatedAt: serverTimestamp(),
      });
      showToast('Perfil atualizado.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `teamMembers/${firebaseUser.uid}`);
    }
  };

  const handleChangeOwnPassword = async (newPassword: string) => {
    if (!auth.currentUser) return;
    try {
      await updatePassword(auth.currentUser, newPassword);
      showToast('Senha atualizada com sucesso.');
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/requires-recent-login') {
        throw new Error('Saia e entre novamente antes de alterar sua senha.');
      }
      throw new Error('Não foi possível alterar a senha.');
    }
  };

  // Vacation CRUD Handlers
  const handleSaveVacation = async (payload: {
    collaboratorUid: string;
    collaboratorName: string;
    team: string;
    type: VacationType;
    periods: VacationPeriod[];
    totalDays: number;
    approveImmediately: boolean;
  }) => {
    if (!firebaseUser) return;

    if (editingVacation) {
      const vacRef = doc(db, 'vacations', editingVacation.id);
      try {
        if (isAdmin) {
          await updateDoc(vacRef, {
            collaboratorName: payload.collaboratorName,
            team: payload.team,
            type: payload.type,
            periods: payload.periods,
            totalDays: payload.totalDays,
            status: editingVacation.status,
            rejectionReason: editingVacation.rejectionReason || '',
            reviewedBy: editingVacation.reviewedBy || '',
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(vacRef, {
            collaboratorName: payload.collaboratorName,
            team: payload.team,
            type: payload.type,
            periods: payload.periods,
            totalDays: payload.totalDays,
            updatedAt: serverTimestamp(),
          });
        }
        showToast('Solicitação atualizada.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `vacations/${editingVacation.id}`);
      }
      return;
    }

    const status = isAdmin && payload.approveImmediately ? 'approved' : 'pending';
    const reviewedBy = status === 'approved' ? firebaseUser.uid : '';

    try {
      await addDoc(collection(db, 'vacations'), {
        collaboratorUid: payload.collaboratorUid,
        collaboratorName: payload.collaboratorName,
        team: payload.team,
        type: payload.type,
        periods: payload.periods,
        totalDays: payload.totalDays,
        status,
        rejectionReason: '',
        reviewedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(
        status === 'approved'
          ? 'Férias cadastradas e aprovadas.'
          : 'Solicitação de férias enviada para aprovação.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'vacations');
    }
  };

  const handleApproveVacation = async (vacation: VacationRequest) => {
    if (!firebaseUser || !isAdmin) return;
    try {
      await updateDoc(doc(db, 'vacations', vacation.id), {
        status: 'approved',
        rejectionReason: '',
        reviewedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
      showToast(`Férias de ${vacation.collaboratorName} aprovadas.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `vacations/${vacation.id}`);
    }
  };

  const handleRejectVacation = async (vacation: VacationRequest, reason: string) => {
    if (!firebaseUser || !isAdmin) return;
    try {
      await updateDoc(doc(db, 'vacations', vacation.id), {
        status: 'rejected',
        rejectionReason: reason,
        reviewedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
      showToast(`Solicitação de ${vacation.collaboratorName} recusada.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `vacations/${vacation.id}`);
    }
  };

  const handleDeleteVacation = async (vacation: VacationRequest) => {
    try {
      await deleteDoc(doc(db, 'vacations', vacation.id));
      showToast('Solicitação excluída.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `vacations/${vacation.id}`);
    }
  };

  // Admin Settings & Predefined Users Handlers
  const handleUpdateMember = async (
    memberUid: string,
    updates: {
      displayName: string;
      team: string;
      vacationBalance: number;
      minVacationDate: string;
      maxVacationDate: string;
      role: UserRole;
      isActive: boolean;
    }
  ) => {
    if (!firebaseUser || !isAdmin) return;
    try {
      await updateDoc(doc(db, 'teamMembers', memberUid), {
        displayName: updates.displayName,
        team: updates.team,
        vacationBalance: updates.vacationBalance,
        minVacationDate: updates.minVacationDate,
        maxVacationDate: updates.maxVacationDate,
        role: updates.role,
        isActive: updates.isActive,
        updatedAt: serverTimestamp(),
      });

      const adminRef = doc(db, 'admins', memberUid);
      if (updates.role === 'admin' && updates.isActive) {
        const userSnap = await getDoc(doc(db, 'users', memberUid));
        const email = userSnap.exists() ? (userSnap.data().email as string) : '';
        if (email) {
          await setDoc(adminRef, {
            uid: memberUid,
            email,
            addedBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        }
      } else if (memberUid !== firebaseUser.uid) {
        await deleteDoc(adminRef).catch(() => undefined);
      }

      showToast(
        updates.isActive ? 'Colaborador atualizado.' : 'Acesso desativado.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `teamMembers/${memberUid}`);
    }
  };

  const handleCreatePredefinedMember = async (payload: {
    displayName: string;
    username: string;
    password: string;
  }): Promise<string | void> => {
    if (!firebaseUser || !isAdmin) return;
    const loginEmail = toAuthEmail(payload.username);
    let newUid: string;

    try {
      newUid = await createUserWithSecondaryApp(loginEmail, payload.password);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/configuration-not-found'
      ) {
        throw new Error(
          'Ative o provedor "E-mail/senha" no Firebase Console (Authentication → Sign-in method) para criar usuários com senha.'
        );
      }
      if (code === 'auth/email-already-in-use') {
        throw new Error(`O usuário "${payload.username}" já está cadastrado.`);
      }
      if (code === 'auth/weak-password') {
        throw new Error('A senha deve ter no mínimo 6 caracteres.');
      }
      throw new Error('Não foi possível criar as credenciais no Firebase Auth.');
    }

    try {
      await setDoc(doc(db, 'users', newUid), {
        uid: newUid,
        email: loginEmail,
        displayName: payload.displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'teamMembers', newUid), {
        uid: newUid,
        username: payload.username,
        displayName: payload.displayName,
        team: settings.teams[0] || 'Geral',
        vacationBalance: 0,
        role: 'collaborator',
        isActive: true,
        updatedAt: serverTimestamp(),
      });

      showToast(`Usuário "${payload.username}" criado com sucesso.`);
      return newUid;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `teamMembers/${newUid}`);
    }
  };

  const handleCreateEntitlementPeriod = async (payload: {
    collaboratorUid: string;
    minDate: string;
    maxDate: string;
    balanceDays: number;
    label: string;
  }) => {
    if (!firebaseUser || !isAdmin) return;
    try {
      await addDoc(collection(db, 'entitlementPeriods'), {
        collaboratorUid: payload.collaboratorUid,
        minDate: payload.minDate,
        maxDate: payload.maxDate,
        balanceDays: payload.balanceDays,
        label: payload.label,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('Período de férias cadastrado.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'entitlementPeriods');
    }
  };

  const handleUpdateEntitlementPeriod = async (
    periodId: string,
    payload: {
      minDate: string;
      maxDate: string;
      balanceDays: number;
      label: string;
    }
  ) => {
    if (!firebaseUser || !isAdmin) return;
    try {
      await updateDoc(doc(db, 'entitlementPeriods', periodId), {
        minDate: payload.minDate,
        maxDate: payload.maxDate,
        balanceDays: payload.balanceDays,
        label: payload.label,
        isActive: true,
        updatedAt: serverTimestamp(),
      });
      showToast('Período de férias atualizado.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `entitlementPeriods/${periodId}`);
    }
  };

  const handleDeleteEntitlementPeriod = async (periodId: string) => {
    if (!firebaseUser || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'entitlementPeriods', periodId));
      showToast('Período de férias excluído.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `entitlementPeriods/${periodId}`);
    }
  };

  // Calendar Navigation
  const handlePrevPeriod = () => {
    if (viewMode === 'year') {
      setCurrentYear((y) => y - 1);
      return;
    }
    if (currentMonth === 0) {
      setCurrentYear((y) => y - 1);
      setCurrentMonth(11);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextPeriod = () => {
    if (viewMode === 'year') {
      setCurrentYear((y) => y + 1);
      return;
    }
    if (currentMonth === 11) {
      setCurrentYear((y) => y + 1);
      setCurrentMonth(0);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const handleToday = () => {
    const today = new Date();
    setCurrentYear(today.getFullYear());
    setCurrentMonth(today.getMonth());
  };

  const vacationDaysSet = useMemo(() => {
    const set = new Set<string>();
    vacations
      .filter((v) => v.status === 'approved' || v.status === 'pending')
      .forEach((v) => {
        v.periods.forEach((p) => {
          enumerateDatesInRange(p.startDate, p.endDate).forEach((d) => set.add(d));
        });
      });
    return set;
  }, [vacations]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-500">Carregando calendário...</div>
      </div>
    );
  }

  if (!firebaseUser || !currentUserMember) {
    return (
      <AuthScreen
        availableTeams={settings.teams}
        onSignInWithCredentials={handleSignInWithCredentials}
        onFirstRunAdminSetup={handleFirstRunAdminSetup}
        authError={authError}
        providerNotEnabled={providerNotEnabled}
      />
    );
  }

  const currentUserEntitlementPeriods = getMemberEntitlementPeriods(
    currentUserMember.uid,
    entitlementPeriods
  );
  const currentUserEffectiveBalance = getEffectiveCollaboratorBalance(
    currentUserMember,
    currentUserEntitlementPeriods
  );
  const currentUserUsedDays = getCollaboratorUsedDays(currentUserMember.uid, vacations);
  const todayStr = getTodayDateStr();
  const isRegistrationOpen =
    todayStr >= settings.registrationOpenDate && todayStr <= settings.registrationCloseDate;
  const canChangePassword = firebaseUser.providerData.some(
    (p) => p.providerId === 'password'
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Abrir filtros"
            className="lg:hidden p-2 -ml-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <a
            href="#calendario"
            className="flex items-center gap-2.5 text-slate-900 whitespace-nowrap shrink-0"
          >
            <span className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
              <CalendarDays className="w-4 h-4" />
            </span>
            <span className="font-display font-semibold text-base sm:text-lg tracking-tight">
              Calendário de Férias do Time
            </span>
          </a>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <a
            href="#calendario"
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            Calendário
          </a>
          <a
            href="#listagem-ferias"
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            Solicitações
          </a>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => {
                  setSettingsModalTab('periods');
                  setSettingsModalOpen(true);
                }}
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Períodos de férias
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsModalTab('team');
                  setSettingsModalOpen(true);
                }}
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Configurações e acessos
              </button>
            </>
          )}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => {
              setEditingVacation(null);
              setVacationModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Cadastrar férias</span>
          </button>
        </div>
      </header>

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-900/40 flex"
          onClick={() => setMobileSidebarOpen(false)}
        >
          <div
            className="w-80 max-w-[85vw] bg-slate-50 h-full p-4 overflow-y-auto shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <span className="font-display font-semibold text-sm text-slate-900">
                Filtros e perfil
              </span>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <Sidebar
              currentYear={currentYear}
              currentMonth={currentMonth}
              onSelectYearMonth={(y, m) => {
                setCurrentYear(y);
                setCurrentMonth(m);
                setViewMode('month');
                setMobileSidebarOpen(false);
              }}
              currentUserMember={currentUserMember}
              effectiveBalance={currentUserEffectiveBalance}
              userEntitlementPeriods={currentUserEntitlementPeriods}
              usedDays={currentUserUsedDays}
              isAdmin={isAdmin}
              canChangePassword={canChangePassword}
              onOpenCreateModal={() => {
                setMobileSidebarOpen(false);
                setEditingVacation(null);
                setVacationModalOpen(true);
              }}
              onOpenSettingsModal={() => {
                setMobileSidebarOpen(false);
                setSettingsModalTab('team');
                setSettingsModalOpen(true);
              }}
              onUpdateOwnProfile={handleUpdateOwnProfile}
              onChangeOwnPassword={handleChangeOwnPassword}
              onSignOut={handleSignOut}
              vacationDaysSet={vacationDaysSet}
            />
          </div>
        </div>
      )}

      {/* Main Content Layout */}
      <div className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
        <div className="hidden lg:block">
          <Sidebar
            currentYear={currentYear}
            currentMonth={currentMonth}
            onSelectYearMonth={(y, m) => {
              setCurrentYear(y);
              setCurrentMonth(m);
              setViewMode('month');
            }}
            currentUserMember={currentUserMember}
            effectiveBalance={currentUserEffectiveBalance}
            userEntitlementPeriods={currentUserEntitlementPeriods}
            usedDays={currentUserUsedDays}
            isAdmin={isAdmin}
            canChangePassword={canChangePassword}
            onOpenCreateModal={() => {
              setEditingVacation(null);
              setVacationModalOpen(true);
            }}
            onOpenSettingsModal={() => {
              setSettingsModalTab('team');
              setSettingsModalOpen(true);
            }}
            onUpdateOwnProfile={handleUpdateOwnProfile}
            onChangeOwnPassword={handleChangeOwnPassword}
            onSignOut={handleSignOut}
            vacationDaysSet={vacationDaysSet}
          />
        </div>

        <main id="calendario" className="flex-1 min-w-0 space-y-6">
          {!isRegistrationOpen && (
            <div className="px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                Os cadastros estão abertos apenas entre{' '}
                <strong>{formatDisplayDate(settings.registrationOpenDate)}</strong> e{' '}
                <strong>{formatDisplayDate(settings.registrationCloseDate)}</strong>.
              </span>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setSettingsModalTab('periods');
                    setSettingsModalOpen(true);
                  }}
                  className="font-medium underline hover:no-underline cursor-pointer"
                >
                  Gerenciar períodos
                </button>
              )}
            </div>
          )}

          {/* Calendar Navigation Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleToday}
                className="px-3.5 py-1.5 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors cursor-pointer"
              >
                Hoje
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handlePrevPeriod}
                  aria-label="Período anterior"
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white border border-transparent hover:border-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextPeriod}
                  aria-label="Próximo período"
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white border border-transparent hover:border-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
                {viewMode === 'month'
                  ? `${MONTH_NAMES_PT[currentMonth]} de ${currentYear}`
                  : `${currentYear}`}
              </h1>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewMode === 'month'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mensal
              </button>
              <button
                type="button"
                onClick={() => setViewMode('year')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewMode === 'year'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Anual
              </button>
            </div>
          </div>

          {viewMode === 'month' ? (
            <CalendarMonthView
              year={currentYear}
              month={currentMonth}
              vacations={vacations}
              onSelectVacation={(v) => setDetailVacation(v)}
            />
          ) : (
            <CalendarYearView
              year={currentYear}
              vacations={vacations}
              onSelectMonth={(monthIdx) => {
                setCurrentMonth(monthIdx);
                setViewMode('month');
              }}
              onSelectVacation={(v) => setDetailVacation(v)}
            />
          )}

          <VacationTable
            vacations={vacations}
            isAdmin={isAdmin}
            currentUid={firebaseUser.uid}
            onSelectVacation={(v) => setDetailVacation(v)}
            onEditVacation={(v) => {
              setEditingVacation(v);
              setVacationModalOpen(true);
            }}
            onApproveVacation={handleApproveVacation}
            onRejectVacation={(v) => setDetailVacation(v)}
            onDeleteVacation={handleDeleteVacation}
            onOpenCreateModal={() => {
              setEditingVacation(null);
              setVacationModalOpen(true);
            }}
          />
        </main>
      </div>

      {vacationModalOpen && (
        <VacationModal
          isOpen={vacationModalOpen}
          onClose={() => {
            setVacationModalOpen(false);
            setEditingVacation(null);
          }}
          onSubmit={handleSaveVacation}
          editingVacation={editingVacation}
          currentUserMember={currentUserMember}
          teamMembers={teamMembers.length > 0 ? teamMembers : [currentUserMember]}
          entitlementPeriods={entitlementPeriods}
          allVacations={vacations}
          settings={settings}
          isAdmin={isAdmin}
        />
      )}

      {detailVacation && (
        <VacationDetailModal
          vacation={detailVacation}
          onClose={() => setDetailVacation(null)}
          isAdmin={isAdmin}
          currentUid={firebaseUser.uid}
          onApprove={handleApproveVacation}
          onReject={handleRejectVacation}
          onEdit={(v) => {
            setEditingVacation(v);
            setVacationModalOpen(true);
          }}
          onDelete={handleDeleteVacation}
        />
      )}

      {settingsModalOpen && isAdmin && (
        <AdminSettingsModal
          isOpen={settingsModalOpen}
          initialTab={settingsModalTab}
          onClose={() => setSettingsModalOpen(false)}
          settings={settings}
          teamMembers={teamMembers}
          entitlementPeriods={entitlementPeriods}
          currentAdminUid={firebaseUser.uid}
          onUpdateMember={handleUpdateMember}
          onCreatePredefinedMember={handleCreatePredefinedMember}
          onCreateEntitlementPeriod={handleCreateEntitlementPeriod}
          onUpdateEntitlementPeriod={handleUpdateEntitlementPeriod}
          onDeleteEntitlementPeriod={handleDeleteEntitlementPeriod}
        />
      )}

      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg shadow-lg">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
