// Google and email sign-in, and per-account storage. Loaded only when Firebase is configured.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, connectAuthEmulator,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, updateProfile,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
  doc, onSnapshot, setDoc, updateDoc, deleteDoc, FieldPath,
  collection, query, orderBy, limit, getDocs,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

export function initCloud(config, { emulator = false } = {}) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  // Persistent cache: reps logged without signal are kept and synced later.
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (emulator) {
    connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, 'localhost', 8085);
  }

  return {
    onUser: (cb) => onAuthStateChanged(auth, cb),
    signIn() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      return signInWithPopup(auth, provider);
    },
    emailSignIn: (email, password) => signInWithEmailAndPassword(auth, email, password),
    async emailSignUp(email, password, displayName) {
      const { user } = await createUserWithEmailAndPassword(auth, email, password);
      // The account exists by now, so a missing name isn't a failed sign-up. It can be set on the leaderboard.
      await updateProfile(user, { displayName }).catch(console.error);
    },
    resetPassword: (email) => sendPasswordResetEmail(auth, email),
    signOut: () => signOut(auth),
    board(uid) {
      const mine = doc(db, 'leaderboard', uid);
      return {
        watchMine: (cb, onError) => onSnapshot(mine, { includeMetadataChanges: true }, (snap) => {
          // A cache miss isn't proof there's no entry; acting on it could reset a chosen name.
          if (snap.exists() || !snap.metadata.fromCache) cb(snap.data() ?? null);
        }, onError),
        publish: (entry) => setDoc(mine, entry),
        remove: () => deleteDoc(mine),
        async top() {
          const snap = await getDocs(query(collection(db, 'leaderboard'), orderBy('total', 'desc'), limit(100)));
          return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
        },
      };
    },
    store(uid) {
      const ref = doc(db, 'users', uid);
      return {
        subscribe(cb, onError) {
          return onSnapshot(ref, { includeMetadataChanges: true }, (snap) => {
            if (snap.exists()) cb(snap.data());
            // A miss from cache only means "offline", not "new account". Treating it
            // as new would let onboarding overwrite real history.
            else if (!snap.metadata.fromCache) cb(null);
          }, onError);
        },
        create: (profile) => setDoc(ref, profile),
        setCounts(changes, late = {}) {
          const args = (field, values) => Object.entries(values).flatMap(([date, v]) => [new FieldPath(field, date), v]);
          return updateDoc(ref, ...args('logs', changes), ...args('late', late));
        },
        setStart: (startDate) => updateDoc(ref, { startDate }),
        prestige: (startDate, years) => updateDoc(ref, { startDate, years }),
        remove: () => deleteDoc(ref),
      };
    },
  };
}
