import { initializeApp } from 'firebase/app';
import {
  browserSessionPersistence, deleteUser, getAuth, GoogleAuthProvider,
  onAuthStateChanged, reauthenticateWithPopup, setPersistence, signInWithPopup, signOut,
} from 'firebase/auth';
import { getDatabase, ref, remove } from 'firebase/database';
import { createAccountDeletion } from './account-deletion-flow.mjs';

function errorMessage(error) {
  const messages = {
    'auth/popup-closed-by-user': 'Se canceló la verificación con Google.',
    'auth/cancelled-popup-request': 'Se canceló la verificación con Google.',
    'auth/popup-blocked': 'Permite las ventanas emergentes de este sitio y vuelve a intentarlo.',
    'auth/unauthorized-domain': 'El inicio de sesión no está disponible en este dominio. Solicita ayuda por correo.',
    'auth/network-request-failed': 'No se pudo conectar con el servicio. Revisa tu conexión y vuelve a intentarlo.',
    'auth/user-mismatch': 'Usa la misma cuenta de Google que aparece en esta página.',
    'auth/requires-recent-login': 'Vuelve a verificar tu cuenta con Google para continuar.',
    'deletion/account-changed': 'La sesión cambió. Verifica la cuenta seleccionada antes de intentarlo de nuevo.',
    'PERMISSION_DENIED': 'No se pudo eliminar tu entrada del cuadro de honor. Solicita ayuda por correo.',
    'database/permission-denied': 'No se pudo eliminar tu entrada del cuadro de honor. Solicita ayuda por correo.',
  };
  const detail = messages[error.code] || 'No se pudo completar la operación. Vuelve a intentarlo o solicita ayuda por correo.';
  return error.leaderboardDeleted
    ? `Tu entrada del cuadro de honor ya fue eliminada, pero la eliminación de la cuenta no se ha confirmado. ${detail}`
    : detail;
}

export async function mountAccountDeletion(root) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const status = find('deletion-status');
  const controls = find('deletion-controls');
  const signInButton = find('sign-in');
  const signOutButton = find('sign-out');
  const details = find('account-details');
  const checkbox = find('deletion-confirm');
  const deleteButton = find('delete-account');
  let busy = false;
  let deleting = false;
  let completed = false;
  let selectedUid;
  let partialCleanup = false;

  // Firebase Hosting provides public client configuration; credentials never live here.
  const response = await fetch('/__/firebase/init.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Firebase configuration unavailable');
  const config = await response.json();
  if (config.projectId !== 'nenek-trivia' || !config.apiKey || !config.authDomain || !config.databaseURL) {
    throw new Error('Firebase configuration incomplete');
  }
  const app = initializeApp(config);
  const auth = getAuth(app);
  const database = getDatabase(app);
  await setPersistence(auth, browserSessionPersistence);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const flow = createAccountDeletion({
    currentUser: () => auth.currentUser,
    reauthenticate: (user) => reauthenticateWithPopup(user, provider),
    removeLeaderboard: (uid) => remove(ref(database, `honor/${uid}`)),
    removeAccount: (user) => deleteUser(user),
  });

  const render = () => {
    const user = auth.currentUser;
    controls.hidden = completed;
    details.hidden = !user;
    signInButton.hidden = Boolean(user);
    signInButton.disabled = busy;
    signOutButton.disabled = busy;
    checkbox.disabled = busy;
    deleteButton.disabled = busy || !user || !checkbox.checked;
    find('account-email').textContent = user?.email || user?.displayName || '';
    root.setAttribute('aria-busy', String(busy));
  };
  onAuthStateChanged(auth, (user) => {
    if (selectedUid !== user?.uid) {
      selectedUid = user?.uid;
      checkbox.checked = false;
      if (!deleting) partialCleanup = false;
    }
    render();
  }, () => {
    controls.hidden = true;
    status.textContent = 'No se pudo verificar tu sesión. Recarga la página o solicita ayuda por correo.';
  });
  const run = async (operation) => {
    if (busy) return;
    busy = true;
    render();
    try {
      await operation();
    } catch (error) {
      partialCleanup = partialCleanup || Boolean(error.leaderboardDeleted);
      status.textContent = errorMessage({ code: error.code, leaderboardDeleted: partialCleanup });
    } finally {
      busy = false;
      deleting = false;
      checkbox.checked = false;
      render();
    }
  };
  signInButton.addEventListener('click', () => run(async () => {
    status.textContent = 'Selecciona tu cuenta de Google…';
    await signInWithPopup(auth, provider);
    status.textContent = 'Comprueba la cuenta seleccionada y confirma si quieres eliminarla permanentemente.';
  }));
  signOutButton.addEventListener('click', () => run(async () => {
    await signOut(auth);
    partialCleanup = false;
    status.textContent = 'Inicia sesión con la cuenta de Google que quieres eliminar.';
  }));
  checkbox.addEventListener('change', render);
  find('deletion-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy || !checkbox.checked || !auth.currentUser) return;
    // Consent belongs to the displayed account, even if Auth changed before its observer ran.
    const uid = selectedUid;
    run(async () => {
      deleting = true;
      status.textContent = 'Verifica tu cuenta con Google. Después eliminaremos tus datos. Mantén esta página abierta hasta que termine.';
      await flow.deleteAccount({ uid, confirmed: checkbox.checked });
      completed = true;
      partialCleanup = false;
      status.textContent = 'Tu cuenta de Nenek Trivia y tu entrada del cuadro de honor se eliminaron permanentemente. Tu cuenta de Google sigue activa.';
    });
  });
  window.addEventListener('beforeunload', (event) => {
    if (deleting) { event.preventDefault(); event.returnValue = ''; }
  });
  status.textContent = auth.currentUser
    ? 'Comprueba la cuenta seleccionada y confirma si quieres eliminarla permanentemente.'
    : 'Inicia sesión con la cuenta de Google que quieres eliminar.';
  render();
}
